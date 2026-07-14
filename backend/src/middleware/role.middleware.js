const AppError = require('../utils/AppError');

const isAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return next(new AppError('Access denied: Admin role required', 403, 'FORBIDDEN'));
  }
  next();
};

const isStudent = (req, res, next) => {
  if (!req.user || req.user.role !== 'student') {
    return next(new AppError('Access denied: Student role required', 403, 'FORBIDDEN'));
  }
  next();
};

module.exports = {
  isAdmin,
  isStudent,
};
