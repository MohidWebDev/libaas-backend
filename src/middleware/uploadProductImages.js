const multer = require('multer');

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 4 * 1024 * 1024,
    files: 1,
  },
  fileFilter(req, file, callback) {
    if (!allowedTypes.has(file.mimetype)) {
      const error = new Error('Only JPEG, PNG, or WebP images are supported');
      error.status = 400;
      return callback(error);
    }

    return callback(null, true);
  },
}).array('images', 1);

function uploadProductImages(req, res, next) {
  upload(req, res, (error) => {
    if (!error) return next();

    if (error instanceof multer.MulterError) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? 'Each product image must be 4 MB or smaller'
        : 'Upload one product image at a time';
      return res.status(status).json({ status: 'error', message });
    }

    return res.status(error.status || 400).json({ status: 'error', message: error.message });
  });
}

module.exports = uploadProductImages;
