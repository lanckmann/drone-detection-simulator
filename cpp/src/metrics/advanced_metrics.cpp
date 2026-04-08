#include "metrics/advanced_metrics.h"

namespace sim {

AdvancedMetrics createInitialAdvancedMetrics() {
    AdvancedMetrics m;
    m.interceptionsByAction[InterceptionAction::AlertReinforced] = {};
    m.interceptionsByAction[InterceptionAction::Pursuit] = {};
    m.interceptionsByAction[InterceptionAction::LockOn] = {};
    m.interceptionsByAction[InterceptionAction::DefenderLaunch] = {};
    m.interceptionsByAction[InterceptionAction::ElectronicNeutralization] = {};
    m.interceptionsByAction[InterceptionAction::MissionAbort] = {};
    m.perCategoryAccuracy[TargetCategory::ClassicDrone] = {};
    m.perCategoryAccuracy[TargetCategory::JammerDrone] = {};
    m.perCategoryAccuracy[TargetCategory::BiomimeticDrone] = {};
    m.perCategoryAccuracy[TargetCategory::RealBird] = {};
    m.perCategoryAccuracy[TargetCategory::Unknown] = {};
    return m;
}

AdvancedMetrics updateAdvancedMetrics(const AdvancedMetrics& current,
    const std::vector<DroneState>& drones, const std::vector<JammerDroneState>& jammerDrones,
    const std::vector<BirdState>& /*birds*/, const std::vector<Track>& tracks,
    const std::vector<ClassificationResult>& /*classifications*/,
    const std::vector<InterceptionMission>& missions,
    const std::vector<JammingEffect>& jammingEffects,
    bool /*rfEnabled*/, const std::vector<Detection>& /*detections*/)
{
    AdvancedMetrics m = current;

    auto activeTracks = [&]() {
        std::vector<const Track*> active;
        for (const auto& t : tracks) if (t.isActive) active.push_back(&t);
        return active;
    }();

    // Biomimetic detection
    int biomCount = 0, biomDetected = 0;
    for (const auto& d : drones) {
        if (d.config.type == DroneType::Biomimetic) {
            biomCount++;
            for (const auto* t : activeTracks) {
                if (t->droneId == d.id) { biomDetected++; break; }
            }
        }
    }
    if (biomCount > 0)
        m.biomimeticDetectionRate = m.biomimeticDetectionRate * 0.9 + (static_cast<double>(biomDetected) / biomCount) * 0.1;
    m.biomimeticMissRate = 1.0 - m.biomimeticDetectionRate;

    // Jammer detection
    if (!jammerDrones.empty()) {
        int detected = 0;
        for (const auto& j : jammerDrones) {
            for (const auto* t : activeTracks) {
                if (t->droneId == j.id) { detected++; break; }
            }
        }
        m.jammerDetectionRate = m.jammerDetectionRate * 0.9 + (static_cast<double>(detected) / jammerDrones.size()) * 0.1;
    }

    // Jamming impact
    if (!jammingEffects.empty()) {
        double avgDeg = 0;
        for (const auto& e : jammingEffects) avgDeg += (1.0 - e.degradationFactor);
        avgDeg /= jammingEffects.size();
        m.avgJammingImpact = m.avgJammingImpact * 0.9 + avgDeg * 0.1;

        // Robustness
        int allDroneCount = static_cast<int>(drones.size() + jammerDrones.size());
        int detectedCount = 0;
        for (const auto& d : drones) {
            for (const auto* t : activeTracks) { if (t->droneId == d.id) { detectedCount++; break; } }
        }
        for (const auto& j : jammerDrones) {
            for (const auto* t : activeTracks) { if (t->droneId == j.id) { detectedCount++; break; } }
        }
        m.robustnessUnderJamming = allDroneCount > 0 ? static_cast<double>(detectedCount) / allDroneCount : 0;
    }

    // Silent drone detection
    int silentCount = 0, silentDetected = 0;
    for (const auto& d : drones) {
        if (!d.config.rfEmission) {
            silentCount++;
            for (const auto* t : activeTracks) { if (t->droneId == d.id) { silentDetected++; break; } }
        }
    }
    if (silentCount > 0)
        m.silentDroneDetectionRate = m.silentDroneDetectionRate * 0.9 + (static_cast<double>(silentDetected) / silentCount) * 0.1;

    // Interception metrics
    int completed = 0, successes = 0;
    double totalTime = 0, totalReaction = 0;
    for (const auto& mi : missions) {
        if (mi.endTime >= 0) {
            completed++;
            if (mi.outcome == "neutralized") successes++;
            totalTime += (mi.endTime - mi.startTime);
            totalReaction += mi.reactionTime;
            m.interceptionsByAction[mi.action].attempts++;
            if (mi.outcome == "neutralized") m.interceptionsByAction[mi.action].successes++;
        }
    }
    if (completed > 0) {
        m.interceptionSuccessRate = static_cast<double>(successes) / completed;
        m.avgInterceptionTime = totalTime / completed;
        m.avgReactionTime = totalReaction / completed;
    }

    return m;
}

} // namespace sim
