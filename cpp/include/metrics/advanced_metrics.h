#pragma once
// Migrated from: src/engine/advancedMetrics.ts
#include "core/types.h"

namespace sim {

AdvancedMetrics createInitialAdvancedMetrics();

AdvancedMetrics updateAdvancedMetrics(
    const AdvancedMetrics& current,
    const std::vector<DroneState>& drones,
    const std::vector<JammerDroneState>& jammerDrones,
    const std::vector<BirdState>& birds,
    const std::vector<Track>& tracks,
    const std::vector<ClassificationResult>& classifications,
    const std::vector<InterceptionMission>& missions,
    const std::vector<JammingEffect>& jammingEffects,
    bool rfEnabled,
    const std::vector<Detection>& detections);

} // namespace sim
