import { describe, expect, it } from 'vitest';
import { Detection, Vec3 } from '../../types';
import { fuseDetections } from '../fusion';

function detection(sensor: string, position: Vec3, confidence = 0.6): Detection {
  return {
    id: `test-${sensor}`,
    timestamp: 0,
    position,
    velocity: { x: 0, y: 0, z: 0 },
    heading: 0,
    confidence,
    method: 'threshold',
    sensorSources: [sensor],
    classification: 'test',
    threatLevel: 'low',
    isTrue: true,
  };
}

// Un drone à 500 m, 37° à droite de l'axe, 100 m d'altitude.
const DRONE: Vec3 = { x: 300, y: 400, z: 100 };
const scaled = (p: Vec3, k: number): Vec3 => ({ x: p.x * k, y: p.y * k, z: p.z * k });

describe('fusion des détections', () => {
  it('rattache une caméra au contact radar de même direction, même si sa distance est fausse', () => {
    const fused = fuseDetections(
      [detection('radar', DRONE), detection('camera', scaled(DRONE, 0.4))],
      0,
    );
    expect(fused).toHaveLength(1);
    expect(fused[0].sensorSources.sort()).toEqual(['camera', 'radar']);
  });

  it('garde la position du radar : la caméra confirme mais ne déplace pas', () => {
    const [fused] = fuseDetections(
      [detection('radar', DRONE), detection('camera', scaled(DRONE, 0.4))],
      0,
    );
    expect(fused.position).toEqual(DRONE);
  });

  it('ne rattache pas une caméra qui regarde ailleurs', () => {
    const elsewhere: Vec3 = { x: -300, y: 400, z: 100 };
    const fused = fuseDetections([detection('radar', DRONE), detection('camera', elsewhere)], 0);
    expect(fused).toHaveLength(2);
  });

  it('rattache un point thermique dont seule la profondeur est fausse', () => {
    const wrongDepth: Vec3 = { x: DRONE.x + 30, y: 60, z: DRONE.z - 20 };
    const fused = fuseDetections([detection('radar', DRONE), detection('thermal', wrongDepth)], 0);
    expect(fused).toHaveLength(1);
  });

  it('rattache un signal acoustique sur le même relèvement', () => {
    const sameBearing: Vec3 = { x: 60, y: 80, z: 80 };
    const fused = fuseDetections([detection('radar', DRONE), detection('acoustic', sameBearing)], 0);
    expect(fused).toHaveLength(1);
  });

  it("choisit, entre deux contacts radar, celui qui est dans l'axe de la caméra", () => {
    const other: Vec3 = { x: -500, y: 300, z: 60 };
    const fused = fuseDetections(
      [detection('radar', other), detection('radar', DRONE), detection('camera', scaled(DRONE, 0.5))],
      0,
    );
    expect(fused).toHaveLength(2);
    const withCamera = fused.find(f => f.sensorSources.includes('camera'));
    expect(withCamera?.position).toEqual(DRONE);
  });

  it('plusieurs capteurs sur un objet donnent plus de confiance qu’un seul', () => {
    const [alone] = fuseDetections([detection('radar', DRONE)], 0);
    const [corroborated] = fuseDetections(
      [detection('radar', DRONE), detection('camera', scaled(DRONE, 0.4))],
      0,
    );
    expect(corroborated.confidence).toBeGreaterThan(alone.confidence);
  });

  it('sans radar ni lidar, regroupe par position comme avant', () => {
    const near: Vec3 = { x: DRONE.x + 50, y: DRONE.y, z: DRONE.z };
    const far: Vec3 = { x: -800, y: 100, z: 50 };
    const fused = fuseDetections(
      [detection('camera', DRONE), detection('thermal', near), detection('camera', far)],
      0,
    );
    expect(fused).toHaveLength(2);
  });

  it('retourne une liste vide sans détection', () => {
    expect(fuseDetections([], 0)).toEqual([]);
  });
});
