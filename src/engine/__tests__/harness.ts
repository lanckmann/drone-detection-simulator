import { SimulationState } from '../../types';
import { createInitialState, tick } from '../SimulationEngine';
import { setSeed } from '../random';

export const DT = 0.05;

/** Lance une simulation sans interface : même graine, même résultat. */
export function run(
  seed: number,
  setup: (state: SimulationState) => SimulationState,
  seconds: number,
): SimulationState {
  setSeed(seed);
  let state = { ...setup(createInitialState()), running: true };
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    state = tick(state, DT);
  }
  return state;
}

export function summary(state: SimulationState) {
  const active = state.tracks.filter(t => t.isActive);
  const droneIds = new Set([
    ...state.drones.map(d => d.id),
    ...state.advanced.jammerDrones.map(d => d.id),
  ]);
  return {
    drones: droneIds.size,
    birds: state.advanced.birds.length,
    tracksTotal: state.tracks.length,
    tracksActive: active.length,
    tracksOnADrone: active.filter(t => t.droneId && droneIds.has(t.droneId)).length,
    dronesTracked: new Set(active.map(t => t.droneId).filter(id => id && droneIds.has(id))).size,
    detectionRate: state.metrics.detectionRate,
    falsePositiveRate: state.metrics.falsePositiveRate,
  };
}
