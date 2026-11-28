import { io } from 'socket.io-client';

const WS_URL = import.meta.env.VITE_WS_SERVER_URL || 'http://localhost:5000';

let socket = null;

/**
 * Initializes and returns the authenticated Socket.io client instance.
 * Attaches the authenticated bearer JWT to the socket handshake auth payload.
 *
 * @param {string} [token] - Optional explicit bearer JWT
 * @returns {Object|null}
 */
export const initSocket = (token = null) => {
  const authToken = token || localStorage.getItem('neurolock_auth_token');

  // If unauthenticated, close any active connection and return null
  if (!authToken) {
    if (socket) {
      socket.disconnect();
      socket = null;
    }
    return null;
  }

  // If socket already exists with the same token, return existing instance
  if (socket) {
    if (socket.auth?.token !== authToken) {
      socket.disconnect();
      socket = null;
    } else if (socket.connected) {
      return socket;
    }
  }

  socket = io(WS_URL, {
    auth: {
      token: authToken
    },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 10000
  });

  socket.on('connect', () => {
    console.log(`[Socket.io] Connected to NeuroLock real-time stream (${socket.id})`);
  });

  socket.on('disconnect', (reason) => {
    console.log(`[Socket.io] Stream disconnected: ${reason}`);
  });

  socket.on('connect_error', (error) => {
    console.warn(`[Socket.io] Stream connection notice: ${error.message}`);
  });

  return socket;
};

/**
 * Returns current socket or initializes an authenticated connection.
 * @param {string} [token]
 * @returns {Object|null}
 */
export const getSocket = (token = null) => {
  return initSocket(token);
};

/**
 * Disconnects and destroys the active socket session on logout.
 */
export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

export default {
  initSocket,
  getSocket,
  disconnectSocket
};
