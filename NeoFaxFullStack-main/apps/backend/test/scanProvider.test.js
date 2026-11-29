import assert from "node:assert/strict";
import test, { after } from "node:test";
import sharp from "sharp";

const originalFetch = globalThis.fetch;
let importCounter = 0;
let fetchCalls = [];
let fetchQueue = [];

function chatBody(content, finishReason = "stop") {
  return {
    choices: [{ message: { content }, finish_reason: finishReason }],
    usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 }
  };
}

function okResponse(content) {
  return { ok: true, status: 200, text: async () => JSON.stringify(chatBody(content)) };
}

function errorResponse(status, text = "upstream exploded") {
  return { ok: false, status, text: async () => text };
}

const validContent = JSON.stringify({
  imageStatus: "valid",
  macros: { calories: 100, protein: 10, carbs: 10, fat: 2, servingSize: null }
});
const unclearContent = JSON.stringify({ imageStatus: "unclear" });

async function loadProvider(env) {
  const saved = {};
  for (const key of ["SCAN_CHAIN", "SCAN_PROVIDER", "SCAN_MODEL", "SCAN_OPENROUTER_MODEL", "SCAN_TOKENHARBOR_MODEL", "SCAN_OPENROUTER_CACHE_MODE", "SCAN_OPENROUTER_CACHE_TTL", "TOKENHARBOR_API_KEY", "OPENROUTER_API_KEY"]) {
    saved[key] = process.env[key];
    if (env[key] === undefined) delete process.env[key];
    else process.env[key] = env[key];
  }
  if (process.env.TOKENHARBOR_API_KEY === undefined) process.env.TOKENHARBOR_API_KEY = "test-harbor-key";
  if (process.env.OPENROUTER_API_KEY === undefined) process.env.OPENROUTER_API_KEY = "test-or-key";
  fetchCalls = [];
  globalThis.fetch = async (url, opts) => {
    fetchCalls.push({ url, body: JSON.parse(opts.body), headers: opts.headers });
    const next = fetchQueue.shift();
    if (!next) throw new Error("fetch queue empty: stub missing a response");
    return next;
  };
  const module = await import(`../src/services/scanProvider.js?case=${importCounter++}`);
  return {
    module,
    restore() {
      for (const key of ["SCAN_CHAIN", "SCAN_PROVIDER", "SCAN_MODEL", "SCAN_OPENROUTER_MODEL", "SCAN_TOKENHARBOR_MODEL", "SCAN_OPENROUTER_CACHE_MODE", "SCAN_OPENROUTER_CACHE_TTL", "TOKENHARBOR_API_KEY", "OPENROUTER_API_KEY"]) {
        if (saved[key] === undefined) delete process.env[key];
        else process.env[key] = saved[key];
      }
    }
  };
}

async function testImage() {
  return sharp({
    create: { width: 16, height: 16, channels: 3, background: { r: 255, g: 255, b: 255 } }
  })
    .png()
    .toBuffer();
}

after(() => {
  globalThis.fetch = originalFetch;
});

test("succeeds on the main provider without retrying", async () => {
  const { module, restore } = await loadProvider({ SCAN_CHAIN: "tokenharbor,openrouter" });
  try {
    fetchQueue = [okResponse(validContent)];
    const result = await module.parseNutritionImage(await testImage());
    assert.equal(result.macros.calories, 100);
    assert.equal(fetchCalls.length, 1);
    assert.match(fetchCalls[0].url, /tokenharbor\.ai/);
    assert.equal(fetchCalls[0].body.model, "deepseek-v4.1-flash:free");
  } finally {
    restore();
  }
});

test("prompt ties servingSize to the gram mass of the extracted nutrition column", async () => {
  const { module, restore } = await loadProvider({ SCAN_CHAIN: "tokenharbor,openrouter" });
  try {
    fetchQueue = [okResponse(validContent)];
    await module.parseNutritionImage(await testImage());
    const system = fetchCalls[0].body.messages.find((message) => message.role === "system").content;
    assert.match(system, /per 100 g, set servingSize to 100/);
    assert.match(system, /gram weight of that same serving/);
    assert.match(system, /household measure, volume, or count but no gram weight, set servingSize to null/);
    assert.match(system, /Never guess a gram weight/);
  } finally {
    restore();
  }
});

