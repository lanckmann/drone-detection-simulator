#pragma once
#include "core/types.h"

namespace sim {

RFSensorConfig createDefaultRFConfig();

RFReading simulateRF(
    const RFSensorConfig& config,
    const std::vector<DroneState>& drones,
    const std::vector<JammerDroneState>& jammerDrones,
    const std::vector<JammingEffect>& jammingEffects,
    const std::vector<BirdState>& birds,
    double timestamp);

} // namespace sim
