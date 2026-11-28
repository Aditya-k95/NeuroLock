import mongoose from 'mongoose';

/**
 * MongoDB / Mongoose Database Connection Manager
 * Gracefully attempts connection without terminating the process on failure,
 * enabling seamless offline/standalone local development.
 */
export const connectDB = async () => {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/neurolock';

  // Attach connection lifecycle event handlers once
  if (!mongoose.connection._hasNeuroLockListeners) {
    mongoose.connection._hasNeuroLockListeners = true;

    mongoose.connection.on('connected', () => {
      console.log(`[MongoDB] Database connection active: ${mongoose.connection.host}`);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('[MongoDB] Database disconnected. In-Memory fallback active (ephemeral mode).');
    });

    mongoose.connection.on('reconnected', () => {
      console.log('[MongoDB] Database reconnected. Persistent storage active.');
    });

    mongoose.connection.on('error', (err) => {
      console.warn(`[MongoDB] Connection error notice: ${err.message}`);
    });
  }

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 3000 // Fast timeout so server startup is not blocked if DB is offline
    });
    console.log(`[MongoDB] Connected successfully: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.warn(`[MongoDB] Notice: Database connection unavailable (${error.message}).`);
    console.warn('[MongoDB] Running in standalone in-memory fallback mode (data resets on restart).');
    return null;
  }
};

export default connectDB;