test("falls over to gemma when deepseek returns 503", async () => {
  const { module, restore } = await loadProvider({ SCAN_CHAIN: "tokenharbor,openrouter" });
  try {
    fetchQueue = [errorResponse(503), okResponse(validContent)];
    const result = await module.parseNutritionImage(await testImage());
    assert.equal(result.macros.calories, 100);
    assert.equal(fetchCalls.length, 2);
    assert.match(fetchCalls[1].url, /openrouter\.ai/);
    assert.equal(fetchCalls[1].body.model, "google/gemma-4-31b-it");
    assert.deepEqual(fetchCalls[1].body.reasoning, { effort: "none" });
  } finally {
    restore();
  }
});

test("sends the authenticated scan session id to OpenRouter only", async () => {
  const { module, restore } = await loadProvider({ SCAN_PROVIDER: "openrouter" });
  try {
    fetchQueue = [okResponse(validContent), okResponse(validContent)];
    await module.parseNutritionImage(await testImage(), "image/jpeg", { sessionId: "neofax-scan-session" });
    await module.parseNutritionImage(await testImage(), "image/jpeg", { sessionId: "neofax-scan-session" });
    assert.equal(fetchCalls.length, 2);
    assert.equal(fetchCalls[0].body.session_id, "neofax-scan-session");
    assert.equal(fetchCalls[1].body.session_id, "neofax-scan-session");
    assert.equal(fetchCalls[0].headers["x-session-id"], undefined);
  } finally {
    restore();
  }
});

test("uses the current token-limit field without forcing provider order", async () => {
  const { module, restore } = await loadProvider({ SCAN_PROVIDER: "openrouter" });
  try {
    fetchQueue = [okResponse(validContent)];
    await module.parseNutritionImage(await testImage(), "image/jpeg", { sessionId: "neofax-scan-session" });
    assert.equal(fetchCalls[0].body.max_completion_tokens, 400);
    assert.equal(fetchCalls[0].body.max_tokens, undefined);
    assert.equal(fetchCalls[0].body.provider, undefined);
    assert.equal(fetchCalls[0].body.cache_control, undefined);
  } finally {
    restore();
  }
});

test("does not leak a scan session id to TokenHarbor", async () => {
  const { module, restore } = await loadProvider({ SCAN_PROVIDER: "tokenharbor" });
  try {
    fetchQueue = [okResponse(validContent)];
    await module.parseNutritionImage(await testImage(), "image/jpeg", { sessionId: "neofax-scan-session" });
    assert.equal(fetchCalls[0].body.session_id, undefined);
    assert.equal(fetchCalls[0].body.max_tokens, 400);
  } finally {
    restore();
  }
});

test("adds explicit Anthropic caching only for an Anthropic model", async () => {
  const anthropic = await loadProvider({
    SCAN_PROVIDER: "openrouter",
    SCAN_OPENROUTER_MODEL: "anthropic/claude-sonnet-5.5",
    SCAN_OPENROUTER_CACHE_MODE: "anthropic",
    SCAN_OPENROUTER_CACHE_TTL: "1h"
  });
  try {
    fetchQueue = [okResponse(validContent)];
    await anthropic.module.parseNutritionImage(await testImage());
    assert.deepEqual(fetchCalls[0].body.cache_control, { type: "ephemeral", ttl: "1h" });
  } finally {
    anthropic.restore();
  }

  const gemma = await loadProvider({
    SCAN_PROVIDER: "openrouter",
    SCAN_OPENROUTER_CACHE_MODE: "anthropic"
  });
  try {
    fetchQueue = [okResponse(validContent)];
    await gemma.module.parseNutritionImage(await testImage());
    assert.equal(fetchCalls[0].body.cache_control, undefined);
  } finally {
    gemma.restore();
  }
});

test("adds explicit Alibaba caching only on a supported model", async () => {
  const supported = await loadProvider({
    SCAN_PROVIDER: "openrouter",
    SCAN_OPENROUTER_MODEL: "qwen/qwen3-coder-flash",
    SCAN_OPENROUTER_CACHE_MODE: "alibaba"
  });
  try {
    fetchQueue = [okResponse(validContent)];
    await supported.module.parseNutritionImage(await testImage());
    const system = fetchCalls[0].body.messages.find((message) => message.role === "system");
    assert.deepEqual(system.content[0].cache_control, { type: "ephemeral" });
    assert.match(system.content[0].text, /per 100 g, set servingSize to 100/);
  } finally {
    supported.restore();
  }

  const unsupported = await loadProvider({
    SCAN_PROVIDER: "openrouter",
    SCAN_OPENROUTER_CACHE_MODE: "alibaba"
  });
  try {
    fetchQueue = [okResponse(validContent)];
    await unsupported.module.parseNutritionImage(await testImage());
    const system = fetchCalls[0].body.messages.find((message) => message.role === "system");
    assert.equal(typeof system.content, "string");
  } finally {
    unsupported.restore();
  }
});

