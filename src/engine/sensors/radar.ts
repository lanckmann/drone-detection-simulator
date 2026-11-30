import { random } from '../random';
import {
  RadarConfig, RadarReading, RadarContact,
  DroneState, Disturbance, EnvironmentConfig, Vec3
} from '../../types';
import {
  distance3D, gaussianNoise, clamp, azimuthBetween, elevationBetween, velocityMagnitude
} from '../utils';

const SENSOR_ORIGIN: Vec3 = { x: 0, y: 0, z: 3 };

export function createDefaultRadarConfig(): RadarConfig {
  return {
    enabled: true,
    range: 2000,
    noiseLevel: 0.2,
    maxRange: 3000,
    clutterLevel: 0.15,
    sweepRate: 2,
    minDetectableRCS: 0.001,
  };
}

export function simulateRadar(
  config: RadarConfig,
  drones: DroneState[],
  disturbances: Disturbance[],
  env: EnvironmentConfig,
  timestamp: number
): RadarReading {
  if (!config.enabled) {
    return { sensorType: 'radar', timestamp, contacts: [] };
  }

  const contacts: RadarContact[] = [];

  // Rain increases clutter
  let clutterFactor = config.clutterLevel;
  if (env.weather === 'rain') clutterFactor += 0.3;
  if (env.weather === 'fog') clutterFactor += 0.1;

  // Process drones
  for (const drone of drones) {
    const dist = distance3D(SENSOR_ORIGIN, drone.position);
    if (dist > config.maxRange) continue;

    // Radar equation simplified: detection depends on RCS and distance^4
    const rcs = drone.config.radarCrossSection;
    if (rcs < config.minDetectableRCS) continue;

    // Simplified radar equation: SNR proportional to RCS / R^4
    const snr = (rcs * 1e6) / (dist ** 4 / 1e12);
    if (snr < 0.1) continue;

    const azimuth = azimuthBetween(SENSOR_ORIGIN, drone.position) * (180 / Math.PI);
    const elevation = elevationBetween(SENSOR_ORIGIN, drone.position) * (180 / Math.PI);

    // Radial velocity (Doppler)
    const dx = drone.position.x - SENSOR_ORIGIN.x;
    const dy = drone.position.y - SENSOR_ORIGIN.y;
    const dz = drone.position.z - SENSOR_ORIGIN.z;
    const radialVelocity = (dx * drone.velocity.x + dy * drone.velocity.y + dz * drone.velocity.z) / dist;

    let confidence = clamp(snr * 0.3 * (1 - clutterFactor) + 0.15, 0, 1);
    confidence += gaussianNoise(0, 0.03);
    confidence = clamp(confidence, 0, 1);

    if (confidence < 0.1) continue;

    contacts.push({
      range: dist + gaussianNoise(0, dist * 0.02),
      azimuth: azimuth + gaussianNoise(0, 1),
      elevation: elevation + gaussianNoise(0, 1),
      velocity: radialVelocity + gaussianNoise(0, 0.5),
      rcs: rcs + gaussianNoise(0, rcs * 0.1),
      confidence,
      isClutter: false,
    });
  }

  // Generate clutter contacts
  const numClutter = Math.floor(clutterFactor * 10 * random());
  for (let i = 0; i < numClutter; i++) {
    contacts.push({
      range: random() * config.maxRange,
      azimuth: (random() - 0.5) * 360,
      elevation: (random() - 0.5) * 30,
      velocity: gaussianNoise(0, 2),
      rcs: random() * config.minDetectableRCS * 5,
      confidence: clamp(gaussianNoise(0.15, 0.1), 0.05, 0.3),
      isClutter: true,
    });
  }

  // Disturbances on radar
  for (const d of disturbances) {
    if (d.radarCrossSection < config.minDetectableRCS) continue;
    const dist = distance3D(SENSOR_ORIGIN, d.position);
    if (dist > config.maxRange) continue;

    const snr = (d.radarCrossSection * 1e6) / (dist ** 4 / 1e12);
    if (snr < 0.05) continue;

    const azimuth = azimuthBetween(SENSOR_ORIGIN, d.position) * (180 / Math.PI);
    const elevation = elevationBetween(SENSOR_ORIGIN, d.position) * (180 / Math.PI);
    const radialVelocity = velocityMagnitude(d.velocity) * (random() > 0.5 ? 1 : -1);

    if (random() < 0.3) {
      contacts.push({
        range: dist + gaussianNoise(0, dist * 0.03),
        azimuth: azimuth + gaussianNoise(0, 2),
        elevation: elevation + gaussianNoise(0, 2),
        velocity: radialVelocity + gaussianNoise(0, 1),
        rcs: d.radarCrossSection + gaussianNoise(0, 0.01),
        confidence: clamp(gaussianNoise(0.3, 0.15), 0.05, 0.6),
        isClutter: false,
      });
    }
  }

  return { sensorType: 'radar', timestamp, contacts };
}
