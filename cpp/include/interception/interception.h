#pragma once
// Migrated from: src/engine/interception.ts
#include "core/types.h"

namespace sim {

InterceptionConfig createDefaultInterceptionConfig();

InterceptionMission launchInterception(
    const Track& track,
    InterceptionAction action,
    const InterceptionConfig& config,
    double timestamp,
    const std::vector<JammingEffect>& jammingEffects);

std::vector<InterceptionMission> updateInterceptions(
    const std::vector<InterceptionMission>& missions,
    const std::vector<Track>& tracks,
    const InterceptionConfig& config,
    const SimulationTime& time,
    const std::vector<JammingEffect>& jammingEffects);

std::vector<InterceptionMission> autoEngageTracks(
    const std::vector<Track>& tracks,
    const std::vector<InterceptionMission>& existingMissions,
    const InterceptionConfig& config,
    double timestamp,
    const std::vector<JammingEffect>& jammingEffects);

} // namespace sim
