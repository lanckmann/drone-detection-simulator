#pragma once
// Migrated from: src/engine/scenarios.ts
#include "core/types.h"

namespace sim {

const std::vector<ScenarioConfig>& getPredefinedScenarios();

const ScenarioConfig* getScenarioById(const std::string& id);

} // namespace sim
