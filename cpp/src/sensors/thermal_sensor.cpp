#include "sensors/thermal_sensor.h"

namespace sim {

static const Vec3 SENSOR_ORIGIN = {0, 0, 2};

ThermalConfig createDefaultThermalConfig() {
    ThermalConfig c;
    c.enabled = true; c.range = 1000; c.noiseLevel = 0.15;
    c.sensitivity = 0.05; c.resolution = {640, 480};
    return c;
}

ThermalReading simulateThermal(const ThermalConfig& config, const std::vector<DroneState>& drones,
    const std::vector<Disturbance>& disturbances, const EnvironmentConfig& env, double timestamp)
{
    ThermalReading reading; reading.timestamp = timestamp;
    if (!config.enabled) return reading;

    double contrastBoost = 1.0;
    if (env.timeOfDay == TimeOfDay::Night) contrastBoost = 1.5;
    else if (env.timeOfDay == TimeOfDay::Dawn || env.timeOfDay == TimeOfDay::Dusk) contrastBoost = 1.2;
    double weatherFactor = 1.0;
    if (env.weather == WeatherCondition::Rain) weatherFactor = 0.6;
    if (env.weather == WeatherCondition::Fog) weatherFactor = 0.5;
    std::string ws = weatherToString(env.weather);

    for (const auto& drone : drones) {
        double dist = distance3D(SENSOR_ORIGIN, drone.position);
        if (dist > config.range) continue;
        double ti = drone.config.thermalSignature * contrastBoost * weatherFactor;
        if (ti < config.sensitivity) continue;
        double att = atmosphericAttenuation(dist, env.visibility, ws);
        double apparentIntensity = ti * att;
        double apparentSize = clamp((drone.config.size / dist) * 100, 1, 50);
        double confidence = clamp(apparentIntensity * (1 - config.noiseLevel) * (1 - dist / config.range), 0, 1);
        confidence = clamp(confidence + gaussianNoise(0, 0.05), 0, 1);
        if (confidence < 0.15) continue;

        double nx = (drone.position.x / config.range + 0.5) * config.resolution.x;
        double ny = (0.5 - drone.position.z / config.range) * config.resolution.y;
        ThermalHotspot hs;
        hs.position = {clamp(nx + gaussianNoise(0, 5), 0, config.resolution.x), clamp(ny + gaussianNoise(0, 5), 0, config.resolution.y)};
        hs.intensity = clamp(apparentIntensity + gaussianNoise(0, 0.05), 0, 1);
        hs.size = apparentSize; hs.confidence = confidence;
        reading.hotspots.push_back(hs);
    }

    for (const auto& d : disturbances) {
        if (d.thermalSignature < config.sensitivity) continue;
        double dist = distance3D(SENSOR_ORIGIN, d.position);
        if (dist > config.range) continue;
        double apparent = d.thermalSignature * contrastBoost * weatherFactor * atmosphericAttenuation(dist, env.visibility, ws);
        if (apparent < config.sensitivity * 2) continue;
        if (randomDouble() < 0.15) {
            double nx = (d.position.x / config.range + 0.5) * config.resolution.x;
            double ny = (0.5 - d.position.z / config.range) * config.resolution.y;
            ThermalHotspot hs;
            hs.position = {clamp(nx + gaussianNoise(0, 8), 0, config.resolution.x), clamp(ny + gaussianNoise(0, 8), 0, config.resolution.y)};
            hs.intensity = clamp(apparent + gaussianNoise(0, 0.1), 0, 1);
            hs.size = (d.size / dist) * 80; hs.confidence = clamp(gaussianNoise(0.3, 0.15), 0.1, 0.5);
            reading.hotspots.push_back(hs);
        }
    }
    return reading;
}

} // namespace sim
