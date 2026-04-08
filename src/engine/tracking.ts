import { Track, Detection, Vec3 } from '../types';
import { generateId, distance3D } from './utils';

const ASSOCIATION_THRESHOLD = 250; // meters
const TRACK_TIMEOUT = 5; // seconds before track is deactivated
const MIN_DETECTIONS_CONFIRM = 2;

export function initTracker(): Track[] {
  return [];
}

// Simple nearest-neighbor track association + Kalman-like update
export function updateTracks(
  existingTracks: Track[],
  newDetections: Detection[],
  timestamp: number,
  dt: number
): Track[] {
  const tracks = existingTracks.map(t => ({ ...t }));
  const unmatched: Detection[] = [];

  // Predict existing tracks forward
  for (const track of tracks) {
    track.predictedPosition = {
      x: track.currentPosition.x + track.currentVelocity.x * dt,
      y: track.currentPosition.y + track.currentVelocity.y * dt,
      z: track.currentPosition.z + track.currentVelocity.z * dt,
    };
  }

  // Associate detections to tracks (greedy nearest neighbor)
  const assignedDetections = new Set<number>();
  const assignedTracks = new Set<number>();

  // Build cost matrix
  const associations: { trackIdx: number; detIdx: number; dist: number }[] = [];
  for (let ti = 0; ti < tracks.length; ti++) {
    for (let di = 0; di < newDetections.length; di++) {
      const dist = distance3D(tracks[ti].predictedPosition, newDetections[di].position);
      if (dist < ASSOCIATION_THRESHOLD) {
        associations.push({ trackIdx: ti, detIdx: di, dist });
      }
    }
  }

  // Sort by distance and greedily assign
  associations.sort((a, b) => a.dist - b.dist);
  for (const assoc of associations) {
    if (assignedTracks.has(assoc.trackIdx) || assignedDetections.has(assoc.detIdx)) continue;
    assignedTracks.add(assoc.trackIdx);
    assignedDetections.add(assoc.detIdx);

    const track = tracks[assoc.trackIdx];
    const det = newDetections[assoc.detIdx];

    // Kalman-like update (simplified alpha-beta filter)
    const alpha = 0.6; // position smoothing
    const beta = 0.3;  // velocity smoothing

    const measuredVelocity: Vec3 = {
      x: (det.position.x - track.currentPosition.x) / Math.max(dt, 0.01),
      y: (det.position.y - track.currentPosition.y) / Math.max(dt, 0.01),
      z: (det.position.z - track.currentPosition.z) / Math.max(dt, 0.01),
    };

    track.currentPosition = {
      x: track.predictedPosition.x + alpha * (det.position.x - track.predictedPosition.x),
      y: track.predictedPosition.y + alpha * (det.position.y - track.predictedPosition.y),
      z: track.predictedPosition.z + alpha * (det.position.z - track.predictedPosition.z),
    };

    track.currentVelocity = {
      x: track.currentVelocity.x + beta * (measuredVelocity.x - track.currentVelocity.x),
      y: track.currentVelocity.y + beta * (measuredVelocity.y - track.currentVelocity.y),
      z: track.currentVelocity.z + beta * (measuredVelocity.z - track.currentVelocity.z),
    };

    track.heading = Math.atan2(track.currentVelocity.y, track.currentVelocity.x) * (180 / Math.PI);
    track.confidence = Math.min(1, track.confidence * 0.8 + det.confidence * 0.3);
    track.lastSeen = timestamp;
    track.isActive = true;
    track.detections.push(det);
    track.trajectory.push({ ...track.currentPosition });
    track.droneId = det.droneId || track.droneId;

    // Merge sensor sources
    const sources = new Set([...track.detections.slice(-5).flatMap(d => d.sensorSources)]);
    track.classification = det.classification;

    // Update threat level based on confidence and sensor count
    if (sources.size >= 3 && track.confidence > 0.6) {
      track.threatLevel = 'critical';
    } else if (sources.size >= 2 && track.confidence > 0.4) {
      track.threatLevel = 'high';
    } else if (track.confidence > 0.3) {
      track.threatLevel = 'medium';
    } else {
      track.threatLevel = 'low';
    }

    // Keep trajectory manageable
    if (track.trajectory.length > 300) {
      track.trajectory = track.trajectory.slice(-300);
    }
    if (track.detections.length > 50) {
      track.detections = track.detections.slice(-50);
    }
  }

  // Create new tracks from unmatched detections
  for (let di = 0; di < newDetections.length; di++) {
    if (assignedDetections.has(di)) continue;
    const det = newDetections[di];
    if (det.confidence < 0.25) continue;

    tracks.push({
      id: `trk-${generateId()}`,
      detections: [det],
      currentPosition: { ...det.position },
      currentVelocity: { ...det.velocity },
      heading: det.heading,
      confidence: det.confidence * 0.5,
      classification: det.classification,
      threatLevel: 'low',
      trajectory: [{ ...det.position }],
      firstSeen: timestamp,
      lastSeen: timestamp,
      isActive: true,
      predictedPosition: { ...det.position },
      droneId: det.droneId,
    });
  }

  // Deactivate stale tracks
  for (const track of tracks) {
    if (timestamp - track.lastSeen > TRACK_TIMEOUT) {
      track.isActive = false;
      track.confidence *= 0.9;
    }
  }

  // Remove very old inactive tracks
  return tracks.filter(t => t.isActive || timestamp - t.lastSeen < TRACK_TIMEOUT * 3);
}
