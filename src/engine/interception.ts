import { random } from './random';
import { Vec3, Track, SimulationTime } from '../types';
import {
  InterceptionMission, InterceptionConfig, InterceptionAction,
  InterceptionStatus, JammingEffect, ClassificationResult
} from '../types/advanced';
import { generateId, distance3D, clamp, gaussianNoise, normalize3D, scale3D, add3D } from './utils';

const SENSOR_ORIGIN: Vec3 = { x: 0, y: 0, z: 2 };

export function createDefaultInterceptionConfig(): InterceptionConfig {
  return {
    enabled: true,
    autoEngage: false,
    minThreatLevel: 'high',
    defenderSpeed: 30,        // m/s
    defenderRange: 1500,      // meters
    reactionTimeBase: 3,      // seconds
    electronicRange: 500,     // meters
  };
}

// Launch an interception mission against a track
export function launchInterception(
  track: Track,
  action: InterceptionAction,
  config: InterceptionConfig,
  timestamp: number,
  jammingEffects: JammingEffect[]
): InterceptionMission {
  const dist = distance3D(SENSOR_ORIGIN, track.currentPosition);

  // Compute jamming impact
  let jammingImpact = 0;
  for (const eff of jammingEffects) {
    if (eff.isActive) {
      const effDist = distance3D(eff.position, track.currentPosition);
      if (effDist < eff.range) {
        jammingImpact = Math.max(jammingImpact, 1 - eff.degradationFactor);
      }
    }
  }

  // Evasion factor: depends on target speed and behavior
  const targetSpeed = Math.sqrt(
    track.currentVelocity.x ** 2 +
    track.currentVelocity.y ** 2 +
    track.currentVelocity.z ** 2
  );
  const evasionFactor = clamp(targetSpeed / 40 * 0.5 + (track.classification.includes('evasive') ? 0.3 : 0), 0, 0.8);

  // Base success probability
  let baseProbability = 0.8;
  switch (action) {
    case 'alert_reinforced': baseProbability = 1.0; break;
    case 'pursuit': baseProbability = 0.7; break;
    case 'lock_on': baseProbability = 0.75; break;
    case 'defender_launch': baseProbability = 0.65; break;
    case 'electronic_neutralization': baseProbability = 0.6; break;
    case 'mission_abort': baseProbability = 1.0; break;
  }

  // Distance reduces success for physical interception
  if (action === 'defender_launch' || action === 'pursuit') {
    baseProbability *= clamp(1 - dist / config.defenderRange, 0.2, 1);
  }
  if (action === 'electronic_neutralization') {
    baseProbability *= clamp(1 - dist / config.electronicRange, 0.1, 1);
  }

  const successProbability = clamp(
    baseProbability * (1 - jammingImpact * 0.5) * (1 - evasionFactor * 0.4),
    0.05, 0.98
  );

  const reactionTime = config.reactionTimeBase + gaussianNoise(0, 0.5);

  return {
    id: `int-${generateId()}`,
    targetTrackId: track.id,
    action,
    status: action === 'alert_reinforced' ? 'alert' : 'pursuing',
    startTime: timestamp,
    defenderPosition: action === 'defender_launch' ? { ...SENSOR_ORIGIN } : undefined,
    defenderVelocity: action === 'defender_launch' ? { x: 0, y: 0, z: 0 } : undefined,
    engagementDistance: dist,
    reactionTime,
    successProbability,
    jammingImpact,
    targetEvasionFactor: evasionFactor,
    log: [`T+${timestamp.toFixed(1)}s: Mission ${action} lancée contre ${track.id.slice(-5)}`],
  };
}

