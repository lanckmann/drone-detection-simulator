#include "core/simulation_engine.h"
#include "environment/environment.h"
#include "entities/drone.h"
#include "entities/bird.h"
#include "sensors/sensor_manager.h"
#include "detection/detector.h"
#include "fusion/fusion.h"
#include "tracking/tracker.h"
#include "jamming/jamming.h"
#include "classification/classifier.h"
#include "interception/interception.h"
#include "metrics/metrics.h"
#include "metrics/advanced_metrics.h"
#include "sensors/rf_sensor.h"
#include <algorithm>
#include <set>

namespace sim {

static DroneType strToDroneType(const std::string& t) {
    if (t == "micro") return DroneType::Micro;
    if (t == "quadcopter") return DroneType::Quadcopter;
    if (t == "fast") return DroneType::Fast;
    if (t == "autonomous") return DroneType::Autonomous;
    if (t == "swarm") return DroneType::Swarm;
    if (t == "jammer") return DroneType::Jammer;
    if (t == "biomimetic") return DroneType::Biomimetic;
    return DroneType::Quadcopter;
}

// A "swarm" spawn already creates several drones, so its count is not multiplied again.
static void spawnScenarioDrones(SimulationState& s, const ScenarioDroneSpawn& ds, double time) {
    int calls = ds.type == "swarm" ? 1 : ds.count;
    for (int i = 0; i < calls; ++i) {
        auto spawned = spawnDrone(strToDroneType(ds.type), time);
        if (ds.isJammer) {
            for (const auto& d : spawned)
                s.advanced.jammerDrones.push_back(createJammerDrone(d, ds.jammingType));
        } else {
            s.drones.insert(s.drones.end(), spawned.begin(), spawned.end());
        }
    }
}

SimulationState createInitialState() {
    SimulationState s;
    s.environment = createEnvironment(EnvironmentType::Urban, TimeOfDay::Day, WeatherCondition::Clear);
    s.disturbances = generateDisturbances(s.environment, s.time);
    s.sensors = createDefaultSensorsConfig();
    s.metrics = createInitialMetrics();
    s.advanced.interceptionConfig = createDefaultInterceptionConfig();
    s.advanced.rfSensorConfig = createDefaultRFConfig();
    s.advanced.advancedMetrics = createInitialAdvancedMetrics();
    return s;
}

SimulationState tick(const SimulationState& state, double realDt) {
    if (!state.running) return state;

    SimulationState s = state;
    double dt = realDt * s.speed;

    s.time.elapsed += dt;
    s.time.delta = dt;
    s.time.tickCount++;

    // Update regular drones
    {
        std::vector<DroneState> updated;
        for (const auto& d : s.drones) {
            auto u = updateDrone(d, s.time, s.environment.windSpeed);
            if (isDroneInBounds(u)) updated.push_back(u);
        }
        s.drones = updated;
    }

    // Update jammer drones
    {
        std::vector<JammerDroneState> updated;
        for (auto j : s.advanced.jammerDrones) {
            DroneState base = static_cast<DroneState>(j);
            base = updateDrone(base, s.time, s.environment.windSpeed);
            if (!isDroneInBounds(base)) continue;
            static_cast<DroneState&>(j) = base;
            updated.push_back(j);
        }
        s.advanced.jammerDrones = updated;
    }

    // Update birds
    {
        std::vector<BirdState> updated;
        for (const auto& b : s.advanced.birds) {
            auto u = updateBird(b, s.time, s.environment.windSpeed);
            if (isBirdInBounds(u)) updated.push_back(u);
        }
        s.advanced.birds = updated;
    }

    // Scenario: release the entities whose delay elapsed during this step
    if (s.advanced.activeScenario) {
        const double before = s.advanced.scenarioElapsed;
        s.advanced.scenarioElapsed += dt;
        const double now = s.advanced.scenarioElapsed;
        const ScenarioConfig scenario = *s.advanced.activeScenario;
        for (const auto& ds : scenario.drones) {
            if (ds.delay > before && ds.delay <= now) {
                spawnScenarioDrones(s, ds, s.time.elapsed);
                SimulationEvent evt;
                evt.id = "evt-" + generateId();
                evt.timestamp = s.time.elapsed;
                evt.type = "scenario_event";
                evt.message = "Scenario: " + ds.type + " entre dans la zone";
                s.events.push_back(evt);
            }
        }
        for (const auto& bs : scenario.birds) {
            if (bs.delay > before && bs.delay <= now) {
                auto newBirds = spawnBirds(bs.species, bs.behavior, bs.count);
                s.advanced.birds.insert(s.advanced.birds.end(), newBirds.begin(), newBirds.end());
            }
        }
    }

    // Compute jamming effects
    auto jammingEffects = computeJammingEffects(s.advanced.jammerDrones, s.time);

    // Emit jamming events
    if (!jammingEffects.empty() && s.advanced.jammingEffects.empty()) {
        SimulationEvent evt;
        evt.id = "evt-" + generateId(); evt.timestamp = s.time.elapsed;
        evt.type = "jamming_detected";
        evt.message = "Brouillage detecte: " + std::to_string(jammingEffects.size()) + " effet(s) actif(s)";
        s.events.push_back(evt);
    } else if (jammingEffects.empty() && !s.advanced.jammingEffects.empty()) {
        SimulationEvent evt;
        evt.id = "evt-" + generateId(); evt.timestamp = s.time.elapsed;
        evt.type = "jamming_ended"; evt.message = "Brouillage termine";
        s.events.push_back(evt);
    }
    s.advanced.jammingEffects = jammingEffects;

    // Update disturbances
    s.disturbances = updateDisturbances(s.disturbances, dt);
    if (s.time.tickCount % 300 == 0) {
        s.disturbances = generateDisturbances(s.environment, s.time);
    }

    // Combine all drones for sensors
    std::vector<DroneState> allDrones = s.drones;
    for (const auto& j : s.advanced.jammerDrones) {
        allDrones.push_back(static_cast<const DroneState&>(j));
    }

    // Simulate all sensors
    s.sensorReadings = simulateAllSensors(s.sensors, allDrones, s.disturbances, s.environment,
        s.time.elapsed, s.advanced.jammerDrones, jammingEffects, s.advanced.birds);

    // Process detections
    auto individualDetections = processAllDetections(s.sensorReadings, s.time.elapsed);
    individualDetections = tagGroundTruth(individualDetections, allDrones);

    auto fusedDetections = fuseDetections(individualDetections, s.time.elapsed);
    auto taggedFused = tagGroundTruth(fusedDetections, allDrones);

    s.detections.clear();
    s.detections.insert(s.detections.end(), individualDetections.begin(), individualDetections.end());
    s.detections.insert(s.detections.end(), taggedFused.begin(), taggedFused.end());

    // Update tracks
    s.tracks = updateTracks(s.tracks, taggedFused, s.time.elapsed, dt);

    // Advanced classification
    std::vector<ClassificationResult> classifications;
    for (const auto& track : s.tracks) {
        if (track.isActive && track.detections.size() >= 2) {
            const RFReading* rfPtr = nullptr;
            if (s.sensorReadings.rf.timestamp > 0) rfPtr = &s.sensorReadings.rf;
            classifications.push_back(classifyTarget(track, allDrones, s.advanced.birds, rfPtr, jammingEffects, s.time.elapsed));
        }
    }
    s.advanced.classifications = classifications;

    // Attach classifications to tracks
    for (auto& track : s.tracks) {
        for (const auto& cls : classifications) {
            if (cls.targetId == track.id) {
                track.classificationResult = cls;
                break;
            }
        }
    }

    // Interception
    s.advanced.interceptionMissions = updateInterceptions(
        s.advanced.interceptionMissions, s.tracks, s.advanced.interceptionConfig, s.time, jammingEffects);

    auto autoMissions = autoEngageTracks(s.tracks, s.advanced.interceptionMissions,
        s.advanced.interceptionConfig, s.time.elapsed, jammingEffects);
    for (const auto& m : autoMissions) {
        s.advanced.interceptionMissions.push_back(m);
        SimulationEvent evt;
        evt.id = "evt-" + generateId(); evt.timestamp = s.time.elapsed;
        evt.type = "interception_start";
        evt.message = "Interception lancee: " + interceptionActionToString(m.action);
        s.events.push_back(evt);
    }

    for (const auto& m : s.advanced.interceptionMissions) {
        if (m.endTime == s.time.elapsed && !m.outcome.empty()) {
            SimulationEvent evt;
            evt.id = "evt-" + generateId(); evt.timestamp = s.time.elapsed;
            evt.type = "interception_result";
            evt.message = "Interception " + std::string(m.outcome == "neutralized" ? "REUSSIE" : "ECHOUEE") +
                          ": " + interceptionActionToString(m.action) + " -> " + m.outcome;
            s.events.push_back(evt);
        }
    }

    // Update metrics
    auto metricsResult = updateMetrics(s.metrics, s.detections, allDrones, s.tracks, s.time.elapsed);
    s.metrics = metricsResult.metrics;
    s.events.insert(s.events.end(), metricsResult.events.begin(), metricsResult.events.end());

    s.advanced.advancedMetrics = updateAdvancedMetrics(s.advanced.advancedMetrics, s.drones,
        s.advanced.jammerDrones, s.advanced.birds, s.tracks, classifications,
        s.advanced.interceptionMissions, jammingEffects, s.sensors.rf.enabled, s.detections);

    // Mark drones as detected
    std::set<std::string> detectedIds;
    for (const auto& d : taggedFused) {
        if (!d.droneId.empty()) detectedIds.insert(d.droneId);
    }
    for (auto& d : s.drones) d.isDetected = detectedIds.count(d.id) > 0;
    for (auto& j : s.advanced.jammerDrones) {
        j.isDetected = detectedIds.count(j.id) > 0;
        int jammed = 0;
        for (const auto& e : jammingEffects) { if (e.sourceId == j.id) jammed++; }
        j.jammedSensorCount = jammed;
    }

    // Trim events
    if (s.events.size() > 300) {
        s.events.erase(s.events.begin(), s.events.begin() + (s.events.size() - 300));
    }

    return s;
}

SimulationState resetSimulation() { return createInitialState(); }

SimulationState spawnNewDrone(const SimulationState& state, DroneType type) {
    SimulationState s = state;
    auto newDrones = spawnDrone(type, s.time.elapsed);
    if (type == DroneType::Jammer) {
        for (const auto& d : newDrones)
            s.advanced.jammerDrones.push_back(createJammerDrone(d, JammingType::Broadband));
    } else {
        s.drones.insert(s.drones.end(), newDrones.begin(), newDrones.end());
    }
    return s;
}

SimulationState spawnJammerDrone(const SimulationState& state, JammingType jammingType) {
    SimulationState s = state;
    auto newDrones = spawnDrone(DroneType::Jammer, s.time.elapsed);
    for (const auto& d : newDrones)
        s.advanced.jammerDrones.push_back(createJammerDrone(d, jammingType));
    return s;
}

SimulationState spawnBirdGroup(const SimulationState& state, BirdSpecies species, BirdBehavior behavior, int count) {
    SimulationState s = state;
    auto newBirds = spawnBirds(species, behavior, count);
    s.advanced.birds.insert(s.advanced.birds.end(), newBirds.begin(), newBirds.end());
    return s;
}

SimulationState changeEnvironment(const SimulationState& state, EnvironmentType type, TimeOfDay tod, WeatherCondition weather) {
    SimulationState s = state;
    s.environment = createEnvironment(type, tod, weather);
    s.disturbances = generateDisturbances(s.environment, s.time);
    return s;
}

SimulationState toggleSensor(const SimulationState& state, const std::string& sensorName) {
    SimulationState s = state;
    if (sensorName == "camera") s.sensors.camera.enabled = !s.sensors.camera.enabled;
    else if (sensorName == "thermal") s.sensors.thermal.enabled = !s.sensors.thermal.enabled;
    else if (sensorName == "acoustic") s.sensors.acoustic.enabled = !s.sensors.acoustic.enabled;
    else if (sensorName == "radar") s.sensors.radar.enabled = !s.sensors.radar.enabled;
    else if (sensorName == "lidar") s.sensors.lidar.enabled = !s.sensors.lidar.enabled;
    else if (sensorName == "rf") s.sensors.rf.enabled = !s.sensors.rf.enabled;
    return s;
}

SimulationState launchInterceptionAction(const SimulationState& state, const std::string& trackId, InterceptionAction action) {
    SimulationState s = state;
    for (const auto& track : s.tracks) {
        if (track.id == trackId) {
            auto mission = launchInterception(track, action, s.advanced.interceptionConfig,
                s.time.elapsed, s.advanced.jammingEffects);
            s.advanced.interceptionMissions.push_back(mission);
            SimulationEvent evt;
            evt.id = "evt-" + generateId(); evt.timestamp = s.time.elapsed;
            evt.type = "interception_start";
            evt.message = "Interception manuelle: " + interceptionActionToString(action);
            s.events.push_back(evt);
            break;
        }
    }
    return s;
}

SimulationState activateScenario(const SimulationState& /*state*/, const ScenarioConfig& scenario) {
    SimulationState s = createInitialState();

    // Parse environment from scenario strings
    EnvironmentType et = EnvironmentType::Urban;
    if (scenario.envType == "rural") et = EnvironmentType::Rural;
    else if (scenario.envType == "industrial") et = EnvironmentType::Industrial;
    else if (scenario.envType == "sensitive_zone") et = EnvironmentType::SensitiveZone;

    TimeOfDay tod = TimeOfDay::Day;
    if (scenario.envTimeOfDay == "night") tod = TimeOfDay::Night;
    else if (scenario.envTimeOfDay == "dawn") tod = TimeOfDay::Dawn;
    else if (scenario.envTimeOfDay == "dusk") tod = TimeOfDay::Dusk;

    WeatherCondition wc = WeatherCondition::Clear;
    if (scenario.envWeather == "fog") wc = WeatherCondition::Fog;
    else if (scenario.envWeather == "rain") wc = WeatherCondition::Rain;
    else if (scenario.envWeather == "wind") wc = WeatherCondition::Wind;

    s.environment = createEnvironment(et, tod, wc);
    s.disturbances = generateDisturbances(s.environment, s.time);
    s.advanced.activeScenario = scenario;

    // Entities with no delay enter now; the others are released by tick().
    for (const auto& ds : scenario.drones) {
        if (ds.delay <= 0) spawnScenarioDrones(s, ds, 0);
    }

    for (const auto& bs : scenario.birds) {
        if (bs.delay > 0) continue;
        auto newBirds = spawnBirds(bs.species, bs.behavior, bs.count);
        s.advanced.birds.insert(s.advanced.birds.end(), newBirds.begin(), newBirds.end());
    }

    SimulationEvent evt;
    evt.id = "evt-" + generateId(); evt.timestamp = 0;
    evt.type = "scenario_event";
    evt.message = "Scenario active: " + scenario.name;
    s.events.push_back(evt);

    s.running = true;
    return s;
}

SimulationState toggleAutoEngage(const SimulationState& state) {
    SimulationState s = state;
    s.advanced.interceptionConfig.autoEngage = !s.advanced.interceptionConfig.autoEngage;
    return s;
}

} // namespace sim
