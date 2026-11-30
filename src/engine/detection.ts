import {
  Detection, SensorReading, CameraReading, ThermalReading,
  AcousticReading, RadarReading, LidarReading,
  DroneState, Vec3, DetectionMethod
} from '../types';
import { generateId, gaussianNoise, clamp } from './utils';

const SENSOR_ORIGIN: Vec3 = { x: 0, y: 0, z: 2 };

// Threshold-based detection from individual sensor readings
export function detectFromCamera(reading: CameraReading, timestamp: number): Detection[] {
  return reading.detections
    .filter(d => d.confidence > 0.2 && d.label === 'drone')
    .map(d => {
      // Estimate distance from pixel size: pixelSize = (droneSize / dist) * (resX / fovRad)
      // Assume average drone size ~0.5m, fov ~120° = 2.09 rad, resX = 1920
      // So dist ≈ 0.5 * (1920 / 2.09) / pixelSize ≈ 459 / pixelSize
      const estimatedDist = clamp(459 / (d.pixelSize + 0.5), 20, 2000);
      const fovRad = 2.09; // 120° in radians
      const angleX = ((d.boundingBox.x + d.boundingBox.w / 2) / 1920 - 0.5) * fovRad;
      // The camera model projects elevation with the same scale as azimuth
      // (elevation / fovRad of the image height), so it is read back the same way.
      // Multiplying by the 9:16 ratio here used to shrink every elevation to 56 %.
      const angleY = (0.5 - (d.boundingBox.y + d.boundingBox.h / 2) / 1080) * fovRad;

      return {
        id: `det-cam-${generateId()}`,
        timestamp,
        position: {
          x: Math.sin(angleX) * estimatedDist + gaussianNoise(0, estimatedDist * 0.05),
          y: Math.cos(angleX) * estimatedDist + gaussianNoise(0, estimatedDist * 0.05),
          z: Math.tan(angleY) * estimatedDist + SENSOR_ORIGIN.z + gaussianNoise(0, estimatedDist * 0.03),
        },
        velocity: { x: 0, y: 0, z: 0 },
        heading: 0,
        confidence: d.confidence,
        method: 'vision' as DetectionMethod,
        sensorSources: ['camera'],
        classification: 'drone',
        threatLevel: d.confidence > 0.7 ? 'high' : d.confidence > 0.4 ? 'medium' : 'low',
        isTrue: true,
      };
    });
}

export function detectFromThermal(reading: ThermalReading, timestamp: number): Detection[] {
  return reading.hotspots
    .filter(h => h.confidence > 0.2 && h.intensity > 0.15)
    .map(h => {
      // Thermal sensor projects drone at: nx = (pos.x / range + 0.5) * resX
      // Reverse: pos.x = (nx / resX - 0.5) * range
      const thermalRange = 1000; // matches ThermalConfig default range
      const estX = (h.position.x / 640 - 0.5) * thermalRange;
      const estZ = (0.5 - h.position.y / 480) * thermalRange;
      // Distance estimate from size: larger apparent size = closer
      const estimatedDist = clamp(100 / (h.size + 0.5), 20, thermalRange);

      return {
        id: `det-thm-${generateId()}`,
        timestamp,
        position: {
          x: estX + gaussianNoise(0, estimatedDist * 0.08),
          y: estimatedDist + gaussianNoise(0, estimatedDist * 0.08),
          z: estZ + SENSOR_ORIGIN.z + gaussianNoise(0, estimatedDist * 0.05),
        },
        velocity: { x: 0, y: 0, z: 0 },
        heading: 0,
        confidence: h.confidence * 0.9,
        method: 'threshold' as DetectionMethod,
        sensorSources: ['thermal'],
        classification: 'thermal_target',
        threatLevel: h.confidence > 0.6 ? 'medium' : 'low',
        isTrue: true,
      };
    });
}