// Update active interception missions
export function updateInterceptions(
  missions: InterceptionMission[],
  tracks: Track[],
  config: InterceptionConfig,
  time: SimulationTime,
  jammingEffects: JammingEffect[]
): InterceptionMission[] {
  return missions.map(mission => {
    if (mission.status === 'success' || mission.status === 'failed' || mission.status === 'aborted') {
      return mission;
    }

    const elapsed = time.elapsed - mission.startTime;
    const track = tracks.find(t => t.id === mission.targetTrackId);

    // Target lost
    if (!track || !track.isActive) {
      return {
        ...mission,
        status: 'failed' as InterceptionStatus,
        endTime: time.elapsed,
        outcome: 'lost_track',
        log: [...mission.log, `T+${time.elapsed.toFixed(1)}s: Piste perdue - mission échouée`],
      };
    }

    const targetDist = distance3D(SENSOR_ORIGIN, track.currentPosition);
    let newMission = { ...mission, log: [...mission.log] };

    // State machine
    switch (mission.action) {
      case 'alert_reinforced': {
        if (elapsed > mission.reactionTime) {
          newMission.status = 'success';
          newMission.endTime = time.elapsed;
          newMission.outcome = 'neutralized';
          newMission.log.push(`T+${time.elapsed.toFixed(1)}s: Alerte renforcée activée`);
        }
        break;
      }

      case 'pursuit':
      case 'lock_on': {
        if (elapsed < mission.reactionTime) {
          newMission.status = 'alert';
        } else if (elapsed < mission.reactionTime + 5) {
          newMission.status = 'pursuing';
        } else {
          newMission.status = 'locked';
          // After lock, determine outcome
          if (elapsed > mission.reactionTime + 8) {
            const roll = random();
            if (roll < mission.successProbability) {
              newMission.status = 'success';
              newMission.outcome = 'neutralized';
              newMission.endTime = time.elapsed;
              newMission.log.push(`T+${time.elapsed.toFixed(1)}s: Cible verrouillée et neutralisée`);
            } else if (mission.jammingImpact > 0.5) {
              newMission.status = 'failed';
              newMission.outcome = 'jammed';
              newMission.endTime = time.elapsed;
              newMission.log.push(`T+${time.elapsed.toFixed(1)}s: Brouillage - verrouillage perdu`);
            } else {
              newMission.status = 'failed';
              newMission.outcome = 'escaped';
              newMission.endTime = time.elapsed;
              newMission.log.push(`T+${time.elapsed.toFixed(1)}s: Cible évasion réussie`);
            }
          }
        }
        break;
      }

      case 'defender_launch': {
        if (elapsed < mission.reactionTime) {
          newMission.status = 'alert';
        } else {
          newMission.status = 'engaging';

          // Update defender position (fly toward target)
          if (newMission.defenderPosition && track) {
            const dir = normalize3D({
              x: track.currentPosition.x - newMission.defenderPosition.x,
              y: track.currentPosition.y - newMission.defenderPosition.y,
              z: track.currentPosition.z - newMission.defenderPosition.z,
            });
            newMission.defenderVelocity = scale3D(dir, config.defenderSpeed);
            newMission.defenderPosition = add3D(
              newMission.defenderPosition,
              scale3D(newMission.defenderVelocity, time.delta)
            );

            const interceptDist = distance3D(newMission.defenderPosition, track.currentPosition);

            if (interceptDist < 15) {
              // Close enough to engage
              const roll = random();
              if (roll < mission.successProbability) {
                newMission.status = 'success';
                newMission.outcome = 'neutralized';
                newMission.endTime = time.elapsed;
                newMission.log.push(`T+${time.elapsed.toFixed(1)}s: Drone défenseur → interception réussie à ${interceptDist.toFixed(0)}m`);
              } else {
                newMission.status = 'failed';
                newMission.outcome = 'escaped';
                newMission.endTime = time.elapsed;
                newMission.log.push(`T+${time.elapsed.toFixed(1)}s: Drone défenseur → cible évasion`);
              }
            }

            // Timeout after 30s
            if (elapsed > 30) {
              newMission.status = 'failed';
              newMission.outcome = 'escaped';
              newMission.endTime = time.elapsed;
              newMission.log.push(`T+${time.elapsed.toFixed(1)}s: Timeout - mission échouée`);
            }
          }
        }
        break;
      }

      case 'electronic_neutralization': {
        if (elapsed < mission.reactionTime) {
          newMission.status = 'alert';
        } else if (targetDist <= config.electronicRange) {
          newMission.status = 'engaging';
          if (elapsed > mission.reactionTime + 3) {
            const roll = random();
            const effectiveProb = mission.successProbability * (mission.jammingImpact > 0.3 ? 0.4 : 1);
            if (roll < effectiveProb) {
              newMission.status = 'success';
              newMission.outcome = 'neutralized';
              newMission.endTime = time.elapsed;
              newMission.log.push(`T+${time.elapsed.toFixed(1)}s: Neutralisation électronique réussie`);
            } else {
              newMission.status = 'failed';
              newMission.outcome = mission.jammingImpact > 0.3 ? 'jammed' : 'escaped';
              newMission.endTime = time.elapsed;
              newMission.log.push(`T+${time.elapsed.toFixed(1)}s: Neutralisation électronique échouée`);
            }
          }
        } else {
          // Too far
          if (elapsed > 15) {
            newMission.status = 'failed';
            newMission.outcome = 'escaped';
            newMission.endTime = time.elapsed;
            newMission.log.push(`T+${time.elapsed.toFixed(1)}s: Cible hors portée neutralisation`);
          }
        }
        break;
      }

      case 'mission_abort': {
        newMission.status = 'aborted';
        newMission.endTime = time.elapsed;
        newMission.log.push(`T+${time.elapsed.toFixed(1)}s: Mission annulée`);
        break;
      }
    }

    return newMission;
  });
}

// Auto-engage logic: returns missions to launch for high-threat unengaged tracks
export function autoEngageTracks(
  tracks: Track[],
  existingMissions: InterceptionMission[],
  config: InterceptionConfig,
  timestamp: number,
  jammingEffects: JammingEffect[]
): InterceptionMission[] {
  if (!config.enabled || !config.autoEngage) return [];

  const engagedTrackIds = new Set(
    existingMissions
      .filter(m => m.status !== 'success' && m.status !== 'failed' && m.status !== 'aborted')
      .map(m => m.targetTrackId)
  );

  const threatOrder: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
  const minLevel = threatOrder[config.minThreatLevel] || 3;

  const newMissions: InterceptionMission[] = [];

  for (const track of tracks) {
    if (!track.isActive) continue;
    if (engagedTrackIds.has(track.id)) continue;
    if ((threatOrder[track.threatLevel] || 0) < minLevel) continue;

    // Choose action based on distance and threat
    const dist = distance3D(SENSOR_ORIGIN, track.currentPosition);
    let action: InterceptionAction = 'pursuit';

    if (dist < config.electronicRange && track.threatLevel === 'critical') {
      action = 'electronic_neutralization';
    } else if (dist < config.defenderRange) {
      action = 'defender_launch';
    } else {
      action = 'lock_on';
    }

    newMissions.push(launchInterception(track, action, config, timestamp, jammingEffects));
  }

  return newMissions;
}
