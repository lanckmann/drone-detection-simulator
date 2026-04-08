#pragma once
// Migrated from: src/engine/fusion.ts
#include "core/types.h"

namespace sim {

std::vector<Detection> fuseDetections(
    const std::vector<Detection>& individualDetections,
    double timestamp);

} // namespace sim
