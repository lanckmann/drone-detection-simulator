import { DroneState, Track, Detection } from '../types';
import {
  AdvancedMetrics, JammerDroneState, BiomimeticDroneState,
  BirdState, InterceptionMission, InterceptionAction,
  ClassificationResult, TargetCategory, JammingEffect
} from '../types/advanced';

export function createInitialAdvancedMetrics(): AdvancedMetrics {
  return {
    birdDroneConfusionRate: 0,
    droneBirdConfusionRate: 0,
    biomimeticDetectionRate: 0,
    biomimeticMissRate: 0,
    jammerDetectionRate: 0,
    jammerIdentificationRate: 0,
    avgJammingImpact: 0,
    rfDetectionRate: 0,
    noRfDetectionRate: 0,
    rfGainFactor: 1,
    silentDroneDetectionRate: 0,
    robustnessUnderJamming: 0,
    sensorDegradationMap: {},
    interceptionSuccessRate: 0,
    avgInterceptionTime: 0,
    avgReactionTime: 0,
    interceptionsByAction: {
      alert_reinforced: { attempts: 0, successes: 0 },
      pursuit: { attempts: 0, successes: 0 },
      lock_on: { attempts: 0, successes: 0 },
      defender_launch: { attempts: 0, successes: 0 },
      electronic_neutralization: { attempts: 0, successes: 0 },
      mission_abort: { attempts: 0, successes: 0 },
    },
    classificationAccuracy: 0,
    perCategoryAccuracy: {
      classic_drone: { correct: 0, total: 0 },
      jammer_drone: { correct: 0, total: 0 },
      biomimetic_drone: { correct: 0, total: 0 },
      real_bird: { correct: 0, total: 0 },
      unknown: { correct: 0, total: 0 },
    },
  };
}

