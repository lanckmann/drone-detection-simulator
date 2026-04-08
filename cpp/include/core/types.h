#pragma once
// ============================================================
// Core type definitions for the Drone Detection Simulator
// Migrated from: src/types/index.ts + src/types/advanced.ts
// ============================================================

#include "utils/math_utils.h"
#include <string>
#include <vector>
#include <map>
#include <optional>
#include <variant>
#include <set>

namespace sim {

// ==================== Time ====================

struct SimulationTime {
    double elapsed   = 0.0;
    double delta      = 0.0;
    int    tickCount  = 0;
    double realTime   = 0.0;
};

// ==================== Environment enums ====================

enum class EnvironmentType { Urban, Rural, Industrial, SensitiveZone };
enum class TimeOfDay       { Day, Night, Dawn, Dusk };
enum class WeatherCondition{ Clear, Fog, Rain, Wind, Backlight };

struct EnvironmentConfig {
    EnvironmentType  type         = EnvironmentType::Urban;
    TimeOfDay        timeOfDay    = TimeOfDay::Day;
    WeatherCondition weather      = WeatherCondition::Clear;
    double           ambientNoise = 0.3;
    double           windSpeed    = 2.0;
    double           visibility   = 8000.0;
    double           temperature  = 20.0;
};

// Helper to convert enums to string (used by atmospheric attenuation, etc.)
inline std::string weatherToString(WeatherCondition w) {
    switch(w) {
        case WeatherCondition::Clear:     return "clear";
        case WeatherCondition::Fog:       return "fog";
        case WeatherCondition::Rain:      return "rain";
        case WeatherCondition::Wind:      return "wind";
        case WeatherCondition::Backlight: return "backlight";
    }
    return "clear";
}

// ==================== Disturbance ====================

enum class DisturbanceType { Bird, Airplane, Vehicle, Noise, Cloud };

struct Disturbance {
    std::string      id;
    DisturbanceType  type;
    Vec3             position;
    Vec3             velocity;
    double           size             = 0.0;
    double           thermalSignature = 0.0;
    double           acousticSignature= 0.0;
    double           radarCrossSection= 0.0;
};

// ==================== Drone enums & config ====================

enum class DroneType {
    Micro, Quadcopter, Fast, Autonomous, Swarm, Jammer, Biomimetic
};

enum class FlightBehavior {
    Linear, Hover, Circular, Erratic, Evasive, Patrol, BirdMimic, Flock
};

struct DroneConfig {
    DroneType       type            = DroneType::Quadcopter;
    double          speed           = 15.0;
    double          altitude        = 100.0;
    double          thermalSignature= 0.4;
    double          acousticLevel   = 0.5;
    double          radarCrossSection=0.01;
    double          size            = 0.5;
    FlightBehavior  flightBehavior  = FlightBehavior::Linear;
    bool            rfEmission      = true;
    double          rfPower         = 0.6;
};

struct DroneState {
    std::string          id;
    DroneConfig          config;
    Vec3                 position;
    Vec3                 velocity;
    double               heading     = 0.0;
    bool                 isDetected  = false;
    std::vector<Vec3>    trajectory;
    double               spawnTime   = 0.0;
};

// ==================== Sensor configs ====================

struct SensorConfigBase {
    bool   enabled    = true;
    double range      = 1000.0;
    double noiseLevel = 0.1;
};

struct CameraConfig : SensorConfigBase {
    double fov                  = 60.0;
    Vec2   resolution           = {1920, 1080};
    double occlusionProbability = 0.05;
};

struct ThermalConfig : SensorConfigBase {
    double sensitivity = 0.05;
    Vec2   resolution  = {640, 480};
};

struct AcousticConfig : SensorConfigBase {
    double backgroundNoise     = 0.3;
    double frequencyRangeLow   = 100.0;
    double frequencyRangeHigh  = 10000.0;
    bool   directional         = true;
};

struct RadarConfig : SensorConfigBase {
    double maxRange         = 3000.0;
    double clutterLevel     = 0.15;
    double sweepRate        = 2.0;
    double minDetectableRCS = 0.001;
};

struct LidarConfig : SensorConfigBase {
    double pointDensity       = 1000.0;
    double angularResolution  = 0.1;
    double maxRange           = 1000.0;
};

// ==================== Sensor readings ====================

struct BoundingBox {
    double x = 0, y = 0, w = 0, h = 0;
};

struct CameraDetection {
    BoundingBox boundingBox;
    double      confidence = 0.0;
    std::string label;
    double      pixelSize  = 0.0;
};

struct CameraReading {
    double                       timestamp = 0.0;
    std::vector<CameraDetection> detections;
};

struct ThermalHotspot {
    Vec2   position;
    double intensity  = 0.0;
    double size       = 0.0;
    double confidence = 0.0;
};

struct ThermalReading {
    double                       timestamp = 0.0;
    std::vector<ThermalHotspot>  hotspots;
};

struct AcousticSignal {
    double bearing          = 0.0;
    double intensity        = 0.0;
    double frequencyPeak    = 0.0;
    double confidence       = 0.0;
    bool   isDroneSignature = false;
};

struct AcousticReading {
    double                       timestamp = 0.0;
    std::vector<AcousticSignal>  signals;
};

struct RadarContact {
    double range      = 0.0;
    double azimuth    = 0.0;
    double elevation  = 0.0;
    double velocity   = 0.0;
    double rcs        = 0.0;
    double confidence = 0.0;
    bool   isClutter  = false;
};

struct RadarReading {
    double                      timestamp = 0.0;
    std::vector<RadarContact>   contacts;
};

struct LidarCluster {
    Vec3   centroid;
    int    pointCount  = 0;
    Vec3   boundingSize;
    double confidence  = 0.0;
};

struct LidarReading {
    double                      timestamp = 0.0;
    std::vector<LidarCluster>   clusters;
};

// ==================== Detection & Tracking ====================

enum class DetectionMethod { Threshold, Vision, Classification, Fusion };

enum class ThreatLevel { Low, Medium, High, Critical };

inline std::string threatLevelToString(ThreatLevel t) {
    switch(t) {
        case ThreatLevel::Low:      return "low";
        case ThreatLevel::Medium:   return "medium";
        case ThreatLevel::High:     return "high";
        case ThreatLevel::Critical: return "critical";
    }
    return "low";
}

struct Detection {
    std::string              id;
    double                   timestamp   = 0.0;
    Vec3                     position;
    Vec3                     velocity;
    double                   heading     = 0.0;
    double                   confidence  = 0.0;
    DetectionMethod          method      = DetectionMethod::Threshold;
    std::vector<std::string> sensorSources;
    std::string              classification;
    ThreatLevel              threatLevel = ThreatLevel::Low;
    bool                     isTrue      = false;
    std::string              droneId;
};

// ==================== Classification (moved here for Track dependency) ====================

enum class TargetCategory {
    ClassicDrone, JammerDrone, BiomimeticDrone, RealBird, Unknown
};

inline std::string targetCategoryToString(TargetCategory c) {
    switch(c) {
        case TargetCategory::ClassicDrone:    return "Drone classique";
        case TargetCategory::JammerDrone:     return "Drone brouilleur";
        case TargetCategory::BiomimeticDrone: return "Drone biomimetique";
        case TargetCategory::RealBird:        return "Oiseau reel";
        case TargetCategory::Unknown:         return "Inconnu";
    }
    return "Inconnu";
}

struct ClassificationFeatures {
    bool        hasRFEmission      = false;
    std::string rfSignalType;
    double      radarCrossSection  = 0.0;
    double      thermalIntensity   = 0.0;
    std::string acousticProfile;
    double      flightPatternScore = 0.5;
    double      sizeEstimate       = 0.4;
    double      speedEstimate      = 0.0;
    double      altitudeEstimate   = 0.0;
    bool        wingFlapDetected   = false;
    bool        jammingDetected    = false;
    double      silhouetteScore    = 0.5;
};

struct ClassificationResult {
    std::string                              targetId;
    double                                   timestamp = 0.0;
    std::map<TargetCategory, double>         probabilities;
    TargetCategory                           bestCategory = TargetCategory::Unknown;
    double                                   confidence   = 0.0;
    ThreatLevel                              threatLevel  = ThreatLevel::Low;
    std::vector<std::string>                 justification;
    ClassificationFeatures                   features;
};

struct Track {
    std::string              id;
    std::vector<Detection>   detections;
    Vec3                     currentPosition;
    Vec3                     currentVelocity;
    double                   heading     = 0.0;
    double                   confidence  = 0.0;
    std::string              classification;
    ThreatLevel              threatLevel = ThreatLevel::Low;
    std::vector<Vec3>        trajectory;
    double                   firstSeen   = 0.0;
    double                   lastSeen    = 0.0;
    bool                     isActive    = true;
    Vec3                     predictedPosition;
    std::string              droneId;
    std::optional<ClassificationResult> classificationResult;
    std::string              interceptionId;
};

// ==================== Metrics ====================

struct SensorMetric {
    int    detections      = 0;
    int    missedDetections= 0;
    int    falseAlarms     = 0;
    double avgConfidence   = 0.0;
};

struct SimulationMetrics {
    int    truePositives          = 0;
    int    falsePositives         = 0;
    int    falseNegatives         = 0;
    int    trueNegatives          = 0;
    double detectionRate          = 0.0;
    double falsePositiveRate      = 0.0;
    double avgDetectionTime       = 0.0;
    double avgLocalizationError   = 0.0;
    std::map<std::string, SensorMetric> perSensorMetrics;
};

// ==================== Events ====================

struct SimulationEvent {
    std::string id;
    double      timestamp = 0.0;
    std::string type;
    std::string message;
};

// ==================== RF Sensor (advanced) ====================

struct RFBand {
    std::string name;
    double      centerFreqMHz  = 0.0;
    double      bandwidthMHz   = 0.0;
};

struct RFSensorConfig : SensorConfigBase {
    double              sensitivityDbm  = -90.0;
    std::vector<RFBand> frequencyBands;
    bool                directionFinding = true;
    double              directionAccuracy= 5.0;
    bool                jammingDetection = true;
};

struct RFSignal {
    double      frequencyMHz      = 0.0;
    double      signalStrength    = 0.0;
    double      bearing           = 0.0;
    double      bearingConfidence = 0.0;
    bool        isControlLink     = false;
    bool        isAutonomous      = false;
    std::string protocol;
    double      confidence        = 0.0;
};

enum class JammingType { Broadband, Intermittent, Directional, CommandLink, GPS, Unknown };

inline std::string jammingTypeToString(JammingType j) {
    switch(j) {
        case JammingType::Broadband:    return "broadband";
        case JammingType::Intermittent: return "intermittent";
        case JammingType::Directional:  return "directional";
        case JammingType::CommandLink:  return "command_link";
        case JammingType::GPS:          return "gps";
        case JammingType::Unknown:      return "unknown";
    }
    return "unknown";
}

struct JammingIndicator {
    std::string band;
    double      severity        = 0.0;
    JammingType type            = JammingType::Unknown;
    double      estimatedBearing= 0.0;
    double      estimatedRange  = 0.0;
    double      confidence      = 0.0;
};

struct RFReading {
    double                          timestamp = 0.0;
    std::vector<RFSignal>           signals;
    std::vector<JammingIndicator>   jammingIndicators;
    double                          noiseFloor = 0.0;
};

// ==================== Jamming (advanced) ====================

struct JammingConfig {
    JammingType              type            = JammingType::Broadband;
    double                   power           = 0.8;
    double                   range           = 800.0;
    double                   dutyCycle       = 1.0;
    double                   directionAngle  = 0.0;
    double                   directionWidth  = M_PI * 2;
    std::vector<std::string> affectedBands;
};

struct JammingEffect {
    std::string sourceId;
    JammingType jammingType     = JammingType::Broadband;
    std::string affectedSensor;
    double      degradationFactor= 1.0;
    bool        isActive        = true;
    Vec3        position;
    double      range           = 0.0;
};

struct JammerDroneState : DroneState {
    JammingConfig jammingConfig;
    bool          jammingActive     = true;
    int           jammedSensorCount = 0;
};

// ==================== Birds (advanced) ====================

enum class BirdSpecies { Sparrow, Hawk, Pigeon, Seagull, Eagle, Starling };
enum class BirdBehavior { SoloFlight, Flock, Hovering, Diving, Migrating, Circling };

struct BirdConfig {
    BirdSpecies  species           = BirdSpecies::Pigeon;
    double       size              = 0.3;
    double       speed             = 12.0;
    double       thermalSignature  = 0.35;
    double       acousticSignature = 0.08;
    double       radarCrossSection = 0.001;
    BirdBehavior behavior          = BirdBehavior::SoloFlight;
    std::string  flockId;
};

struct BirdState {
    std::string       id;
    BirdConfig        config;
    Vec3              position;
    Vec3              velocity;
    double            heading       = 0.0;
    double            wingFlapPhase = 0.0;
    std::vector<Vec3> trajectory;
    double            spawnTime     = 0.0;
};

// ==================== Interception (advanced) ====================

enum class InterceptionAction {
    AlertReinforced, Pursuit, LockOn, DefenderLaunch,
    ElectronicNeutralization, MissionAbort
};

inline std::string interceptionActionToString(InterceptionAction a) {
    switch(a) {
        case InterceptionAction::AlertReinforced:          return "alert_reinforced";
        case InterceptionAction::Pursuit:                  return "pursuit";
        case InterceptionAction::LockOn:                   return "lock_on";
        case InterceptionAction::DefenderLaunch:           return "defender_launch";
        case InterceptionAction::ElectronicNeutralization: return "electronic_neutralization";
        case InterceptionAction::MissionAbort:             return "mission_abort";
    }
    return "unknown";
}

enum class InterceptionStatus {
    Idle, Alert, Pursuing, Locked, Engaging, Success, Failed, Aborted
};

struct InterceptionMission {
    std::string         id;
    std::string         targetTrackId;
    InterceptionAction  action         = InterceptionAction::Pursuit;
    InterceptionStatus  status         = InterceptionStatus::Idle;
    double              startTime      = 0.0;
    double              endTime        = -1.0;
    std::optional<Vec3> defenderPosition;
    std::optional<Vec3> defenderVelocity;
    double              engagementDistance  = 0.0;
    double              reactionTime       = 3.0;
    double              successProbability = 0.5;
    double              jammingImpact      = 0.0;
    double              targetEvasionFactor= 0.0;
    std::string         outcome;
    std::vector<std::string> log;
};

struct InterceptionConfig {
    bool        enabled          = true;
    bool        autoEngage       = false;
    ThreatLevel minThreatLevel   = ThreatLevel::High;
    double      defenderSpeed    = 30.0;
    double      defenderRange    = 1500.0;
    double      reactionTimeBase = 3.0;
    double      electronicRange  = 500.0;
};

// ==================== Scenarios (advanced) ====================

struct ScenarioDroneSpawn {
    std::string type;
    int         count       = 1;
    double      delay       = 0.0;
    bool        isJammer    = false;
    JammingType jammingType = JammingType::Broadband;
    bool        isBiomimetic= false;
    bool        hasRF       = true;
};

struct ScenarioBirdSpawn {
    BirdSpecies  species  = BirdSpecies::Pigeon;
    int          count    = 1;
    BirdBehavior behavior = BirdBehavior::SoloFlight;
    double       delay    = 0.0;
};

struct ScenarioConfig {
    std::string                     id;
    std::string                     name;
    std::string                     description;
    std::string                     category;
    std::string                     envType;
    std::string                     envTimeOfDay;
    std::string                     envWeather;
    std::vector<ScenarioDroneSpawn> drones;
    std::vector<ScenarioBirdSpawn>  birds;
    double                          duration = 60.0;
    std::vector<std::string>        objectives;
};

// ==================== Advanced Metrics ====================

struct InterceptionActionStats {
    int attempts  = 0;
    int successes = 0;
};

struct CategoryAccuracy {
    int correct = 0;
    int total   = 0;
};

struct AdvancedMetrics {
    double birdDroneConfusionRate    = 0.0;
    double droneBirdConfusionRate    = 0.0;
    double biomimeticDetectionRate   = 0.0;
    double biomimeticMissRate        = 0.0;
    double jammerDetectionRate       = 0.0;
    double jammerIdentificationRate  = 0.0;
    double avgJammingImpact          = 0.0;
    double rfDetectionRate           = 0.0;
    double noRfDetectionRate         = 0.0;
    double rfGainFactor              = 1.0;
    double silentDroneDetectionRate  = 0.0;
    double robustnessUnderJamming    = 0.0;
    std::map<std::string, double> sensorDegradationMap;
    double interceptionSuccessRate   = 0.0;
    double avgInterceptionTime       = 0.0;
    double avgReactionTime           = 0.0;
    std::map<InterceptionAction, InterceptionActionStats> interceptionsByAction;
    double classificationAccuracy    = 0.0;
    std::map<TargetCategory, CategoryAccuracy> perCategoryAccuracy;
};

// ==================== Sensor config aggregate ====================

struct SensorsConfig {
    CameraConfig   camera;
    ThermalConfig  thermal;
    AcousticConfig acoustic;
    RadarConfig    radar;
    LidarConfig    lidar;
    RFSensorConfig rf;
};

// ==================== Aggregate sensor readings ====================

struct AllSensorReadings {
    CameraReading   camera;
    ThermalReading  thermal;
    AcousticReading acoustic;
    RadarReading    radar;
    LidarReading    lidar;
    RFReading       rf;
};

// ==================== Advanced simulation state ====================

struct AdvancedState {
    std::vector<JammerDroneState>     jammerDrones;
    std::vector<JammingEffect>        jammingEffects;
    std::vector<BirdState>            birds;
    RFSensorConfig                    rfSensorConfig;
    std::optional<RFReading>          rfReading;
    std::vector<ClassificationResult> classifications;
    InterceptionConfig                interceptionConfig;
    std::vector<InterceptionMission>  interceptionMissions;
    std::optional<ScenarioConfig>     activeScenario;
    double                            scenarioElapsed = 0.0;
    AdvancedMetrics                   advancedMetrics;
};

// ==================== Full simulation state ====================

struct SimulationState {
    bool                          running = false;
    SimulationTime                time;
    EnvironmentConfig             environment;
    std::vector<DroneState>       drones;
    std::vector<Disturbance>      disturbances;
    SensorsConfig                 sensors;
    AllSensorReadings             sensorReadings;
    std::vector<Detection>        detections;
    std::vector<Track>            tracks;
    SimulationMetrics             metrics;
    std::vector<SimulationEvent>  events;
    DroneType                     selectedDroneType = DroneType::Quadcopter;
    double                        speed = 1.0;
    AdvancedState                 advanced;
};

} // namespace sim
