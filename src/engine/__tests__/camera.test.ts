import { describe, expect, it } from 'vitest';
import { Vec3 } from '../../types';
import { detectFromCamera } from '../detection';
import { spawnDrone } from '../drones';
import { createEnvironment } from '../environment';
import { setSeed } from '../random';
import { createDefaultCameraConfig, simulateCamera } from '../sensors/camera';

const DEG = 180 / Math.PI;
const azimuth = (p: Vec3) => Math.atan2(p.x, p.y) * DEG;
const elevation = (p: Vec3) => Math.atan2(p.z, Math.hypot(p.x, p.y)) * DEG;

/** Position vue par la caméra pour un drone placé à `position`. */
function seenAt(position: Vec3): Vec3 {
  setSeed(11);
  const drone = { ...spawnDrone('quadcopter', 0)[0], position };
  const env = createEnvironment('urban', 'day', 'clear');
  const config = { ...createDefaultCameraConfig(), occlusionProbability: 0 };
  const detections = detectFromCamera(simulateCamera(config, [drone], [], env, 0), 0);
  expect(detections).toHaveLength(1);
  return detections[0].position;
}

describe('caméra', () => {
  it('voit à gauche un drone qui est à gauche', () => {
    // Régression : la projection prenait la valeur absolue de l'azimut et renvoyait
    // tous les drones de gauche dans la moitié droite de l'image.
    const seen = seenAt({ x: -150, y: 200, z: 60 });
    expect(seen.x).toBeLessThan(0);
  });

  it.each([
    ['à gauche', { x: -150, y: 200, z: 60 }],
    ['à droite', { x: 120, y: 220, z: 40 }],
    ["dans l'axe", { x: 0, y: 250, z: 90 }],
  ])('retrouve la direction d’un drone %s à quelques degrés près', (_label, position) => {
    const seen = seenAt(position);
    expect(Math.abs(azimuth(seen) - azimuth(position))).toBeLessThan(4);
    // Régression : l'élévation relue valait 56 % de l'élévation projetée.
    expect(Math.abs(elevation(seen) - elevation({ ...position, z: position.z - 2 }))).toBeLessThan(4);
  });

  it('ne voit pas un drone hors du champ', () => {
    setSeed(11);
    const behind = { ...spawnDrone('quadcopter', 0)[0], position: { x: 0, y: -300, z: 60 } };
    const env = createEnvironment('urban', 'day', 'clear');
    const reading = simulateCamera(createDefaultCameraConfig(), [behind], [], env, 0);
    expect(reading.detections).toHaveLength(0);
  });
});
