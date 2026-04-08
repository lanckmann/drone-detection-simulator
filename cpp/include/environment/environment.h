#pragma once
// Migrated from: src/engine/environment.ts
#include "core/types.h"

namespace sim {

EnvironmentConfig createEnvironment(
    EnvironmentType type = EnvironmentType::Urban,
    TimeOfDay timeOfDay  = TimeOfDay::Day,
    WeatherCondition weather = WeatherCondition::Clear);

std::vector<Disturbance> generateDisturbances(
    const EnvironmentConfig& env,
    const SimulationTime& time,
    double areaSize = 2000.0);

std::vector<Disturbance> updateDisturbances(
    const std::vector<Disturbance>& disturbances,
    double dt,
    double areaSize = 2000.0);

} // namespace sim
