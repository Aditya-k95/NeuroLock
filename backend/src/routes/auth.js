import express from 'express';
import {
  findUserByEmail,
  verifyPassword,
  hashPassword,
  createUser,
  findUsersByOrganization,
  normalizeEmail
} from '../services/userService.js';
import { signToken, requireAuth } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/roleMiddleware.js';
import User, { toSafeUser } from '../models/User.js';
import mongoose from 'mongoose';

const router = express.Router();

// Sliding-window rate limiter for /login endpoint
const loginAttempts = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 20;

const checkRateLimit = (key) => {
  const now = Date.now();
  const history = loginAttempts.get(key) || [];
  const valid = history.filter(ts => now - ts < RATE_LIMIT_WINDOW_MS);
  if (valid.length >= MAX_LOGIN_ATTEMPTS) {
    return false;
  }
  valid.push(now);
  loginAttempts.set(key, valid);
  return true;
};

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate user with email and password, issue signed JWT
 * @access  Public
 */
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const clientIp = req.ip || req.connection?.remoteAddress || 'unknown';
    const rateLimitKey = `${clientIp}:::${normalizeEmail(email)}`;
    if (!checkRateLimit(rateLimitKey)) {
      return res.status(429).json({
        success: false,
        status: 'error',
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many login attempts. Please wait 60 seconds before trying again.'
      });
    }

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        status: 'error',
        message: 'Email and password are required'
      });
    }

    const cleanEmail = normalizeEmail(email);

    // Retrieve user including passwordHash for verification
    const user = await findUserByEmail(cleanEmail, { includePassword: true });

    // Generic failure message to prevent account enumeration
    if (!user || !user.passwordHash) {
      return res.status(401).json({
        success: false,
        status: 'error',
        message: 'Invalid email or password'
      });
    }

    // Check account status
    if (user.isActive === false) {
      return res.status(403).json({
        success: false,
        status: 'error',
        code: 'ACCOUNT_INACTIVE',
        message: 'Account is deactivated. Please contact your organization administrator.'
      });
    }

    // Verify password hash with bcrypt
    const isMatch = await verifyPassword(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        status: 'error',
        message: 'Invalid email or password'
      });
    }

    // Issue signed JWT
    const safeUser = toSafeUser(user);
    const token = signToken(safeUser);

    res.status(200).json({
      success: true,
      message: 'Authentication successful',
      token,
      user: safeUser
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/auth/me
 * @desc    Get currently authenticated user's profile
 * @access  Private (Owner, Staff)
 */
router.get('/me', requireAuth, (req, res) => {
  res.status(200).json({
    success: true,
    user: req.user
  });
});

/**
 * @route   POST /api/auth/staff
 * @desc    Provision a new Staff account (strictly restricted to Owner)
 * @access  Private (Owner only)
 */
router.post('/staff', requireAuth, requireRole(['owner']), async (req, res, next) => {
  try {
    const { name, email, password, phone, companyName } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        status: 'error',
        message: 'Name, email, and password are required for staff provisioning'
      });
    }

    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({
        success: false,
        status: 'error',
        message: 'Password must be at least 8 characters long'
      });
    }

    const cleanEmail = normalizeEmail(email);

    // Validate email format
    const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        status: 'error',
        message: 'Please provide a valid email address'
      });
    }

    const existing = await findUserByEmail(cleanEmail);
    if (existing) {
      return res.status(400).json({
        success: false,
        status: 'error',
        message: `User with email '${cleanEmail}' already exists`
      });
    }

    // Always assign 'staff' role server-side; ignore any client-supplied role
    // Strictly inherit organizationId from authenticated Owner session
    const passwordHash = await hashPassword(password);
    const newStaff = await createUser({
      name: name.trim(),
      email: cleanEmail,
      passwordHash,
      organizationId: req.user.organizationId,
      phone: phone ? String(phone).trim() : '',
      companyName: companyName ? String(companyName).trim() : (req.user.companyName || ''),
      role: 'staff',
      isActive: true
    });

    res.status(201).json({
      success: true,
      message: 'Staff account provisioned successfully',
      user: newStaff
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/auth/users
 * @desc    List all system users in caller's organization (Owner only)
 * @access  Private (Owner only)
 */
router.get('/users', requireAuth, requireRole(['owner']), async (req, res, next) => {
  try {
    const orgId = req.user.organizationId;
    const users = await findUsersByOrganization(orgId);
    return res.status(200).json({
      success: true,
      count: users.length,
      users
    });
  } catch (error) {
    next(error);
  }
});

export default router;
