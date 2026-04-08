#pragma once
#include "core/types.h"

namespace sim {

AcousticConfig createDefaultAcousticConfig();

AcousticReading simulateAcoustic(
    const AcousticConfig& config,
    const std::vector<DroneState>& drones,
    const std::vector<Disturbance>& disturbances,
    const EnvironmentConfig& env,
    double timestamp);

} // namespace sim