test("reports cache usage fields when the provider returns them", async () => {
  const { module, restore } = await loadProvider({ SCAN_PROVIDER: "openrouter" });
  const originalLog = console.log;
  const logs = [];
  console.log = (...args) => logs.push(args.join(" "));
  try {
    const cached = chatBody(validContent);
    cached.usage.prompt_tokens_details = { cached_tokens: 123, cache_write_tokens: 7 };
    cached.cache_discount = 0.42;
    fetchQueue = [{ ok: true, status: 200, text: async () => JSON.stringify(cached) }];
    await module.parseNutritionImage(await testImage());
    assert.match(logs.join("\n"), /"cachedPromptTokens":123/);
    assert.match(logs.join("\n"), /"cacheWriteTokens":7/);
    assert.match(logs.join("\n"), /"cacheDiscount":0.42/);
  } finally {
    console.log = originalLog;
    restore();
  }
});

test("falls over on a 429 busy signal too", async () => {
  const { module, restore } = await loadProvider({ SCAN_CHAIN: "tokenharbor,openrouter" });
  try {
    fetchQueue = [errorResponse(429), okResponse(validContent)];
    const result = await module.parseNutritionImage(await testImage());
    assert.equal(result.macros.protein, 10);
    assert.equal(fetchCalls.length, 2);
  } finally {
    restore();
  }
});

test("retries deepseek after gemma fails, then throws the last error", async () => {
  const { module, restore } = await loadProvider({});
  try {
    fetchQueue = [errorResponse(503), errorResponse(503), errorResponse(503)];
    await assert.rejects(module.parseNutritionImage(await testImage()), /temporarily unavailable/);
    assert.equal(fetchCalls.length, 3);
    assert.match(fetchCalls[0].url, /tokenharbor\.ai/);
    assert.match(fetchCalls[1].url, /openrouter\.ai/);
    assert.match(fetchCalls[2].url, /tokenharbor\.ai/);
  } finally {
    restore();
  }
});

test("never retries a parsed unclear answer", async () => {
  const { module, restore } = await loadProvider({ SCAN_CHAIN: "tokenharbor,openrouter" });
  try {
    fetchQueue = [okResponse(unclearContent)];
    await assert.rejects(module.parseNutritionImage(await testImage()), /too unclear/);
    assert.equal(fetchCalls.length, 1);
  } finally {
    restore();
  }
});

test("fails over on unparseable json", async () => {
  const { module, restore } = await loadProvider({ SCAN_CHAIN: "tokenharbor,openrouter" });
  try {
    fetchQueue = [okResponse("definitely not json{{{", "stop"), okResponse(validContent)];
    const result = await module.parseNutritionImage(await testImage());
    assert.equal(result.macros.calories, 100);
    assert.equal(fetchCalls.length, 2);
  } finally {
    restore();
  }
});

test("SCAN_PROVIDER pins a single provider with no fallback", async () => {
  const { module, restore } = await loadProvider({ SCAN_PROVIDER: "openrouter" });
  try {
    fetchQueue = [errorResponse(503)];
    await assert.rejects(module.parseNutritionImage(await testImage()), /temporarily unavailable/);
    assert.equal(fetchCalls.length, 1);
    assert.match(fetchCalls[0].url, /openrouter\.ai/);
  } finally {
    restore();
  }
});

test("an invalid SCAN_CHAIN falls back to the default chain, not the paid provider", async () => {
  const { module, restore } = await loadProvider({ SCAN_CHAIN: "nope,nada" });
  try {
    fetchQueue = [okResponse(validContent)];
    const result = await module.parseNutritionImage(await testImage());
    assert.equal(result.macros.calories, 100);
    assert.equal(fetchCalls.length, 1);
    assert.match(fetchCalls[0].url, /tokenharbor\.ai/);
  } finally {
    restore();
  }
});

