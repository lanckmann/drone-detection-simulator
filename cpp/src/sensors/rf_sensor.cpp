#include "sensors/rf_sensor.h"

namespace sim {

static const Vec3 SENSOR_ORIGIN = {0, 0, 2};

RFSensorConfig createDefaultRFConfig() {
    RFSensorConfig c;
    c.enabled = false; c.range = 2000; c.noiseLevel = 0.15;
    c.sensitivityDbm = -90;
    c.frequencyBands = {{"2.4GHz", 2400, 100}, {"5.8GHz", 5800, 150}, {"900MHz", 900, 50}};
    c.directionFinding = true; c.directionAccuracy = 5; c.jammingDetection = true;
    return c;
}

RFReading simulateRF(const RFSensorConfig& config, const std::vector<DroneState>& drones,
    const std::vector<JammerDroneState>& jammerDrones, const std::vector<JammingEffect>& jammingEffects,
    const std::vector<BirdState>& /*birds*/, double timestamp)
{
    RFReading reading; reading.timestamp = timestamp;
    if (!config.enabled) return reading;

    double noiseFloor = -95.0 + gaussianNoise(0, 2);
    for (const auto& e : jammingEffects) {
        if (e.affectedSensor == "rf") noiseFloor += (1.0 - e.degradationFactor) * 40.0;
    }

    for (const auto& drone : drones) {
        double dist = distance3D(SENSOR_ORIGIN, drone.position);
        if (dist > config.range) continue;
        if (drone.config.rfEmission && drone.config.rfPower > 0) {
            double pathLoss = 20.0 * std::log10(std::max(1.0, dist)) + 20.0;
            double sigStr = clamp((drone.config.rfPower * 50.0 - pathLoss + gaussianNoise(0, 3)) / 50.0, 0, 1);
            if (sigStr < 0.05) continue;
            double bearing = bearingDeg(SENSOR_ORIGIN, drone.position);
            double bearingNoise = gaussianNoise(0, config.directionFinding ? config.directionAccuracy : 45.0);
            std::string protocol = "unknown";
            if (drone.config.type == DroneType::Quadcopter || drone.config.type == DroneType::Fast) protocol = "2.4ghz_proprietary";
            else if (drone.config.type == DroneType::Micro) protocol = "wifi";
            else if (drone.config.type == DroneType::Swarm) protocol = "mesh_network";

            RFSignal sig;
            sig.frequencyMHz = 2400 + gaussianNoise(0, 50); sig.signalStrength = sigStr;
            sig.bearing = bearing + bearingNoise;
            sig.bearingConfidence = config.directionFinding ? clamp(0.7 - dist / config.range * 0.5, 0.2, 0.9) : 0.1;
            sig.isControlLink = drone.config.rfEmission; sig.isAutonomous = !drone.config.rfEmission;
            sig.protocol = protocol; sig.confidence = clamp(sigStr * 1.5 * (1.0 - config.noiseLevel), 0, 1);
            reading.signals.push_back(sig);
        } else {
            if (dist < 100 && randomDouble() < 0.05) {
                RFSignal sig;
                sig.frequencyMHz = gaussianNoise(2400, 200); sig.signalStrength = clamp(gaussianNoise(0.05, 0.02), 0, 0.15);
                sig.bearing = bearingDeg(SENSOR_ORIGIN, drone.position) + gaussianNoise(0, 20);
                sig.bearingConfidence = 0.1; sig.isControlLink = false; sig.isAutonomous = true;
                sig.protocol = "none"; sig.confidence = clamp(gaussianNoise(0.1, 0.05), 0, 0.25);
                reading.signals.push_back(sig);
            }
        }
    }

    for (const auto& jammer : jammerDrones) {
        if (!jammer.jammingActive) continue;
        double dist = distance3D(SENSOR_ORIGIN, jammer.position);
        if (dist > config.range) continue;
        double pathLoss = 20.0 * std::log10(std::max(1.0, dist)) + 20.0;
        double sigStr = clamp((jammer.jammingConfig.power * 70.0 - pathLoss + gaussianNoise(0, 2)) / 50.0, 0, 1);
        if (sigStr > 0.1) {
            double bearing = bearingDeg(SENSOR_ORIGIN, jammer.position);
            RFSignal sig;
            sig.frequencyMHz = jammer.jammingConfig.type == JammingType::GPS ? 1575.0 : 2400.0 + gaussianNoise(0, 500);
            sig.signalStrength = sigStr; sig.bearing = bearing + gaussianNoise(0, config.directionAccuracy);
            sig.bearingConfidence = config.directionFinding ? 0.8 : 0.15;
            sig.isControlLink = false; sig.isAutonomous = false;
            sig.protocol = "jamming_signal"; sig.confidence = clamp(sigStr * 1.2, 0, 1);
            reading.signals.push_back(sig);
        }
    }

    if (config.jammingDetection) {
        for (const auto& jammer : jammerDrones) {
            if (!jammer.jammingActive) continue;
            double dist = distance3D(SENSOR_ORIGIN, jammer.position);
            if (dist > jammer.jammingConfig.range * 1.5) continue;
            double severity = clamp(jammer.jammingConfig.power * (1.0 - dist / (jammer.jammingConfig.range * 1.5)), 0, 1);
            if (severity > 0.1) {
                JammingIndicator ji;
                ji.band = jammer.jammingConfig.affectedBands.empty() ? "unknown" : jammer.jammingConfig.affectedBands[0];
                ji.severity = severity;
                ji.type = randomDouble() < 0.7 ? jammer.jammingConfig.type : JammingType::Unknown;
                ji.estimatedBearing = bearingDeg(SENSOR_ORIGIN, jammer.position) + gaussianNoise(0, 8);
                ji.estimatedRange = dist + gaussianNoise(0, dist * 0.2);
                ji.confidence = clamp(severity * 0.8 + gaussianNoise(0, 0.1), 0.1, 0.95);
                reading.jammingIndicators.push_back(ji);
            }
        }
    }

    reading.noiseFloor = clamp(noiseFloor / 100.0 + 0.5, 0, 1);
    return reading;
}

} // namespace sim
