import { random } from '../random';
import { DroneState, Vec3 } from '../../types';
import {
  RFSensorConfig, RFReading, RFSignal, JammingIndicator,
  JammerDroneState, JammingEffect, BirdState
} from '../../types/advanced';
import { distance3D, gaussianNoise, clamp, bearingDeg } from '../utils';

const SENSOR_ORIGIN: Vec3 = { x: 0, y: 0, z: 2 };

export function createDefaultRFConfig(): RFSensorConfig {
  return {
    enabled: false, // Off by default (optional sensor)
    range: 2000,
    noiseLevel: 0.15,
    sensitivityDbm: -90,
    frequencyBands: [
      { name: '2.4GHz', centerFreqMHz: 2400, bandwidthMHz: 100 },
      { name: '5.8GHz', centerFreqMHz: 5800, bandwidthMHz: 150 },
      { name: '900MHz', centerFreqMHz: 900, bandwidthMHz: 50 },
    ],
    directionFinding: true,
    directionAccuracy: 5,
    jammingDetection: true,
  };
}

export function simulateRF(
  config: RFSensorConfig,
  drones: DroneState[],
  jammerDrones: JammerDroneState[],
  jammingEffects: JammingEffect[],
  birds: BirdState[],
  timestamp: number
): RFReading {
  if (!config.enabled) {
    return {
      sensorType: 'rf',
      timestamp,
      signals: [],
      jammingIndicators: [],
      noiseFloor: -100,
    };
  }

  const signals: RFSignal[] = [];
  const jammingIndicators: JammingIndicator[] = [];

  // Base noise floor, elevated by jamming
  let noiseFloor = -95 + gaussianNoise(0, 2);
  const broadbandJamming = jammingEffects.filter(e => e.affectedSensor === 'rf');
  if (broadbandJamming.length > 0) {
    const worstDeg = Math.min(...broadbandJamming.map(e => e.degradationFactor));
    noiseFloor += (1 - worstDeg) * 40; // Jamming raises noise floor
  }

  // Process regular drones (non-jammer)
  for (const drone of drones) {
    const dist = distance3D(SENSOR_ORIGIN, drone.position);
    if (dist > config.range) continue;

    if (drone.config.rfEmission && drone.config.rfPower > 0) {
      // RF signal strength: decreases with distance²
      const pathLoss = 20 * Math.log10(Math.max(1, dist)) + 20;
      const signalStrength = clamp(
        (drone.config.rfPower * 50 - pathLoss + gaussianNoise(0, 3)) / 50,
        0, 1
      );

      if (signalStrength < 0.05) continue;

      const bearing = bearingDeg(SENSOR_ORIGIN, drone.position);
      const bearingNoise = config.directionFinding
        ? gaussianNoise(0, config.directionAccuracy)
        : gaussianNoise(0, 45);

      // Determine protocol based on drone type
      let protocol = 'unknown';
      if (drone.config.type === 'quadcopter' || drone.config.type === 'fast') protocol = '2.4ghz_proprietary';
      else if (drone.config.type === 'micro') protocol = 'wifi';
      else if (drone.config.type === 'swarm') protocol = 'mesh_network';

      signals.push({
        frequencyMHz: 2400 + gaussianNoise(0, 50),
        signalStrength,
        bearing: bearing + bearingNoise,
        bearingConfidence: config.directionFinding ? clamp(0.7 - dist / config.range * 0.5, 0.2, 0.9) : 0.1,
        isControlLink: drone.config.rfEmission,
        isAutonomous: !drone.config.rfEmission,
        protocol,
        confidence: clamp(signalStrength * 1.5 * (1 - config.noiseLevel), 0, 1),
      });
    } else {
      // Autonomous drone: no RF emission - harder to detect via RF
      // Might still detect minimal electronic noise at very close range
      if (dist < 100 && random() < 0.05) {
        signals.push({
          frequencyMHz: gaussianNoise(2400, 200),
          signalStrength: clamp(gaussianNoise(0.05, 0.02), 0, 0.15),
          bearing: bearingDeg(SENSOR_ORIGIN, drone.position) + gaussianNoise(0, 20),
          bearingConfidence: 0.1,
          isControlLink: false,
          isAutonomous: true,
          protocol: 'none',
          confidence: clamp(gaussianNoise(0.1, 0.05), 0, 0.25),
        });
      }
    }
  }

  // Process jammer drones: strong RF emitters with anomalous signatures
  for (const jammer of jammerDrones) {
    if (!jammer.jammingActive) continue;
    const dist = distance3D(SENSOR_ORIGIN, jammer.position);
    if (dist > config.range) continue;

    const pathLoss = 20 * Math.log10(Math.max(1, dist)) + 20;
    const signalStrength = clamp(
      (jammer.jammingConfig.power * 70 - pathLoss + gaussianNoise(0, 2)) / 50,
      0, 1
    );

    if (signalStrength > 0.1) {
      const bearing = bearingDeg(SENSOR_ORIGIN, jammer.position);

      // Strong broadband emission = anomalous
      signals.push({
        frequencyMHz: jammer.jammingConfig.type === 'gps' ? 1575 : 2400 + gaussianNoise(0, 500),
        signalStrength,
        bearing: bearing + gaussianNoise(0, config.directionAccuracy),
        bearingConfidence: config.directionFinding ? 0.8 : 0.15,
        isControlLink: false,
        isAutonomous: false,
        protocol: 'jamming_signal',
        confidence: clamp(signalStrength * 1.2, 0, 1),
      });
    }
  }

  // Generate jamming indicators
  if (config.jammingDetection) {
    for (const jammer of jammerDrones) {
      if (!jammer.jammingActive) continue;
      const dist = distance3D(SENSOR_ORIGIN, jammer.position);
      if (dist > jammer.jammingConfig.range * 1.5) continue;

      const severity = clamp(
        jammer.jammingConfig.power * (1 - dist / (jammer.jammingConfig.range * 1.5)),
        0, 1
      );

      if (severity > 0.1) {
        jammingIndicators.push({
          band: jammer.jammingConfig.affectedBands[0] || 'unknown',
          severity,
          type: random() < 0.7 ? jammer.jammingConfig.type : 'unknown',
          estimatedBearing: bearingDeg(SENSOR_ORIGIN, jammer.position) + gaussianNoise(0, 8),
          estimatedRange: dist + gaussianNoise(0, dist * 0.2),
          confidence: clamp(severity * 0.8 + gaussianNoise(0, 0.1), 0.1, 0.95),
        });
      }
    }
  }

  // Birds produce zero RF (useful for classification: no RF = maybe bird)
  // No signals generated for birds

  return {
    sensorType: 'rf',
    timestamp,
    signals,
    jammingIndicators,
    noiseFloor: clamp(noiseFloor / 100 + 0.5, 0, 1), // normalize for display
  };
}
