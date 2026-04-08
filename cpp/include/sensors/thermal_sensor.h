#pragma once
#include "core/types.h"

namespace sim {

ThermalConfig createDefaultThermalConfig();

ThermalReading simulateThermal(
    const ThermalConfig& config,
    const std::vector<DroneState>& drones,
    const std::vector<Disturbance>& disturbances,
    const EnvironmentConfig& env,
    double timestamp);

} // namespace sim
