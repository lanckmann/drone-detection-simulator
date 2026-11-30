import { random } from '../random';
import {
  CameraConfig, CameraReading, CameraDetection,
  DroneState, Disturbance, EnvironmentConfig, Vec3
} from '../../types';
import {
  distance3D, gaussianNoise, clamp, atmosphericAttenuation, azimuthBetween, elevationBetween
} from '../utils';

const SENSOR_ORIGIN: Vec3 = { x: 0, y: 0, z: 2 }; // Camera mounted at 2m height

export function createDefaultCameraConfig(): CameraConfig {
  return {
    enabled: true,
    range: 1500,
    noiseLevel: 0.1,
    fov: 120,
    resolution: { x: 1920, y: 1080 },
    occlusionProbability: 0.05,
  };
}

export function simulateCamera(
  config: CameraConfig,
  drones: DroneState[],
  disturbances: Disturbance[],
  env: EnvironmentConfig,
  timestamp: number
): CameraReading {
  if (!config.enabled) {
    return { sensorType: 'camera', timestamp, detections: [] };
  }

  const detections: CameraDetection[] = [];
  const fovRad = (config.fov * Math.PI) / 180;

  // Visibility degradation factors
  let visibilityFactor = 1.0;
  if (env.timeOfDay === 'night') visibilityFactor *= 0.15;
  else if (env.timeOfDay === 'dawn' || env.timeOfDay === 'dusk') visibilityFactor *= 0.5;
  if (env.weather === 'fog') visibilityFactor *= 0.3;
  if (env.weather === 'rain') visibilityFactor *= 0.5;
  if (env.weather === 'backlight') visibilityFactor *= 0.4;

  // Process drones
  for (const drone of drones) {
    const dist = distance3D(SENSOR_ORIGIN, drone.position);
    if (dist > config.range * visibilityFactor) continue;

    // Check FOV
    // Signed azimuth: the sign says which side of the image the drone is on.
    // (Taking the absolute value here used to mirror every drone on the left
    // onto the right half of the picture.)
    const azimuth = azimuthBetween(SENSOR_ORIGIN, drone.position);
    if (Math.abs(azimuth) > fovRad / 2) continue;

    // Occlusion check
    if (random() < config.occlusionProbability) continue;

    // Calculate apparent pixel size based on distance and drone physical size
    const angularSize = drone.config.size / dist;
    const pixelSize = angularSize * (config.resolution.x / fovRad);

    // Detection confidence based on distance, visibility, size, noise
    const attenuation = atmosphericAttenuation(dist, env.visibility, env.weather);
    const sizeScore = clamp(pixelSize / 3, 0, 1); // Bigger = easier to detect
    const noiseEffect = 1 - config.noiseLevel * clamp(gaussianNoise(0.5, 0.2), 0, 1);

    let confidence = clamp(attenuation * sizeScore * visibilityFactor * noiseEffect + 0.1, 0, 1);
    confidence = clamp(confidence + gaussianNoise(0, 0.03), 0, 1);

    if (confidence < 0.1) continue;

    // Project to 2D bounding box (simplified projection)
    const elevation = elevationBetween(SENSOR_ORIGIN, drone.position);
    const bx = ((azimuth / fovRad + 0.5) * config.resolution.x) + gaussianNoise(0, 3);
    const by = ((0.5 - elevation / fovRad) * config.resolution.y) + gaussianNoise(0, 3);
    const bw = pixelSize + gaussianNoise(0, 2);
    const bh = pixelSize * 0.8 + gaussianNoise(0, 2);

    detections.push({
      boundingBox: {
        x: clamp(bx - bw / 2, 0, config.resolution.x),
        y: clamp(by - bh / 2, 0, config.resolution.y),
        w: Math.max(4, bw),
        h: Math.max(4, bh),
      },
      confidence,
      label: 'drone',
      pixelSize,
    });
  }

  // Process disturbances (potential false positives)
  for (const dist of disturbances) {
    if (dist.type === 'noise') continue; // No visual representation
    const d = distance3D(SENSOR_ORIGIN, dist.position);
    if (d > config.range * visibilityFactor * 0.8) continue;

    const azimuth = Math.abs(azimuthBetween(SENSOR_ORIGIN, dist.position));
    if (azimuth > fovRad / 2) continue;

    const angularSize = dist.size / d;
    const pixelSize = angularSize * (config.resolution.x / fovRad);
    if (pixelSize < 2) continue;

    // False positive probability depends on object type
    let fpProb = 0;
    let label = 'unknown';
    switch (dist.type) {
      case 'bird': fpProb = 0.25; label = 'bird'; break;
      case 'airplane': fpProb = 0.05; label = 'airplane'; break;
      case 'vehicle': fpProb = 0.02; label = 'vehicle'; break;
      case 'cloud': fpProb = 0.01; label = 'cloud'; break;
    }

    if (random() < fpProb) {
      const elevation = elevationBetween(SENSOR_ORIGIN, dist.position);
      const bx = (azimuth / fovRad + 0.5) * config.resolution.x;
      const by = (0.5 - elevation / fovRad) * config.resolution.y;

      detections.push({
        boundingBox: {
          x: clamp(bx - pixelSize / 2, 0, config.resolution.x),
          y: clamp(by - pixelSize / 2, 0, config.resolution.y),
          w: Math.max(4, pixelSize),
          h: Math.max(4, pixelSize * 0.7),
        },
        confidence: clamp(gaussianNoise(0.3, 0.15), 0.1, 0.6),
        label,
        pixelSize,
      });
    }
  }

  return { sensorType: 'camera', timestamp, detections };
}
