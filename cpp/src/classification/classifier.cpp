#include "classification/classifier.h"
#include <algorithm>

namespace sim {

static ClassificationFeatures extractFeatures(const Track& track, const RFReading* rfReading,
    const std::vector<JammingEffect>& jammingEffects)
{
    ClassificationFeatures f;
    f.speedEstimate = velocityMagnitude(track.currentVelocity);
    f.altitudeEstimate = track.currentPosition.z;

    // Check RF signal associated with track
    if (rfReading && !rfReading->signals.empty()) {
        double trackBearing = std::atan2(track.currentPosition.x, track.currentPosition.y) * 180.0 / M_PI;
        for (const auto& sig : rfReading->signals) {
            double bearingDiff = std::abs(sig.bearing - trackBearing);
            double normDiff = std::min(bearingDiff, 360.0 - bearingDiff);
            if (normDiff < 20 && sig.confidence > 0.2) {
                f.hasRFEmission = true;
                f.rfSignalType = sig.protocol;
                if (sig.protocol == "jamming_signal") f.jammingDetected = true;
                break;
            }
        }
    }

    for (const auto& eff : jammingEffects) {
        double effDist = distance3D(eff.position, track.currentPosition);
        if (effDist < eff.range * 0.3) f.jammingDetected = true;
    }

    // Flight pattern analysis
    f.flightPatternScore = 0.5;
    if (track.trajectory.size() > 5) {
        double altVar = 0; int headingChanges = 0;
        int pts = std::min(static_cast<int>(track.trajectory.size()), 30);
        for (int i = 1; i < pts; ++i) {
            altVar += std::abs(track.trajectory[i].z - track.trajectory[i-1].z);
            if (i > 1) {
                double dx1 = track.trajectory[i].x - track.trajectory[i-1].x;
                double dy1 = track.trajectory[i].y - track.trajectory[i-1].y;
                double dx0 = track.trajectory[i-1].x - track.trajectory[i-2].x;
                double dy0 = track.trajectory[i-1].y - track.trajectory[i-2].y;
                double dot = dx0*dx1 + dy0*dy1;
                double mag = std::sqrt((dx0*dx0+dy0*dy0)*(dx1*dx1+dy1*dy1));
                if (mag > 0) {
                    double angle = std::acos(clamp(dot/mag, -1.0, 1.0));
                    if (angle > 0.2) headingChanges++;
                }
            }
        }
        double avgAltVar = altVar / pts;
        double changeRate = static_cast<double>(headingChanges) / pts;
        if (avgAltVar > 2 && changeRate > 0.3) f.flightPatternScore = 0.2;
        else if (avgAltVar < 0.5 && changeRate < 0.1) f.flightPatternScore = 0.9;
        else f.flightPatternScore = clamp(0.5 + (0.5 - changeRate) * 0.5 - avgAltVar * 0.05, 0, 1);
    }

    // Wing flap detection
    f.wingFlapDetected = false;
    if (track.trajectory.size() > 10) {
        int oscillations = 0; bool lastDirUp = true;
        int pts = std::min(static_cast<int>(track.trajectory.size()), 20);
        for (int i = 1; i < pts; ++i) {
            double dz = track.trajectory[i].z - track.trajectory[i-1].z;
            bool dirUp = dz > 0;
            if (dirUp != lastDirUp) oscillations++;
            lastDirUp = dirUp;
        }
        f.wingFlapDetected = oscillations > 6;
    }

    f.sizeEstimate = 0.4;
    for (const auto& det : track.detections) {
        if (det.classification.find("small") != std::string::npos) { f.sizeEstimate = 0.15; break; }
        if (det.classification.find("large") != std::string::npos) { f.sizeEstimate = 0.8; break; }
    }

    f.silhouetteScore = f.sizeEstimate < 0.2 ? 0.3 : f.sizeEstimate > 0.6 ? 0.8 : 0.5;

    bool hasThermal = false, hasAcoustic = false, hasRadar = false;
    int start = std::max(0, static_cast<int>(track.detections.size()) - 5);
    for (int i = start; i < static_cast<int>(track.detections.size()); ++i) {
        for (const auto& s : track.detections[i].sensorSources) {
            if (s == "thermal") hasThermal = true;
            if (s == "acoustic") hasAcoustic = true;
            if (s == "radar") hasRadar = true;
        }
    }
    f.thermalIntensity = hasThermal ? clamp(track.confidence * 0.7, 0, 1) : 0;
    f.acousticProfile = hasAcoustic ? "motor" : "silent";
    f.radarCrossSection = hasRadar ? clamp(track.confidence * 0.02, 0, 0.1) : 0;

    return f;
}

static std::map<TargetCategory, double> computeProbabilities(const ClassificationFeatures& f) {
    double classicDrone = 0.25, jammerDrone = 0.05, biomimeticDrone = 0.10, realBird = 0.30, unknown = 0.30;

    if (f.hasRFEmission) {
        realBird *= 0.02; biomimeticDrone *= 0.3;
        if (f.rfSignalType == "jamming_signal") { jammerDrone += 0.5; classicDrone *= 0.3; }
        else classicDrone += 0.3;
        unknown *= 0.3;
    } else {
        classicDrone *= 0.4; jammerDrone *= 0.2; realBird += 0.2; biomimeticDrone += 0.15;
    }

    if (f.jammingDetected) { jammerDrone += 0.4; realBird *= 0.01; biomimeticDrone *= 0.2; classicDrone *= 0.5; }

    if (f.flightPatternScore > 0.7) { classicDrone += 0.2; jammerDrone += 0.1; realBird *= 0.3; }
    else if (f.flightPatternScore < 0.3) { realBird += 0.2; biomimeticDrone += 0.15; classicDrone *= 0.5; }

    if (f.wingFlapDetected) { realBird += 0.15; biomimeticDrone += 0.1; classicDrone *= 0.4; jammerDrone *= 0.3; }

    if (f.acousticProfile == "motor") { classicDrone += 0.15; jammerDrone += 0.1; realBird *= 0.2; biomimeticDrone *= 0.5; }
    else { realBird += 0.1; biomimeticDrone += 0.1; }

    if (f.sizeEstimate > 0.5) { classicDrone += 0.1; realBird *= 0.6; }
    else if (f.sizeEstimate < 0.2) { realBird += 0.15; biomimeticDrone += 0.05; }

    if (f.speedEstimate > 25) { classicDrone += 0.15; realBird *= 0.3; }

    if (f.silhouetteScore > 0.7) { classicDrone += 0.1; realBird *= 0.4; }
    else if (f.silhouetteScore < 0.3) { realBird += 0.1; biomimeticDrone += 0.1; }

    double total = classicDrone + jammerDrone + biomimeticDrone + realBird + unknown;
    return {
        {TargetCategory::ClassicDrone, classicDrone / total},
        {TargetCategory::JammerDrone, jammerDrone / total},
        {TargetCategory::BiomimeticDrone, biomimeticDrone / total},
        {TargetCategory::RealBird, realBird / total},
        {TargetCategory::Unknown, unknown / total},
    };
}

ClassificationResult classifyTarget(const Track& track, const std::vector<DroneState>& /*drones*/,
    const std::vector<BirdState>& /*birds*/, const RFReading* rfReading,
    const std::vector<JammingEffect>& jammingEffects, double timestamp)
{
    auto features = extractFeatures(track, rfReading, jammingEffects);
    auto probs = computeProbabilities(features);

    TargetCategory bestCat = TargetCategory::Unknown;
    double bestProb = 0;
    for (const auto& [cat, prob] : probs) {
        if (prob > bestProb) { bestProb = prob; bestCat = cat; }
    }

    ThreatLevel tl = ThreatLevel::Low;
    if (bestCat == TargetCategory::JammerDrone) tl = track.confidence > 0.5 ? ThreatLevel::Critical : ThreatLevel::High;
    else if (bestCat == TargetCategory::ClassicDrone) tl = track.confidence > 0.6 ? ThreatLevel::High : ThreatLevel::Medium;
    else if (bestCat == TargetCategory::BiomimeticDrone) tl = track.confidence > 0.5 ? ThreatLevel::High : ThreatLevel::Medium;

    std::vector<std::string> justification;
    justification.push_back(features.hasRFEmission ? "Emission RF detectee (" + features.rfSignalType + ")" : "Aucune emission RF");
    if (features.jammingDetected) justification.push_back("Brouillage actif detecte -> probable drone brouilleur");
    if (features.wingFlapDetected) justification.push_back("Oscillation altitude detectee -> battement d'ailes probable");
    if (features.flightPatternScore > 0.7) justification.push_back("Trajectoire reguliere -> comportement de drone");
    else if (features.flightPatternScore < 0.3) justification.push_back("Trajectoire erratique -> comportement aviaire");
    justification.push_back("Classification: " + targetCategoryToString(bestCat));

    ClassificationResult result;
    result.targetId = track.id;
    result.timestamp = timestamp;
    result.probabilities = probs;
    result.bestCategory = bestCat;
    result.confidence = bestProb;
    result.threatLevel = tl;
    result.justification = justification;
    result.features = features;
    return result;
}

} // namespace sim
