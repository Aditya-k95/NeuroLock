import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import { connectDB } from './config/db.js';
import apiRoutes from './routes/api.js';
import authRoutes from './routes/auth.js';
import { getJwtSecret } from './middleware/authMiddleware.js';
import { findUserById, findUserByEmail } from './services/userService.js';
import { toSafeUser } from './models/User.js';

// Load environment variables from .env if present
dotenv.config();

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 5000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Explicitly configured allowed origins for CORS
const allowedOrigins = [
  FRONTEND_URL,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000'
];

// Strict CORS validator refusing unrecognized origins
const corsOriginValidator = (origin, callback) => {
  // Allow non-browser agents (CLI, cURL, internal tests) with no origin header
  if (!origin) {
    return callback(null, true);
  }
  if (allowedOrigins.includes(origin)) {
    return callback(null, true);
  }
  return callback(new Error(`CORS policy: Access denied for origin '${origin}'`));
};

// Configure Socket.io with strict CORS and authentication
const io = new Server(server, {
  cors: {
    origin: corsOriginValidator,
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// Authenticated Socket.IO Connection Middleware
// Rejects unauthenticated, expired, or invalid sessions
io.use(async (socket, next) => {
  try {
    const token =
      socket.handshake.auth?.token ||
      (socket.handshake.headers?.authorization && socket.handshake.headers.authorization.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.slice(7).trim()
        : null);

    if (!token) {
      return next(new Error('Authentication error: Valid bearer token required for real-time WebSocket connection'));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, getJwtSecret());
    } catch (jwtErr) {
      return next(new Error(`Authentication error: ${jwtErr.message}`));
    }

    const user = (await findUserById(decoded.id)) || (await findUserByEmail(decoded.email));

    if (!user) {
      return next(new Error('Authentication error: User account not found'));
    }

    if (user.isActive === false) {
      return next(new Error('Authentication error: Account is deactivated'));
    }

    // Attach verified safe user to socket instance
    socket.user = toSafeUser(user);
    next();
  } catch (err) {
    next(new Error(`Authentication error: ${err.message}`));
  }
});

// Store io reference on app instance for access in route handlers via req.app.get('io')
app.set('io', io);

// Express Middleware
app.use(
  cors({
    origin: corsOriginValidator,
    credentials: true
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Socket.io Real-time connection lifecycle
io.on('connection', (socket) => {
  const orgId = socket.user?.organizationId;
  const orgRoom = orgId ? `org_${orgId}` : null;
  if (orgRoom) {
    socket.join(orgRoom);
  }
  console.log(`[Socket.io] Authenticated client connected (ID: ${socket.id}, User: ${socket.user?.email}, Role: ${socket.user?.role}, Room: ${orgRoom || 'none'})`);

  socket.on('disconnect', (reason) => {
    console.log(`[Socket.io] Client disconnected (ID: ${socket.id}, Reason: ${reason})`);
  });
});

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api', apiRoutes);

// 404 Not Found Middleware
app.use((req, res, next) => {
  res.status(404).json({
    status: 'error',
    message: `Endpoint ${req.method} ${req.originalUrl} not found`
  });
});

// Global Error-Handling Middleware
app.use((err, req, res, next) => {
  // Handle CORS validation errors
  if (err.message && err.message.startsWith('CORS policy:')) {
    return res.status(403).json({
      status: 'error',
      code: 'CORS_ERROR',
      message: err.message
    });
  }

  console.error('[Server Exception]', err.stack || err.message);
  const statusCode = err.status || err.statusCode || 500;
  res.status(statusCode).json({
    status: 'error',
    message: err.message || 'Internal Server Error'
  });
});

// Start HTTP Server
server.listen(PORT, () => {
  console.log(`=========================================`);
  console.log(`🛡️  NeuroLock Backend Server Active`);
  console.log(`📡 Port: ${PORT}`);
  console.log(`🩺 Health Check: http://localhost:${PORT}/api/health`);
  console.log(`⚡ Socket.io: Enabled (Authenticated)`);
  console.log(`=========================================`);
});

// Connect Database asynchronously in background without blocking server availability
connectDB().catch((err) => {
  console.warn('[Server] Initial MongoDB connection notice:', err.message);
});

export { app, server, io };
