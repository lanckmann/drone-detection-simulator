#pragma once
// Migrated from: src/engine/drones.ts
#include "core/types.h"
#include <map>

namespace sim {

extern const std::map<DroneType, DroneConfig> DRONE_PROFILES;

std::vector<DroneState> spawnDrone(
    DroneType type,
    double time,
    double areaSize = 1500.0);

DroneState updateDrone(
    const DroneState& drone,
    const SimulationTime& time,
    double windSpeed);

bool isDroneInBounds(const DroneState& drone, double areaSize = 2000.0);

} // namespace sim
