import mongoose from 'mongoose';

/**
 * Organization Model
 * Multi-tenant isolation boundary for MSMEs.
 * Every user, alert, and behavioral baseline belongs strictly to an Organization.
 */
const organizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Organization name is required'],
      unique: true,
      trim: true,
      maxlength: [120, 'Organization name cannot exceed 120 characters']
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true
  }
);

const Organization =
  mongoose.models.Organization || mongoose.model('Organization', organizationSchema);

export default Organization;
