import {
  SimulationState, SimulationTime, DroneType, EnvironmentType,
  TimeOfDay, WeatherCondition, DroneState, SensorsConfig
} from '../types';
import {
  AdvancedSimulationState, JammerDroneState, JammingType,
  ScenarioConfig, ScenarioDroneSpawn, ScenarioBirdSpawn, InterceptionAction, RFReading
} from '../types/advanced';
import { createEnvironment, generateDisturbances, updateDisturbances } from './environment';
import { spawnDrone, updateDrone, isDroneInBounds } from './drones';
import { createDefaultSensorsConfig, simulateAllSensors } from './sensors';
import { processAllDetections, tagGroundTruth } from './detection';
import { fuseDetections } from './fusion';
import { updateTracks } from './tracking';
import { createInitialMetrics, updateMetrics } from './metrics';
import { createJammerDrone, computeJammingEffects } from './jamming';
import { spawnBirds, updateBird, isBirdInBounds } from './birds';
import { classifyTarget } from './classification';
import { createDefaultInterceptionConfig, updateInterceptions, autoEngageTracks, launchInterception } from './interception';
import { createDefaultRFConfig } from './sensors/rf';
import { createInitialAdvancedMetrics, updateAdvancedMetrics } from './advancedMetrics';
import { generateId } from './utils';

function createInitialAdvancedState(): AdvancedSimulationState {
  return {
    jammerDrones: [],
    jammingEffects: [],
    biomimeticDrones: [],
    birds: [],
    rfSensorConfig: createDefaultRFConfig(),
    rfReading: null,
    classifications: [],
    interceptionConfig: createDefaultInterceptionConfig(),
    interceptionMissions: [],
    activeScenario: null,
    scenarioElapsed: 0,
    scenarioSpawnQueue: [],
    advancedMetrics: createInitialAdvancedMetrics(),
  };
}

export function createInitialState(): SimulationState {
  const env = createEnvironment('urban', 'day', 'clear');
  const time: SimulationTime = { elapsed: 0, delta: 0, tickCount: 0, realTime: Date.now() };
  return {
    running: false,
    time,
    environment: env,
    drones: [],
    disturbances: generateDisturbances(env, time),
    sensors: createDefaultSensorsConfig(),
    sensorReadings: [],
    detections: [],
    tracks: [],
    metrics: createInitialMetrics(),
    events: [],
    selectedDroneType: 'quadcopter',
    speed: 1,
    advanced: createInitialAdvancedState(),
  };
}

