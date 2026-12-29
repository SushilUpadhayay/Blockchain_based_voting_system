// Error Handler Middleware

const errorHandler = (err, req, res, next) => {
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  
  // 4xx is a refused request: the message is enough. 5xx is a fault: keep the stack.
  if (statusCode >= 500) console.error(err.stack);
  else console.warn(err.message);
  
  res.status(statusCode).json({
    message: err.message,
    requestId: req.requestId, // find this ID in backend/logs
    // only show stack trace when not in production
    stack: process.env.NODE_ENV === 'production' ? null : err.stack,
  });
};

module.exports = { errorHandler };
