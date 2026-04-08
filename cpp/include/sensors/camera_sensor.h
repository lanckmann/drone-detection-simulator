#pragma once
#include "core/types.h"

namespace sim {

CameraConfig createDefaultCameraConfig();

CameraReading simulateCamera(
    const CameraConfig& config,
    const std::vector<DroneState>& drones,
    const std::vector<Disturbance>& disturbances,
    const EnvironmentConfig& env,
    double timestamp);

} // namespace sim
