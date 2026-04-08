import { SimulationMetrics, SensorMetric, Detection, DroneState, SimulationEvent, Track } from '../types';
import { generateId, distance3D } from './utils';

export function createInitialMetrics(): SimulationMetrics {
  return {
    truePositives: 0,
    falsePositives: 0,
    falseNegatives: 0,
    trueNegatives: 0,
    detectionRate: 0,
    falsePositiveRate: 0,
    avgDetectionTime: 0,
    avgLocalizationError: 0,
    perSensorMetrics: {
      camera: createSensorMetric(),
      thermal: createSensorMetric(),
      acoustic: createSensorMetric(),
      radar: createSensorMetric(),
      lidar: createSensorMetric(),
    },
  };
}

function createSensorMetric(): SensorMetric {
  return {
    detections: 0,
    missedDetections: 0,
    falseAlarms: 0,
    avgConfidence: 0,
  };
}

export function updateMetrics(
  currentMetrics: SimulationMetrics,
  detections: Detection[],
  drones: DroneState[],
  tracks: Track[],
  timestamp: number
): { metrics: SimulationMetrics; events: SimulationEvent[] } {
  const metrics = { ...currentMetrics };
  const events: SimulationEvent[] = [];

  // Count true/false positives from fused detections
  let tp = 0;
  let fp = 0;
  let locErrors: number[] = [];
  let detectionTimes: number[] = [];

  for (const det of detections) {
    if (det.method !== 'fusion') continue;

    if (det.isTrue && det.droneId) {
      tp++;
      // Localization error
      const drone = drones.find(d => d.id === det.droneId);
      if (drone) {
        locErrors.push(distance3D(det.position, drone.position));
      }
    } else if (!det.isTrue) {
      fp++;
      events.push({
        id: `evt-${generateId()}`,
        timestamp,
        type: 'false_alarm',
        message: `Fausse alarme détectée (confiance: ${(det.confidence * 100).toFixed(0)}%)`,
        data: { position: det.position, confidence: det.confidence },
      });
    }
  }

  // False negatives: drones not detected by any fused detection
  const detectedDroneIds = new Set(
    detections.filter(d => d.method === 'fusion' && d.isTrue && d.droneId).map(d => d.droneId)
  );
  let fn = 0;
  for (const drone of drones) {
    if (!detectedDroneIds.has(drone.id)) {
      fn++;
    }
  }

  metrics.truePositives += tp;
  metrics.falsePositives += fp;
  metrics.falseNegatives += fn;

  // Detection rate
  const totalPossible = metrics.truePositives + metrics.falseNegatives;
  metrics.detectionRate = totalPossible > 0 ? metrics.truePositives / totalPossible : 0;

  // False positive rate
  const totalDetections = metrics.truePositives + metrics.falsePositives;
  metrics.falsePositiveRate = totalDetections > 0 ? metrics.falsePositives / totalDetections : 0;

  // Avg localization error
  if (locErrors.length > 0) {
    const newAvg = locErrors.reduce((a, b) => a + b, 0) / locErrors.length;
    metrics.avgLocalizationError = metrics.avgLocalizationError * 0.9 + newAvg * 0.1;
  }

  // Per-sensor metrics update
  for (const det of detections) {
    if (det.method === 'fusion') continue;
    for (const source of det.sensorSources) {
      const sm = metrics.perSensorMetrics[source];
      if (!sm) continue;
      sm.detections++;
      if (!det.isTrue) sm.falseAlarms++;
      sm.avgConfidence = sm.avgConfidence * 0.95 + det.confidence * 0.05;
    }
  }

  // Check for missed per sensor
  const sensorNames = ['camera', 'thermal', 'acoustic', 'radar', 'lidar'];
  for (const sensor of sensorNames) {
    const sensorDets = detections.filter(d => d.sensorSources.includes(sensor) && d.isTrue);
    const missedCount = drones.length - sensorDets.length;
    if (missedCount > 0 && metrics.perSensorMetrics[sensor]) {
      metrics.perSensorMetrics[sensor].missedDetections += Math.max(0, missedCount);
    }
  }

  // Generate events for new tracks
  for (const track of tracks) {
    if (track.detections.length === 1 && track.firstSeen === timestamp) {
      events.push({
        id: `evt-${generateId()}`,
        timestamp,
        type: 'new_track',
        message: `Nouvelle piste détectée: ${track.classification} (confiance: ${(track.confidence * 100).toFixed(0)}%)`,
        data: { trackId: track.id, position: track.currentPosition },
      });
    }
  }

  // Alert events for high-threat tracks
  for (const track of tracks) {
    if (track.isActive && (track.threatLevel === 'critical' || track.threatLevel === 'high')) {
      if (track.detections.length > 0 && track.detections[track.detections.length - 1].timestamp === timestamp) {
        events.push({
          id: `evt-${generateId()}`,
          timestamp,
          type: 'alert',
          message: `ALERTE: Menace ${track.threatLevel} - ${track.classification} à ${distance3D({ x: 0, y: 0, z: 0 }, track.currentPosition).toFixed(0)}m`,
          data: { trackId: track.id, threatLevel: track.threatLevel },
        });
      }
    }
  }

  return { metrics, events };
}

// Export simulation results as JSON
export function exportResults(
  metrics: SimulationMetrics,
  events: SimulationEvent[],
  tracks: Track[]
): string {
  return JSON.stringify({
    summary: {
      detectionRate: (metrics.detectionRate * 100).toFixed(1) + '%',
      falsePositiveRate: (metrics.falsePositiveRate * 100).toFixed(1) + '%',
      truePositives: metrics.truePositives,
      falsePositives: metrics.falsePositives,
      falseNegatives: metrics.falseNegatives,
      avgLocalizationError: metrics.avgLocalizationError.toFixed(1) + 'm',
      perSensor: metrics.perSensorMetrics,
    },
    tracks: tracks.map(t => ({
      id: t.id,
      classification: t.classification,
      threatLevel: t.threatLevel,
      confidence: t.confidence,
      firstSeen: t.firstSeen,
      lastSeen: t.lastSeen,
      trajectoryLength: t.trajectory.length,
    })),
    events: events.slice(-100),
    exportedAt: new Date().toISOString(),
  }, null, 2);
}
