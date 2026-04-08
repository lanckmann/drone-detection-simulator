import { Vec3, DroneState, SimulationTime } from '../types';
import {
  JammingConfig, JammingEffect, JammingType, JammerDroneState
} from '../types/advanced';
import { generateId, distance3D, gaussianNoise, clamp, randomInRange, azimuthBetween } from './utils';

const SENSOR_ORIGIN: Vec3 = { x: 0, y: 0, z: 2 };

// Default jamming configs per type
export const JAMMING_PRESETS: Record<JammingType, JammingConfig> = {
  broadband: {
    type: 'broadband',
    power: 0.8,
    range: 800,
    dutyCycle: 1.0,
    directionAngle: 0,
    directionWidth: Math.PI * 2,
    affectedBands: ['radar', 'rf', 'gps'],
  },
  intermittent: {
    type: 'intermittent',
    power: 0.6,
    range: 600,
    dutyCycle: 0.4,
    directionAngle: 0,
    directionWidth: Math.PI * 2,
    affectedBands: ['radar', 'rf'],
  },
  directional: {
    type: 'directional',
    power: 0.9,
    range: 1200,
    dutyCycle: 1.0,
    directionAngle: 0,
    directionWidth: Math.PI / 6, // 30° beam
    affectedBands: ['radar', 'rf'],
  },
  command_link: {
    type: 'command_link',
    power: 0.7,
    range: 500,
    dutyCycle: 1.0,
    directionAngle: 0,
    directionWidth: Math.PI * 2,
    affectedBands: ['rf'],
  },
  gps: {
    type: 'gps',
    power: 0.85,
    range: 1000,
    dutyCycle: 1.0,
    directionAngle: 0,
    directionWidth: Math.PI * 2,
    affectedBands: ['gps'],
  },
};

// Create a jammer drone state from a regular drone
export function createJammerDrone(
  drone: DroneState,
  jammingType: JammingType = 'broadband'
): JammerDroneState {
  return {
    ...drone,
    isJammer: true,
    jammingConfig: { ...JAMMING_PRESETS[jammingType] },
    jammingActive: true,
    jammedSensorCount: 0,
  };
}

// Compute jamming effects on the sensor origin based on all active jammer drones
export function computeJammingEffects(
  jammerDrones: JammerDroneState[],
  time: SimulationTime
): JammingEffect[] {
  const effects: JammingEffect[] = [];

  for (const jammer of jammerDrones) {
    if (!jammer.jammingActive) continue;

    const cfg = jammer.jammingConfig;

    // Intermittent duty cycle check
    if (cfg.type === 'intermittent') {
      const cyclePhase = (time.elapsed * 2) % 1; // 2Hz cycle
      if (cyclePhase > cfg.dutyCycle) continue;
    }

    const dist = distance3D(jammer.position, SENSOR_ORIGIN);
    if (dist > cfg.range) continue;

    // Directional check
    if (cfg.type === 'directional') {
      const bearingToSensor = azimuthBetween(jammer.position, SENSOR_ORIGIN);
      const angleDiff = Math.abs(bearingToSensor - cfg.directionAngle);
      const normalizedDiff = Math.min(angleDiff, Math.PI * 2 - angleDiff);
      if (normalizedDiff > cfg.directionWidth / 2) continue;
    }

    // Compute degradation: stronger when closer, proportional to power
    const distanceFactor = 1 - (dist / cfg.range);
    const baseDegradation = cfg.power * distanceFactor;

    for (const band of cfg.affectedBands) {
      // Map band to affected sensors
      const affectedSensors = bandToSensors(band);
      for (const sensor of affectedSensors) {
        const degradation = clamp(
          1 - baseDegradation * (0.8 + gaussianNoise(0, 0.1)),
          0.05, 1
        );

        effects.push({
          sourceId: jammer.id,
          jammingType: cfg.type,
          affectedSensor: sensor,
          degradationFactor: degradation,
          isActive: true,
          position: { ...jammer.position },
          range: cfg.range,
        });
      }
    }
  }

  return effects;
}

function bandToSensors(band: string): string[] {
  switch (band) {
    case 'radar': return ['radar'];
    case 'rf': return ['rf'];
    case 'gps': return ['rf', 'radar']; // GPS jamming also affects navigation
    case 'acoustic': return ['acoustic'];
    default: return [];
  }
}

// Apply jamming degradation to a confidence value for a given sensor
export function applyJammingDegradation(
  confidence: number,
  sensorName: string,
  effects: JammingEffect[]
): number {
  let minDegradation = 1;
  for (const eff of effects) {
    if (eff.affectedSensor === sensorName && eff.isActive) {
      minDegradation = Math.min(minDegradation, eff.degradationFactor);
    }
  }
  return clamp(confidence * minDegradation, 0, 1);
}

// Get overall jamming severity for display (0 = no jamming, 1 = fully jammed)
export function getOverallJammingSeverity(effects: JammingEffect[]): number {
  if (effects.length === 0) return 0;
  const avgDeg = effects.reduce((s, e) => s + (1 - e.degradationFactor), 0) / effects.length;
  return clamp(avgDeg, 0, 1);
}

// Detect if a drone is likely a jammer based on strong RF emission + degradation pattern
export function isLikelyJammer(
  drone: DroneState,
  effects: JammingEffect[]
): boolean {
  // High RF power + effects originating from this drone
  if (!drone.config.rfEmission || drone.config.rfPower < 0.7) return false;
  return effects.some(e => e.sourceId === drone.id);
}
