const { validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const messages = errors.array().map(err => `${err.path ? err.path + ': ' : ''}${err.msg}`).join(', ');
    return next(new AppError(messages, 400, 'VALIDATION_ERROR'));
  }
  next();
};

module.exports = validate;
