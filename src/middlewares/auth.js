function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ message: 'Login diperlukan.' });
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session.user) {
      return res.status(401).json({ message: 'Login diperlukan.' });
    }
    if (!roles.includes(req.session.user.role)) {
      return res.status(403).json({ message: 'Akses ditolak.' });
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
