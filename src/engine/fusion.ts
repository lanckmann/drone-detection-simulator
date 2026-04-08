import { Detection, SensorReading, Vec3 } from '../types';
import { generateId, distance3D, clamp } from './utils';

const FUSION_DISTANCE_THRESHOLD = 200; // meters

interface FusionCandidate {
  detections: Detection[];
  position: Vec3;
  confidence: number;
  sensorSources: Set<string>;
}

// Fuse detections from multiple sensors into consolidated detections
export function fuseDetections(
  individualDetections: Detection[],
  timestamp: number
): Detection[] {
  if (individualDetections.length === 0) return [];

  // Group detections by spatial proximity
  const candidates: FusionCandidate[] = [];

  for (const det of individualDetections) {
    let merged = false;

    for (const cand of candidates) {
      const dist = distance3D(cand.position, det.position);
      if (dist < FUSION_DISTANCE_THRESHOLD) {
        cand.detections.push(det);
        // Weighted average position
        const totalConf = cand.confidence + det.confidence;
        cand.position = {
          x: (cand.position.x * cand.confidence + det.position.x * det.confidence) / totalConf,
          y: (cand.position.y * cand.confidence + det.position.y * det.confidence) / totalConf,
          z: (cand.position.z * cand.confidence + det.position.z * det.confidence) / totalConf,
        };
        det.sensorSources.forEach(s => cand.sensorSources.add(s));
        // Boost confidence with multi-sensor agreement
        cand.confidence = clamp(totalConf * 1.1, 0, 1);
        merged = true;
        break;
      }
    }

    if (!merged) {
      candidates.push({
        detections: [det],
        position: { ...det.position },
        confidence: det.confidence,
        sensorSources: new Set(det.sensorSources),
      });
    }
  }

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
