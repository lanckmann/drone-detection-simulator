#pragma once
// Migrated from: src/engine/birds.ts
#include "core/types.h"

namespace sim {

std::vector<BirdState> spawnBirds(
    BirdSpecies species,
    BirdBehavior behavior,
    int count = 1,
    double areaSize = 1500.0);

BirdState updateBird(
    const BirdState& bird,
    const SimulationTime& time,
    double windSpeed);

bool isBirdInBounds(const BirdState& bird, double areaSize = 2000.0);

} // namespace sim