export function tick(state: SimulationState, realDt: number): SimulationState {
  if (!state.running) return state;

  const dt = realDt * state.speed;
  const time: SimulationTime = {
    elapsed: state.time.elapsed + dt,
    delta: dt,
    tickCount: state.time.tickCount + 1,
    realTime: Date.now(),
  };

  let adv = { ...state.advanced };
  const newEvents = [...state.events];

  // === Process scenario spawn queue ===
  if (adv.activeScenario) {
    adv.scenarioElapsed += dt;
    // (scenario spawning handled by activateScenario)
  }

  // === Update regular drones ===
  let drones = state.drones.map(d => updateDrone(d, time, state.environment.windSpeed));
  drones = drones.filter(d => isDroneInBounds(d));

  // === Update jammer drones (they are also drones) ===
  let jammerDrones = adv.jammerDrones.map(j => ({
    ...updateDrone(j, time, state.environment.windSpeed),
    isJammer: true as const,
    jammingConfig: j.jammingConfig,
    jammingActive: j.jammingActive,
    jammedSensorCount: j.jammedSensorCount,
  }));
  jammerDrones = jammerDrones.filter(j => isDroneInBounds(j));

  // === Update birds ===
  let birds = adv.birds.map(b => updateBird(b, time, state.environment.windSpeed));
  birds = birds.filter(b => isBirdInBounds(b));

  // === Scenario: release the spawns whose delay has elapsed ===
  if (adv.scenarioSpawnQueue.some(q => !q.spawned && q.time <= adv.scenarioElapsed)) {
    adv.scenarioSpawnQueue = adv.scenarioSpawnQueue.map(entry => {
      if (entry.spawned || entry.time > adv.scenarioElapsed) return entry;
      if (entry.isBird) {
        const bs = entry.spawn as ScenarioBirdSpawn;
        birds = [...birds, ...spawnBirds(bs.species, bs.behavior, bs.count)];
      } else {
        const ds = entry.spawn as ScenarioDroneSpawn;
        const spawned = spawnDrone(ds.type as DroneType, time.elapsed);
        if (ds.isJammer && ds.jammingType) {
          jammerDrones = [...jammerDrones, ...spawned.map(d => createJammerDrone(d, ds.jammingType!))];
        } else {
          drones = [...drones, ...spawned];
        }
        newEvents.push({
          id: `evt-${generateId()}`, timestamp: time.elapsed,
          type: 'scenario_event',
          message: `Scénario : ${ds.type} entre dans la zone`,
        });
      }
      return { ...entry, spawned: true };
    });
  }

  // === Compute jamming effects ===
  const jammingEffects = computeJammingEffects(jammerDrones, time);

  // Emit jamming events
  if (jammingEffects.length > 0 && adv.jammingEffects.length === 0) {
    newEvents.push({
      id: `evt-${generateId()}`, timestamp: time.elapsed,
      type: 'jamming_detected',
      message: `Brouillage détecté: ${jammingEffects.length} effet(s) actif(s)`,
    });
  } else if (jammingEffects.length === 0 && adv.jammingEffects.length > 0) {
    newEvents.push({
      id: `evt-${generateId()}`, timestamp: time.elapsed,
      type: 'jamming_ended',
      message: 'Brouillage terminé',
    });
  }

  // === Update disturbances ===
  let disturbances = updateDisturbances(state.disturbances, dt);
  if (time.tickCount % 300 === 0) {
    disturbances = generateDisturbances(state.environment, time);
  }

  // === Combine all drones for sensor simulation ===
  const allDronesForSensors: DroneState[] = [
    ...drones,
    ...jammerDrones,
  ];

  // === Simulate all sensors (including RF) ===
  const sensorReadings = simulateAllSensors(
    state.sensors, allDronesForSensors, disturbances, state.environment, time.elapsed,
    jammerDrones, jammingEffects, birds
  );

  // Extract RF reading
  const rfReading = (sensorReadings.find(r => r.sensorType === 'rf') as RFReading | undefined) || null;

  // === Process detections ===
  let individualDetections = processAllDetections(sensorReadings, time.elapsed);
  individualDetections = tagGroundTruth(individualDetections, allDronesForSensors);

  const fusedDetections = fuseDetections(individualDetections, time.elapsed);
  const taggedFused = tagGroundTruth(fusedDetections, allDronesForSensors);
  const allDetections = [...individualDetections, ...taggedFused];

  // === Update tracks ===
  let tracks = updateTracks(state.tracks, taggedFused, time.elapsed, dt);

  // === Advanced classification on active tracks ===
  const classifications = tracks
    .filter(t => t.isActive && t.detections.length >= 2)
    .map(track => classifyTarget(track, allDronesForSensors, birds, rfReading, jammingEffects, time.elapsed));

  // Attach classification to tracks
  tracks = tracks.map(track => {
    const cls = classifications.find(c => c.targetId === track.id);
    return cls ? { ...track, classificationResult: cls } : track;
  });

  // === Interception ===
  let missions = updateInterceptions(
    adv.interceptionMissions, tracks, adv.interceptionConfig, time, jammingEffects
  );

  // Auto-engage if enabled
  const autoMissions = autoEngageTracks(tracks, missions, adv.interceptionConfig, time.elapsed, jammingEffects);
  if (autoMissions.length > 0) {
    missions = [...missions, ...autoMissions];
    for (const m of autoMissions) {
      newEvents.push({
        id: `evt-${generateId()}`, timestamp: time.elapsed,
        type: 'interception_start',
        message: `Interception lancée: ${m.action} contre ${m.targetTrackId.slice(-5)}`,
        data: { missionId: m.id, action: m.action },
      });
    }
  }

  // Check completed missions for events
  for (const m of missions) {
    if (m.endTime === time.elapsed && m.outcome) {
      newEvents.push({
        id: `evt-${generateId()}`, timestamp: time.elapsed,
        type: 'interception_result',
        message: `Interception ${m.outcome === 'neutralized' ? 'RÉUSSIE' : 'ÉCHOUÉE'}: ${m.action} → ${m.outcome}`,
        data: { missionId: m.id, outcome: m.outcome },
      });
    }
  }

  // === Update metrics ===
  const { metrics, events: metricEvents } = updateMetrics(
    state.metrics, allDetections, allDronesForSensors, tracks, time.elapsed
  );

  const advancedMetrics = updateAdvancedMetrics(
    adv.advancedMetrics, drones, jammerDrones, birds, tracks,
    classifications, missions, jammingEffects,
    state.sensors.rf.enabled, allDetections
  );

  // Mark drones as detected
  const detectedIds = new Set(taggedFused.filter(d => d.droneId).map(d => d.droneId));
  drones = drones.map(d => ({ ...d, isDetected: detectedIds.has(d.id) }));
  jammerDrones = jammerDrones.map(j => ({
    ...j,
    isDetected: detectedIds.has(j.id),
    jammedSensorCount: jammingEffects.filter(e => e.sourceId === j.id).length,
  }));

  // Combine and trim events
  const allEvents = [...newEvents, ...metricEvents].slice(-300);

  return {
    ...state,
    time,
    drones,
    disturbances,
    sensorReadings,
    detections: allDetections,
    tracks,
    metrics,
    events: allEvents,
    advanced: {
      ...adv,
      jammerDrones,
      jammingEffects,
      birds,
      rfReading,
      classifications,
      interceptionMissions: missions,
      advancedMetrics,
    },
  };
}

