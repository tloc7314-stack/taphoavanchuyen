const multer = require('multer');

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Không tìm thấy đường dẫn API: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Kích thước tệp tải lên vượt quá giới hạn cho phép.'
        : `Lỗi tải tệp lên: ${err.message}`;
    return res.status(400).json({ success: false, message });
  }

  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    message: err.message || 'Đã xảy ra lỗi máy chủ nội bộ.',
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
