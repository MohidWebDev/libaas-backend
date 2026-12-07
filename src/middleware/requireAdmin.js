function createRequireAdmin(getUserById) {
  return function requireAdmin(req, res, next) {
    const user = getUserById(req.user?.sub);
    if (req.user?.role !== 'admin' || user?.role !== 'admin') {
      return res.status(403).json({ status: 'error', message: 'Administrator access required' });
    }

    return next();
  };
}

module.exports = createRequireAdmin;
