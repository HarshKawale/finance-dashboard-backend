const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey123';

const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: missing or invalid token' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized: token is invalid or expired' });
  }
};

const authorize = (minRole) => {
  const roleHierarchy = {
    viewer: 1,
    analyst: 2,
    admin: 3
  };

  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(403).json({ error: 'Forbidden: no role found' });
    }

    const userRoleValue = roleHierarchy[req.user.role];
    const minRoleValue = roleHierarchy[minRole];

    if (!userRoleValue || userRoleValue < minRoleValue) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    }

    next();
  };
};

module.exports = { authenticate, authorize, JWT_SECRET };
