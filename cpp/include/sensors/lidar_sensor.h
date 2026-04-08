#pragma once
#include "core/types.h"

namespace sim {

LidarConfig createDefaultLidarConfig();

LidarReading simulateLidar(
    const LidarConfig& config,
    const std::vector<DroneState>& drones,
    const std::vector<Disturbance>& disturbances,
    const EnvironmentConfig& env,
    double timestamp);

} // namespace sim
