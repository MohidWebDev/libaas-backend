function errorHandler(err, req, res, next) {
  console.error(err);

  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.code === 11000
    ? 409
    : err.name === 'ValidationError' || err.name === 'CastError'
      ? 400
      : err.statusCode || err.status || 500;
  res.status(statusCode).json({
    status: 'error',
    message: err.code === 11000
      ? 'A record with the supplied unique value already exists'
      : err.message || 'Internal Server Error',
  });
}

module.exports = errorHandler;
