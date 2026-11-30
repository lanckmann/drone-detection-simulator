import { random } from './random';
import {
  DroneConfig, DroneState, DroneType, FlightBehavior, Vec3, SimulationTime
} from '../types';
import { generateId, gaussianNoise, randomInRange, clamp } from './utils';

// Predefined drone profiles
export const DRONE_PROFILES: Record<DroneType, DroneConfig> = {
  micro: {
    type: 'micro',
    speed: 8,
    altitude: 30,
    thermalSignature: 0.15,
    acousticLevel: 0.2,
    radarCrossSection: 0.001,
    size: 0.15,
    flightBehavior: 'hover',
    rfEmission: true,
    rfPower: 0.3,
  },
  quadcopter: {
    type: 'quadcopter',
    speed: 15,
    altitude: 100,
    thermalSignature: 0.4,
    acousticLevel: 0.5,
    radarCrossSection: 0.01,
    size: 0.5,
    flightBehavior: 'linear',
    rfEmission: true,
    rfPower: 0.6,
  },
  fast: {
    type: 'fast',
    speed: 40,
    altitude: 150,
    thermalSignature: 0.6,
    acousticLevel: 0.7,
    radarCrossSection: 0.02,
    size: 0.8,
    flightBehavior: 'linear',
    rfEmission: true,
    rfPower: 0.7,
  },
  autonomous: {
    type: 'autonomous',
    speed: 12,
    altitude: 80,
    thermalSignature: 0.35,
    acousticLevel: 0.4,
    radarCrossSection: 0.008,
    size: 0.6,
    flightBehavior: 'patrol',
    rfEmission: false,
    rfPower: 0,
  },
  swarm: {
    type: 'swarm',
    speed: 10,
    altitude: 60,
    thermalSignature: 0.2,
    acousticLevel: 0.3,
    radarCrossSection: 0.005,
    size: 0.2,
    flightBehavior: 'erratic',
    rfEmission: true,
    rfPower: 0.4,
  },
  jammer: {
    type: 'jammer',
    speed: 12,
    altitude: 120,
    thermalSignature: 0.55,
    acousticLevel: 0.5,
    radarCrossSection: 0.015,
    size: 0.7,
    flightBehavior: 'hover',
    rfEmission: true,
    rfPower: 0.95,
  },
  biomimetic: {
    type: 'biomimetic',
    speed: 10,
    altitude: 80,
    thermalSignature: 0.25,
    acousticLevel: 0.08,
    radarCrossSection: 0.003,
    size: 0.4,
    flightBehavior: 'bird_mimic',
    rfEmission: false,
    rfPower: 0,
  },
};

export function spawnDrone(
  type: DroneType,
  time: number,
  customConfig?: Partial<DroneConfig>,
  areaSize: number = 1500
): DroneState[] {
  const baseConfig = { ...DRONE_PROFILES[type], ...customConfig };
  const drones: DroneState[] = [];

  const count = type === 'swarm' ? Math.floor(randomInRange(3, 7)) : 1;

  for (let i = 0; i < count; i++) {
    const angle = randomInRange(0, Math.PI * 2);
    const dist = randomInRange(areaSize * 0.6, areaSize * 0.9);
    const position: Vec3 = {
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      z: baseConfig.altitude + gaussianNoise(0, 10),
    };

    // Fly generally toward center with some variation
    const toCenter = {
      x: -position.x * 0.7 + gaussianNoise(0, 50),
      y: -position.y * 0.7 + gaussianNoise(0, 50),
      z: 0,
    };
    const mag = Math.sqrt(toCenter.x ** 2 + toCenter.y ** 2);
    const velocity: Vec3 = {
      x: (toCenter.x / mag) * baseConfig.speed,
      y: (toCenter.y / mag) * baseConfig.speed,
      z: gaussianNoise(0, 0.5),
    };

    drones.push({
      id: `drone-${generateId()}`,
      config: { ...baseConfig },
      position,
      velocity,
      heading: Math.atan2(velocity.y, velocity.x),
      isDetected: false,
      trajectory: [{ ...position }],
      spawnTime: time,
    });
  }

  return drones;
}