export function updateAdvancedMetrics(
  current: AdvancedMetrics,
  drones: DroneState[],
  jammerDrones: JammerDroneState[],
  birds: BirdState[],
  tracks: Track[],
  classifications: ClassificationResult[],
  missions: InterceptionMission[],
  jammingEffects: JammingEffect[],
  rfEnabled: boolean,
  detections: Detection[]
): AdvancedMetrics {
  const m = { ...current };

  // Deep copy nested objects
  m.interceptionsByAction = { ...current.interceptionsByAction };
  for (const key of Object.keys(m.interceptionsByAction) as InterceptionAction[]) {
    m.interceptionsByAction[key] = { ...current.interceptionsByAction[key] };
  }
  m.perCategoryAccuracy = { ...current.perCategoryAccuracy };
  for (const key of Object.keys(m.perCategoryAccuracy) as TargetCategory[]) {
    m.perCategoryAccuracy[key] = { ...current.perCategoryAccuracy[key] };
  }
  m.sensorDegradationMap = { ...current.sensorDegradationMap };

  const activeTracks = tracks.filter(t => t.isActive);

  // === Classification accuracy ===
  for (const cls of classifications) {
    const track = tracks.find(t => t.id === cls.targetId);
    if (!track) continue;

    // Determine ground truth category
    const groundTruth = getGroundTruthCategory(track, drones, jammerDrones, birds);
    if (!groundTruth) continue;

    m.perCategoryAccuracy[groundTruth].total++;
    if (cls.bestCategory === groundTruth) {
      m.perCategoryAccuracy[groundTruth].correct++;
    }

    // Bird/drone confusion
    if (groundTruth === 'real_bird' && (cls.bestCategory === 'classic_drone' || cls.bestCategory === 'biomimetic_drone')) {
      // Bird misclassified as drone
    }
    if ((groundTruth === 'classic_drone' || groundTruth === 'biomimetic_drone') && cls.bestCategory === 'real_bird') {
      // Drone misclassified as bird
    }
  }

  // Compute classification accuracy
  let totalCorrect = 0;
  let totalClassified = 0;
  for (const cat of Object.values(m.perCategoryAccuracy)) {
    totalCorrect += cat.correct;
    totalClassified += cat.total;
  }
  m.classificationAccuracy = totalClassified > 0 ? totalCorrect / totalClassified : 0;

  // === Bird/drone confusion ===
  const birdCls = classifications.filter(c => {
    const gt = getGroundTruthCategoryById(c.targetId, tracks, drones, jammerDrones, birds);
    return gt === 'real_bird';
  });
  const birdAsDrone = birdCls.filter(c => c.bestCategory !== 'real_bird' && c.bestCategory !== 'unknown').length;
  m.birdDroneConfusionRate = birdCls.length > 0 ? birdAsDrone / birdCls.length : 0;

  const droneCls = classifications.filter(c => {
    const gt = getGroundTruthCategoryById(c.targetId, tracks, drones, jammerDrones, birds);
    return gt === 'classic_drone' || gt === 'biomimetic_drone' || gt === 'jammer_drone';
  });
  const droneAsBird = droneCls.filter(c => c.bestCategory === 'real_bird').length;
  m.droneBirdConfusionRate = droneCls.length > 0 ? droneAsBird / droneCls.length : 0;

  // === Biomimetic detection ===
  const biomimeticDrones = drones.filter(d => d.config.type === 'biomimetic');
  if (biomimeticDrones.length > 0) {
    const detectedBiomimetics = biomimeticDrones.filter(bd =>
      activeTracks.some(t => t.droneId === bd.id)
    ).length;
    m.biomimeticDetectionRate = m.biomimeticDetectionRate * 0.9 + (detectedBiomimetics / biomimeticDrones.length) * 0.1;
    m.biomimeticMissRate = 1 - m.biomimeticDetectionRate;
  }

  // === Jammer detection ===
  if (jammerDrones.length > 0) {
    const detectedJammers = jammerDrones.filter(j =>
      activeTracks.some(t => t.droneId === j.id)
    ).length;
    m.jammerDetectionRate = m.jammerDetectionRate * 0.9 + (detectedJammers / jammerDrones.length) * 0.1;

    const identifiedJammers = jammerDrones.filter(j => {
      const track = activeTracks.find(t => t.droneId === j.id);
      return track?.classificationResult?.bestCategory === 'jammer_drone';
    }).length;
    m.jammerIdentificationRate = m.jammerIdentificationRate * 0.9 + (identifiedJammers / jammerDrones.length) * 0.1;
  }

  // === Jamming impact ===
  if (jammingEffects.length > 0) {
    const avgDeg = jammingEffects.reduce((s, e) => s + (1 - e.degradationFactor), 0) / jammingEffects.length;
    m.avgJammingImpact = m.avgJammingImpact * 0.9 + avgDeg * 0.1;

    // Sensor degradation map
    const sensorDeg: Record<string, number[]> = {};
    for (const eff of jammingEffects) {
      if (!sensorDeg[eff.affectedSensor]) sensorDeg[eff.affectedSensor] = [];
      sensorDeg[eff.affectedSensor].push(1 - eff.degradationFactor);
    }
    for (const [sensor, degs] of Object.entries(sensorDeg)) {
      m.sensorDegradationMap[sensor] = degs.reduce((a, b) => a + b, 0) / degs.length;
    }

    // Robustness: detection rate under jamming
    const allDrones = [...drones, ...jammerDrones];
    const detected = allDrones.filter(d => activeTracks.some(t => t.droneId === d.id)).length;
    m.robustnessUnderJamming = allDrones.length > 0 ? detected / allDrones.length : 0;
  }

  // === RF metrics ===
  const allDronesForRF = drones;
  const rfDetected = allDronesForRF.filter(d => d.config.rfEmission && activeTracks.some(t => t.droneId === d.id)).length;
  const rfTotal = allDronesForRF.filter(d => d.config.rfEmission).length;
  if (rfEnabled && rfTotal > 0) {
    m.rfDetectionRate = m.rfDetectionRate * 0.9 + (rfDetected / rfTotal) * 0.1;
  }

  const silentDrones = allDronesForRF.filter(d => !d.config.rfEmission);
  if (silentDrones.length > 0) {
    const silentDetected = silentDrones.filter(d => activeTracks.some(t => t.droneId === d.id)).length;
    m.silentDroneDetectionRate = m.silentDroneDetectionRate * 0.9 + (silentDetected / silentDrones.length) * 0.1;
  }

  m.rfGainFactor = m.noRfDetectionRate > 0 ? m.rfDetectionRate / m.noRfDetectionRate : 1;

  // === Interception metrics ===
  const completedMissions = missions.filter(mi => mi.endTime !== undefined);
  if (completedMissions.length > 0) {
    const successes = completedMissions.filter(mi => mi.outcome === 'neutralized').length;
    m.interceptionSuccessRate = successes / completedMissions.length;

    const times = completedMissions
      .filter(mi => mi.endTime)
      .map(mi => mi.endTime! - mi.startTime);
    m.avgInterceptionTime = times.reduce((a, b) => a + b, 0) / times.length;

    m.avgReactionTime = completedMissions.reduce((a, mi) => a + mi.reactionTime, 0) / completedMissions.length;

    // Per-action stats
    for (const mi of completedMissions) {
      if (m.interceptionsByAction[mi.action]) {
        m.interceptionsByAction[mi.action].attempts++;
        if (mi.outcome === 'neutralized') {
          m.interceptionsByAction[mi.action].successes++;
        }
      }
    }
  }

  return m;
}

// Determine ground truth category for a track
function getGroundTruthCategory(
  track: Track,
  drones: DroneState[],
  jammerDrones: JammerDroneState[],
  birds: BirdState[]
): TargetCategory | null {
  return getGroundTruthCategoryById(track.id, [track], drones, jammerDrones, birds);
}

function getGroundTruthCategoryById(
  targetId: string,
  tracks: Track[],
  drones: DroneState[],
  jammerDrones: JammerDroneState[],
  birds: BirdState[]
): TargetCategory | null {
  const track = tracks.find(t => t.id === targetId);
  if (!track || !track.droneId) return null;

  // Check if it's a jammer
  if (jammerDrones.some(j => j.id === track.droneId)) return 'jammer_drone';

  // Check if it's a biomimetic
  const drone = drones.find(d => d.id === track.droneId);
  if (drone?.config.type === 'biomimetic') return 'biomimetic_drone';

  // Check if it matches a bird (birds get temporary drone-like IDs in detection)
  // In practice, birds create disturbance-based false detections
  if (drone) return 'classic_drone';

  return 'unknown';
}
