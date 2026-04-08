import { Track, DroneState, Vec3 } from '../types';
import {
  ClassificationResult, ClassificationFeatures, TargetCategory,
  JammingEffect, BirdState, RFReading, RFSignal
} from '../types/advanced';
import { generateId, clamp, velocityMagnitude, distance3D } from './utils';

// Advanced multi-criteria classification engine
export function classifyTarget(
  track: Track,
  drones: DroneState[],
  birds: BirdState[],
  rfReading: RFReading | null,
  jammingEffects: JammingEffect[],
  timestamp: number
): ClassificationResult {
  const features = extractFeatures(track, rfReading, jammingEffects);
  const probabilities = computeProbabilities(features);

  // Find best category
  let bestCategory: TargetCategory = 'unknown';
  let bestProb = 0;
  for (const [cat, prob] of Object.entries(probabilities) as [TargetCategory, number][]) {
    if (prob > bestProb) {
      bestProb = prob;
      bestCategory = cat;
    }
  }

  const justification = buildJustification(features, probabilities, bestCategory);

  // Threat level based on classification
  let threatLevel: ClassificationResult['threatLevel'] = 'none';
  if (bestCategory === 'jammer_drone') {
    threatLevel = track.confidence > 0.5 ? 'critical' : 'high';
  } else if (bestCategory === 'classic_drone') {
    threatLevel = track.confidence > 0.6 ? 'high' : 'medium';
  } else if (bestCategory === 'biomimetic_drone') {
    threatLevel = track.confidence > 0.5 ? 'high' : 'medium';
  } else if (bestCategory === 'real_bird') {
    threatLevel = 'none';
  } else {
    threatLevel = 'low';
  }

  return {
    targetId: track.id,
    timestamp,
    probabilities,
    bestCategory,
    confidence: bestProb,
    threatLevel,
    justification,
    features,
  };
}

