import { Detection, SensorReading, Vec3 } from '../types';
import { generateId, distance3D, clamp } from './utils';

const FUSION_DISTANCE_THRESHOLD = 200; // meters

interface FusionCandidate {
  detections: Detection[];
  position: Vec3;
  confidence: number;
  sensorSources: Set<string>;
}

const RANGING_SENSORS = new Set(['radar', 'lidar']);
const DEG = Math.PI / 180;

function isRanged(det: Detection): boolean {
  return det.sensorSources.some(s => RANGING_SENSORS.has(s));
}

function azimuthOf(p: Vec3): number {
  return Math.atan2(p.x, p.y);
}

function elevationOf(p: Vec3): number {
  return Math.atan2(p.z, Math.hypot(p.x, p.y));
}

function angleDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % (2 * Math.PI);
  return d > Math.PI ? 2 * Math.PI - d : d;
}

// How badly an angle-only detection disagrees with a position, on the axes its sensor
// measures. Below 1 means "same object"; each gate is a few times the sensor's noise.
function mismatch(det: Detection, position: Vec3): number {
  const source = det.sensorSources[0];
  if (source === 'camera') {
    // Camera: direction (azimuth and elevation) is good, range is a guess.
    return Math.max(
      angleDiff(azimuthOf(det.position), azimuthOf(position)) / (8 * DEG),
      angleDiff(elevationOf(det.position), elevationOf(position)) / (8 * DEG),
    );
  }
  if (source === 'thermal') {
    // Thermal: lateral offset and height are good, depth is a guess.
    // Its noise grows with the guessed depth (8 % laterally, 5 % in height), which can
    // reach 1000 m: the gates are three standard deviations at that range.
    return Math.max(
      Math.abs(det.position.x - position.x) / 240,
      Math.abs(det.position.z - position.z) / 150,
    );
  }
  if (source === 'acoustic') {
    // Acoustic: bearing only, and a coarse one.
    return angleDiff(azimuthOf(det.position), azimuthOf(position)) / (25 * DEG);
  }
  return distance3D(det.position, position) / FUSION_DISTANCE_THRESHOLD;
}

function addByPosition(candidates: FusionCandidate[], det: Detection): void {
  for (const cand of candidates) {
    if (distance3D(cand.position, det.position) < FUSION_DISTANCE_THRESHOLD) {
      cand.detections.push(det);
      const totalConf = cand.confidence + det.confidence;
      cand.position = {
        x: (cand.position.x * cand.confidence + det.position.x * det.confidence) / totalConf,
        y: (cand.position.y * cand.confidence + det.position.y * det.confidence) / totalConf,
        z: (cand.position.z * cand.confidence + det.position.z * det.confidence) / totalConf,
      };
      det.sensorSources.forEach(s => cand.sensorSources.add(s));
      // Boost confidence with multi-sensor agreement
      cand.confidence = clamp(totalConf * 1.1, 0, 1);
      return;
    }
  }
  candidates.push({
    detections: [det],
    position: { ...det.position },
    confidence: det.confidence,
    sensorSources: new Set(det.sensorSources),
  });
}

// Fuse detections from multiple sensors into consolidated detections
export function fuseDetections(
  individualDetections: Detection[],
  timestamp: number
): Detection[] {
  if (individualDetections.length === 0) return [];

  // Radar and lidar measure range. Camera, thermal and acoustic do not: they only guess
  // it from apparent size or loudness, so their 3D position can be hundreds of metres
  // off. Comparing positions would then split one drone into several objects.
  // So: range-measuring detections are grouped by position first, and each of the
  // others is attached to a group by the quantities its sensor does measure well.
  const ranged = individualDetections.filter(isRanged);
  const angleOnly = individualDetections.filter(d => !isRanged(d));

  const candidates: FusionCandidate[] = [];
  for (const det of ranged) addByPosition(candidates, det);

  const leftovers: Detection[] = [];
  for (const det of angleOnly) {
    let best: FusionCandidate | null = null;
    let bestScore = 1;
    for (const cand of candidates) {
      const score = mismatch(det, cand.position);
      if (score < bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    if (best) {
      // Corroborates the object, but must not drag its position.
      best.detections.push(det);
      det.sensorSources.forEach(s => best!.sensorSources.add(s));
      best.confidence = clamp((best.confidence + det.confidence) * 1.1, 0, 1);
    } else {
      leftovers.push(det);
    }
  }

  // With no radar or lidar contact to anchor to, fall back to grouping by position.
  const unanchored: FusionCandidate[] = [];
  for (const det of leftovers) addByPosition(unanchored, det);
  candidates.push(...unanchored);

  // Convert fusion candidates to consolidated detections
  return candidates.map(cand => {
    const sensorSources = Array.from(cand.sensorSources);
    const sensorCount = sensorSources.length;

    // Confidence boost from multi-sensor corroboration
    let fusedConfidence = cand.confidence;
    if (sensorCount >= 4) fusedConfidence = clamp(fusedConfidence * 1.4, 0, 0.99);
    else if (sensorCount >= 3) fusedConfidence = clamp(fusedConfidence * 1.25, 0, 0.97);
    else if (sensorCount >= 2) fusedConfidence = clamp(fusedConfidence * 1.15, 0, 0.95);

    // Average velocity from detections that have it
    const vels = cand.detections.filter(d =>
      d.velocity.x !== 0 || d.velocity.y !== 0 || d.velocity.z !== 0
    );
    const avgVelocity: Vec3 = vels.length > 0 ? {
      x: vels.reduce((s, d) => s + d.velocity.x, 0) / vels.length,
      y: vels.reduce((s, d) => s + d.velocity.y, 0) / vels.length,
      z: vels.reduce((s, d) => s + d.velocity.z, 0) / vels.length,
    } : { x: 0, y: 0, z: 0 };

    // Best classification from highest confidence sub-detection
    const bestDet = cand.detections.reduce((a, b) => a.confidence > b.confidence ? a : b);

    // Determine threat level
    let threatLevel: Detection['threatLevel'] = 'low';
    if (fusedConfidence > 0.7 && sensorCount >= 3) threatLevel = 'critical';
    else if (fusedConfidence > 0.5 && sensorCount >= 2) threatLevel = 'high';
    else if (fusedConfidence > 0.3) threatLevel = 'medium';

    // Is this a true detection? Majority vote
    const trueVotes = cand.detections.filter(d => d.isTrue).length;
    const isTrue = trueVotes > cand.detections.length / 2;

    return {
      id: `det-fused-${generateId()}`,
      timestamp,
      position: cand.position,
      velocity: avgVelocity,
      heading: bestDet.heading,
      confidence: fusedConfidence,
      method: 'fusion' as const,
      sensorSources,
      classification: bestDet.classification,
      threatLevel,
      isTrue,
      droneId: bestDet.droneId,
    };
  });
}
