import { random } from '../random';
import {
  ThermalConfig, ThermalReading, ThermalHotspot,
  DroneState, Disturbance, EnvironmentConfig, Vec3
} from '../../types';
import { distance3D, gaussianNoise, clamp, atmosphericAttenuation } from '../utils';

const SENSOR_ORIGIN: Vec3 = { x: 0, y: 0, z: 2 };

export function createDefaultThermalConfig(): ThermalConfig {
  return {
    enabled: true,
    range: 1000,
    noiseLevel: 0.15,
    sensitivity: 0.05,
    resolution: { x: 640, y: 480 },
  };
}

export function simulateThermal(
  config: ThermalConfig,
  drones: DroneState[],
  disturbances: Disturbance[],
  env: EnvironmentConfig,
  timestamp: number
): ThermalReading {
  if (!config.enabled) {
    return { sensorType: 'thermal', timestamp, hotspots: [] };
  }

  const hotspots: ThermalHotspot[] = [];

  // Thermal works better at night (higher contrast)
  let contrastBoost = 1.0;
  if (env.timeOfDay === 'night') contrastBoost = 1.5;
  else if (env.timeOfDay === 'dawn' || env.timeOfDay === 'dusk') contrastBoost = 1.2;

  // Rain reduces thermal effectiveness
  let weatherFactor = 1.0;
  if (env.weather === 'rain') weatherFactor = 0.6;
  if (env.weather === 'fog') weatherFactor = 0.5;

  for (const drone of drones) {
    const dist = distance3D(SENSOR_ORIGIN, drone.position);
    if (dist > config.range) continue;

    const thermalIntensity = drone.config.thermalSignature * contrastBoost * weatherFactor;
    if (thermalIntensity < config.sensitivity) continue;

    const attenuation = atmosphericAttenuation(dist, env.visibility, env.weather);
    const apparentIntensity = thermalIntensity * attenuation;

    // Size decreases with distance
    const apparentSize = clamp((drone.config.size / dist) * 100, 1, 50);

    let confidence = clamp(
      apparentIntensity * (1 - config.noiseLevel) * (1 - dist / config.range) + 0.1,
      0, 1
    );
    confidence += gaussianNoise(0, 0.03);
    confidence = clamp(confidence, 0, 1);

    if (confidence < 0.12) continue;

    // Project to 2D (simplified)
    const nx = (drone.position.x / config.range + 0.5) * config.resolution.x;
    const ny = (0.5 - drone.position.z / config.range) * config.resolution.y;

    hotspots.push({
      position: {
        x: clamp(nx + gaussianNoise(0, 5), 0, config.resolution.x),
        y: clamp(ny + gaussianNoise(0, 5), 0, config.resolution.y),
      },
      intensity: clamp(apparentIntensity + gaussianNoise(0, 0.05), 0, 1),
      size: apparentSize,
      confidence,
    });
  }

  // Disturbances generating thermal signatures
  for (const d of disturbances) {
    if (d.thermalSignature < config.sensitivity) continue;
    const dist = distance3D(SENSOR_ORIGIN, d.position);
    if (dist > config.range) continue;

    const apparent = d.thermalSignature * contrastBoost * weatherFactor *
      atmosphericAttenuation(dist, env.visibility, env.weather);

    if (apparent < config.sensitivity * 2) continue;

    // Some false positives from hot objects
    if (random() < 0.15) {
      const nx = (d.position.x / config.range + 0.5) * config.resolution.x;
      const ny = (0.5 - d.position.z / config.range) * config.resolution.y;

      hotspots.push({
        position: {
          x: clamp(nx + gaussianNoise(0, 8), 0, config.resolution.x),
          y: clamp(ny + gaussianNoise(0, 8), 0, config.resolution.y),
        },
        intensity: clamp(apparent + gaussianNoise(0, 0.1), 0, 1),
        size: (d.size / dist) * 80,
        confidence: clamp(gaussianNoise(0.3, 0.15), 0.1, 0.5),
      });
    }
  }

  return { sensorType: 'thermal', timestamp, hotspots };
}
