#include "interception/interception.h"

namespace sim {

static const Vec3 SENSOR_ORIGIN = {0, 0, 2};

InterceptionConfig createDefaultInterceptionConfig() {
    InterceptionConfig c;
    c.enabled = true; c.autoEngage = false; c.minThreatLevel = ThreatLevel::High;
    c.defenderSpeed = 30; c.defenderRange = 1500; c.reactionTimeBase = 3; c.electronicRange = 500;
    return c;
}

InterceptionMission launchInterception(const Track& track, InterceptionAction action,
    const InterceptionConfig& config, double timestamp, const std::vector<JammingEffect>& jammingEffects)
{
    double dist = distance3D(SENSOR_ORIGIN, track.currentPosition);
    double jammingImpact = 0;
    for (const auto& eff : jammingEffects) {
        if (eff.isActive) {
            double effDist = distance3D(eff.position, track.currentPosition);
            if (effDist < eff.range) jammingImpact = std::max(jammingImpact, 1.0 - eff.degradationFactor);
        }
    }

    double targetSpeed = velocityMagnitude(track.currentVelocity);
    double evasionFactor = clamp(targetSpeed / 40.0 * 0.5, 0, 0.8);

    double baseProbability = 0.8;
    switch (action) {
        case InterceptionAction::AlertReinforced: baseProbability = 1.0; break;
        case InterceptionAction::Pursuit: baseProbability = 0.7; break;
        case InterceptionAction::LockOn: baseProbability = 0.75; break;
        case InterceptionAction::DefenderLaunch: baseProbability = 0.65; break;
        case InterceptionAction::ElectronicNeutralization: baseProbability = 0.6; break;
        case InterceptionAction::MissionAbort: baseProbability = 1.0; break;
    }

    if (action == InterceptionAction::DefenderLaunch || action == InterceptionAction::Pursuit)
        baseProbability *= clamp(1.0 - dist / config.defenderRange, 0.2, 1.0);
    if (action == InterceptionAction::ElectronicNeutralization)
        baseProbability *= clamp(1.0 - dist / config.electronicRange, 0.1, 1.0);

    double successProb = clamp(baseProbability * (1.0 - jammingImpact * 0.5) * (1.0 - evasionFactor * 0.4), 0.05, 0.98);
    double reactionTime = config.reactionTimeBase + gaussianNoise(0, 0.5);

    InterceptionMission m;
    m.id = "int-" + generateId();
    m.targetTrackId = track.id;
    m.action = action;
    m.status = (action == InterceptionAction::AlertReinforced) ? InterceptionStatus::Alert : InterceptionStatus::Pursuing;
    m.startTime = timestamp;
    if (action == InterceptionAction::DefenderLaunch) {
        m.defenderPosition = SENSOR_ORIGIN;
        m.defenderVelocity = Vec3{0,0,0};
    }
    m.engagementDistance = dist;
    m.reactionTime = reactionTime;
    m.successProbability = successProb;
    m.jammingImpact = jammingImpact;
    m.targetEvasionFactor = evasionFactor;
    m.log.push_back("T+" + std::to_string(timestamp) + "s: Mission " + interceptionActionToString(action) + " lancee");
    return m;
}

std::vector<InterceptionMission> updateInterceptions(const std::vector<InterceptionMission>& missions,
    const std::vector<Track>& tracks, const InterceptionConfig& config,
    const SimulationTime& time, const std::vector<JammingEffect>& /*jammingEffects*/)
{
    std::vector<InterceptionMission> updated;
    for (auto mission : missions) {
        if (mission.status == InterceptionStatus::Success || mission.status == InterceptionStatus::Failed || mission.status == InterceptionStatus::Aborted) {
            updated.push_back(mission);
            continue;
        }

        double elapsed = time.elapsed - mission.startTime;
        const Track* track = nullptr;
        for (const auto& t : tracks) { if (t.id == mission.targetTrackId) { track = &t; break; } }

        if (!track || !track->isActive) {
            mission.status = InterceptionStatus::Failed;
            mission.endTime = time.elapsed;
            mission.outcome = "lost_track";
            mission.log.push_back("T+" + std::to_string(time.elapsed) + "s: Piste perdue");
            updated.push_back(mission);
            continue;
        }

        switch (mission.action) {
            case InterceptionAction::AlertReinforced:
                if (elapsed > mission.reactionTime) {
                    mission.status = InterceptionStatus::Success;
                    mission.endTime = time.elapsed;
                    mission.outcome = "neutralized";
                }
                break;
            case InterceptionAction::Pursuit:
            case InterceptionAction::LockOn:
                if (elapsed < mission.reactionTime) mission.status = InterceptionStatus::Alert;
                else if (elapsed < mission.reactionTime + 5) mission.status = InterceptionStatus::Pursuing;
                else {
                    mission.status = InterceptionStatus::Locked;
                    if (elapsed > mission.reactionTime + 8) {
                        if (randomDouble() < mission.successProbability) {
                            mission.status = InterceptionStatus::Success;
                            mission.outcome = "neutralized";
                            mission.endTime = time.elapsed;
                        } else if (mission.jammingImpact > 0.5) {
                            mission.status = InterceptionStatus::Failed;
                            mission.outcome = "jammed";
                            mission.endTime = time.elapsed;
                        } else {
                            mission.status = InterceptionStatus::Failed;
                            mission.outcome = "escaped";
                            mission.endTime = time.elapsed;
                        }
                    }
                }
                break;
            case InterceptionAction::DefenderLaunch:
                if (elapsed < mission.reactionTime) { mission.status = InterceptionStatus::Alert; }
                else {
                    mission.status = InterceptionStatus::Engaging;
                    if (mission.defenderPosition && track) {
                        Vec3 dir = normalize3D({track->currentPosition.x - mission.defenderPosition->x,
                                                track->currentPosition.y - mission.defenderPosition->y,
                                                track->currentPosition.z - mission.defenderPosition->z});
                        mission.defenderVelocity = scale3D(dir, config.defenderSpeed);
                        mission.defenderPosition = add3D(*mission.defenderPosition, scale3D(*mission.defenderVelocity, time.delta));

                        double interceptDist = distance3D(*mission.defenderPosition, track->currentPosition);
                        if (interceptDist < 15) {
                            if (randomDouble() < mission.successProbability) {
                                mission.status = InterceptionStatus::Success;
                                mission.outcome = "neutralized";
                            } else {
                                mission.status = InterceptionStatus::Failed;
                                mission.outcome = "escaped";
                            }
                            mission.endTime = time.elapsed;
                        }
                        if (elapsed > 30) {
                            mission.status = InterceptionStatus::Failed;
                            mission.outcome = "escaped";
                            mission.endTime = time.elapsed;
                        }
                    }
                }
                break;
            case InterceptionAction::ElectronicNeutralization: {
                double targetDist = distance3D(SENSOR_ORIGIN, track->currentPosition);
                if (elapsed < mission.reactionTime) mission.status = InterceptionStatus::Alert;
                else if (targetDist <= config.electronicRange) {
                    mission.status = InterceptionStatus::Engaging;
                    if (elapsed > mission.reactionTime + 3) {
                        double effectiveProb = mission.successProbability * (mission.jammingImpact > 0.3 ? 0.4 : 1.0);
                        if (randomDouble() < effectiveProb) {
                            mission.status = InterceptionStatus::Success;
                            mission.outcome = "neutralized";
                        } else {
                            mission.status = InterceptionStatus::Failed;
                            mission.outcome = mission.jammingImpact > 0.3 ? "jammed" : "escaped";
                        }
                        mission.endTime = time.elapsed;
                    }
                } else if (elapsed > 15) {
                    mission.status = InterceptionStatus::Failed;
                    mission.outcome = "escaped";
                    mission.endTime = time.elapsed;
                }
                break;
            }
            case InterceptionAction::MissionAbort:
                mission.status = InterceptionStatus::Aborted;
                mission.endTime = time.elapsed;
                break;
        }
        updated.push_back(mission);
    }
    return updated;
}

static int threatLevelOrder(ThreatLevel t) {
    switch(t) { case ThreatLevel::Low: return 1; case ThreatLevel::Medium: return 2; case ThreatLevel::High: return 3; case ThreatLevel::Critical: return 4; }
    return 0;
}

std::vector<InterceptionMission> autoEngageTracks(const std::vector<Track>& tracks,
    const std::vector<InterceptionMission>& existingMissions, const InterceptionConfig& config,
    double timestamp, const std::vector<JammingEffect>& jammingEffects)
{
    if (!config.enabled || !config.autoEngage) return {};

    std::set<std::string> engagedIds;
    for (const auto& m : existingMissions) {
        if (m.status != InterceptionStatus::Success && m.status != InterceptionStatus::Failed && m.status != InterceptionStatus::Aborted)
            engagedIds.insert(m.targetTrackId);
    }

    int minLevel = threatLevelOrder(config.minThreatLevel);
    std::vector<InterceptionMission> newMissions;

    for (const auto& track : tracks) {
        if (!track.isActive || engagedIds.count(track.id)) continue;
        if (threatLevelOrder(track.threatLevel) < minLevel) continue;

        double dist = distance3D(SENSOR_ORIGIN, track.currentPosition);
        InterceptionAction action = InterceptionAction::Pursuit;
        if (dist < config.electronicRange && track.threatLevel == ThreatLevel::Critical)
            action = InterceptionAction::ElectronicNeutralization;
        else if (dist < config.defenderRange)
            action = InterceptionAction::DefenderLaunch;
        else
            action = InterceptionAction::LockOn;

        newMissions.push_back(launchInterception(track, action, config, timestamp, jammingEffects));
    }
    return newMissions;
}

} // namespace sim