// === Actions ===

export function spawnNewDrone(state: SimulationState, type?: DroneType): SimulationState {
  const droneType = type || state.selectedDroneType;
  const newDrones = spawnDrone(droneType, state.time.elapsed);

  // If jammer type, create jammer drone state
  if (droneType === 'jammer') {
    const jammerStates = newDrones.map(d => createJammerDrone(d, 'broadband'));
    return {
      ...state,
      advanced: {
        ...state.advanced,
        jammerDrones: [...state.advanced.jammerDrones, ...jammerStates],
      },
    };
  }

  return {
    ...state,
    drones: [...state.drones, ...newDrones],
  };
}

export function spawnJammerDrone(
  state: SimulationState,
  jammingType: JammingType = 'broadband'
): SimulationState {
  const newDrones = spawnDrone('jammer', state.time.elapsed);
  const jammerStates = newDrones.map(d => createJammerDrone(d, jammingType));
  return {
    ...state,
    advanced: {
      ...state.advanced,
      jammerDrones: [...state.advanced.jammerDrones, ...jammerStates],
    },
  };
}

export function spawnBirdGroup(
  state: SimulationState,
  species: import('../types/advanced').BirdSpecies = 'pigeon',
  behavior: import('../types/advanced').BirdBehavior = 'flock',
  count: number = 5
): SimulationState {
  const newBirds = spawnBirds(species, behavior, count);
  return {
    ...state,
    advanced: {
      ...state.advanced,
      birds: [...state.advanced.birds, ...newBirds],
    },
  };
}

