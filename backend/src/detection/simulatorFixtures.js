/**
 * NeuroLock Attack Simulator Fixtures & Isolation Service
 *
 * Provides isolated reference baselines and synthetic anomaly parameters
 * for judge evaluation and simulator scenarios (Brute-Force, Impossible Travel, Device Fingerprint).
 *
 * ARCHITECTURAL BOUNDARY:
 * Isolates controlled scenario test fixtures from real, production telemetry ingestion.
 * Ensures attack simulations never pollute, poison, or overwrite genuine user baseline profiles.
 */

export const SIMULATION_SCENARIOS = {
  BRUTE_FORCE: {
    id: 'BRUTE_FORCE',
    title: 'Credential Stuffing Burst',
    defaultUser: 'alex.williams@enterprise.in',
    referenceBaseline: {
      knownIps: ['103.21.244.10'],
      knownDevices: ['dev_fingerprint_macbook_corp_88'],
      usualHours: { start: 6, end: 22 },
      totalLogins: 45
    },
    defaultTelemetry: {
      attempts: 12,
      failedAttempts: 12,
      timeWindowSeconds: 8,
      ipAddress: '194.26.29.112'
    }
  },

  IMPOSSIBLE_TRAVEL: {
    id: 'IMPOSSIBLE_TRAVEL',
    title: 'Geo-Velocity / Impossible Travel',
    defaultUser: 'priya.sharma@fintech.in',
    referenceBaseline: {
      knownIps: ['103.21.244.1'],
      knownDevices: ['dev_fingerprint_macbook_corp_88'],
      usualHours: { start: 6, end: 22 },
      totalLogins: 60
    },
    defaultTelemetry: {
      requestRate: 420,
      calculatedSpeedKmH: 11025,
      origin: 'Bengaluru, India (103.21.244.1)',
      destination: 'Frankfurt, Germany (185.220.101.5)'
    }
  },

  DEVICE_FINGERPRINT: {
    id: 'DEVICE_FINGERPRINT',
    title: 'New Device + Suspicious ASN',
    defaultUser: 'ceo@defensecorp.in',
    referenceBaseline: {
      knownDevices: ['Apple iPhone 15 Pro / iOS 17.4'],
      knownIps: ['103.21.244.1'],
      usualHours: { start: 6, end: 22 },
      totalLogins: 30
    },
    defaultTelemetry: {
      unusualProcessActivity: true,
      hour: 3, // Off-hours (03:00 AM) without overriding timestamp with a fixed historical date
      expectedBaseline: 'Apple iPhone 15 Pro / iOS 17.4'
    }
  }
};

/**
 * Checks whether an incoming payload is an explicit simulation scenario.
 *
 * @param {Object} payload - Incoming telemetry payload
 * @returns {boolean}
 */
export const isSimulationScenario = (payload = {}) => {
  if (!payload || typeof payload !== 'object') return false;
  if (payload.isSimulated === true || payload.isDemo === true) return true;
  if (payload.scenarioId && SIMULATION_SCENARIOS[payload.scenarioId]) return true;
  return false;
};

/**
 * Builds an isolated simulation event enriched with reference fixture data.
 * Does not replace real event timestamps with fixed historical timestamps.
 *
 * @param {Object} rawPayload - Raw telemetry received from simulator
 * @returns {Object} Enriched simulation event
 */
export const buildSimulationEvent = (rawPayload = {}) => {
  const scenarioKey = rawPayload.scenarioId;
  const fixture = SIMULATION_SCENARIOS[scenarioKey];

  const targetUser =
    rawPayload.targetUser ||
    rawPayload.username ||
    rawPayload.userEmail ||
    fixture?.defaultUser ||
    'simulation.target@neurolock.demo';

  // Use caller-provided timestamp or current time; never inject a fixed historical date
  const timestamp = rawPayload.timestamp
    ? new Date(rawPayload.timestamp).toISOString()
    : new Date().toISOString();

  // Controlled reference baseline isolated to this simulation run
  const controlledBaseline = {
    username: targetUser,
    ...(fixture?.referenceBaseline || {
      knownIps: ['103.21.244.10'],
      knownDevices: ['dev_fingerprint_macbook_corp_88'],
      usualHours: { start: 6, end: 22 },
      totalLogins: 50
    }),
    ...(rawPayload.userBaseline || {})
  };

  const enriched = {
    ...rawPayload,
    isSimulated: true,
    scenarioId: scenarioKey || 'CUSTOM_SIMULATION',
    targetUser,
    username: targetUser,
    timestamp,
    userBaseline: controlledBaseline
  };

  if (scenarioKey === 'BRUTE_FORCE') {
    const attempts = Math.max(
      12,
      Number(rawPayload.attempts ?? rawPayload.failedAttempts ?? fixture.defaultTelemetry.attempts)
    );
    const windowSec = Math.min(
      8,
      Number(rawPayload.timeDeltaSeconds ?? rawPayload.timeWindowSeconds ?? fixture.defaultTelemetry.timeWindowSeconds)
    );
    enriched.attempts = attempts;
    enriched.failedAttempts = attempts;
    enriched.timeDeltaSeconds = windowSec;
    enriched.timeWindowSeconds = windowSec;
    enriched.ipAddress = rawPayload.ipAddress || fixture.defaultTelemetry.ipAddress;
  } else if (scenarioKey === 'IMPOSSIBLE_TRAVEL') {
    enriched.requestRate = Number(rawPayload.requestRate || fixture.defaultTelemetry.requestRate);
    enriched.calculatedSpeedKmH = Number(rawPayload.calculatedSpeedKmH || fixture.defaultTelemetry.calculatedSpeedKmH);
  } else if (scenarioKey === 'DEVICE_FINGERPRINT') {
    enriched.unusualProcessActivity = true;
    enriched.hour = typeof rawPayload.hour === 'number' ? rawPayload.hour : fixture.defaultTelemetry.hour;
  }

  return enriched;
};

export default {
  SIMULATION_SCENARIOS,
  isSimulationScenario,
  buildSimulationEvent
};
