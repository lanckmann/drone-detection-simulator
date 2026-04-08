#pragma once
// Migrated from: src/engine/jamming.ts
#include "core/types.h"

namespace sim {

extern const std::map<JammingType, JammingConfig> JAMMING_PRESETS;

JammerDroneState createJammerDrone(const DroneState& drone, JammingType type = JammingType::Broadband);

std::vector<JammingEffect> computeJammingEffects(
    const std::vector<JammerDroneState>& jammerDrones,
    const SimulationTime& time);

double applyJammingDegradation(
    double confidence,
    const std::string& sensorName,
    const std::vector<JammingEffect>& effects);

double getOverallJammingSeverity(const std::vector<JammingEffect>& effects);

} // namespace sim
