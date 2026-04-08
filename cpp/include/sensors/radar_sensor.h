#pragma once
#include "core/types.h"

namespace sim {

RadarConfig createDefaultRadarConfig();

RadarReading simulateRadar(
    const RadarConfig& config,
    const std::vector<DroneState>& drones,
    const std::vector<Disturbance>& disturbances,
    const EnvironmentConfig& env,
    double timestamp);

} // namespace sim
