#include "sensors/camera_sensor.h"

namespace sim {

static const Vec3 SENSOR_ORIGIN = {0, 0, 2};

CameraConfig createDefaultCameraConfig() {
    CameraConfig c;
    c.enabled = true; c.range = 1500; c.noiseLevel = 0.1;
    c.fov = 60; c.resolution = {1920, 1080}; c.occlusionProbability = 0.05;
    return c;
}

CameraReading simulateCamera(const CameraConfig& config, const std::vector<DroneState>& drones,
    const std::vector<Disturbance>& disturbances, const EnvironmentConfig& env, double timestamp)
{
    CameraReading reading; reading.timestamp = timestamp;
    if (!config.enabled) return reading;

    double fovRad = config.fov * M_PI / 180.0;
    double visFactor = 1.0;
    if (env.timeOfDay == TimeOfDay::Night) visFactor *= 0.15;
    else if (env.timeOfDay == TimeOfDay::Dawn || env.timeOfDay == TimeOfDay::Dusk) visFactor *= 0.5;
    if (env.weather == WeatherCondition::Fog) visFactor *= 0.3;
    if (env.weather == WeatherCondition::Rain) visFactor *= 0.5;
    if (env.weather == WeatherCondition::Backlight) visFactor *= 0.4;
    std::string ws = weatherToString(env.weather);

    for (const auto& drone : drones) {
        double dist = distance3D(SENSOR_ORIGIN, drone.position);
        if (dist > config.range * visFactor) continue;
        // Signed: the sign says which half of the image the drone is in.
        double azimuth = azimuthBetween(SENSOR_ORIGIN, drone.position);
        if (std::abs(azimuth) > fovRad / 2) continue;
        if (randomDouble() < config.occlusionProbability) continue;

        double angularSize = drone.config.size / dist;
        double pixelSize = angularSize * (config.resolution.x / fovRad);
        double att = atmosphericAttenuation(dist, env.visibility, ws);
        double sizeScore = clamp(pixelSize / 5.0, 0, 1);
        double noiseEffect = 1.0 - config.noiseLevel * gaussianNoise(0.5, 0.3);
        double confidence = clamp(att * sizeScore * visFactor * noiseEffect, 0, 1);
        confidence = clamp(confidence + gaussianNoise(0, 0.05), 0, 1);
        if (confidence < 0.1) continue;

        double elevation = elevationBetween(SENSOR_ORIGIN, drone.position);
        double bx = (azimuth / fovRad + 0.5) * config.resolution.x + gaussianNoise(0, 3);
        double by = (0.5 - elevation / fovRad) * config.resolution.y + gaussianNoise(0, 3);
        double bw = pixelSize + gaussianNoise(0, 2);
        double bh = pixelSize * 0.8 + gaussianNoise(0, 2);

        CameraDetection det;
        det.boundingBox = {clamp(bx - bw/2, 0, config.resolution.x), clamp(by - bh/2, 0, config.resolution.y), std::max(4.0, bw), std::max(4.0, bh)};
        det.confidence = confidence; det.label = "drone"; det.pixelSize = pixelSize;
        reading.detections.push_back(det);
    }

    for (const auto& d : disturbances) {
        if (d.type == DisturbanceType::Noise) continue;
        double dist = distance3D(SENSOR_ORIGIN, d.position);
        if (dist > config.range * visFactor * 0.8) continue;
        double azimuth = azimuthBetween(SENSOR_ORIGIN, d.position);
        if (std::abs(azimuth) > fovRad / 2) continue;
        double angularSize = d.size / dist;
        double pixelSize = angularSize * (config.resolution.x / fovRad);
        if (pixelSize < 2) continue;

        double fpProb = 0; std::string label = "unknown";
        switch (d.type) {
            case DisturbanceType::Bird: fpProb = 0.25; label = "bird"; break;
            case DisturbanceType::Airplane: fpProb = 0.05; label = "airplane"; break;
            case DisturbanceType::Vehicle: fpProb = 0.02; label = "vehicle"; break;
            case DisturbanceType::Cloud: fpProb = 0.01; label = "cloud"; break;
            default: break;
        }
        if (randomDouble() < fpProb) {
            double elevation = elevationBetween(SENSOR_ORIGIN, d.position);
            double bx = (azimuth / fovRad + 0.5) * config.resolution.x;
            double by = (0.5 - elevation / fovRad) * config.resolution.y;
            CameraDetection det;
            det.boundingBox = {clamp(bx - pixelSize/2, 0, config.resolution.x), clamp(by - pixelSize/2, 0, config.resolution.y), std::max(4.0, pixelSize), std::max(4.0, pixelSize * 0.7)};
            det.confidence = clamp(gaussianNoise(0.3, 0.15), 0.1, 0.6); det.label = label; det.pixelSize = pixelSize;
            reading.detections.push_back(det);
        }
    }
    return reading;
}

} // namespace sim