function extractFeatures(
  track: Track,
  rfReading: RFReading | null,
  jammingEffects: JammingEffect[]
): ClassificationFeatures {
  const speed = velocityMagnitude(track.currentVelocity);
  const altitude = track.currentPosition.z;
  const dist = distance3D({ x: 0, y: 0, z: 0 }, track.currentPosition);

  // Check RF signal associated with this track
  let hasRFEmission = false;
  let rfSignalType = 'none';
  let jammingDetected = false;

  if (rfReading && rfReading.signals.length > 0) {
    // Find closest RF signal to track bearing
    const trackBearing = Math.atan2(track.currentPosition.x, track.currentPosition.y) * 180 / Math.PI;
    for (const sig of rfReading.signals) {
      const bearingDiff = Math.abs(sig.bearing - trackBearing);
      const normalizedDiff = Math.min(bearingDiff, 360 - bearingDiff);
      if (normalizedDiff < 20 && sig.confidence > 0.2) {
        hasRFEmission = true;
        rfSignalType = sig.protocol;
        if (sig.protocol === 'jamming_signal') {
          jammingDetected = true;
        }
        break;
      }
    }
  }

  // Check if track is affected by jamming
  if (jammingEffects.length > 0) {
    for (const eff of jammingEffects) {
      const effDist = distance3D(eff.position, track.currentPosition);
      if (effDist < eff.range * 0.3) {
        jammingDetected = true;
      }
    }
  }

  // Flight pattern analysis: bird-like vs drone-like
  let flightPatternScore = 0.5; // 0=bird-like, 1=drone-like
  if (track.trajectory.length > 5) {
    // Analyze trajectory smoothness and altitude variation
    let altitudeVariance = 0;
    let headingChanges = 0;
    for (let i = 1; i < Math.min(track.trajectory.length, 30); i++) {
      altitudeVariance += Math.abs(track.trajectory[i].z - track.trajectory[i - 1].z);
      const dx1 = track.trajectory[i].x - track.trajectory[i - 1].x;
      const dy1 = track.trajectory[i].y - track.trajectory[i - 1].y;
      if (i > 1) {
        const dx0 = track.trajectory[i - 1].x - track.trajectory[i - 2].x;
        const dy0 = track.trajectory[i - 1].y - track.trajectory[i - 2].y;
        const dot = dx0 * dx1 + dy0 * dy1;
        const mag = Math.sqrt((dx0 ** 2 + dy0 ** 2) * (dx1 ** 2 + dy1 ** 2));
        if (mag > 0) {
          const angle = Math.acos(clamp(dot / mag, -1, 1));
          if (angle > 0.2) headingChanges++;
        }
      }
    }
    const pts = Math.min(track.trajectory.length, 30);
    const avgAltVar = altitudeVariance / pts;
    const changeRate = headingChanges / pts;

    // Birds: more altitude variation, more heading changes
    if (avgAltVar > 2 && changeRate > 0.3) flightPatternScore = 0.2;
    else if (avgAltVar < 0.5 && changeRate < 0.1) flightPatternScore = 0.9;
    else flightPatternScore = clamp(0.5 + (0.5 - changeRate) * 0.5 - avgAltVar * 0.05, 0, 1);
  }

  // Wing flap detection approximation: fast periodic altitude oscillation at bird-like frequency
  let wingFlapDetected = false;
  if (track.trajectory.length > 10) {
    let oscillations = 0;
    let lastDirUp = true;
    for (let i = 1; i < Math.min(track.trajectory.length, 20); i++) {
      const dz = track.trajectory[i].z - track.trajectory[i - 1].z;
      const dirUp = dz > 0;
      if (dirUp !== lastDirUp) oscillations++;
      lastDirUp = dirUp;
    }
    wingFlapDetected = oscillations > 6; // Many altitude reversals = flapping
  }

  // Silhouette score: size-based heuristic
  // Drones tend to be more compact, birds more elongated/variable
  const sizeEstimate = estimateSizeFromTrack(track);
  let silhouetteScore = 0.5;
  if (sizeEstimate < 0.2) silhouetteScore = 0.3; // small = could be bird
  else if (sizeEstimate > 0.6) silhouetteScore = 0.8; // larger = likely drone

  // Thermal and acoustic from recent detections
  const recentDets = track.detections.slice(-5);
  const hasThermal = recentDets.some(d => d.sensorSources.includes('thermal'));
  const hasAcoustic = recentDets.some(d => d.sensorSources.includes('acoustic'));
  const thermalIntensity = hasThermal ? clamp(track.confidence * 0.7, 0, 1) : 0;
  const acousticProfile = hasAcoustic ? 'motor' : 'silent';

  const rcs = recentDets.some(d => d.sensorSources.includes('radar'))
    ? clamp(track.confidence * 0.02, 0, 0.1) : 0;

  return {
    hasRFEmission,
    rfSignalType,
    radarCrossSection: rcs,
    thermalIntensity,
    acousticProfile,
    flightPatternScore,
    sizeEstimate,
    speedEstimate: speed,
    altitudeEstimate: altitude,
    wingFlapDetected,
    jammingDetected,
    silhouetteScore,
  };
}

function estimateSizeFromTrack(track: Track): number {
  // Heuristic: use detection pixel sizes / lidar bounding if available
  const recentDets = track.detections.slice(-3);
  for (const det of recentDets) {
    if (det.classification.includes('small')) return 0.15;
    if (det.classification.includes('large')) return 0.8;
  }
  return 0.4; // default medium
}

