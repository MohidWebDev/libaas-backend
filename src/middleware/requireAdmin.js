const mongoose = require('mongoose');

function createRequireAdmin(User) {
  return async function requireAdmin(req, res, next) {
    try {
      if (!mongoose.isValidObjectId(req.user?.sub)) {
        return res.status(403).json({ status: 'error', message: 'Administrator access required' });
      }
      const user = await User.findById(req.user?.sub).select('role');
      if (req.user?.role !== 'admin' || user?.role !== 'admin') {
        return res.status(403).json({ status: 'error', message: 'Administrator access required' });
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = createRequireAdmin;
