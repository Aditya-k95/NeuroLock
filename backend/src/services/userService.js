import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User, { toSafeUser } from '../models/User.js';

/**
 * In-Memory User Store Fallback
 * Enables resilient offline execution and testing when MongoDB is disconnected,
 * matching the architecture of inMemoryAlerts and inMemoryBaselines.
 */
const inMemoryUsers = new Map();

/**
 * Normalizes email strings consistently.
 * @param {string} email
 * @returns {string}
 */
export const normalizeEmail = (email) => {
  return String(email || '').trim().toLowerCase();
};

/**
 * Hashes a plaintext password securely using bcrypt.
 * @param {string} plaintext
 * @returns {Promise<string>}
 */
export const hashPassword = async (plaintext) => {
  if (!plaintext || typeof plaintext !== 'string' || plaintext.length < 8) {
    throw new Error('Password must be at least 8 characters long');
  }
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(plaintext, salt);
};

/**
 * Compares plaintext password with bcrypt hash.
 * @param {string} plaintext
 * @param {string} hash
 * @returns {Promise<boolean>}
 */
export const verifyPassword = async (plaintext, hash) => {
  if (!plaintext || !hash) return false;
  return bcrypt.compare(plaintext, hash);
};

/**
 * Checks if MongoDB connection is ready.
 */
const isDbConnected = () => mongoose.connection.readyState === 1;

/**
 * Finds user by email.
 * @param {string} email
 * @param {Object} [options]
 * @param {boolean} [options.includePassword=false]
 * @returns {Promise<Object|null>}
 */
export const findUserByEmail = async (email, { includePassword = false } = {}) => {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return null;

  if (isDbConnected()) {
    try {
      const query = User.findOne({ email: cleanEmail });
      if (includePassword) {
        query.select('+passwordHash');
      }
      const user = await query.exec();
      if (user) return user;
    } catch (err) {
      console.warn('[UserService] MongoDB query error:', err.message);
    }
  }

  // In-Memory Fallback
  if (inMemoryUsers.has(cleanEmail)) {
    const raw = inMemoryUsers.get(cleanEmail);
    if (!includePassword) {
      return toSafeUser(raw);
    }
    return { ...raw };
  }

  return null;
};

/**
 * Finds user by ID.
 * @param {string} id
 * @param {Object} [options]
 * @param {boolean} [options.includePassword=false]
 * @returns {Promise<Object|null>}
 */
export const findUserById = async (id, { includePassword = false } = {}) => {
  if (!id) return null;

  if (isDbConnected()) {
    try {
      if (mongoose.isValidObjectId(id)) {
        const query = User.findById(id);
        if (includePassword) {
          query.select('+passwordHash');
        }
        const user = await query.exec();
        if (user) return user;
      }
    } catch (err) {
      console.warn('[UserService] MongoDB findById error:', err.message);
    }
  }

  // In-Memory Fallback search
  for (const user of inMemoryUsers.values()) {
    if (String(user.id) === String(id) || String(user._id) === String(id)) {
      if (!includePassword) {
        return toSafeUser(user);
      }
      return { ...user };
    }
  }

  return null;
};

/**
 * Counts existing Owner accounts to prevent unauthorized re-provisioning.
 * @returns {Promise<number>}
 */
export const countOwners = async () => {
  let count = 0;
  if (isDbConnected()) {
    try {
      count = await User.countDocuments({ role: 'owner' });
      return count;
    } catch (err) {
      console.warn('[UserService] MongoDB countOwners error:', err.message);
    }
  }

  // Fallback to inMemoryUsers count
  for (const user of inMemoryUsers.values()) {
    if (user.role === 'owner') count++;
  }
  return count;
};

/**
 * Creates a new user record.
 * @param {Object} userData
 * @returns {Promise<Object>} Safe user record without password hash
 */
export const createUser = async (userData) => {
  const cleanEmail = normalizeEmail(userData.email);
  if (!cleanEmail) {
    throw new Error('Valid email address is required');
  }

  const existing = await findUserByEmail(cleanEmail);
  if (existing) {
    throw new Error(`User with email '${cleanEmail}' already exists`);
  }

  const userDoc = {
    name: userData.name || 'NeuroLock User',
    email: cleanEmail,
    passwordHash: userData.passwordHash,
    organizationId: userData.organizationId || null,
    phone: userData.phone || '',
    companyName: userData.companyName || '',
    role: userData.role === 'owner' ? 'owner' : 'staff',
    isActive: userData.isActive !== false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  let savedUser = null;

  if (isDbConnected()) {
    try {
      const dbUser = new User(userDoc);
      const pers = await dbUser.save();
      savedUser = pers;
    } catch (err) {
      console.warn('[UserService] MongoDB save error, falling back to in-memory store:', err.message);
    }
  }

  if (!savedUser) {
    const memId = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    savedUser = {
      ...userDoc,
      id: memId,
      _id: memId
    };
  }

  // Always keep inMemory store synced for fast fallback
  inMemoryUsers.set(cleanEmail, savedUser);

  return toSafeUser(savedUser);
};

/**
 * Finds all users belonging to a specific organization.
 * @param {string|mongoose.Types.ObjectId} organizationId
 * @returns {Promise<Array<Object>>} Safe user records
 */
export const findUsersByOrganization = async (organizationId) => {
  if (!organizationId) return [];

  const orgIdStr = String(organizationId);

  if (isDbConnected()) {
    try {
      const users = await User.find({ organizationId }).lean();
      return users.map(toSafeUser);
    } catch (err) {
      console.warn('[UserService] MongoDB findUsersByOrganization error:', err.message);
    }
  }

  // In-Memory Fallback
  const result = [];
  for (const user of inMemoryUsers.values()) {
    if (user.organizationId && String(user.organizationId) === orgIdStr) {
      result.push(toSafeUser(user));
    }
  }
  return result;
};

/**
 * Clears the in-memory user cache (for testing isolation).
 */
export const clearInMemoryUsers = () => {
  inMemoryUsers.clear();
};

export default {
  normalizeEmail,
  hashPassword,
  verifyPassword,
  findUserByEmail,
  findUserById,
  countOwners,
  createUser,
  findUsersByOrganization,
  clearInMemoryUsers
};
