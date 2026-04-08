#include "jamming/jamming.h"

namespace sim {

static const Vec3 SENSOR_ORIGIN = {0, 0, 2};

const std::map<JammingType, JammingConfig> JAMMING_PRESETS = {
    {JammingType::Broadband, {JammingType::Broadband, 0.8, 800, 1.0, 0, M_PI*2, {"radar","rf","gps"}}},
    {JammingType::Intermittent, {JammingType::Intermittent, 0.6, 600, 0.4, 0, M_PI*2, {"radar","rf"}}},
    {JammingType::Directional, {JammingType::Directional, 0.9, 1200, 1.0, 0, M_PI/6, {"radar","rf"}}},
    {JammingType::CommandLink, {JammingType::CommandLink, 0.7, 500, 1.0, 0, M_PI*2, {"rf"}}},
    {JammingType::GPS, {JammingType::GPS, 0.85, 1000, 1.0, 0, M_PI*2, {"gps"}}},
};

static std::vector<std::string> bandToSensors(const std::string& band) {
    if (band == "radar") return {"radar"};
    if (band == "rf") return {"rf"};
    if (band == "gps") return {"rf", "radar"};
    if (band == "acoustic") return {"acoustic"};
    return {};
}

JammerDroneState createJammerDrone(const DroneState& drone, JammingType type) {
    JammerDroneState j;
    static_cast<DroneState&>(j) = drone;
    auto it = JAMMING_PRESETS.find(type);
    j.jammingConfig = (it != JAMMING_PRESETS.end()) ? it->second : JAMMING_PRESETS.at(JammingType::Broadband);
    j.jammingActive = true;
    j.jammedSensorCount = 0;
    return j;
}

std::vector<JammingEffect> computeJammingEffects(const std::vector<JammerDroneState>& jammerDrones, const SimulationTime& time) {
    std::vector<JammingEffect> effects;

    for (const auto& jammer : jammerDrones) {
        if (!jammer.jammingActive) continue;
        const auto& cfg = jammer.jammingConfig;

        if (cfg.type == JammingType::Intermittent) {
            double cyclePhase = std::fmod(time.elapsed * 2.0, 1.0);
            if (cyclePhase > cfg.dutyCycle) continue;
        }

        double dist = distance3D(jammer.position, SENSOR_ORIGIN);
        if (dist > cfg.range) continue;

        if (cfg.type == JammingType::Directional) {
            double bearingToSensor = azimuthBetween(jammer.position, SENSOR_ORIGIN);
            double angleDiff = std::abs(bearingToSensor - cfg.directionAngle);
            double normalizedDiff = std::min(angleDiff, M_PI * 2 - angleDiff);
            if (normalizedDiff > cfg.directionWidth / 2) continue;
        }

        double distanceFactor = 1.0 - (dist / cfg.range);
        double baseDegradation = cfg.power * distanceFactor;

        for (const auto& band : cfg.affectedBands) {
            auto sensors = bandToSensors(band);
            for (const auto& sensor : sensors) {
                double degradation = clamp(1.0 - baseDegradation * (0.8 + gaussianNoise(0, 0.1)), 0.05, 1.0);
                JammingEffect eff;
                eff.sourceId = jammer.id;
                eff.jammingType = cfg.type;
                eff.affectedSensor = sensor;
                eff.degradationFactor = degradation;
                eff.isActive = true;
                eff.position = jammer.position;
                eff.range = cfg.range;
                effects.push_back(eff);
            }
        }
    }
    return effects;
}

double applyJammingDegradation(double confidence, const std::string& sensorName, const std::vector<JammingEffect>& effects) {
    double minDeg = 1.0;
    for (const auto& eff : effects) {
        if (eff.affectedSensor == sensorName && eff.isActive)
            minDeg = std::min(minDeg, eff.degradationFactor);
    }
    return clamp(confidence * minDeg, 0, 1);
}

double getOverallJammingSeverity(const std::vector<JammingEffect>& effects) {
    if (effects.empty()) return 0;
    double avg = 0;
    for (const auto& e : effects) avg += (1.0 - e.degradationFactor);
    return clamp(avg / effects.size(), 0, 1);
}

} // namespace sim
