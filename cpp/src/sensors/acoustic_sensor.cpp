#include "sensors/acoustic_sensor.h"

namespace sim {

static const Vec3 SENSOR_ORIGIN = {0, 0, 1};

static const std::map<std::string, std::pair<double,double>> DRONE_FREQ_SIGNATURES = {
    {"micro", {4000, 8000}}, {"quadcopter", {2000, 6000}}, {"fast", {1500, 4000}},
    {"autonomous", {2000, 5000}}, {"swarm", {3000, 7000}},
};

static std::string droneTypeStr(DroneType t) {
    switch(t) {
        case DroneType::Micro: return "micro"; case DroneType::Quadcopter: return "quadcopter";
        case DroneType::Fast: return "fast"; case DroneType::Autonomous: return "autonomous";
        case DroneType::Swarm: return "swarm"; default: return "quadcopter";
    }
}

AcousticConfig createDefaultAcousticConfig() {
    AcousticConfig c;
    c.enabled = true; c.range = 500; c.noiseLevel = 0.2;
    c.backgroundNoise = 0.3; c.frequencyRangeLow = 100; c.frequencyRangeHigh = 10000; c.directional = true;
    return c;
}

AcousticReading simulateAcoustic(const AcousticConfig& config, const std::vector<DroneState>& drones,
    const std::vector<Disturbance>& disturbances, const EnvironmentConfig& env, double timestamp)
{
    AcousticReading reading; reading.timestamp = timestamp;
    if (!config.enabled) return reading;

    double bgNoise = config.backgroundNoise + env.ambientNoise * 0.5;
    double windNF = clamp(env.windSpeed / 20.0, 0, 0.5);
    double effBgNoise = clamp(bgNoise + windNF, 0, 1);

    for (const auto& drone : drones) {
        double dist = distance3D(SENSOR_ORIGIN, drone.position);
        if (dist > config.range) continue;
        double rawInt = drone.config.acousticLevel / (1.0 + std::pow(dist / 50.0, 2));
        double snr = rawInt / (effBgNoise + 0.01);
        if (snr < 0.3) continue;

        double bearing = bearingDeg(SENSOR_ORIGIN, drone.position);
        auto it = DRONE_FREQ_SIGNATURES.find(droneTypeStr(drone.config.type));
        double fLow = 2000, fHigh = 5000;
        if (it != DRONE_FREQ_SIGNATURES.end()) { fLow = it->second.first; fHigh = it->second.second; }
        double freqPeak = fLow + randomDouble() * (fHigh - fLow);
        double confidence = clamp(snr * 0.5 * (1.0 - dist / config.range), 0, 1);
        confidence = clamp(confidence + gaussianNoise(0, 0.05), 0, 1);
        if (freqPeak < config.frequencyRangeLow || freqPeak > config.frequencyRangeHigh) continue;

        AcousticSignal sig;
        sig.bearing = bearing + gaussianNoise(0, config.directional ? 3.0 : 15.0);
        sig.intensity = clamp(rawInt + gaussianNoise(0, 0.05), 0, 1);
        sig.frequencyPeak = freqPeak + gaussianNoise(0, 100);
        sig.confidence = confidence; sig.isDroneSignature = true;
        reading.signals.push_back(sig);
    }

    for (const auto& d : disturbances) {
        if (d.acousticSignature < 0.05) continue;
        double dist = distance3D(SENSOR_ORIGIN, d.position);
        if (dist > config.range) continue;
        double rawInt = d.acousticSignature / (1.0 + std::pow(dist / 50.0, 2));
        if (rawInt < effBgNoise * 0.5) continue;
        if (randomDouble() < 0.2) {
            double bearing = bearingDeg(SENSOR_ORIGIN, d.position);
            double freqPeak = 1000 + gaussianNoise(0, 800);
            if (d.type == DisturbanceType::Bird) freqPeak = 3000 + gaussianNoise(0, 500);
            else if (d.type == DisturbanceType::Vehicle) freqPeak = 500 + gaussianNoise(0, 200);
            AcousticSignal sig;
            sig.bearing = bearing + gaussianNoise(0, 10); sig.intensity = clamp(rawInt + gaussianNoise(0, 0.1), 0, 1);
            sig.frequencyPeak = freqPeak; sig.confidence = clamp(gaussianNoise(0.25, 0.15), 0.05, 0.5);
            sig.isDroneSignature = false;
            reading.signals.push_back(sig);
        }
    }
    return reading;
}

} // namespace sim
