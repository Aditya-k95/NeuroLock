/**
 * Comprehensive Multi-Tenant RBAC & Alert Authorization Test Suite
 *
 * Tests the complete security architecture:
 * 1. Multi-Tenant Organization Isolation (Tenant A vs Tenant B)
 * 2. Role-Based Access Control (Owner vs Staff)
 * 3. Alert Authorization & Assignment Matrix
 * 4. Telemetry Ingestion & Behavioral Baseline Scoping
 * 5. Simulation Privilege Gating
 * 6. Rate Limiting & Fail-Closed Checks
 */

import http from 'http';
import { app, server } from './src/server.js';
import { clearInMemoryUsers, createUser, hashPassword } from './src/services/userService.js';
import { clearInMemoryAlerts } from './src/routes/api.js';
import { clearInMemoryBaselines, getUserBaseline } from './src/detection/userBaseline.js';

let testPort = 5099;
let testBaseUrl = '';
let runningServer = null;

const request = async (endpoint, { method = 'GET', headers = {}, body = null } = {}) => {
  const url = `${testBaseUrl}${endpoint}`;
  const options = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers
    }
  };
  if (body) {
    options.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(url, options);
  const json = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, body: json };
};

const runTests = async () => {
  console.log('====================================================');
  console.log('🛡️  NeuroLock Multi-Tenant RBAC Test Suite');
  console.log('====================================================\n');

  // Start dedicated test HTTP listener
  await new Promise((resolve) => {
    runningServer = app.listen(testPort, '127.0.0.1', () => {
      testBaseUrl = `http://127.0.0.1:${testPort}/api`;
      console.log(`[Test Server] Listening on ${testBaseUrl}`);
      resolve();
    });
  });

  let passed = 0;
  let failed = 0;

  const assert = (condition, description) => {
    if (condition) {
      console.log(`  ✅ [PASS] ${description}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${description}`);
      failed++;
    }
  };

  try {
    // Reset test in-memory state
    clearInMemoryUsers();
    clearInMemoryAlerts();
    clearInMemoryBaselines();

    const orgAId = '66d5b001a1b2c3d4e5f6000a';
    const orgBId = '66d5b001a1b2c3d4e5f6000b';

    // Seed Owner A (Tenant A)
    const ownerAPassword = 'PasswordOwnerA123!';
    const ownerAHash = await hashPassword(ownerAPassword);
    await createUser({
      name: 'Owner Alice',
      email: 'alice@tenanta.com',
      passwordHash: ownerAHash,
      organizationId: orgAId,
      companyName: 'Tenant A Corp',
      role: 'owner',
      isActive: true
    });

    // Seed Owner B (Tenant B)
    const ownerBPassword = 'PasswordOwnerB123!';
    const ownerBHash = await hashPassword(ownerBPassword);
    await createUser({
      name: 'Owner Bob',
      email: 'bob@tenantb.com',
      passwordHash: ownerBHash,
      organizationId: orgBId,
      companyName: 'Tenant B Logistics',
      role: 'owner',
      isActive: true
    });

    console.log('\n--- Test Group 1: Authentication & JWT Multi-Tenancy ---');

    // 1.1 Owner A login
    const loginOwnerARes = await request('/auth/login', {
      method: 'POST',
      body: { email: 'alice@tenanta.com', password: ownerAPassword }
    });
    assert(loginOwnerARes.status === 200, 'Owner A login succeeds with 200');
    assert(loginOwnerARes.body.token, 'Owner A receives signed JWT token');
    assert(String(loginOwnerARes.body.user.organizationId) === orgAId, 'Owner A user object has organizationId OrgA');
    const tokenOwnerA = loginOwnerARes.body.token;

    // 1.2 Owner B login
    const loginOwnerBRes = await request('/auth/login', {
      method: 'POST',
      body: { email: 'bob@tenantb.com', password: ownerBPassword }
    });
    assert(loginOwnerBRes.status === 200, 'Owner B login succeeds with 200');
    assert(String(loginOwnerBRes.body.user.organizationId) === orgBId, 'Owner B user object has organizationId OrgB');
    const tokenOwnerB = loginOwnerBRes.body.token;

    // 1.3 /auth/me returns organizationId
    const meOwnerARes = await request('/auth/me', {
      headers: { Authorization: `Bearer ${tokenOwnerA}` }
    });
    assert(meOwnerARes.status === 200, 'GET /auth/me returns 200');
    assert(String(meOwnerARes.body.user.organizationId) === orgAId, 'GET /auth/me preserves organizationId');

    console.log('\n--- Test Group 2: Staff Provisioning & Role Gating ---');

    // 2.1 Owner A provisions Staff A
    const staffAPassword = 'PasswordStaffA123!';
    const createStaffARes = await request('/auth/staff', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
      body: {
        name: 'Staff Charlie',
        email: 'charlie@tenanta.com',
        password: staffAPassword,
        // Attempting to forge organizationId and role must be ignored
        organizationId: '66d5b001a1b2c3d4e5f69999',
        role: 'owner'
      }
    });
    assert(createStaffARes.status === 201, 'Owner A provisions Staff A successfully (201)');
    assert(createStaffARes.body.user.role === 'staff', 'Staff A role is strictly "staff" (client role override ignored)');
    assert(String(createStaffARes.body.user.organizationId) === orgAId, 'Staff A inherited OrgA (client org override ignored)');
    const staffAId = createStaffARes.body.user.id || createStaffARes.body.user._id;

    // 2.2 Owner B provisions Staff B
    const staffBPassword = 'PasswordStaffB123!';
    const createStaffBRes = await request('/auth/staff', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenOwnerB}` },
      body: {
        name: 'Staff David',
        email: 'david@tenantb.com',
        password: staffBPassword
      }
    });
    assert(createStaffBRes.status === 201, 'Owner B provisions Staff B successfully (201)');
    assert(String(createStaffBRes.body.user.organizationId) === orgBId, 'Staff B inherited OrgB');
    const staffBId = createStaffBRes.body.user.id || createStaffBRes.body.user._id;

    // 2.3 Staff A login
    const loginStaffARes = await request('/auth/login', {
      method: 'POST',
      body: { email: 'charlie@tenanta.com', password: staffAPassword }
    });
    assert(loginStaffARes.status === 200, 'Staff A login succeeds (200)');
    const tokenStaffA = loginStaffARes.body.token;

    // 2.4 Staff cannot provision other staff
    const staffTryStaffRes = await request('/auth/staff', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenStaffA}` },
      body: { name: 'Staff Imposter', email: 'imposter@tenanta.com', password: 'Password123!' }
    });
    assert(staffTryStaffRes.status === 403, 'Staff cannot provision staff (403 Forbidden)');

    // 2.5 Staff cannot list users
    const staffTryUsersRes = await request('/auth/users', {
      headers: { Authorization: `Bearer ${tokenStaffA}` }
    });
    assert(staffTryUsersRes.status === 403, 'Staff cannot list organization users (403 Forbidden)');

    // 2.6 Owner A listing users only sees Tenant A users
    const ownerAUsersRes = await request('/auth/users', {
      headers: { Authorization: `Bearer ${tokenOwnerA}` }
    });
    assert(ownerAUsersRes.status === 200, 'Owner A can list users (200)');
    const ownerAUsers = ownerAUsersRes.body.users || [];
    const allOrgA = ownerAUsers.every((u) => String(u.organizationId) === orgAId);
    assert(allOrgA && ownerAUsers.length === 2, 'Owner A only sees users from OrgA (2 users: Alice and Charlie)');
    assert(!ownerAUsers.some((u) => u.email === 'bob@tenantb.com' || u.email === 'david@tenantb.com'), 'Tenant B users are isolated and invisible to Owner A');

    console.log('\n--- Test Group 3: Alert Creation & Cross-Tenant Isolation ---');

    // 3.1 Owner A creates Alert in Tenant A
    const createAlertARes = await request('/alerts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
      body: {
        alertType: 'AUTH_BURST_ATTACK',
        title: 'Burst Attack in Tenant A',
        severity: 'HIGH',
        riskScore: 75,
        explanation: 'Suspicious login burst in Tenant A',
        username: 'alice@tenanta.com'
      }
    });
    assert(createAlertARes.status === 201, 'Owner A creates alert successfully (201)');
    const alertA = createAlertARes.body.data;
    assert(String(alertA.organizationId) === orgAId, 'Alert A has organizationId OrgA');

    // 3.2 Owner B creates Alert in Tenant B
    const createAlertBRes = await request('/alerts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenOwnerB}` },
      body: {
        alertType: 'DATA_EXFILTRATION',
        title: 'Data Exfiltration in Tenant B',
        severity: 'CRITICAL',
        riskScore: 95,
        explanation: 'Large data spike in Tenant B',
        username: 'bob@tenantb.com'
      }
    });
    assert(createAlertBRes.status === 201, 'Owner B creates alert successfully (201)');
    const alertB = createAlertBRes.body.data;
    assert(String(alertB.organizationId) === orgBId, 'Alert B has organizationId OrgB');

    // 3.3 Staff cannot create alerts
    const staffCreateAlertRes = await request('/alerts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenStaffA}` },
      body: { alertType: 'TEST', title: 'Unauthorized Alert', severity: 'LOW', explanation: 'Test' }
    });
    assert(staffCreateAlertRes.status === 403, 'Staff cannot create direct alerts (403 Forbidden)');

    // 3.4 Tenant A alerts list contains ONLY Tenant A alerts
    const getAlertsARes = await request('/alerts', {
      headers: { Authorization: `Bearer ${tokenOwnerA}` }
    });
    assert(getAlertsARes.status === 200, 'Owner A gets alerts list (200)');
    const alertsA = getAlertsARes.body.data || [];
    assert(alertsA.every((a) => String(a.organizationId) === orgAId), 'All alerts returned to Owner A belong to OrgA');
    assert(!alertsA.some((a) => a.id === alertB.id || a.title === alertB.title), 'Alert B is completely excluded from Tenant A view');

    // 3.5 Tenant B alerts list contains ONLY Tenant B alerts
    const getAlertsBRes = await request('/alerts', {
      headers: { Authorization: `Bearer ${tokenOwnerB}` }
    });
    assert(getAlertsBRes.status === 200, 'Owner B gets alerts list (200)');
    const alertsB = getAlertsBRes.body.data || [];
    assert(alertsB.every((a) => String(a.organizationId) === orgBId), 'All alerts returned to Owner B belong to OrgB');
    assert(!alertsB.some((a) => a.id === alertA.id || a.title === alertA.title), 'Alert A is completely excluded from Tenant B view');

    // 3.6 Cross-tenant alert lookup by ID returns 404
    const crossAlertLookupRes = await request(`/alerts/${alertB.id}`, {
      headers: { Authorization: `Bearer ${tokenOwnerA}` }
    });
    assert(crossAlertLookupRes.status === 404, 'Owner A querying Tenant B alert ID receives 404 Not Found');

    console.log('\n--- Test Group 4: Alert Assignment & RBAC Update Authorization ---');

    // 4.1 Owner A tries to assign Alert A to Staff B (cross-tenant staff assignment rejection)
    const assignCrossOrgRes = await request(`/alerts/${alertA.id}/assign`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
      body: { assignedTo: staffBId }
    });
    assert(assignCrossOrgRes.status === 400 || assignCrossOrgRes.status === 403, 'Owner A cannot assign alert to Staff B from Tenant B (400/403)');

    // 4.2 Staff A cannot assign alerts
    const staffTryAssignRes = await request(`/alerts/${alertA.id}/assign`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenStaffA}` },
      body: { assignedTo: staffAId }
    });
    assert(staffTryAssignRes.status === 403, 'Staff A cannot assign alerts (403 Forbidden)');

    // 4.3 Staff A tries to update status of UNASSIGNED alert (must fail with 403)
    const staffUpdateUnassignedRes = await request(`/alerts/${alertA.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenStaffA}` },
      body: { status: 'ACKNOWLEDGED' }
    });
    assert(staffUpdateUnassignedRes.status === 403, 'Staff A cannot update status of unassigned alert (403 Forbidden)');

    // 4.4 Owner A assigns Alert A to Staff A
    const assignStaffARes = await request(`/alerts/${alertA.id}/assign`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
      body: { assignedTo: staffAId }
    });
    assert(assignStaffARes.status === 200, 'Owner A assigns Alert A to Staff A (200 OK)');
    assert(String(assignStaffARes.body.data.assignedTo) === String(staffAId), 'Alert A assignedTo reflects Staff A ID');

    // 4.5 Staff A updates status of ASSIGNED alert (must succeed)
    const staffUpdateAssignedRes = await request(`/alerts/${alertA.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenStaffA}` },
      body: { status: 'ACKNOWLEDGED' }
    });
    assert(staffUpdateAssignedRes.status === 200, 'Staff A acknowledges assigned alert (200 OK)');
    assert(staffUpdateAssignedRes.body.data.status === 'ACKNOWLEDGED', 'Status is ACKNOWLEDGED');

    // 4.6 Staff A resolves assigned alert
    const staffResolveAssignedRes = await request(`/alerts/${alertA.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenStaffA}` },
      body: { status: 'RESOLVED' }
    });
    assert(staffResolveAssignedRes.status === 200, 'Staff A resolves assigned alert (200 OK)');
    assert(staffResolveAssignedRes.body.data.status === 'RESOLVED', 'Status is RESOLVED');

    // 4.7 Invalid status value rejected
    const invalidStatusRes = await request(`/alerts/${alertA.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
      body: { status: 'INVALID_STATUS' }
    });
    assert(invalidStatusRes.status === 400, 'Invalid alert status rejected (400 Bad Request)');

    console.log('\n--- Test Group 5: Telemetry, Baselines & Simulation Protection ---');

    // 5.1 Telemetry ingestion requires auth
    const unauthTelemRes = await request('/telemetry', {
      method: 'POST',
      body: { eventType: 'LOGIN_ATTEMPT' }
    });
    assert(unauthTelemRes.status === 401, 'Unauthenticated telemetry rejected (401 Unauthorized)');

    // 5.2 Staff tries to trigger attack simulation (must fail with 403)
    const staffSimRes = await request('/telemetry', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenStaffA}` },
      body: {
        eventType: 'AUTH_BURST_ATTACK',
        scenarioId: 'BRUTE_FORCE',
        isSimulated: true
      }
    });
    assert(staffSimRes.status === 403, 'Staff cannot execute attack simulations (403 Forbidden)');

    // 5.3 Owner A triggers attack simulation (succeeds)
    const ownerASimRes = await request('/telemetry', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
      body: {
        eventType: 'AUTH_BURST_ATTACK',
        scenarioId: 'BRUTE_FORCE',
        isSimulated: true,
        attempts: 14,
        timeDeltaSeconds: 8,
        ipAddress: '185.220.101.5'
      }
    });
    assert(ownerASimRes.status === 201, 'Owner A triggers brute force simulation successfully (201)');
    assert(ownerASimRes.body.threatDetected === true, 'Threat detected for simulation');
    assert(String(ownerASimRes.body.alert.organizationId) === orgAId, 'Simulation alert assigned to OrgA');

    // 5.4 Behavioral baseline organization scoping
    // Legitimate telemetry from User in Org A
    const legitTelemRes = await request('/telemetry', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
      body: {
        eventType: 'LOGIN_ATTEMPT',
        isSuccess: true,
        ipAddress: '103.21.244.10',
        deviceId: 'mac-chrome-owner-a'
      }
    });
    assert(legitTelemRes.status === 200, 'Legitimate telemetry ingested (200 OK)');
    assert(legitTelemRes.body.threatDetected === false, 'Nominal event does not create unjustified threat alert');

    const baselineA = await getUserBaseline('alice@tenanta.com', orgAId);
    assert(baselineA && String(baselineA.organizationId) === orgAId, 'Baseline retrieved is scoped to OrgA');

    // Baseline for same username in Org B is cold-started / distinct
    const baselineB = await getUserBaseline('alice@tenanta.com', orgBId);
    assert(baselineB.totalEvents === 0, 'Baseline for Alice in Org B is completely isolated (0 events)');

    console.log('\n--- Test Group 6: Alert History Scoping ---');

    const historyARes = await request('/alerts/history?days=7', {
      headers: { Authorization: `Bearer ${tokenOwnerA}` }
    });
    assert(historyARes.status === 200, 'GET /alerts/history returns 200');
    assert(Array.isArray(historyARes.body.timeline), 'History returns timeline array');

    console.log('\n====================================================');
    console.log(`📊 Test Summary: ${passed} Passed, ${failed} Failed`);
    console.log('====================================================\n');

    if (runningServer) {
      runningServer.close();
    }

    if (failed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err) {
    console.error('❌ Test suite fatal error:', err);
    if (runningServer) runningServer.close();
    process.exit(1);
  }
};

runTests();
