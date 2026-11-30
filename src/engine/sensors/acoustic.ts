import { random } from '../random';
import {
  AcousticConfig, AcousticReading, AcousticSignal,
  DroneState, Disturbance, EnvironmentConfig, Vec3
} from '../../types';
import { distance3D, gaussianNoise, clamp, bearingDeg } from '../utils';

const SENSOR_ORIGIN: Vec3 = { x: 0, y: 0, z: 1 };

// Drone motor frequency signatures (Hz)
const DRONE_FREQUENCY_SIGNATURES: Record<string, [number, number]> = {
  micro: [4000, 8000],
  quadcopter: [2000, 6000],
  fast: [1500, 4000],
  autonomous: [2000, 5000],
  swarm: [3000, 7000],
};

export function createDefaultAcousticConfig(): AcousticConfig {
  return {
    enabled: true,
    range: 500,
    noiseLevel: 0.2,
    backgroundNoise: 0.3,
    frequencyRange: [100, 10000],
    directional: true,
  };
}

export function simulateAcoustic(
  config: AcousticConfig,
  drones: DroneState[],
  disturbances: Disturbance[],
  env: EnvironmentConfig,
  timestamp: number
): AcousticReading {
  if (!config.enabled) {
    return { sensorType: 'acoustic', timestamp, signals: [] };
  }

  const signals: AcousticSignal[] = [];
  const bgNoise = config.backgroundNoise + env.ambientNoise * 0.5;

  // Wind increases background noise
  const windNoiseFactor = clamp(env.windSpeed / 20, 0, 0.5);
  const effectiveBgNoise = clamp(bgNoise + windNoiseFactor, 0, 1);

  for (const drone of drones) {
    const dist = distance3D(SENSOR_ORIGIN, drone.position);
    if (dist > config.range) continue;

    // Sound intensity follows inverse square law
    const rawIntensity = drone.config.acousticLevel / (1 + (dist / 50) ** 2);
    const snr = rawIntensity / (effectiveBgNoise + 0.01);

    if (snr < 0.3) continue;

    const bearing = bearingDeg(SENSOR_ORIGIN, drone.position);
    const freqRange = DRONE_FREQUENCY_SIGNATURES[drone.config.type] || [2000, 5000];
    const freqPeak = freqRange[0] + random() * (freqRange[1] - freqRange[0]);

    // Confidence based on SNR and distance
    let confidence = clamp(snr * 0.5 * (1 - dist / config.range) + 0.1, 0, 1);
    confidence += gaussianNoise(0, 0.03);
    confidence = clamp(confidence, 0, 1);

    // Check if frequency is within sensor range
    const inFreqRange = freqPeak >= config.frequencyRange[0] && freqPeak <= config.frequencyRange[1];
    if (!inFreqRange) continue;

    signals.push({
      bearing: bearing + gaussianNoise(0, config.directional ? 3 : 15),
      intensity: clamp(rawIntensity + gaussianNoise(0, 0.05), 0, 1),
      frequencyPeak: freqPeak + gaussianNoise(0, 100),
      confidence,
      isDroneSignature: true,
    });
  }

  // Disturbance acoustic signatures
  for (const d of disturbances) {
    if (d.acousticSignature < 0.05) continue;
    const dist = distance3D(SENSOR_ORIGIN, d.position);
    if (dist > config.range) continue;

    const rawIntensity = d.acousticSignature / (1 + (dist / 50) ** 2);
    if (rawIntensity < effectiveBgNoise * 0.5) continue;

    if (random() < 0.2) {
      const bearing = bearingDeg(SENSOR_ORIGIN, d.position);
      signals.push({
        bearing: bearing + gaussianNoise(0, 10),
        intensity: clamp(rawIntensity + gaussianNoise(0, 0.1), 0, 1),
        frequencyPeak: d.type === 'bird' ? 3000 + gaussianNoise(0, 500)
          : d.type === 'vehicle' ? 500 + gaussianNoise(0, 200)
          : 1000 + gaussianNoise(0, 800),
        confidence: clamp(gaussianNoise(0.25, 0.15), 0.05, 0.5),
        isDroneSignature: false,
      });
    }
  }

  return { sensorType: 'acoustic', timestamp, signals };
}
