import jwt from 'jsonwebtoken';
import { findUserById, findUserByEmail } from '../services/userService.js';
import { toSafeUser } from '../models/User.js';

/**
 * Retrieves the JWT Secret securely.
 * Fails safely if missing in production; falls back to development key only in non-production.
 *
 * @returns {string}
 */
export const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FATAL SECURITY ERROR: JWT_SECRET environment variable is missing in production.');
    }
    return 'neurolock_dev_insecure_jwt_secret_never_use_in_production';
  }
  return secret;
};

/**
 * Issues a signed JWT for an authenticated user.
 *
 * @param {Object} user - User record
 * @param {Object} [options] - Options (e.g. custom expiresIn)
 * @returns {string} Signed JWT
 */
export const signToken = (user, options = {}) => {
  const payload = {
    id: String(user.id || user._id || ''),
    email: String(user.email || '').trim().toLowerCase(),
    role: user.role || 'staff',
    name: user.name || ''
  };

  const secret = getJwtSecret();
  const expiresIn = options.expiresIn || process.env.JWT_EXPIRES_IN || '8h';

  return jwt.sign(payload, secret, { expiresIn });
};

/**
 * Authentication Middleware
 * Validates incoming Bearer token, confirms active account state,
 * and attaches safe req.user without exposing passwordHash.
 */
export const requireAuth = async (req, res, next) => {
  try {
    let token = null;

    // 1. Extract Bearer token from Authorization header
    const authHeader = req.headers.authorization || req.headers.Authorization;
    if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        status: 'error',
        code: 'NO_TOKEN',
        message: 'Authentication required. No valid bearer token provided.'
      });
    }

    // 2. Verify JWT signature & expiration
    let decoded;
    try {
      decoded = jwt.verify(token, getJwtSecret());
    } catch (jwtErr) {
      if (jwtErr.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          status: 'error',
          code: 'TOKEN_EXPIRED',
          message: 'Authentication session expired. Please log in again.'
        });
      }
      return res.status(401).json({
        success: false,
        status: 'error',
        code: 'INVALID_TOKEN',
        message: 'Invalid or forged authentication token.'
      });
    }

    // 3. Confirm account existence and active status
    const user = (await findUserById(decoded.id)) || (await findUserByEmail(decoded.email));

    if (!user) {
      return res.status(401).json({
        success: false,
        status: 'error',
        code: 'USER_NOT_FOUND',
        message: 'User account associated with this token no longer exists.'
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({
        success: false,
        status: 'error',
        code: 'ACCOUNT_INACTIVE',
        message: 'Account is deactivated. Please contact your organization administrator.'
      });
    }

    // 4. Attach sanitized user to request context (passwordHash is NEVER attached)
    req.user = toSafeUser(user);
    req.token = token;

    next();
  } catch (error) {
    next(error);
  }
};

export default {
  getJwtSecret,
  signToken,
  requireAuth
};
