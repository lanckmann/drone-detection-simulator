import { describe, expect, it } from 'vitest';
import { DroneType, SimulationState } from '../../types';
import { ScenarioConfig } from '../../types/advanced';
import { activateScenario, spawnNewDrone } from '../SimulationEngine';
import { PREDEFINED_SCENARIOS } from '../scenarios';
import { run, summary } from './harness';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

function droneCount(state: SimulationState): number {
  return state.drones.length + state.advanced.jammerDrones.length;
}

/** Nombre de drones qu'un scénario doit avoir fait entrer : [minimum, maximum]. */
function expectedDrones(scenario: ScenarioConfig, upTo: number): [number, number] {
  let min = 0;
  let max = 0;
  for (const spawn of scenario.drones) {
    if (spawn.delay > upTo) continue;
    if (spawn.type === 'swarm') {
      // Un essaim crée entre 3 et 6 drones d'un coup.
      min += 3;
      max += 6;
    } else {
      min += spawn.count;
      max += spawn.count;
    }
  }
  return [min, max];
}

const twoDrones = (type: DroneType) => (state: SimulationState) => ({
  ...spawnNewDrone(spawnNewDrone(state, type), type),
  // Scène propre : ni oiseaux ni avions de passage. 14 s restent sous les 300 pas
  // au bout desquels le moteur en régénère.
  disturbances: [],
});

describe('reproductibilité', () => {
  it('la même graine redonne exactement la même simulation', () => {
    const scenario = PREDEFINED_SCENARIOS[2];
    const a = run(42, s => activateScenario(s, scenario), 20);
    const b = run(42, s => activateScenario(s, scenario), 20);
    expect(a.drones.map(d => d.position)).toEqual(b.drones.map(d => d.position));
    expect(a.metrics).toEqual(b.metrics);
    expect(a.tracks.map(t => t.currentPosition)).toEqual(b.tracks.map(t => t.currentPosition));
  });

  it('une autre graine donne une autre simulation', () => {
    const a = run(42, twoDrones('quadcopter'), 5);
    const b = run(43, twoDrones('quadcopter'), 5);
    expect(a.drones.map(d => d.position)).not.toEqual(b.drones.map(d => d.position));
  });
});

describe('scénarios', () => {
  it.each(PREDEFINED_SCENARIOS.map(s => [s.name, s] as const))(
    '« %s » fait entrer tous ses drones, y compris ceux en différé',
    (_name, scenario) => {
      // Régression : la file des apparitions différées était construite mais jamais
      // lue ; six scénarios sur sept ne montraient aucun drone.
      const lastDelay = Math.max(...scenario.drones.map(d => d.delay));
      const state = run(5, s => activateScenario(s, scenario), lastDelay + 0.5);
      const [min, max] = expectedDrones(scenario, lastDelay);
      expect(min).toBeGreaterThan(0);
      expect(droneCount(state)).toBeGreaterThanOrEqual(min);
      expect(droneCount(state)).toBeLessThanOrEqual(max);
    },
  );

  it("un drone différé n'est pas présent avant son heure", () => {
    const scenario = PREDEFINED_SCENARIOS[0]; // brouilleur à 2 s, quadricoptère à 8 s
    expect(droneCount(run(5, s => activateScenario(s, scenario), 1))).toBe(0);
    expect(droneCount(run(5, s => activateScenario(s, scenario), 3))).toBe(1);
    expect(droneCount(run(5, s => activateScenario(s, scenario), 9))).toBe(2);
  });

  it('chaque entrée différée est signalée dans le journal', () => {
    const scenario = PREDEFINED_SCENARIOS[0];
    const state = run(5, s => activateScenario(s, scenario), 9);
    const entries = state.events.filter(e => e.message.includes('entre dans la zone'));
    expect(entries).toHaveLength(2);
  });

  it.each(PREDEFINED_SCENARIOS.map(s => [s.name, s] as const))(
    '« %s » tourne 30 s sans produire de valeur invalide',
    (_name, scenario) => {
      const state = run(9, s => activateScenario(s, scenario), 30);
      for (const track of state.tracks) {
        expect(Number.isFinite(track.currentPosition.x)).toBe(true);
        expect(Number.isFinite(track.currentPosition.y)).toBe(true);
        expect(Number.isFinite(track.currentPosition.z)).toBe(true);
        expect(track.confidence).toBeGreaterThanOrEqual(0);
        expect(track.confidence).toBeLessThanOrEqual(1);
      }
      expect(state.metrics.detectionRate).toBeGreaterThanOrEqual(0);
      expect(state.metrics.detectionRate).toBeLessThanOrEqual(1);
      expect(state.metrics.falsePositiveRate).toBeGreaterThanOrEqual(0);
      expect(state.metrics.falsePositiveRate).toBeLessThanOrEqual(1);
    },
  );
});

describe('suivi sur une scène propre', () => {
  it.each(SEEDS)('graine %i : deux micro-drones donnent exactement deux pistes', seed => {
    const result = summary(run(seed, twoDrones('micro'), 14));
    expect(result.dronesTracked).toBe(2);
    expect(result.tracksActive).toBe(2);
  });

  it.each(SEEDS)('graine %i : les deux quadricoptères sont suivis', seed => {
    const result = summary(run(seed, twoDrones('quadcopter'), 14));
    expect(result.dronesTracked).toBe(2);
  });

  it('le nombre de pistes en trop reste borné', () => {
    // Avant la correction de la fusion : 22 pistes pour 16 drones (quadricoptères)
    // et 33 pour 16 (drones rapides). Ces plafonds échouent si la fusion régresse.
    const total = (type: DroneType) =>
      SEEDS.reduce((sum, seed) => sum + summary(run(seed, twoDrones(type), 14)).tracksActive, 0);
    expect(total('quadcopter')).toBeLessThanOrEqual(19);
    expect(total('fast')).toBeLessThanOrEqual(21);
  });
});
