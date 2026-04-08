#pragma once
// Migrated from: src/engine/metrics.ts
#include "core/types.h"

namespace sim {

SimulationMetrics createInitialMetrics();

struct MetricsUpdateResult {
    SimulationMetrics              metrics;
    std::vector<SimulationEvent>   events;
};

MetricsUpdateResult updateMetrics(
    const SimulationMetrics& current,
    const std::vector<Detection>& detections,
    const std::vector<DroneState>& drones,
    const std::vector<Track>& tracks,
    double timestamp);

std::string exportResults(
    const SimulationMetrics& metrics,
    const std::vector<SimulationEvent>& events,
    const std::vector<Track>& tracks);

} // namespace sim
