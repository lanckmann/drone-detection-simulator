#include "metrics/metrics.h"
#include <sstream>
#include <set>

namespace sim {

static SensorMetric createSensorMetric() { return {}; }

SimulationMetrics createInitialMetrics() {
    SimulationMetrics m;
    m.perSensorMetrics["camera"]   = createSensorMetric();
    m.perSensorMetrics["thermal"]  = createSensorMetric();
    m.perSensorMetrics["acoustic"] = createSensorMetric();
    m.perSensorMetrics["radar"]    = createSensorMetric();
    m.perSensorMetrics["lidar"]    = createSensorMetric();
    m.perSensorMetrics["rf"]       = createSensorMetric();
    return m;
}

MetricsUpdateResult updateMetrics(const SimulationMetrics& currentMetrics,
    const std::vector<Detection>& detections, const std::vector<DroneState>& drones,
    const std::vector<Track>& tracks, double timestamp)
{
    SimulationMetrics metrics = currentMetrics;
    std::vector<SimulationEvent> events;

    int tp = 0, fp = 0;
    std::vector<double> locErrors;

    for (const auto& det : detections) {
        if (det.method != DetectionMethod::Fusion) continue;
        if (det.isTrue && !det.droneId.empty()) {
            tp++;
            for (const auto& drone : drones) {
                if (drone.id == det.droneId) {
                    locErrors.push_back(distance3D(det.position, drone.position));
                    break;
                }
            }
        } else if (!det.isTrue) {
            fp++;
            SimulationEvent evt;
            evt.id = "evt-" + generateId(); evt.timestamp = timestamp;
            evt.type = "false_alarm";
            evt.message = "Fausse alarme detectee (confiance: " + std::to_string(static_cast<int>(det.confidence * 100)) + "%)";
            events.push_back(evt);
        }
    }

    std::set<std::string> detectedDroneIds;
    for (const auto& d : detections) {
        if (d.method == DetectionMethod::Fusion && d.isTrue && !d.droneId.empty())
            detectedDroneIds.insert(d.droneId);
    }
    int fn = 0;
    for (const auto& drone : drones) {
        if (!detectedDroneIds.count(drone.id)) fn++;
    }

    metrics.truePositives += tp;
    metrics.falsePositives += fp;
    metrics.falseNegatives += fn;

    int totalPossible = metrics.truePositives + metrics.falseNegatives;
    metrics.detectionRate = totalPossible > 0 ? static_cast<double>(metrics.truePositives) / totalPossible : 0;

    int totalDetections = metrics.truePositives + metrics.falsePositives;
    metrics.falsePositiveRate = totalDetections > 0 ? static_cast<double>(metrics.falsePositives) / totalDetections : 0;

    if (!locErrors.empty()) {
        double avg = 0; for (double e : locErrors) avg += e; avg /= locErrors.size();
        metrics.avgLocalizationError = metrics.avgLocalizationError * 0.9 + avg * 0.1;
    }

    for (const auto& det : detections) {
        if (det.method == DetectionMethod::Fusion) continue;
        for (const auto& source : det.sensorSources) {
            auto it = metrics.perSensorMetrics.find(source);
            if (it == metrics.perSensorMetrics.end()) continue;
            it->second.detections++;
            if (!det.isTrue) it->second.falseAlarms++;
            it->second.avgConfidence = it->second.avgConfidence * 0.95 + det.confidence * 0.05;
        }
    }

    for (const auto& track : tracks) {
        if (track.detections.size() == 1 && track.firstSeen == timestamp) {
            SimulationEvent evt;
            evt.id = "evt-" + generateId(); evt.timestamp = timestamp;
            evt.type = "new_track";
            evt.message = "Nouvelle piste detectee: " + track.classification + " (confiance: " + std::to_string(static_cast<int>(track.confidence * 100)) + "%)";
            events.push_back(evt);
        }
    }

    for (const auto& track : tracks) {
        if (track.isActive && (track.threatLevel == ThreatLevel::Critical || track.threatLevel == ThreatLevel::High)) {
            if (!track.detections.empty() && track.detections.back().timestamp == timestamp) {
                SimulationEvent evt;
                evt.id = "evt-" + generateId(); evt.timestamp = timestamp;
                evt.type = "alert";
                double dist = distance3D({0,0,0}, track.currentPosition);
                evt.message = "ALERTE: Menace " + threatLevelToString(track.threatLevel) + " - " + track.classification + " a " + std::to_string(static_cast<int>(dist)) + "m";
                events.push_back(evt);
            }
        }
    }

    return {metrics, events};
}

std::string exportResults(const SimulationMetrics& metrics, const std::vector<SimulationEvent>& events, const std::vector<Track>& tracks) {
    std::ostringstream ss;
    ss << "{\n  \"summary\": {\n";
    ss << "    \"detectionRate\": \"" << (metrics.detectionRate * 100) << "%\",\n";
    ss << "    \"falsePositiveRate\": \"" << (metrics.falsePositiveRate * 100) << "%\",\n";
    ss << "    \"truePositives\": " << metrics.truePositives << ",\n";
    ss << "    \"falsePositives\": " << metrics.falsePositives << ",\n";
    ss << "    \"falseNegatives\": " << metrics.falseNegatives << "\n";
    ss << "  },\n  \"tracks\": " << tracks.size() << ",\n";
    ss << "  \"events\": " << events.size() << "\n}\n";
    return ss.str();
}

} // namespace sim
