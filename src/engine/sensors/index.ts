import { SensorsConfig, SensorReading, DroneState, Disturbance, EnvironmentConfig } from '../../types';
import { JammerDroneState, JammingEffect, BirdState } from '../../types/advanced';
import { createDefaultCameraConfig, simulateCamera } from './camera';
import { createDefaultThermalConfig, simulateThermal } from './thermal';
import { createDefaultAcousticConfig, simulateAcoustic } from './acoustic';
import { createDefaultRadarConfig, simulateRadar } from './radar';
import { createDefaultLidarConfig, simulateLidar } from './lidar';
import { createDefaultRFConfig, simulateRF } from './rf';

export function createDefaultSensorsConfig(): SensorsConfig {
  return {
    camera: createDefaultCameraConfig(),
    thermal: createDefaultThermalConfig(),
    acoustic: createDefaultAcousticConfig(),
    radar: createDefaultRadarConfig(),
    lidar: createDefaultLidarConfig(),
    rf: createDefaultRFConfig(),
  };
}

export function simulateAllSensors(
  config: SensorsConfig,
  drones: DroneState[],
  disturbances: Disturbance[],
  env: EnvironmentConfig,
  timestamp: number,
  jammerDrones: JammerDroneState[] = [],
  jammingEffects: JammingEffect[] = [],
  birds: BirdState[] = []
): SensorReading[] {
  const readings: SensorReading[] = [];

  readings.push(simulateCamera(config.camera, drones, disturbances, env, timestamp));
  readings.push(simulateThermal(config.thermal, drones, disturbances, env, timestamp));
  readings.push(simulateAcoustic(config.acoustic, drones, disturbances, env, timestamp));
  readings.push(simulateRadar(config.radar, drones, disturbances, env, timestamp));
  readings.push(simulateLidar(config.lidar, drones, disturbances, env, timestamp));
  readings.push(simulateRF(config.rf, drones, jammerDrones, jammingEffects, birds, timestamp));

  return readings;
}

export {
  createDefaultCameraConfig,
  createDefaultThermalConfig,
  createDefaultAcousticConfig,
  createDefaultRadarConfig,
  createDefaultLidarConfig,
  createDefaultRFConfig,
};
