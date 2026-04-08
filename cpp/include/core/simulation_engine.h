#pragma once
// Migrated from: src/engine/SimulationEngine.ts
#include "core/types.h"

namespace sim {

SimulationState createInitialState();
SimulationState tick(const SimulationState& state, double realDt);
SimulationState resetSimulation();

// Actions
SimulationState spawnNewDrone(const SimulationState& state, DroneType type);
SimulationState spawnJammerDrone(const SimulationState& state, JammingType jammingType = JammingType::Broadband);
SimulationState spawnBirdGroup(const SimulationState& state, BirdSpecies species = BirdSpecies::Pigeon, BirdBehavior behavior = BirdBehavior::Flock, int count = 5);
SimulationState changeEnvironment(const SimulationState& state, EnvironmentType type, TimeOfDay tod, WeatherCondition weather);
SimulationState toggleSensor(const SimulationState& state, const std::string& sensorName);
SimulationState launchInterceptionAction(const SimulationState& state, const std::string& trackId, InterceptionAction action);
SimulationState activateScenario(const SimulationState& state, const ScenarioConfig& scenario);
SimulationState toggleAutoEngage(const SimulationState& state);

} // namespace sim
