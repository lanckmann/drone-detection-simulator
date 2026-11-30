import { random } from './random';
import { Vec3, SimulationTime } from '../types';
import {
  BirdState, BirdConfig, BirdSpecies, BirdBehavior
} from '../types/advanced';
import { generateId, gaussianNoise, randomInRange, clamp } from './utils';

// Predefined bird species profiles
export const BIRD_PROFILES: Record<BirdSpecies, Omit<BirdConfig, 'behavior' | 'flockId'>> = {
  sparrow: {
    species: 'sparrow',
    size: 0.15,
    speed: 8,
    thermalSignature: 0.3,
    acousticSignature: 0.05,
    radarCrossSection: 0.0005,
  },
  pigeon: {
    species: 'pigeon',
    size: 0.3,
    speed: 12,
    thermalSignature: 0.35,
    acousticSignature: 0.08,
    radarCrossSection: 0.001,
  },
  seagull: {
    species: 'seagull',
    size: 0.5,
    speed: 14,
    thermalSignature: 0.38,
    acousticSignature: 0.12,
    radarCrossSection: 0.002,
  },
  hawk: {
    species: 'hawk',
    size: 0.6,
    speed: 18,
    thermalSignature: 0.4,
    acousticSignature: 0.04,
    radarCrossSection: 0.003,
  },
  eagle: {
    species: 'eagle',
    size: 1.0,
    speed: 20,
    thermalSignature: 0.45,
    acousticSignature: 0.03,
    radarCrossSection: 0.005,
  },
  starling: {
    species: 'starling',
    size: 0.18,
    speed: 10,
    thermalSignature: 0.28,
    acousticSignature: 0.06,
    radarCrossSection: 0.0008,
  },
};

// Spawn birds (single or flock)
export function spawnBirds(
  species: BirdSpecies,
  behavior: BirdBehavior,
  count: number = 1,
  areaSize: number = 1500
): BirdState[] {
  const profile = BIRD_PROFILES[species];
  const birds: BirdState[] = [];
  const flockId = behavior === 'flock' ? `flock-${generateId()}` : undefined;

  // Flock center position
  const flockAngle = randomInRange(0, Math.PI * 2);
  const flockDist = randomInRange(areaSize * 0.3, areaSize * 0.7);
  const flockCenter: Vec3 = {
    x: Math.cos(flockAngle) * flockDist,
    y: Math.sin(flockAngle) * flockDist,
    z: randomInRange(20, 250),
  };

  // Flock heading
  const flockHeading = randomInRange(0, Math.PI * 2);
  const flockVel: Vec3 = {
    x: Math.cos(flockHeading) * profile.speed,
    y: Math.sin(flockHeading) * profile.speed,
    z: gaussianNoise(0, 0.5),
  };

  for (let i = 0; i < count; i++) {
    let position: Vec3;
    let velocity: Vec3;

    if (behavior === 'flock') {
      // Spread around flock center
      position = {
        x: flockCenter.x + gaussianNoise(0, 15),
        y: flockCenter.y + gaussianNoise(0, 15),
        z: flockCenter.z + gaussianNoise(0, 5),
      };
      velocity = {
        x: flockVel.x + gaussianNoise(0, 1),
        y: flockVel.y + gaussianNoise(0, 1),
        z: flockVel.z + gaussianNoise(0, 0.3),
      };
    } else if (behavior === 'migrating') {
      // Start from edge, fly across
      const edge = random() > 0.5 ? -1 : 1;
      position = {
        x: edge * areaSize * 0.9,
        y: randomInRange(-areaSize * 0.5, areaSize * 0.5),
        z: randomInRange(100, 400),
      };
      velocity = {
        x: -edge * profile.speed * 0.8,
        y: gaussianNoise(0, 2),
        z: gaussianNoise(0, 0.2),
      };
    } else {
      // Random position
      const angle = randomInRange(0, Math.PI * 2);
      const dist = randomInRange(100, areaSize * 0.6);
      position = {
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        z: randomInRange(10, 200),
      };
      const vAngle = randomInRange(0, Math.PI * 2);
      velocity = {
        x: Math.cos(vAngle) * profile.speed,
        y: Math.sin(vAngle) * profile.speed,
        z: gaussianNoise(0, 0.5),
      };
    }

    birds.push({
      id: `bird-${generateId()}`,
      config: { ...profile, behavior, flockId },
      position,
      velocity,
      heading: Math.atan2(velocity.y, velocity.x),
      wingFlapPhase: randomInRange(0, Math.PI * 2),
      trajectory: [{ ...position }],
      spawnTime: 0,
    });
  }

  return birds;
}

// Update bird position with natural behavior
export function updateBird(bird: BirdState, time: SimulationTime, windSpeed: number): BirdState {
  const dt = time.delta;
  const { config, position, velocity } = bird;
  let newVel = { ...velocity };
  let newPos = { ...position };

  // Wing flap animation
  const newFlapPhase = (bird.wingFlapPhase + dt * config.speed * 2) % (Math.PI * 2);

  switch (config.behavior) {
    case 'solo_flight': {
      // Gentle random turns
      if (random() < 0.03) {
        const turn = gaussianNoise(0, Math.PI / 6);
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        newVel.x = velocity.x * cos - velocity.y * sin;
        newVel.y = velocity.x * sin + velocity.y * cos;
      }
      newVel.z += gaussianNoise(0, 0.2);
      break;
    }
    case 'flock': {
      // Maintain cohesion with slight noise
      newVel.x += gaussianNoise(0, 0.5);
      newVel.y += gaussianNoise(0, 0.5);
      newVel.z += gaussianNoise(0, 0.2);
      break;
    }
    case 'hovering': {
      newVel.x = gaussianNoise(0, 0.3);
      newVel.y = gaussianNoise(0, 0.3);
      newVel.z = gaussianNoise(0, 0.2);
      break;
    }
    case 'diving': {
      if (random() < 0.02 && position.z > 30) {
        newVel.z = -config.speed * 0.8;
      } else if (position.z < 20) {
        newVel.z = config.speed * 0.4;
      }
      break;
    }
    case 'circling': {
      const radius = 100;
      const angularSpeed = config.speed / radius;
      const t = time.elapsed;
      newVel.x = -Math.sin(angularSpeed * t) * config.speed;
      newVel.y = Math.cos(angularSpeed * t) * config.speed;
      newVel.z = gaussianNoise(0, 0.1);
      break;
    }
    case 'migrating': {
      // Steady flight with minor corrections
      newVel.x += gaussianNoise(0, 0.1);
      newVel.y += gaussianNoise(0, 0.1);
      newVel.z += gaussianNoise(0, 0.05);
      break;
    }
  }

  // Wind effect (birds are more affected than drones)
  newVel.x += windSpeed * 0.15 * gaussianNoise(0, 0.3);

  // Update position
  newPos.x += newVel.x * dt;
  newPos.y += newVel.y * dt;
  newPos.z = clamp(newPos.z + newVel.z * dt, 2, 500);

  const heading = Math.atan2(newVel.y, newVel.x);
  const newTrajectory = [...bird.trajectory, { ...newPos }];
  if (newTrajectory.length > 100) newTrajectory.shift();

  return {
    ...bird,
    position: newPos,
    velocity: newVel,
    heading,
    wingFlapPhase: newFlapPhase,
    trajectory: newTrajectory,
  };
}

export function isBirdInBounds(bird: BirdState, areaSize: number = 2000): boolean {
  return (
    Math.abs(bird.position.x) < areaSize &&
    Math.abs(bird.position.y) < areaSize &&
    bird.position.z > 0
  );
}
