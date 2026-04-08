#pragma once
// Migrated from: src/engine/detection.ts
#include "core/types.h"

namespace sim {

std::vector<Detection> detectFromCamera(const CameraReading& reading, double timestamp);
std::vector<Detection> detectFromThermal(const ThermalReading& reading, double timestamp);
std::vector<Detection> detectFromAcoustic(const AcousticReading& reading, double timestamp);
std::vector<Detection> detectFromRadar(const RadarReading& reading, double timestamp);
std::vector<Detection> detectFromLidar(const LidarReading& reading, double timestamp);

std::vector<Detection> processAllDetections(const AllSensorReadings& readings, double timestamp);

std::vector<Detection> tagGroundTruth(
    const std::vector<Detection>& detections,
    const std::vector<DroneState>& drones,
    double matchThreshold = 100.0);

} // namespace sim