export function launchInterceptionAction(
  state: SimulationState,
  trackId: string,
  action: InterceptionAction
): SimulationState {
  const track = state.tracks.find(t => t.id === trackId);
  if (!track) return state;

  const mission = launchInterception(
    track, action, state.advanced.interceptionConfig,
    state.time.elapsed, state.advanced.jammingEffects
  );

  return {
    ...state,
    advanced: {
      ...state.advanced,
      interceptionMissions: [...state.advanced.interceptionMissions, mission],
    },
    events: [...state.events, {
      id: `evt-${generateId()}`,
      timestamp: state.time.elapsed,
      type: 'interception_start' as const,
      message: `Interception manuelle: ${action} contre ${trackId.slice(-5)}`,
    }],
  };
}

// A 'swarm' spawn already creates several drones in one call, so its count is not
// multiplied again; every other type is spawned once per unit.
function spawnCalls(ds: ScenarioDroneSpawn): number {
  return ds.type === 'swarm' ? 1 : ds.count;
}

export function activateScenario(state: SimulationState, scenario: ScenarioConfig): SimulationState {
  // Reset and apply scenario
  let newState = createInitialState();
  const env = createEnvironment(
    scenario.environment.type as EnvironmentType,
    scenario.environment.timeOfDay as TimeOfDay,
    scenario.environment.weather as WeatherCondition
  );
  newState.environment = env;
  newState.disturbances = generateDisturbances(env, newState.time);
  newState.advanced.activeScenario = scenario;

  // Spawn immediate drones
  for (const ds of scenario.drones) {
    if (ds.delay <= 0) {
      for (let i = 0; i < spawnCalls(ds); i++) {
        const spawned = spawnDrone(ds.type as DroneType, 0);
        if (ds.isJammer && ds.jammingType) {
          newState.advanced.jammerDrones.push(
            ...spawned.map(d => createJammerDrone(d, ds.jammingType!))
          );
        } else {
          newState.drones.push(...spawned);
        }
      }
    }
  }

  // Spawn immediate birds
  for (const bs of scenario.birds) {
    if (bs.delay <= 0) {
      newState.advanced.birds.push(...spawnBirds(bs.species, bs.behavior, bs.count));
    }
  }

  // Build spawn queue for delayed spawns
  const queue: typeof newState.advanced.scenarioSpawnQueue = [];
  for (const ds of scenario.drones) {
    if (ds.delay > 0) {
      for (let i = 0; i < spawnCalls(ds); i++) {
        queue.push({ time: ds.delay, spawned: false, spawn: ds, isBird: false });
      }
    }
  }
  for (const bs of scenario.birds) {
    if (bs.delay > 0) {
      queue.push({ time: bs.delay, spawned: false, spawn: bs, isBird: true });
    }
  }
  newState.advanced.scenarioSpawnQueue = queue;

  newState.events.push({
    id: `evt-${generateId()}`,
    timestamp: 0,
    type: 'scenario_event',
    message: `Scénario activé: ${scenario.name}`,
  });

  return newState;
}

export function changeEnvironment(
  state: SimulationState,
  type: EnvironmentType,
  timeOfDay: TimeOfDay,
  weather: WeatherCondition
): SimulationState {
  const env = createEnvironment(type, timeOfDay, weather);
  return {
    ...state,
    environment: env,
    disturbances: generateDisturbances(env, state.time),
  };
}

export function toggleSensor(
  state: SimulationState,
  sensor: keyof SensorsConfig
): SimulationState {
  return {
    ...state,
    sensors: {
      ...state.sensors,
      [sensor]: {
        ...state.sensors[sensor],
        enabled: !state.sensors[sensor].enabled,
      },
    },
  };
}

export function toggleAutoEngage(state: SimulationState): SimulationState {
  return {
    ...state,
    advanced: {
      ...state.advanced,
      interceptionConfig: {
        ...state.advanced.interceptionConfig,
        autoEngage: !state.advanced.interceptionConfig.autoEngage,
      },
    },
  };
}

export function resetSimulation(): SimulationState {
  return createInitialState();
}
