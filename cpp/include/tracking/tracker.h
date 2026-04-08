#pragma once
// Migrated from: src/engine/tracking.ts
#include "core/types.h"

namespace sim {

std::vector<Track> updateTracks(
    const std::vector<Track>& existingTracks,
    const std::vector<Detection>& newDetections,
    double timestamp,
    double dt);

} // namespace sim
