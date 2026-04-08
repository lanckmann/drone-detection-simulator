#pragma once
// Migrated from: src/engine/classification.ts
#include "core/types.h"

namespace sim {

ClassificationResult classifyTarget(
    const Track& track,
    const std::vector<DroneState>& drones,
    const std::vector<BirdState>& birds,
    const RFReading* rfReading,
    const std::vector<JammingEffect>& jammingEffects,
    double timestamp);

} // namespace sim
