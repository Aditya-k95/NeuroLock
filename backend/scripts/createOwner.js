#!/usr/bin/env node

/**
 * NeuroLock One-Time Owner Provisioning Script
 *
 * Secure CLI utility to provision the initial MSME Owner account.
 * Enforces security constraints:
 * - Refuses execution if an Owner account already exists in the system.
 * - Reads credentials from environment variables or command-line parameters.
 * - Hashes password using bcrypt with salt rounds before storing.
 * - Never logs or exposes plaintext passwords.
 *
 * Usage:
 *   OWNER_NAME="Aditya Sharma" \
 *   OWNER_EMAIL="owner@defensecorp.in" \
 *   OWNER_PASSWORD="SecureOwnerPassword123!" \
 *   node backend/scripts/createOwner.js
 *
 * Or with CLI args:
 *   node backend/scripts/createOwner.js --email="owner@defensecorp.in" --password="SecureOwnerPassword123!" --name="Aditya Sharma"
 */

import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import Organization from '../src/models/Organization.js';
import {
  countOwners,
  createUser,
  findUserByEmail,
  hashPassword,
  normalizeEmail
} from '../src/services/userService.js';

// Load environment configuration
dotenv.config();

const parseArgs = () => {
  const args = process.argv.slice(2);
  const parsed = {};
  for (const arg of args) {
    if (arg.startsWith('--')) {
      const [key, ...rest] = arg.slice(2).split('=');
      parsed[key] = rest.join('=');
    }
  }
  return parsed;
};

const runProvisioning = async () => {
  console.log('========================================================');
  console.log('🛡️  NeuroLock Security: Initial Owner Provisioning CLI');
  console.log('========================================================\n');

  const cliArgs = parseArgs();

  const name = cliArgs.name || process.env.OWNER_NAME || 'NeuroLock Owner';
  const email = normalizeEmail(cliArgs.email || process.env.OWNER_EMAIL);
  const password = cliArgs.password || process.env.OWNER_PASSWORD;
  const companyName = cliArgs.company || process.env.OWNER_COMPANY || 'CyberSec MSME';
  const phone = cliArgs.phone || process.env.OWNER_PHONE || '';

  if (!email || !password) {
    console.error('❌ Error: Owner email and password must be provided.');
    console.error('\nPlease supply credentials via environment variables or CLI flags:');
    console.error('  OWNER_EMAIL="admin@enterprise.in" OWNER_PASSWORD="YourPassword123!" node scripts/createOwner.js');
    console.error('  or: node scripts/createOwner.js --email="admin@enterprise.in" --password="YourPassword123!"\n');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('❌ Security Error: Password must be at least 8 characters in length.\n');
    process.exit(1);
  }

  // Require active MongoDB connection: fail closed if unavailable
  try {
    await connectDB();
  } catch (dbErr) {
    console.error('❌ Database Connection Error:', dbErr.message);
  }

  if (mongoose.connection.readyState !== 1) {
    console.error('❌ Security Policy Rejection: Persistent MongoDB connection is required for initial Owner provisioning.');
    console.error('   Owner account provisioning cannot proceed on ephemeral in-memory fallback.\n');
    process.exit(1);
  }

  try {
    // 1. Enforce single initial owner restriction
    const existingOwnerCount = await countOwners();
    if (existingOwnerCount > 0) {
      console.error('❌ Security Policy Rejection: An Owner account already exists in this deployment.');
      console.error('   Only one initial Owner account can be provisioned through this CLI utility.');
      console.error('   Subsequent user management must occur via authenticated administrative sessions.\n');
      process.exit(1);
    }

    // 2. Check if the specified email is already in use
    const existingUser = await findUserByEmail(email);
    if (existingUser) {
      console.error(`❌ Error: Account with email '${email}' already exists.\n`);
      process.exit(1);
    }

    // 3. Create or retrieve tenant Organization
    const orgName = cliArgs.org || cliArgs.organization || cliArgs.company || process.env.OWNER_ORG || companyName || 'CyberSec MSME';
    let organization = await Organization.findOne({ name: orgName });
    if (!organization) {
      organization = new Organization({
        name: orgName,
        isActive: true
      });
      await organization.save();
    }

    // 4. Hash password securely
    const passwordHash = await hashPassword(password);

    // 5. Create Owner account
    const newOwner = await createUser({
      name,
      email,
      passwordHash,
      organizationId: organization._id,
      companyName: orgName,
      phone,
      role: 'owner',
      isActive: true
    });

    // 6. Associate organization createdBy with newly provisioned owner
    if (!organization.createdBy) {
      organization.createdBy = newOwner._id || newOwner.id;
      await organization.save();
    }

    console.log('✅ Initial Owner Account Successfully Provisioned:');
    console.log(`   ID:           ${newOwner.id || newOwner._id}`);
    console.log(`   Name:         ${newOwner.name}`);
    console.log(`   Email:        ${newOwner.email}`);
    console.log(`   Role:         ${newOwner.role.toUpperCase()}`);
    console.log(`   Org ID:       ${organization._id}`);
    console.log(`   Company:      ${newOwner.companyName}`);
    console.log(`   Active:       ${newOwner.isActive}`);
    console.log(`   Timestamp:    ${newOwner.createdAt}`);
    console.log('\n🔒 Credentials securely hashed with bcrypt. Plaintext password was not stored or logged.\n');

    process.exit(0);
  } catch (err) {
    console.error('❌ Provisioning Failed:', err.message);
    process.exit(1);
  }
};

runProvisioning();
