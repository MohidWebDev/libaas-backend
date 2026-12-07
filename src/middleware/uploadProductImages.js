const multer = require('multer');

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 5,
  },
  fileFilter(req, file, callback) {
    if (!allowedTypes.has(file.mimetype)) {
      const error = new Error('Only JPEG, PNG, or WebP images are supported');
      error.status = 400;
      return callback(error);
    }

    return callback(null, true);
  },
}).array('images', 5);

function uploadProductImages(req, res, next) {
  upload(req, res, (error) => {
    if (!error) return next();

    if (error instanceof multer.MulterError) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? 'Each product image must be 5 MB or smaller'
        : 'Upload up to five product images at a time';
      return res.status(status).json({ status: 'error', message });
    }

    return res.status(error.status || 400).json({ status: 'error', message: error.message });
  });
}

module.exports = uploadProductImages;
