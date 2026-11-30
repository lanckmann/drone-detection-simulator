import { random } from './random';
import { Vec3, Vec2 } from '../types';

export function distance3D(a: Vec3, b: Vec3): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2);
}

export function distance2D(a: Vec2, b: Vec2): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

export function normalize3D(v: Vec3): Vec3 {
  const mag = Math.sqrt(v.x ** 2 + v.y ** 2 + v.z ** 2);
  if (mag === 0) return { x: 0, y: 0, z: 0 };
  return { x: v.x / mag, y: v.y / mag, z: v.z / mag };
}

export function add3D(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function scale3D(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function gaussianNoise(mean: number = 0, stddev: number = 1): number {
  const u1 = random();
  const u2 = random();
  return mean + stddev * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export function randomInRange(min: number, max: number): number {
  return min + random() * (max - min);
}

export function azimuthBetween(from: Vec3, to: Vec3): number {
  return Math.atan2(to.x - from.x, to.y - from.y);
}

export function elevationBetween(from: Vec3, to: Vec3): number {
  const hDist = Math.sqrt((to.x - from.x) ** 2 + (to.y - from.y) ** 2);
  return Math.atan2(to.z - from.z, hDist);
}

export function generateId(): string {
  return random().toString(36).substring(2, 9);
}

export function bearingDeg(from: Vec3, to: Vec3): number {
  const rad = Math.atan2(to.x - from.x, to.y - from.y);
  return ((rad * 180) / Math.PI + 360) % 360;
}

export function velocityMagnitude(v: Vec3): number {
  return Math.sqrt(v.x ** 2 + v.y ** 2 + v.z ** 2);
}

// Atmospheric attenuation factor based on weather
export function atmosphericAttenuation(
  distance: number,
  visibility: number,
  weather: string
): number {
  let baseAttenuation = Math.exp(-distance / visibility);
  switch (weather) {
    case 'fog': baseAttenuation *= 0.4; break;
    case 'rain': baseAttenuation *= 0.6; break;
    case 'backlight': baseAttenuation *= 0.7; break;
    default: break;
  }
  return clamp(baseAttenuation, 0, 1);
}
