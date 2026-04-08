#include "sensors/sensor_manager.h"
#include "sensors/camera_sensor.h"
#include "sensors/thermal_sensor.h"
#include "sensors/acoustic_sensor.h"
#include "sensors/radar_sensor.h"
#include "sensors/lidar_sensor.h"
#include "sensors/rf_sensor.h"

namespace sim {

SensorsConfig createDefaultSensorsConfig() {
    SensorsConfig sc;
    sc.camera   = createDefaultCameraConfig();
    sc.thermal  = createDefaultThermalConfig();
    sc.acoustic = createDefaultAcousticConfig();
    sc.radar    = createDefaultRadarConfig();
    sc.lidar    = createDefaultLidarConfig();
    sc.rf       = createDefaultRFConfig();
    return sc;
}

AllSensorReadings simulateAllSensors(
    const SensorsConfig& config,
    const std::vector<DroneState>& drones,
    const std::vector<Disturbance>& disturbances,
    const EnvironmentConfig& env,
    double timestamp,
    const std::vector<JammerDroneState>& jammerDrones,
    const std::vector<JammingEffect>& jammingEffects,
    const std::vector<BirdState>& birds)
{
    AllSensorReadings readings;
    readings.camera   = simulateCamera(config.camera, drones, disturbances, env, timestamp);
    readings.thermal  = simulateThermal(config.thermal, drones, disturbances, env, timestamp);
    readings.acoustic = simulateAcoustic(config.acoustic, drones, disturbances, env, timestamp);
    readings.radar    = simulateRadar(config.radar, drones, disturbances, env, timestamp);
    readings.lidar    = simulateLidar(config.lidar, drones, disturbances, env, timestamp);
    readings.rf       = simulateRF(config.rf, drones, jammerDrones, jammingEffects, birds, timestamp);
    return readings;
}

} // namespace sim
