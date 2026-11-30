import { random } from '../random';
import {
  LidarConfig, LidarReading, LidarCluster,
  DroneState, Disturbance, EnvironmentConfig, Vec3
} from '../../types';
import { distance3D, gaussianNoise, clamp } from '../utils';

const SENSOR_ORIGIN: Vec3 = { x: 0, y: 0, z: 2 };

export function createDefaultLidarConfig(): LidarConfig {
  return {
    enabled: true,
    range: 800,
    noiseLevel: 0.1,
    pointDensity: 1000,
    angularResolution: 0.1,
    maxRange: 1000,
  };
}

export function simulateLidar(
  config: LidarConfig,
  drones: DroneState[],
  disturbances: Disturbance[],
  env: EnvironmentConfig,
  timestamp: number
): LidarReading {
  if (!config.enabled) {
    return { sensorType: 'lidar', timestamp, clusters: [] };
  }

  const clusters: LidarCluster[] = [];

  // Lidar is less affected by light conditions but affected by weather
  let weatherFactor = 1.0;
  if (env.weather === 'rain') weatherFactor = 0.6;
  if (env.weather === 'fog') weatherFactor = 0.3;

  const effectiveRange = config.maxRange * weatherFactor;

  for (const drone of drones) {
    const dist = distance3D(SENSOR_ORIGIN, drone.position);
    if (dist > effectiveRange) continue;

    // Number of returns depends on distance and drone size
    const angularCoverage = drone.config.size / dist;
    const expectedPoints = Math.floor(
      config.pointDensity * (angularCoverage / config.angularResolution) ** 2
    );

    if (expectedPoints < 2) continue;

    const actualPoints = Math.max(2, Math.floor(expectedPoints * (1 - config.noiseLevel * random())));

    // Bounding size with noise
    const sizeNoise = gaussianNoise(0, drone.config.size * 0.1);
    const boundingSize: Vec3 = {
      x: drone.config.size + sizeNoise,
      y: drone.config.size + sizeNoise,
      z: drone.config.size * 0.5 + gaussianNoise(0, 0.05),
    };

    let confidence = clamp(
      (actualPoints / 15) * (1 - dist / effectiveRange) * weatherFactor + 0.1,
      0, 1
    );
    confidence += gaussianNoise(0, 0.03);
    confidence = clamp(confidence, 0, 1);

    if (confidence < 0.1) continue;

    clusters.push({
      centroid: {
        x: drone.position.x + gaussianNoise(0, 1),
        y: drone.position.y + gaussianNoise(0, 1),
        z: drone.position.z + gaussianNoise(0, 0.5),
      },
      pointCount: actualPoints,
      boundingSize,
      confidence,
    });
  }

  // Disturbance clusters
  for (const d of disturbances) {
    if (d.type === 'noise') continue;
    const dist = distance3D(SENSOR_ORIGIN, d.position);
    if (dist > effectiveRange) continue;

    const angularCoverage = d.size / dist;
    const expectedPoints = Math.floor(
      config.pointDensity * (angularCoverage / config.angularResolution) ** 2
    );

    if (expectedPoints < 3) continue;

    if (random() < 0.15) {
      clusters.push({
        centroid: {
          x: d.position.x + gaussianNoise(0, 2),
          y: d.position.y + gaussianNoise(0, 2),
          z: d.position.z + gaussianNoise(0, 1),
        },
        pointCount: Math.max(2, Math.floor(expectedPoints * 0.5)),
        boundingSize: {
          x: d.size * 1.2,
          y: d.size * 1.2,
          z: d.size * 0.5,
        },
        confidence: clamp(gaussianNoise(0.25, 0.1), 0.05, 0.5),
      });
    }
  }

  // Random noise clusters (weather particles etc.)
  if (env.weather === 'rain' || env.weather === 'fog') {
    const noiseCount = Math.floor(random() * 3);
    for (let i = 0; i < noiseCount; i++) {
      clusters.push({
        centroid: {
          x: gaussianNoise(0, effectiveRange * 0.3),
          y: gaussianNoise(0, effectiveRange * 0.3),
          z: Math.abs(gaussianNoise(50, 50)),
        },
        pointCount: Math.floor(random() * 5) + 2,
        boundingSize: {
          x: gaussianNoise(2, 1),
          y: gaussianNoise(2, 1),
          z: gaussianNoise(1, 0.5),
        },
        confidence: clamp(gaussianNoise(0.1, 0.05), 0.02, 0.2),
      });
    }
  }

  return { sensorType: 'lidar', timestamp, clusters };
}
