const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const errorMiddleware = require('./middleware/error.middleware');

const authRoutes = require('./modules/auth/auth.routes');
const groupsRoutes = require('./modules/groups/groups.routes');
const roomsRoutes = require('./modules/rooms/rooms.routes');
const preferencesRoutes = require('./modules/preferences/preferences.routes');
const allocationsRoutes = require('./modules/allocations/allocations.routes');
const vacateRoutes = require('./modules/vacate/vacate.routes');
const adminRoutes = require('./modules/admin/admin.routes');

const app = express();

// Basic security middleware
app.use(helmet());

// CORS configuration
const allowedOrigins = [];
if (process.env.CORS_ORIGIN) {
  allowedOrigins.push(process.env.CORS_ORIGIN);
}
// Always allow local vite development server
allowedOrigins.push('http://localhost:5173');

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) !== -1 || allowedOrigins.includes('*')) {
      return callback(null, true);
    } else {
      return callback(new Error('Not allowed by CORS'), false);
    }
  },
  credentials: true
}));

app.use(express.json());

// Rate limiting for auth login
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 requests
  message: {
    success: false,
    error: {
      code: 'BUSINESS_RULE_ERROR',
      message: 'Too many login attempts. Please try again after 15 minutes.'
    }
  },
  standardHeaders: true,
  legacyHeaders: false
});

app.use('/api/auth/login', loginLimiter);

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/groups', groupsRoutes);
app.use('/api/rooms', roomsRoutes);
app.use('/api/preferences', preferencesRoutes);
app.use('/api/allocations', allocationsRoutes);
app.use('/api/vacate-requests', vacateRoutes);
app.use('/api/admin', adminRoutes);

// Catch-all 404 route
app.use((req, res, next) => {
  const AppError = require('./utils/AppError');
  next(new AppError(`Route ${req.originalUrl} not found`, 404, 'NOT_FOUND'));
});

// Global error handler
app.use(errorMiddleware);

module.exports = app;