// Update drone positions based on flight behavior
export function updateDrone(drone: DroneState, time: SimulationTime, windSpeed: number): DroneState {
  const dt = time.delta;
  const { config, position, velocity } = drone;
  let newVel = { ...velocity };
  let newPos = { ...position };

  // Apply flight behavior modifications
  switch (config.flightBehavior) {
    case 'hover': {
      // Slight drift
      newVel.x = gaussianNoise(0, 0.5);
      newVel.y = gaussianNoise(0, 0.5);
      newVel.z = gaussianNoise(0, 0.2);
      break;
    }
    case 'circular': {
      const t = time.elapsed;
      const radius = 200;
      const angularSpeed = config.speed / radius;
      newPos.x = Math.cos(angularSpeed * t) * radius;
      newPos.y = Math.sin(angularSpeed * t) * radius;
      newVel.x = -Math.sin(angularSpeed * t) * config.speed;
      newVel.y = Math.cos(angularSpeed * t) * config.speed;
      break;
    }
    case 'erratic': {
      // Random direction changes
      if (random() < 0.05) {
        const angle = randomInRange(0, Math.PI * 2);
        newVel.x = Math.cos(angle) * config.speed;
        newVel.y = Math.sin(angle) * config.speed;
        newVel.z = gaussianNoise(0, 2);
      }
      break;
    }
    case 'evasive': {
      // Periodic sharp turns
      if (random() < 0.03) {
        const turnAngle = randomInRange(-Math.PI / 2, Math.PI / 2);
        const cos = Math.cos(turnAngle);
        const sin = Math.sin(turnAngle);
        newVel.x = velocity.x * cos - velocity.y * sin;
        newVel.y = velocity.x * sin + velocity.y * cos;
        newVel.z += gaussianNoise(0, 3);
      }
      break;
    }
    case 'patrol': {
      // Move toward waypoints in a pattern
      const t = time.elapsed;
      const waypointIndex = Math.floor(t / 10) % 4;
      const waypoints: Vec3[] = [
        { x: 300, y: 300, z: config.altitude },
        { x: -300, y: 300, z: config.altitude },
        { x: -300, y: -300, z: config.altitude },
        { x: 300, y: -300, z: config.altitude },
      ];
      const target = waypoints[waypointIndex];
      const dx = target.x - position.x;
      const dy = target.y - position.y;
      const dz = target.z - position.z;
      const dist = Math.sqrt(dx ** 2 + dy ** 2 + dz ** 2);
      if (dist > 5) {
        newVel.x = (dx / dist) * config.speed;
        newVel.y = (dy / dist) * config.speed;
        newVel.z = (dz / dist) * 2;
      }
      break;
    }
    case 'bird_mimic': {
      // Simulate bird-like flight: gentle curves, altitude changes, occasional gliding
      const phase = time.elapsed * 0.5 + parseFloat(drone.id.replace(/\D/g,'').slice(-3) || '0') * 0.1;
      const flapEffect = Math.sin(phase * 8) * 0.5;
      newVel.z += flapEffect + gaussianNoise(0, 0.3);
      // Gentle sinusoidal path
      if (random() < 0.04) {
        const turnAngle = randomInRange(-Math.PI / 4, Math.PI / 4);
        const cos = Math.cos(turnAngle);
        const sin = Math.sin(turnAngle);
        newVel.x = velocity.x * cos - velocity.y * sin;
        newVel.y = velocity.x * sin + velocity.y * cos;
      }
      // Occasional glide (reduce vertical oscillation)
      if (random() < 0.02) {
        newVel.z *= 0.1;
      }
      break;
    }
    case 'flock': {
      // Flock-like: follow general heading with slight variation
      newVel.x += gaussianNoise(0, 0.8);
      newVel.y += gaussianNoise(0, 0.8);
      newVel.z += gaussianNoise(0, 0.3);
      break;
    }
    case 'linear':
    default: {
      // Straight flight with slight perturbation
      newVel.x += gaussianNoise(0, 0.3);
      newVel.y += gaussianNoise(0, 0.3);
      break;
    }
  }

  // Wind effect
  newVel.x += windSpeed * 0.1 * gaussianNoise(0, 0.2);

  // Update position
  if (config.flightBehavior !== 'circular') {
    newPos.x += newVel.x * dt;
    newPos.y += newVel.y * dt;
    newPos.z = clamp(newPos.z + newVel.z * dt, 5, 500);
  }

  const heading = Math.atan2(newVel.y, newVel.x);
  const newTrajectory = [...drone.trajectory, { ...newPos }];
  // Keep last 200 points for trajectory
  if (newTrajectory.length > 200) newTrajectory.shift();

  return {
    ...drone,
    position: newPos,
    velocity: newVel,
    heading,
    trajectory: newTrajectory,
  };
}

// Check if drone is still within simulation bounds
export function isDroneInBounds(drone: DroneState, areaSize: number = 2000): boolean {
  return (
    Math.abs(drone.position.x) < areaSize &&
    Math.abs(drone.position.y) < areaSize &&
    drone.position.z > 0
  );
}