export function detectFromAcoustic(reading: AcousticReading, timestamp: number): Detection[] {
  return reading.signals
    .filter(s => s.confidence > 0.25 && s.isDroneSignature)
    .map(s => {
      const bearingRad = (s.bearing * Math.PI) / 180;
      // Higher intensity = closer. Scale to acoustic sensor range (500m)
      const estimatedDist = clamp(500 * (1 - s.intensity * 0.8), 20, 500);

      return {
        id: `det-aco-${generateId()}`,
        timestamp,
        position: {
          x: Math.sin(bearingRad) * estimatedDist + gaussianNoise(0, estimatedDist * 0.1),
          y: Math.cos(bearingRad) * estimatedDist + gaussianNoise(0, estimatedDist * 0.1),
          z: 80 + gaussianNoise(0, 20),
        },
        velocity: { x: 0, y: 0, z: 0 },
        heading: s.bearing,
        confidence: s.confidence * 0.8,
        method: 'classification' as DetectionMethod,
        sensorSources: ['acoustic'],
        classification: s.isDroneSignature ? 'drone_acoustic' : 'unknown_acoustic',
        threatLevel: 'low',
        isTrue: s.isDroneSignature,
      };
    });
}

export function detectFromRadar(reading: RadarReading, timestamp: number): Detection[] {
  return reading.contacts
    .filter(c => c.confidence > 0.2 && !c.isClutter)
    .map(c => {
      const azRad = (c.azimuth * Math.PI) / 180;
      const elRad = (c.elevation * Math.PI) / 180;
      const hDist = c.range * Math.cos(elRad);

      return {
        id: `det-rad-${generateId()}`,
        timestamp,
        position: {
          x: Math.sin(azRad) * hDist + gaussianNoise(0, c.range * 0.02),
          y: Math.cos(azRad) * hDist + gaussianNoise(0, c.range * 0.02),
          z: c.range * Math.sin(elRad) + SENSOR_ORIGIN.z + gaussianNoise(0, 2),
        },
        velocity: {
          x: c.velocity * Math.sin(azRad),
          y: c.velocity * Math.cos(azRad),
          z: 0,
        },
        heading: c.azimuth,
        confidence: c.confidence,
        method: 'threshold' as DetectionMethod,
        sensorSources: ['radar'],
        classification: c.rcs < 0.05 ? 'small_target' : 'large_target',
        threatLevel: c.confidence > 0.6 ? 'high' : 'medium',
        isTrue: !c.isClutter,
      };
    });
}

export function detectFromLidar(reading: LidarReading, timestamp: number): Detection[] {
  return reading.clusters
    .filter(c => c.confidence > 0.2 && c.pointCount >= 3)
    .map(c => ({
      id: `det-lid-${generateId()}`,
      timestamp,
      position: { ...c.centroid },
      velocity: { x: 0, y: 0, z: 0 },
      heading: 0,
      confidence: c.confidence,
      method: 'threshold' as DetectionMethod,
      sensorSources: ['lidar'],
      classification: c.boundingSize.x < 2 ? 'small_object' : 'large_object',
      threatLevel: c.confidence > 0.5 ? 'medium' : 'low',
      isTrue: true,
    }));
}

// Process all sensor readings and produce individual detections
export function processAllDetections(readings: SensorReading[], timestamp: number): Detection[] {
  const allDetections: Detection[] = [];

  for (const reading of readings) {
    switch (reading.sensorType) {
      case 'camera':
        allDetections.push(...detectFromCamera(reading, timestamp));
        break;
      case 'thermal':
        allDetections.push(...detectFromThermal(reading, timestamp));
        break;
      case 'acoustic':
        allDetections.push(...detectFromAcoustic(reading, timestamp));
        break;
      case 'radar':
        allDetections.push(...detectFromRadar(reading, timestamp));
        break;
      case 'lidar':
        allDetections.push(...detectFromLidar(reading, timestamp));
        break;
    }
  }

  return allDetections;
}

// Tag detections with ground truth by matching against actual drones
export function tagGroundTruth(
  detections: Detection[],
  drones: DroneState[],
  matchThreshold: number = 250
): Detection[] {
  return detections.map(det => {
    let bestMatch: DroneState | null = null;
    let bestDist = Infinity;

    for (const drone of drones) {
      const dx = det.position.x - drone.position.x;
      const dy = det.position.y - drone.position.y;
      const dz = det.position.z - drone.position.z;
      const dist = Math.sqrt(dx ** 2 + dy ** 2 + dz ** 2);

      if (dist < bestDist && dist < matchThreshold) {
        bestDist = dist;
        bestMatch = drone;
      }
    }

    return {
      ...det,
      isTrue: bestMatch !== null,
      droneId: bestMatch?.id,
    };
  });
}
