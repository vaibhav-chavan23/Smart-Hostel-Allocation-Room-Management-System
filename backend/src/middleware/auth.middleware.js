const { verifyToken } = require('../utils/jwt');
const AppError = require('../utils/AppError');

const authMiddleware = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Missing or invalid token', 401, 'UNAUTHORIZED');
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    req.user = decoded;
    next();
  } catch (error) {
    next(new AppError('Missing or invalid token', 401, 'UNAUTHORIZED'));
  }
};

module.exports = authMiddleware;
