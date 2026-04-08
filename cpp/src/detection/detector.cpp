#include "detection/detector.h"

namespace sim {

static const Vec3 SENSOR_ORIGIN = {0, 0, 2};

std::vector<Detection> detectFromCamera(const CameraReading& reading, double timestamp) {
    std::vector<Detection> dets;
    for (const auto& d : reading.detections) {
        if (d.confidence <= 0.3 || d.label != "drone") continue;
        double estimatedDist = 50.0 / (d.pixelSize + 1.0);
        double angleX = ((d.boundingBox.x + d.boundingBox.w / 2.0) / 1920.0 - 0.5) * 1.05;
        double angleY = (0.5 - (d.boundingBox.y + d.boundingBox.h / 2.0) / 1080.0) * 0.6;

        Detection det;
        det.id = "det-cam-" + generateId();
        det.timestamp = timestamp;
        det.position = {std::sin(angleX) * estimatedDist + gaussianNoise(0, 5),
                        std::cos(angleX) * estimatedDist + gaussianNoise(0, 5),
                        std::sin(angleY) * estimatedDist + SENSOR_ORIGIN.z + gaussianNoise(0, 3)};
        det.velocity = {0, 0, 0};
        det.confidence = d.confidence;
        det.method = DetectionMethod::Vision;
        det.sensorSources = {"camera"};
        det.classification = "drone";
        det.threatLevel = d.confidence > 0.7 ? ThreatLevel::High : d.confidence > 0.4 ? ThreatLevel::Medium : ThreatLevel::Low;
        det.isTrue = true;
        dets.push_back(det);
    }
    return dets;
}

std::vector<Detection> detectFromThermal(const ThermalReading& reading, double timestamp) {
    std::vector<Detection> dets;
    for (const auto& h : reading.hotspots) {
        if (h.confidence <= 0.3 || h.intensity <= 0.2) continue;
        double estimatedDist = 100.0 / (h.size + 1.0);
        double nx = (h.position.x / 640.0 - 0.5) * 2.0;
        double ny = (0.5 - h.position.y / 480.0) * 2.0;

        Detection det;
        det.id = "det-thm-" + generateId();
        det.timestamp = timestamp;
        det.position = {nx * estimatedDist * 500 + gaussianNoise(0, 10),
                        estimatedDist * 200 + gaussianNoise(0, 10),
                        ny * estimatedDist * 300 + SENSOR_ORIGIN.z + gaussianNoise(0, 5)};
        det.velocity = {0, 0, 0};
        det.confidence = h.confidence * 0.9;
        det.method = DetectionMethod::Threshold;
        det.sensorSources = {"thermal"};
        det.classification = "thermal_target";
        det.threatLevel = h.confidence > 0.6 ? ThreatLevel::Medium : ThreatLevel::Low;
        det.isTrue = true;
        dets.push_back(det);
    }
    return dets;
}

std::vector<Detection> detectFromAcoustic(const AcousticReading& reading, double timestamp) {
    std::vector<Detection> dets;
    for (const auto& s : reading.signals) {
        if (s.confidence <= 0.25 || !s.isDroneSignature) continue;
        double bearingRad = s.bearing * M_PI / 180.0;
        double estimatedDist = 200.0 * (1.0 - s.intensity);

        Detection det;
        det.id = "det-aco-" + generateId();
        det.timestamp = timestamp;
        det.position = {std::sin(bearingRad) * estimatedDist + gaussianNoise(0, 20),
                        std::cos(bearingRad) * estimatedDist + gaussianNoise(0, 20),
                        50.0 + gaussianNoise(0, 30)};
        det.velocity = {0, 0, 0};
        det.heading = s.bearing;
        det.confidence = s.confidence * 0.8;
        det.method = DetectionMethod::Classification;
        det.sensorSources = {"acoustic"};
        det.classification = s.isDroneSignature ? "drone_acoustic" : "unknown_acoustic";
        det.threatLevel = ThreatLevel::Low;
        det.isTrue = s.isDroneSignature;
        dets.push_back(det);
    }
    return dets;
}

std::vector<Detection> detectFromRadar(const RadarReading& reading, double timestamp) {
    std::vector<Detection> dets;
    for (const auto& c : reading.contacts) {
        if (c.confidence <= 0.2 || c.isClutter) continue;
        double azRad = c.azimuth * M_PI / 180.0;
        double elRad = c.elevation * M_PI / 180.0;
        double hDist = c.range * std::cos(elRad);

        Detection det;
        det.id = "det-rad-" + generateId();
        det.timestamp = timestamp;
        det.position = {std::sin(azRad) * hDist + gaussianNoise(0, c.range * 0.02),
                        std::cos(azRad) * hDist + gaussianNoise(0, c.range * 0.02),
                        c.range * std::sin(elRad) + SENSOR_ORIGIN.z + gaussianNoise(0, 2)};
        det.velocity = {c.velocity * std::sin(azRad), c.velocity * std::cos(azRad), 0};
        det.heading = c.azimuth;
        det.confidence = c.confidence;
        det.method = DetectionMethod::Threshold;
        det.sensorSources = {"radar"};
        det.classification = c.rcs < 0.05 ? "small_target" : "large_target";
        det.threatLevel = c.confidence > 0.6 ? ThreatLevel::High : ThreatLevel::Medium;
        det.isTrue = !c.isClutter;
        dets.push_back(det);
    }
    return dets;
}

std::vector<Detection> detectFromLidar(const LidarReading& reading, double timestamp) {
    std::vector<Detection> dets;
    for (const auto& c : reading.clusters) {
        if (c.confidence <= 0.2 || c.pointCount < 3) continue;
        Detection det;
        det.id = "det-lid-" + generateId();
        det.timestamp = timestamp;
        det.position = c.centroid;
        det.velocity = {0, 0, 0};
        det.confidence = c.confidence;
        det.method = DetectionMethod::Threshold;
        det.sensorSources = {"lidar"};
        det.classification = c.boundingSize.x < 2.0 ? "small_object" : "large_object";
        det.threatLevel = c.confidence > 0.5 ? ThreatLevel::Medium : ThreatLevel::Low;
        det.isTrue = true;
        dets.push_back(det);
    }
    return dets;
}

std::vector<Detection> processAllDetections(const AllSensorReadings& readings, double timestamp) {
    std::vector<Detection> all;
    auto cam = detectFromCamera(readings.camera, timestamp);
    all.insert(all.end(), cam.begin(), cam.end());
    auto thm = detectFromThermal(readings.thermal, timestamp);
    all.insert(all.end(), thm.begin(), thm.end());
    auto aco = detectFromAcoustic(readings.acoustic, timestamp);
    all.insert(all.end(), aco.begin(), aco.end());
    auto rad = detectFromRadar(readings.radar, timestamp);
    all.insert(all.end(), rad.begin(), rad.end());
    auto lid = detectFromLidar(readings.lidar, timestamp);
    all.insert(all.end(), lid.begin(), lid.end());
    return all;
}

std::vector<Detection> tagGroundTruth(const std::vector<Detection>& detections,
    const std::vector<DroneState>& drones, double matchThreshold) {
    std::vector<Detection> tagged;
    tagged.reserve(detections.size());
    for (auto det : detections) {
        double bestDist = 1e18;
        std::string bestId;
        for (const auto& drone : drones) {
            double d = distance3D(det.position, drone.position);
            if (d < bestDist && d < matchThreshold) {
                bestDist = d;
                bestId = drone.id;
            }
        }
        det.isTrue = !bestId.empty();
        det.droneId = bestId;
        tagged.push_back(det);
    }
    return tagged;
}

} // namespace sim
