#include "sensors/lidar_sensor.h"

namespace sim {

static const Vec3 SENSOR_ORIGIN = {0, 0, 2};

LidarConfig createDefaultLidarConfig() {
    LidarConfig c;
    c.enabled = true; c.range = 800; c.noiseLevel = 0.1;
    c.pointDensity = 1000; c.angularResolution = 0.1; c.maxRange = 1000;
    return c;
}

LidarReading simulateLidar(const LidarConfig& config, const std::vector<DroneState>& drones,
    const std::vector<Disturbance>& disturbances, const EnvironmentConfig& env, double timestamp)
{
    LidarReading reading; reading.timestamp = timestamp;
    if (!config.enabled) return reading;

    double weatherFactor = 1.0;
    if (env.weather == WeatherCondition::Rain) weatherFactor = 0.6;
    if (env.weather == WeatherCondition::Fog) weatherFactor = 0.3;
    double effectiveRange = config.maxRange * weatherFactor;

    for (const auto& drone : drones) {
        double dist = distance3D(SENSOR_ORIGIN, drone.position);
        if (dist > effectiveRange) continue;
        double angCov = drone.config.size / dist;
        int expectedPts = static_cast<int>(config.pointDensity * std::pow(angCov / config.angularResolution, 2));
        if (expectedPts < 2) continue;
        int actualPts = std::max(2, static_cast<int>(expectedPts * (1.0 - config.noiseLevel * randomDouble())));

        double sizeNoise = gaussianNoise(0, drone.config.size * 0.1);
        double confidence = clamp((actualPts / 20.0) * (1.0 - dist / effectiveRange) * weatherFactor, 0, 1);
        confidence = clamp(confidence + gaussianNoise(0, 0.05), 0, 1);
        if (confidence < 0.1) continue;

        LidarCluster cl;
        cl.centroid = {drone.position.x + gaussianNoise(0, 1), drone.position.y + gaussianNoise(0, 1), drone.position.z + gaussianNoise(0, 0.5)};
        cl.pointCount = actualPts;
        cl.boundingSize = {drone.config.size + sizeNoise, drone.config.size + sizeNoise, drone.config.size * 0.5 + gaussianNoise(0, 0.05)};
        cl.confidence = confidence;
        reading.clusters.push_back(cl);
    }

    for (const auto& d : disturbances) {
        if (d.type == DisturbanceType::Noise) continue;
        double dist = distance3D(SENSOR_ORIGIN, d.position);
        if (dist > effectiveRange) continue;
        double angCov = d.size / dist;
        int expectedPts = static_cast<int>(config.pointDensity * std::pow(angCov / config.angularResolution, 2));
        if (expectedPts < 3) continue;
        if (randomDouble() < 0.15) {
            LidarCluster cl;
            cl.centroid = {d.position.x + gaussianNoise(0, 2), d.position.y + gaussianNoise(0, 2), d.position.z + gaussianNoise(0, 1)};
            cl.pointCount = std::max(2, static_cast<int>(expectedPts * 0.5));
            cl.boundingSize = {d.size * 1.2, d.size * 1.2, d.size * 0.5};
            cl.confidence = clamp(gaussianNoise(0.25, 0.1), 0.05, 0.5);
            reading.clusters.push_back(cl);
        }
    }

    if (env.weather == WeatherCondition::Rain || env.weather == WeatherCondition::Fog) {
        int noiseCount = randomInt(0, 2);
        for (int i = 0; i < noiseCount; ++i) {
            LidarCluster cl;
            cl.centroid = {gaussianNoise(0, effectiveRange * 0.3), gaussianNoise(0, effectiveRange * 0.3), std::abs(gaussianNoise(50, 50))};
            cl.pointCount = randomInt(2, 6);
            cl.boundingSize = {gaussianNoise(2, 1), gaussianNoise(2, 1), gaussianNoise(1, 0.5)};
            cl.confidence = clamp(gaussianNoise(0.1, 0.05), 0.02, 0.2);
            reading.clusters.push_back(cl);
        }
    }
    return reading;
}

} // namespace sim
