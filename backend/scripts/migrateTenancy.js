#!/usr/bin/env node

/**
 * NeuroLock Multi-Tenant Data Migration Script
 *
 * Safely backfills legacy User, Alert, and UserBaseline documents that were created
 * before organization-level multi-tenant isolation was introduced.
 *
 * Usage:
 *   node backend/scripts/migrateTenancy.js
 *   node backend/scripts/migrateTenancy.js --dry-run
 *   node backend/scripts/migrateTenancy.js --org="Defense MSME"
 */

import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import Organization from '../src/models/Organization.js';
import User from '../src/models/User.js';
import Alert from '../src/models/Alert.js';
import UserBaseline from '../src/models/UserBaseline.js';

dotenv.config();

const parseArgs = () => {
  const args = process.argv.slice(2);
  const parsed = { dryRun: false };
  for (const arg of args) {
    if (arg === '--dry-run') parsed.dryRun = true;
    else if (arg.startsWith('--org=')) parsed.org = arg.slice(6);
    else if (arg.startsWith('--organization=')) parsed.org = arg.slice(15);
  }
  return parsed;
};

const runMigration = async () => {
  console.log('====================================================');
  console.log('🛡️  NeuroLock: Multi-Tenant Data Migration');
  console.log('====================================================\n');

  const { dryRun, org: customOrgName } = parseArgs();
  if (dryRun) {
    console.log('🔍 DRY-RUN MODE: No database changes will be committed.\n');
  }

  try {
    await connectDB();
  } catch (err) {
    console.error('❌ Database connection error:', err.message);
  }

  if (mongoose.connection.readyState !== 1) {
    console.error('❌ Migration aborted: MongoDB connection is required to migrate database records.');
    process.exit(1);
  }

  try {
    // 1. Locate or create default organization
    const orgName = customOrgName || process.env.DEFAULT_ORG_NAME || 'Primary Enterprise MSME';
    let organization = await Organization.findOne({ name: orgName });

    if (!organization) {
      if (dryRun) {
        console.log(`[DryRun] Would create default organization: '${orgName}'`);
        organization = { _id: new mongoose.Types.ObjectId(), name: orgName };
      } else {
        organization = new Organization({ name: orgName, isActive: true });
        await organization.save();
        console.log(`✅ Provisioned default migration organization: '${orgName}' (ID: ${organization._id})`);
      }
    } else {
      console.log(`ℹ️  Using existing organization: '${orgName}' (ID: ${organization._id})`);
    }

    const defaultOrgId = organization._id;

    // 2. Scan and backfill User records
    const legacyUsers = await User.find({
      $or: [{ organizationId: { $exists: false } }, { organizationId: null }]
    });

    console.log(`\n📋 Users requiring migration: ${legacyUsers.length}`);
    if (!dryRun && legacyUsers.length > 0) {
      const userRes = await User.updateMany(
        { $or: [{ organizationId: { $exists: false } }, { organizationId: null }] },
        { $set: { organizationId: defaultOrgId } }
      );
      console.log(`   ✅ Migrated ${userRes.modifiedCount} user records.`);
    }

    // 3. Scan and backfill Alert records
    const legacyAlerts = await Alert.find({
      $or: [{ organizationId: { $exists: false } }, { organizationId: null }]
    });

    console.log(`📋 Alerts requiring migration: ${legacyAlerts.length}`);
    if (!dryRun && legacyAlerts.length > 0) {
      const alertRes = await Alert.updateMany(
        { $or: [{ organizationId: { $exists: false } }, { organizationId: null }] },
        { $set: { organizationId: defaultOrgId } }
      );
      console.log(`   ✅ Migrated ${alertRes.modifiedCount} alert records.`);
    }

    // 4. Scan and backfill UserBaseline records
    const legacyBaselines = await UserBaseline.find({
      $or: [{ organizationId: { $exists: false } }, { organizationId: null }]
    });

    console.log(`📋 UserBaselines requiring migration: ${legacyBaselines.length}`);
    if (!dryRun && legacyBaselines.length > 0) {
      const baseRes = await UserBaseline.updateMany(
        { $or: [{ organizationId: { $exists: false } }, { organizationId: null }] },
        { $set: { organizationId: defaultOrgId } }
      );
      console.log(`   ✅ Migrated ${baseRes.modifiedCount} baseline profiles.`);
    }

    console.log('\n====================================================');
    console.log(`✨ Migration ${dryRun ? 'Plan Verified (Dry-Run)' : 'Completed Successfully'}`);
    console.log('====================================================\n');

    process.exit(0);
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    process.exit(1);
  }
};

runMigration();
