#include "tracking/tracker.h"
#include <set>
#include <algorithm>

namespace sim {

static const double ASSOCIATION_THRESHOLD = 150.0;
static const double TRACK_TIMEOUT = 5.0;

std::vector<Track> updateTracks(const std::vector<Track>& existingTracks,
    const std::vector<Detection>& newDetections, double timestamp, double dt)
{
    std::vector<Track> tracks;
    tracks.reserve(existingTracks.size());
    for (auto t : existingTracks) {
        t.predictedPosition = {
            t.currentPosition.x + t.currentVelocity.x * dt,
            t.currentPosition.y + t.currentVelocity.y * dt,
            t.currentPosition.z + t.currentVelocity.z * dt
        };
        tracks.push_back(t);
    }

    std::set<int> assignedDets, assignedTracks;
    struct Assoc { int ti; int di; double dist; };
    std::vector<Assoc> associations;

    for (int ti = 0; ti < static_cast<int>(tracks.size()); ++ti) {
        for (int di = 0; di < static_cast<int>(newDetections.size()); ++di) {
            double d = distance3D(tracks[ti].predictedPosition, newDetections[di].position);
            if (d < ASSOCIATION_THRESHOLD) associations.push_back({ti, di, d});
        }
    }
    std::sort(associations.begin(), associations.end(), [](const Assoc& a, const Assoc& b){ return a.dist < b.dist; });

    for (const auto& assoc : associations) {
        if (assignedTracks.count(assoc.ti) || assignedDets.count(assoc.di)) continue;
        assignedTracks.insert(assoc.ti);
        assignedDets.insert(assoc.di);

        auto& track = tracks[assoc.ti];
        const auto& det = newDetections[assoc.di];
        double alpha = 0.6, beta = 0.3;
        double safeDt = std::max(dt, 0.01);

        Vec3 measVel = {
            (det.position.x - track.currentPosition.x) / safeDt,
            (det.position.y - track.currentPosition.y) / safeDt,
            (det.position.z - track.currentPosition.z) / safeDt
        };

        track.currentPosition = {
            track.predictedPosition.x + alpha * (det.position.x - track.predictedPosition.x),
            track.predictedPosition.y + alpha * (det.position.y - track.predictedPosition.y),
            track.predictedPosition.z + alpha * (det.position.z - track.predictedPosition.z)
        };
        track.currentVelocity = {
            track.currentVelocity.x + beta * (measVel.x - track.currentVelocity.x),
            track.currentVelocity.y + beta * (measVel.y - track.currentVelocity.y),
            track.currentVelocity.z + beta * (measVel.z - track.currentVelocity.z)
        };

        track.heading = std::atan2(track.currentVelocity.y, track.currentVelocity.x) * (180.0 / M_PI);
        track.confidence = std::min(1.0, track.confidence * 0.8 + det.confidence * 0.3);
        track.lastSeen = timestamp;
        track.isActive = true;
        track.detections.push_back(det);
        track.trajectory.push_back(track.currentPosition);
        if (!det.droneId.empty()) track.droneId = det.droneId;
        track.classification = det.classification;

        std::set<std::string> sources;
        int start = std::max(0, static_cast<int>(track.detections.size()) - 5);
        for (int i = start; i < static_cast<int>(track.detections.size()); ++i)
            for (const auto& s : track.detections[i].sensorSources) sources.insert(s);

        if (sources.size() >= 3 && track.confidence > 0.6) track.threatLevel = ThreatLevel::Critical;
        else if (sources.size() >= 2 && track.confidence > 0.4) track.threatLevel = ThreatLevel::High;
        else if (track.confidence > 0.3) track.threatLevel = ThreatLevel::Medium;
        else track.threatLevel = ThreatLevel::Low;

        if (track.trajectory.size() > 300) track.trajectory.erase(track.trajectory.begin(), track.trajectory.begin() + (track.trajectory.size() - 300));
        if (track.detections.size() > 50) track.detections.erase(track.detections.begin(), track.detections.begin() + (track.detections.size() - 50));
    }

    for (int di = 0; di < static_cast<int>(newDetections.size()); ++di) {
        if (assignedDets.count(di)) continue;
        const auto& det = newDetections[di];
        if (det.confidence < 0.25) continue;

        Track t;
        t.id = "trk-" + generateId();
        t.detections = {det};
        t.currentPosition = det.position;
        t.currentVelocity = det.velocity;
        t.heading = det.heading;
        t.confidence = det.confidence * 0.5;
        t.classification = det.classification;
        t.threatLevel = ThreatLevel::Low;
        t.trajectory = {det.position};
        t.firstSeen = timestamp;
        t.lastSeen = timestamp;
        t.isActive = true;
        t.predictedPosition = det.position;
        t.droneId = det.droneId;
        tracks.push_back(t);
    }

    for (auto& track : tracks) {
        if (timestamp - track.lastSeen > TRACK_TIMEOUT) {
            track.isActive = false;
            track.confidence *= 0.9;
        }
    }

    std::vector<Track> result;
    for (const auto& t : tracks) {
        if (t.isActive || timestamp - t.lastSeen < TRACK_TIMEOUT * 3)
            result.push_back(t);
    }
    return result;
}

} // namespace sim
