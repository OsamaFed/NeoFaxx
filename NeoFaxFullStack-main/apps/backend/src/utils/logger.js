function line(level, msg, data) {
  const timestamp = new Date().toISOString()
  if (data === undefined) return `[${level}] ${timestamp} - ${msg}`
  const detail = typeof data === "string" ? data : JSON.stringify(data)
  return `[${level}] ${timestamp} - ${msg} - ${detail}`
}

export const logger = {
  info: (msg, data) => console.log(line("INFO", msg, data)),
  error: (msg, data) => console.error(line("ERROR", msg, data)),
  warn: (msg, data) => console.warn(line("WARN", msg, data))
}
