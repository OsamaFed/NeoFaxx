import sharp from "sharp"
import { AppError } from "../utils/errors.js"
import { logger } from "../utils/logger.js"
import { normalizeSessionId } from "../utils/scanSession.js"

const SCAN_TIMEOUT_MS = 45000
const SCAN_MAX_TOKENS = 400
const SCAN_IMAGE_MAX_SIDE = 1280
// A 10MB upload can still decompress to a huge pixel buffer. Cap decoded
// pixels before rotate()/resize() so a crafted image cannot exhaust memory.
const SCAN_MAX_INPUT_PIXELS = 40_000_000

// Bound chained attempts as well as individual calls to avoid reverse-proxy timeouts.
const SCAN_TOTAL_TIMEOUT_MS = 60000
// Give an already-tried provider time to recover from throttling or outages.
const RETRY_SAME_PROVIDER_DELAY_MS = 5000
const DEFAULT_CHAIN = ["tokenharbor", "openrouter", "tokenharbor"]

// Explicit cache breakpoints are opt-in: most OpenRouter providers cache
// automatically, and a breakpoint on a one-off image can cost more than it
// saves. Enable these only for a model family that requires them.
const ALIBABA_EXPLICIT_CACHE_MODELS = new Set([
  "deepseek/deepseek-v3.2",
  "qwen/qwen3-max",
  "qwen/qwen-plus",
  "qwen/qwen3.6-plus",
  "qwen/qwen3-coder-plus",
  "qwen/qwen3-coder-flash"
])

function openRouterCacheConfig(model) {
  const mode = (process.env.SCAN_OPENROUTER_CACHE_MODE || "auto").trim().toLowerCase()
  if (mode === "auto" || mode === "off" || mode === "none") return {}

  if (mode === "anthropic") {
    if (!model.toLowerCase().startsWith("anthropic/")) {
      logger.warn("ignoring Anthropic cache settings for a non-Anthropic model", { model, mode })
      return {}
    }
    const ttl = (process.env.SCAN_OPENROUTER_CACHE_TTL || "5m").trim().toLowerCase()
    const cacheControl = { type: "ephemeral" }
    if (ttl === "1h") cacheControl.ttl = "1h"
    else if (ttl !== "5m") {
      logger.warn("unknown Anthropic cache TTL, using 5m", { ttl })
    }
    return { topLevelCacheControl: cacheControl }
  }

  if (mode === "alibaba") {
    if (!ALIBABA_EXPLICIT_CACHE_MODELS.has(model)) {
      logger.warn("ignoring Alibaba cache settings for an unsupported model", { model, mode })
      return {}
    }
    return { cacheSystemPrompt: true }
  }

  logger.warn("unknown OpenRouter cache mode, using automatic caching", { mode })
  return {}
}

function cacheSystemPrompt(messages) {
  return messages.map((message, index) => {
    if (index !== 0 || message.role !== "system" || typeof message.content !== "string") {
      return message
    }
    return {
      ...message,
      content: [{
        type: "text",
        text: message.content,
        cache_control: { type: "ephemeral" }
      }]
    }
  })
}

function providerConfig(name) {
  if (name === "openrouter") {
    const model = process.env.SCAN_OPENROUTER_MODEL || process.env.SCAN_MODEL || "google/gemma-4-31b-it"
    const cache = openRouterCacheConfig(model)
    return {
      name,
      baseUrl: "https://openrouter.ai/api/v1",
      model,
      apiKey: () => process.env.OPENROUTER_API_KEY,
      headers: {
        "HTTP-Referer": process.env.FRONTEND_URL || "https://neofaxx.vercel.app",
        "X-Title": "NeoFax label scan"
      },
      tokenLimitField: "max_completion_tokens",
      messagesTransform: cache.cacheSystemPrompt ? cacheSystemPrompt : null,
      bodyExtra: {
        reasoning: { effort: "none" },
        ...(cache.topLevelCacheControl ? { cache_control: cache.topLevelCacheControl } : {})
      }
    }
  }
  return {
    name,
    baseUrl: "https://tokenharbor.ai/v1",
    model: process.env.SCAN_TOKENHARBOR_MODEL || process.env.SCAN_MODEL || "deepseek-v4.1-flash:free",
    apiKey: () => process.env.TOKENHARBOR_API_KEY,
    headers: {},
    tokenLimitField: "max_tokens",
    messagesTransform: null,
    bodyExtra: { thinking: { type: "disabled" } }
  }
}