function computeProbabilities(f: ClassificationFeatures): Record<TargetCategory, number> {
  let classicDrone = 0.25;
  let jammerDrone = 0.05;
  let biomimeticDrone = 0.10;
  let realBird = 0.30;
  let unknown = 0.30;

  // RF emission: birds never emit RF
  if (f.hasRFEmission) {
    realBird *= 0.02;
    biomimeticDrone *= 0.3; // biomimetics try to be RF-silent
    if (f.rfSignalType === 'jamming_signal') {
      jammerDrone += 0.5;
      classicDrone *= 0.3;
    } else {
      classicDrone += 0.3;
    }
    unknown *= 0.3;
  } else {
    classicDrone *= 0.4; // less likely without RF
    jammerDrone *= 0.2;
    realBird += 0.2;
    biomimeticDrone += 0.15;
  }

  // Jamming detected
  if (f.jammingDetected) {
    jammerDrone += 0.4;
    realBird *= 0.01;
    biomimeticDrone *= 0.2;
    classicDrone *= 0.5;
  }

  // Flight pattern
  if (f.flightPatternScore > 0.7) {
    classicDrone += 0.2;
    jammerDrone += 0.1;
    realBird *= 0.3;
  } else if (f.flightPatternScore < 0.3) {
    realBird += 0.2;
    biomimeticDrone += 0.15;
    classicDrone *= 0.5;
  }

  // Wing flap
  if (f.wingFlapDetected) {
    realBird += 0.15;
    biomimeticDrone += 0.1; // biomimetics also flap
    classicDrone *= 0.4;
    jammerDrone *= 0.3;
  }

  // Acoustic profile
  if (f.acousticProfile === 'motor') {
    classicDrone += 0.15;
    jammerDrone += 0.1;
    realBird *= 0.2;
    biomimeticDrone *= 0.5; // biomimetics are quiet
  } else {
    realBird += 0.1;
    biomimeticDrone += 0.1;
  }

  // Size
  if (f.sizeEstimate > 0.5) {
    classicDrone += 0.1;
    realBird *= 0.6; // large birds exist but less common
  } else if (f.sizeEstimate < 0.2) {
    realBird += 0.15;
    biomimeticDrone += 0.05;
  }

  // Speed: very fast = likely drone
  if (f.speedEstimate > 25) {
    classicDrone += 0.15;
    realBird *= 0.3;
  }

  // Silhouette
  if (f.silhouetteScore > 0.7) {
    classicDrone += 0.1;
    realBird *= 0.4;
  } else if (f.silhouetteScore < 0.3) {
    realBird += 0.1;
    biomimeticDrone += 0.1;
  }

  // Normalize
  const total = classicDrone + jammerDrone + biomimeticDrone + realBird + unknown;
  return {
    classic_drone: classicDrone / total,
    jammer_drone: jammerDrone / total,
    biomimetic_drone: biomimeticDrone / total,
    real_bird: realBird / total,
    unknown: unknown / total,
  };
}

function buildJustification(
  f: ClassificationFeatures,
  probs: Record<TargetCategory, number>,
  best: TargetCategory
): string[] {
  const reasons: string[] = [];

  if (f.hasRFEmission) {
    reasons.push(`Émission RF détectée (${f.rfSignalType})`);
  } else {
    reasons.push('Aucune émission RF');
  }

  if (f.jammingDetected) {
    reasons.push('Brouillage actif détecté → probable drone brouilleur');
  }

  if (f.wingFlapDetected) {
    reasons.push('Oscillation altitude détectée → battement d\'ailes probable');
  }

  if (f.flightPatternScore > 0.7) {
    reasons.push('Trajectoire régulière → comportement de drone');
  } else if (f.flightPatternScore < 0.3) {
    reasons.push('Trajectoire erratique → comportement aviaire');
  }

  if (f.acousticProfile === 'motor') {
    reasons.push('Signature acoustique moteur détectée');
  } else {
    reasons.push('Profil acoustique silencieux');
  }

  reasons.push(`Vitesse estimée: ${f.speedEstimate.toFixed(1)} m/s`);
  reasons.push(`Classification: ${CATEGORY_LABELS[best]} (${(probs[best] * 100).toFixed(0)}%)`);

  return reasons;
}

const CATEGORY_LABELS: Record<TargetCategory, string> = {
  classic_drone: 'Drone classique',
  jammer_drone: 'Drone brouilleur',
  biomimetic_drone: 'Drone biomimétique',
  real_bird: 'Oiseau réel',
  unknown: 'Inconnu',
};

export { CATEGORY_LABELS };
