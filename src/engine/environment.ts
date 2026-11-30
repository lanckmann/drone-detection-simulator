import { random } from './random';
import {
  EnvironmentConfig, EnvironmentType, TimeOfDay, WeatherCondition,
  Disturbance, Vec3, SimulationTime
} from '../types';
import { generateId, randomInRange, gaussianNoise } from './utils';

// Default environment presets
export const ENVIRONMENT_PRESETS: Record<EnvironmentType, Partial<EnvironmentConfig>> = {
  urban: {
    ambientNoise: 0.6,
    visibility: 5000,
    temperature: 22,
  },
  rural: {
    ambientNoise: 0.2,
    visibility: 10000,
    temperature: 18,
  },
  industrial: {
    ambientNoise: 0.7,
    visibility: 4000,
    temperature: 25,
  },
  sensitive_zone: {
    ambientNoise: 0.3,
    visibility: 8000,
    temperature: 20,
  },
};

export function createEnvironment(
  type: EnvironmentType = 'urban',
  timeOfDay: TimeOfDay = 'day',
  weather: WeatherCondition = 'clear'
): EnvironmentConfig {
  const preset = ENVIRONMENT_PRESETS[type];
  let visibility = preset.visibility ?? 8000;
  let ambientNoise = preset.ambientNoise ?? 0.3;
  let windSpeed = 2;

  switch (weather) {
    case 'fog':
      visibility *= 0.2;
      break;
    case 'rain':
      visibility *= 0.5;
      ambientNoise += 0.2;
      windSpeed = 8;
      break;
    case 'wind':
      windSpeed = 15;
      break;
    case 'backlight':
      // Reduces camera effectiveness
      break;
  }

  if (timeOfDay === 'night') {
    visibility *= 0.3;
    ambientNoise *= 0.6;
  } else if (timeOfDay === 'dawn' || timeOfDay === 'dusk') {
    visibility *= 0.7;
  }

  return {
    type,
    timeOfDay,
    weather,
    ambientNoise: Math.min(ambientNoise, 1),
    windSpeed,
    visibility,
    temperature: preset.temperature ?? 20,
  };
}

// Generate disturbances (birds, planes, vehicles, noise sources)
export function generateDisturbances(
  env: EnvironmentConfig,
  time: SimulationTime,
  areaSize: number = 2000
): Disturbance[] {
  const disturbances: Disturbance[] = [];
  const count = Math.floor(randomInRange(2, 8));

  for (let i = 0; i < count; i++) {
    const typeRoll = random();
    let type: Disturbance['type'];
    let position: Vec3;
    let velocity: Vec3;
    let size: number;
    let thermal: number;
    let acoustic: number;
    let rcs: number;

    if (typeRoll < 0.4) {
      // Birds
      type = 'bird';
      position = {
        x: randomInRange(-areaSize / 2, areaSize / 2),
        y: randomInRange(-areaSize / 2, areaSize / 2),
        z: randomInRange(10, 300),
      };
      const birdSpeed = randomInRange(5, 15);
      const angle = randomInRange(0, Math.PI * 2);
      velocity = {
        x: Math.cos(angle) * birdSpeed,
        y: Math.sin(angle) * birdSpeed,
        z: gaussianNoise(0, 1),
      };
      size = randomInRange(0.1, 0.8);
      thermal = randomInRange(0.3, 0.6);
      acoustic = randomInRange(0.05, 0.15);
      rcs = randomInRange(0.001, 0.01);
    } else if (typeRoll < 0.6) {
      // Distant airplane
      type = 'airplane';
      position = {
        x: randomInRange(-areaSize, areaSize),
        y: randomInRange(-areaSize, areaSize),
        z: randomInRange(1000, 5000),
      };
      velocity = {
        x: randomInRange(-80, 80),
        y: randomInRange(-80, 80),
        z: 0,
      };
      size = randomInRange(20, 60);
      thermal = randomInRange(0.7, 1.0);
      acoustic = randomInRange(0.3, 0.7);
      rcs = randomInRange(5, 50);
    } else if (typeRoll < 0.8) {
      // Ground vehicle
      type = 'vehicle';
      position = {
        x: randomInRange(-areaSize / 2, areaSize / 2),
        y: randomInRange(-areaSize / 2, areaSize / 2),
        z: 0,
      };
      velocity = {
        x: randomInRange(-15, 15),
        y: randomInRange(-15, 15),
        z: 0,
      };
      size = randomInRange(2, 6);
      thermal = randomInRange(0.5, 0.9);
      acoustic = randomInRange(0.2, 0.5);
      rcs = randomInRange(1, 10);
    } else {
      // Noise / cloud
      type = random() > 0.5 ? 'noise' : 'cloud';
      position = {
        x: randomInRange(-areaSize / 2, areaSize / 2),
        y: randomInRange(-areaSize / 2, areaSize / 2),
        z: type === 'cloud' ? randomInRange(200, 800) : 0,
      };
      velocity = { x: env.windSpeed * 0.5, y: 0, z: 0 };
      size = randomInRange(5, 30);
      thermal = type === 'noise' ? 0 : randomInRange(0.01, 0.05);
      acoustic = type === 'noise' ? randomInRange(0.3, 0.8) : 0;
      rcs = type === 'cloud' ? randomInRange(0.01, 0.1) : 0;
    }

    disturbances.push({
      id: `dist-${generateId()}`,
      type,
      position,
      velocity,
      size,
      thermalSignature: thermal,
      acousticSignature: acoustic,
      radarCrossSection: rcs,
    });
  }

  return disturbances;
}

// Update disturbance positions
export function updateDisturbances(
  disturbances: Disturbance[],
  dt: number,
  areaSize: number = 2000
): Disturbance[] {
  return disturbances.map(d => {
    const newPos = {
      x: d.position.x + d.velocity.x * dt,
      y: d.position.y + d.velocity.y * dt,
      z: Math.max(0, d.position.z + d.velocity.z * dt),
    };
    // Wrap around area
    if (Math.abs(newPos.x) > areaSize) newPos.x *= -0.8;
    if (Math.abs(newPos.y) > areaSize) newPos.y *= -0.8;

    return { ...d, position: newPos };
  });
}
