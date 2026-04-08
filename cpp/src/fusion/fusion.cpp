#include "fusion/fusion.h"
#include <set>
#include <algorithm>

namespace sim {

static const double FUSION_DISTANCE_THRESHOLD = 120.0;

struct FusionCandidate {
    std::vector<Detection> detections;
    Vec3 position;
    double confidence;
    std::set<std::string> sensorSources;
};

std::vector<Detection> fuseDetections(const std::vector<Detection>& individualDetections, double timestamp) {
    if (individualDetections.empty()) return {};

    std::vector<FusionCandidate> candidates;

    for (const auto& det : individualDetections) {
        bool merged = false;
        for (auto& cand : candidates) {
            double dist = distance3D(cand.position, det.position);
            if (dist < FUSION_DISTANCE_THRESHOLD) {
                cand.detections.push_back(det);
                double totalConf = cand.confidence + det.confidence;
                cand.position = {
                    (cand.position.x * cand.confidence + det.position.x * det.confidence) / totalConf,
                    (cand.position.y * cand.confidence + det.position.y * det.confidence) / totalConf,
                    (cand.position.z * cand.confidence + det.position.z * det.confidence) / totalConf
                };
                for (const auto& s : det.sensorSources) cand.sensorSources.insert(s);
                cand.confidence = clamp(totalConf * 1.1, 0, 1);
                merged = true;
                break;
            }
        }
        if (!merged) {
            FusionCandidate fc;
            fc.detections = {det};
            fc.position = det.position;
            fc.confidence = det.confidence;
            fc.sensorSources = std::set<std::string>(det.sensorSources.begin(), det.sensorSources.end());
            candidates.push_back(fc);
        }
    }

    std::vector<Detection> fused;
    for (const auto& cand : candidates) {
        std::vector<std::string> sources(cand.sensorSources.begin(), cand.sensorSources.end());
        int sensorCount = static_cast<int>(sources.size());

        double fusedConf = cand.confidence;
        if (sensorCount >= 4) fusedConf = clamp(fusedConf * 1.4, 0, 0.99);
        else if (sensorCount >= 3) fusedConf = clamp(fusedConf * 1.25, 0, 0.97);
        else if (sensorCount >= 2) fusedConf = clamp(fusedConf * 1.15, 0, 0.95);

        Vec3 avgVel = {0, 0, 0};
        int velCount = 0;
        for (const auto& d : cand.detections) {
            if (d.velocity.x != 0 || d.velocity.y != 0 || d.velocity.z != 0) {
                avgVel.x += d.velocity.x; avgVel.y += d.velocity.y; avgVel.z += d.velocity.z;
                velCount++;
            }
        }
        if (velCount > 0) { avgVel.x /= velCount; avgVel.y /= velCount; avgVel.z /= velCount; }

        const Detection* bestDet = &cand.detections[0];
        for (const auto& d : cand.detections) {
            if (d.confidence > bestDet->confidence) bestDet = &d;
        }

        ThreatLevel tl = ThreatLevel::Low;
        if (fusedConf > 0.7 && sensorCount >= 3) tl = ThreatLevel::Critical;
        else if (fusedConf > 0.5 && sensorCount >= 2) tl = ThreatLevel::High;
        else if (fusedConf > 0.3) tl = ThreatLevel::Medium;

        int trueVotes = 0;
        for (const auto& d : cand.detections) if (d.isTrue) trueVotes++;
        bool isTrue = trueVotes > static_cast<int>(cand.detections.size()) / 2;

        Detection det;
        det.id = "det-fused-" + generateId();
        det.timestamp = timestamp;
        det.position = cand.position;
        det.velocity = avgVel;
        det.heading = bestDet->heading;
        det.confidence = fusedConf;
        det.method = DetectionMethod::Fusion;
        det.sensorSources = sources;
        det.classification = bestDet->classification;
        det.threatLevel = tl;
        det.isTrue = isTrue;
        det.droneId = bestDet->droneId;
        fused.push_back(det);
    }
    return fused;
}

} // namespace sim