function resolveChain() {
  const pinned = (process.env.SCAN_PROVIDER || "").trim().toLowerCase()
  if (pinned === "openrouter" || pinned === "tokenharbor") return [pinned]
  const chain = (process.env.SCAN_CHAIN || DEFAULT_CHAIN.join(","))
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s === "openrouter" || s === "tokenharbor")
  return chain.length > 0 ? chain : [...DEFAULT_CHAIN]
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function upstreamMessage(status) {
  if (status === 429) return "The scanning service is busy right now, please try again shortly"
  if (status === 401 || status === 403) return "The scanning service denied access, please check your API key and account"
  return "The nutrition scanning service is temporarily unavailable, please try again shortly"
}

async function tryProvider(provider, messages, timeoutMs, sessionId) {
  const t0 = Date.now()
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  const requestMessages = provider.messagesTransform ? provider.messagesTransform(messages) : messages

  try {
    const response = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey()}`,
        ...provider.headers
      },
      body: JSON.stringify({
        model: provider.model,
        messages: requestMessages,
        temperature: 0,
        [provider.tokenLimitField]: SCAN_MAX_TOKENS,
        ...(provider.name === "openrouter" && sessionId ? { session_id: sessionId } : {}),
        ...provider.bodyExtra
      }),
      signal: controller.signal
    })

    const text = await response.text()

    if (!response.ok) {
      if (/email_verification_required/i.test(text)) {
        const error = new AppError(
          "Your TokenHarbor account email is not verified yet, please verify it at tokenharbor.ai/dashboard and try again",
          503
        )
        error.upstreamStatus = response.status
        error.noRetry = true
        throw error
      }
      // Authentication failure is provider-specific; allow a healthy fallback.
      if (response.status === 401 || response.status === 403) {
        const error = new AppError(upstreamMessage(response.status), 503)
        error.upstreamStatus = response.status
        error.authFailure = true
        throw error
      }
      const error = new AppError(upstreamMessage(response.status), 503)
      error.upstreamStatus = response.status
      throw error
    }

    let body
    try {
      body = JSON.parse(text)
    } catch {
      throw new AppError(upstreamMessage(), 503)
    }

    const content = body?.choices?.[0]?.message?.content
    if (typeof content !== "string" || content.length === 0) {
      throw new AppError(upstreamMessage(), 503)
    }

    const message = body?.choices?.[0]?.message
    const finishReason = body?.choices?.[0]?.finish_reason ?? null
    if (finishReason === "length") {
      throw new AppError(upstreamMessage(), 503)
    }
    const reasoningContent = message?.reasoning_content ?? message?.reasoning
    return {
      content,
      usage: body?.usage ?? null,
      finishReason,
      reasoningChars: typeof reasoningContent === "string" ? reasoningContent.length : 0,
      reasoningTokens: body?.usage?.completion_tokens_details?.reasoning_tokens ?? null,
      cachedPromptTokens: body?.usage?.prompt_tokens_details?.cached_tokens ?? null,
      cacheWriteTokens: body?.usage?.prompt_tokens_details?.cache_write_tokens ?? null,
      cacheDiscount: body?.cache_discount ?? null,
      latencyMs: Date.now() - t0,
      model: provider.model
    }
  } catch (error) {
    if (error.isOperational) throw error
    if (error.name === "AbortError") {
      throw new AppError("The scanning service took too long, please try again", 504)
    }
    throw new AppError(upstreamMessage(), 503)
  } finally {
    clearTimeout(timeout)
  }
}

// Retry upstream/parse failures, not parsed answers such as unclear or not_label.
async function scanChat(messages, { sessionId = null } = {}) {
  const chain = resolveChain()
  const deadline = Date.now() + SCAN_TOTAL_TIMEOUT_MS
  let lastError = null
  let attempted = 0
  for (let i = 0; i < chain.length; i++) {
    const providerName = chain[i]
    const provider = providerConfig(providerName)
    if (!provider.apiKey()) {
      logger.warn("label scan attempt skipped", { provider: providerName, reason: "missing_key" })
      continue
    }
    attempted += 1
    if (chain.slice(0, i).includes(providerName)) {
      await sleep(RETRY_SAME_PROVIDER_DELAY_MS)
    }
    const remaining = deadline - Date.now()
    if (remaining <= 0) break
    try {
      const result = await tryProvider(provider, messages, Math.min(SCAN_TIMEOUT_MS, remaining), sessionId)
      const jsonText = result.content.replace(/^```(?:json)?\s*|\s*```$/g, "").trim()
      let parsed
      try {
        parsed = JSON.parse(jsonText)
      } catch {
        throw new AppError(upstreamMessage(), 503)
      }
      return { ...result, parsed, providerName }
    } catch (error) {
      if (!error.isOperational || error.noRetry) throw error
      lastError = error
      logger.warn("label scan attempt failed", {
        provider: providerName,
        attempt: i + 1,
        status: error.status ?? null,
        upstreamStatus: error.upstreamStatus ?? null,
        authFailure: error.authFailure === true,
        message: error.message
      })
    }
  }

  if (attempted === 0) {
    logger.error("label scan has no usable provider", {
      chain,
      configured: {
        tokenharbor: Boolean(process.env.TOKENHARBOR_API_KEY),
        openrouter: Boolean(process.env.OPENROUTER_API_KEY)
      }
    })
    throw new AppError(
      "The nutrition scanning service is not configured, please contact support",
      503,
      { code: "SCAN_NOT_CONFIGURED" }
    )
  }

  throw lastError ?? new AppError(upstreamMessage(), 503)
}

function extractImageStatus(result) {
  if (result.imageStatus === "not_nutrition_label") {
    throw new AppError("This image does not appear to be a nutrition facts label", 422)
  }
  if (result.imageStatus === "unclear") {
    throw new AppError("The nutrition label is too unclear to read, please retake the photo", 422)
  }
  if (result.imageStatus !== "valid") {
    throw new AppError("The nutrition label could not be read. Please try a clearer photo", 422)
  }
}

const PROMPT =
  "You analyze a photo of a nutrition facts label and respond only with JSON. " +
  "Determine if the image shows a nutrition facts label. " +
  "If it is not a nutrition facts label, respond with {\"imageStatus\":\"not_nutrition_label\"}. " +
  "If it is a label but the values are too blurry, rotated, or unclear to read confidently, respond with {\"imageStatus\":\"unclear\"}. " +
  "Otherwise respond with {\"imageStatus\":\"valid\",\"macros\":{\"calories\":<number>,\"protein\":<number in grams>,\"carbs\":<number in grams>,\"fat\":<number in grams>,\"servingSize\":<number in grams, or null>},\"additionalNutrients\":{\"saturatedFat\":<grams>,\"transFat\":<grams>,\"cholesterol\":<mg>,\"sodium\":<mg>,\"fiber\":<grams>,\"totalSugars\":<grams>,\"addedSugars\":<grams>,\"vitaminD\":<mcg>,\"calcium\":<mg>,\"iron\":<mg>,\"potassium\":<mg>}} " +
  "Read exactly one nutrition column and use the mass those values describe as servingSize in grams: " +
  "if the label states values per 100 g, set servingSize to 100; otherwise set it to the gram weight of that same serving. " +
  "When a serving states a household measure, volume, or count but no gram weight, set servingSize to null. " +
  "Never guess a gram weight and never report a different column's mass. " +
  "Include only nutrients actually present on the label. Respond with valid JSON only, no markdown."

export async function parseNutritionImage(imageBuffer, mimeType = "image/jpeg", { sessionId = null } = {}) {
  // Keep color for the vision model: only rotate per EXIF and downscale.
  const resized = await sharp(imageBuffer, { limitInputPixels: SCAN_MAX_INPUT_PIXELS })
    .rotate()
    .resize({
      width: SCAN_IMAGE_MAX_SIDE,
      height: SCAN_IMAGE_MAX_SIDE,
      fit: "inside",
      withoutEnlargement: true
    })
    .jpeg({ quality: 85 })
    .toBuffer()
  const dataUrl = `data:image/jpeg;base64,${resized.toString("base64")}`

  const { parsed, content, usage, finishReason, reasoningChars, reasoningTokens,
    cachedPromptTokens, cacheWriteTokens, cacheDiscount, providerName, model } = await scanChat([
    { role: "system", content: PROMPT },
    {
      role: "user",
      content: [
        { type: "text", text: "Extract the nutrition information from this label." },
        { type: "image_url", image_url: { url: dataUrl } }
      ]
    }
  ], { sessionId: normalizeSessionId(sessionId) })

  logger.info("label scan usage", {
    provider: providerName,
    model,
    prompt: usage?.prompt_tokens ?? null,
    completion: usage?.completion_tokens ?? null,
    total: usage?.total_tokens ?? null,
    reasoningChars,
    reasoningTokens,
    cachedPromptTokens,
    cacheWriteTokens,
    cacheDiscount,
    finishReason,
    imageBytes: imageBuffer.length,
    resizedBytes: resized.length,
    contentChars: content.length
  })

  extractImageStatus(parsed)

  return parsed
}