test("skips a provider with no api key instead of sending Bearer undefined", async () => {
  const { module, restore } = await loadProvider({ SCAN_CHAIN: "tokenharbor,openrouter" });
  delete process.env.OPENROUTER_API_KEY;
  try {
    fetchQueue = [errorResponse(503)];
    await assert.rejects(module.parseNutritionImage(await testImage()), /temporarily unavailable/);
    assert.equal(fetchCalls.length, 1);
    assert.match(fetchCalls[0].url, /tokenharbor\.ai/);
  } finally {
    restore();
  }
});

test("fails over to the next provider on a 401 bad-key error", async () => {
  // A rejected key is a problem with one provider, not with the scan. Aborting
  // the chain here took the scanner down entirely whenever the primary key
  // expired, even with a healthy fallback configured.
  const { module, restore } = await loadProvider({ SCAN_CHAIN: "tokenharbor,openrouter" });
  try {
    fetchQueue = [errorResponse(401), okResponse(validContent)];
    const result = await module.parseNutritionImage(await testImage());
    assert.equal(result.macros.calories, 100);
    assert.equal(fetchCalls.length, 2);
    assert.match(fetchCalls[1].url, /openrouter\.ai/);
  } finally {
    restore();
  }
});

test("surfaces the auth message when every provider rejects the key", async () => {
  const { module, restore } = await loadProvider({ SCAN_CHAIN: "tokenharbor,openrouter" });
  try {
    fetchQueue = [errorResponse(401), errorResponse(401)];
    await assert.rejects(module.parseNutritionImage(await testImage()), /denied access/);
    assert.equal(fetchCalls.length, 2);
  } finally {
    restore();
  }
});

test("preserves the real upstream status on the thrown error", async () => {
  const { module, restore } = await loadProvider({ SCAN_CHAIN: "tokenharbor" });
  try {
    fetchQueue = [errorResponse(429)];
    const error = await module.parseNutritionImage(await testImage()).then(
      () => { throw new Error("should have rejected"); },
      (e) => e
    );
    assert.equal(error.status, 503);
    assert.equal(error.upstreamStatus, 429);
    assert.equal(fetchCalls.length, 1);
  } finally {
    restore();
  }
});

// --- Missing-provider configuration ---------------------------------------

// The harness fills both keys by default; these cases need them absent, so the
// keys are deleted after load and before the scan runs.
async function loadProviderWithKeys(env, keys) {
  const { module, restore } = await loadProvider(env);
  for (const [key, value] of Object.entries(keys)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return { module, restore };
}

test("no configured provider reports a configuration error, not an upstream one", async () => {
  const { module, restore } = await loadProviderWithKeys(
    { SCAN_CHAIN: "tokenharbor,openrouter" },
    { TOKENHARBOR_API_KEY: undefined, OPENROUTER_API_KEY: undefined }
  );
  try {
    fetchQueue = [];
    await assert.rejects(
      module.parseNutritionImage(await testImage()),
      (error) => error.code === "SCAN_NOT_CONFIGURED" && error.status === 503
    );
    // Nothing was attempted, so nothing was sent upstream.
    assert.equal(fetchCalls.length, 0);
  } finally {
    restore();
  }
});

test("a missing fallback key does not stop the primary provider", async () => {
  const { module, restore } = await loadProviderWithKeys(
    { SCAN_CHAIN: "tokenharbor,openrouter" },
    { TOKENHARBOR_API_KEY: "test-harbor-key", OPENROUTER_API_KEY: undefined }
  );
  try {
    fetchQueue = [okResponse(validContent)];
    const result = await module.parseNutritionImage(await testImage());
    assert.equal(result.macros.calories, 100);
    assert.equal(fetchCalls.length, 1);
    assert.match(fetchCalls[0].url, /tokenharbor\.ai/);
  } finally {
    restore();
  }
});

test("a scan budget stays inside the proxy-safe window", async () => {
  // Guards the regression where 120s per attempt / 150s total outlived the
  // reverse proxy's read timeout, so the proxy errored first.
  const source = await import("node:fs").then((fs) =>
    fs.readFileSync(new URL("../src/services/scanProvider.js", import.meta.url), "utf8")
  );
  const perAttempt = Number(source.match(/const SCAN_TIMEOUT_MS = (\d+)/)[1]);
  const total = Number(source.match(/const SCAN_TOTAL_TIMEOUT_MS = (\d+)/)[1]);
  assert.ok(perAttempt <= 60000, `per-attempt cap ${perAttempt}ms is too long`);
  assert.ok(total <= 90000, `total budget ${total}ms is too long`);
  assert.ok(total >= perAttempt, "total budget must allow at least one attempt");
});
