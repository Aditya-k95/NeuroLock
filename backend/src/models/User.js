import mongoose from 'mongoose';

/**
 * User Model
 * Represents an MSME administrator (Owner) or security analyst (Staff) managing NeuroLock.
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [
        /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
        'Please provide a valid email address'
      ]
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'Organization ID is required']
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false // Do not include in queries unless explicitly selected
    },
    phone: {
      type: String,
      trim: true,
      default: ''
    },
    companyName: {
      type: String,
      trim: true,
      default: ''
    },
    role: {
      type: String,
      enum: {
        values: ['owner', 'staff'],
        message: '{VALUE} is not a supported role'
      },
      default: 'staff',
      lowercase: true,
      trim: true
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        delete ret.passwordHash;
        return ret;
      }
    },
    toObject: {
      transform: (doc, ret) => {
        delete ret.passwordHash;
        return ret;
      }
    }
  }
);

// Indexes for fast lookup and role filtering
userSchema.index({ role: 1 });
userSchema.index({ organizationId: 1, role: 1 });

/**
 * Sanitizes any user representation (plain object or Mongoose document)
 * to guarantee that passwordHash is never leaked in API responses.
 *
 * @param {Object} userDoc - Raw user object or Mongoose document
 * @returns {Object|null} Safe user object without sensitive fields
 */
export const toSafeUser = (userDoc) => {
  if (!userDoc) return null;
  const raw = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
  delete raw.passwordHash;
  delete raw.password;
  return {
    id: raw.id || (raw._id ? raw._id.toString() : ''),
    _id: raw._id || raw.id,
    name: raw.name || '',
    email: String(raw.email || '').trim().toLowerCase(),
    organizationId: raw.organizationId ? String(raw.organizationId) : '',
    phone: raw.phone || '',
    companyName: raw.companyName || '',
    role: raw.role || 'staff',
    isActive: raw.isActive !== false,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt
  };
};

const User = mongoose.models.User || mongoose.model('User', userSchema);
export default User;
