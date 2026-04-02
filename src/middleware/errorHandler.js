const errorHandler = (err, req, res, next) => {
  // Zod validation errors — Zod uses "issues" not "errors"
  if (err && err.name === 'ZodError') {
    const issues = err.issues || err.errors || [];
    const formattedErrors = issues.map((e) => ({
      field: Array.isArray(e.path) ? e.path.join('.') : 'unknown',
      message: e.message,
    }));
    return res.status(400).json({ error: 'Validation failed', details: formattedErrors });
  }

  // SQLite constraint error (e.g., UNIQUE constraint failure)
  if (err && err.code && typeof err.code === 'string' && err.code.startsWith('SQLITE_CONSTRAINT')) {
    return res.status(409).json({ error: 'Conflict: data constraint violation', details: err.message });
  }

  console.error('Unhandled Error:', err);
  return res.status(500).json({ error: 'Internal Server Error' });
};

module.exports = errorHandler;
