const jwt = require('jsonwebtoken');

const signToken = (payload) => {
  return jwt.sign(
    {
      id: payload.id,
      email: payload.email,
      role: payload.role,
    },
    process.env.JWT_SECRET || 'default_jwt_secret_key_12345',
    { expiresIn: '7d' }
  );
};

const verifyToken = (token) => {
  return jwt.verify(token, process.env.JWT_SECRET || 'default_jwt_secret_key_12345');
};

module.exports = {
  signToken,
  verifyToken,
};
