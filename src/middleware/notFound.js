function notFound(req, res) {
  res.status(404).json({
    status: 'error',
    code: 'NOT_FOUND',
    message: req.originalUrl.startsWith('/api/')
      ? `API route ${req.originalUrl} not found`
      : 'Route not found',
  });
}

module.exports = notFound;
