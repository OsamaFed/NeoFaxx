export class AppError extends Error {
  // `options` carries the machine-readable code and the computed numbers so a
  // client can open the right dialog instead of rendering an English string.
  constructor(message, status = 500, options = {}) {
    super(message)
    this.status = status
    this.isOperational = true
    this.code = options.code
    this.details = options.details
  }
}
