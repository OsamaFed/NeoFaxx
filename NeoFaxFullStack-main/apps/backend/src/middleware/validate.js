export const validateBody = (schema) => {
  return (req, res, next) => {
    try {
      req.body = schema.parse(req.body)
      next()
    } catch (error) {
      res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors: error.issues
      })
    }
  }
}

// Body validation excludes params; bound them before database queries, upstream URLs and caching.
export const validateParams = (schema) => {
  return (req, res, next) => {
    try {
      req.params = schema.parse(req.params)
      next()
    } catch (error) {
      res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors: error.issues
      })
    }
  }
}

// Express 5 exposes req.query as a getter, so assigning a parsed copy back to
// it would throw. The validated object lives on its own property instead.
export const validateQuery = (schema) => {
  return (req, res, next) => {
    try {
      req.validatedQuery = schema.parse(req.query)
      next()
    } catch (error) {
      res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors: error.issues
      })
    }
  }
}
