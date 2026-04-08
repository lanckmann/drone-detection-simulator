#pragma once
#include "core/types.h"

namespace sim {

SensorsConfig createDefaultSensorsConfig();

AllSensorReadings simulateAllSensors(
    const SensorsConfig& config,
    const std::vector<DroneState>& drones,
    const std::vector<Disturbance>& disturbances,
    const EnvironmentConfig& env,
    double timestamp,
    const std::vector<JammerDroneState>& jammerDrones = {},
    const std::vector<JammingEffect>& jammingEffects = {},
    const std::vector<BirdState>& birds = {});

} // namespace sim
