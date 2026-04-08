// ============================================================
// Advanced type definitions for extended Drone Detection Simulator
// Covers: Jammers, Biomimetic drones, Birds, RF sensor,
//         Classification, Interception, Scenarios, Advanced Metrics
// ============================================================

import { Vec3, Vec2, SensorConfig, DroneState, Track } from './index';

// ===================== JAMMING =====================

export type JammingType =
  | 'broadband'        // brouillage large bande
  | 'intermittent'     // brouillage intermittent
  | 'directional'      // brouillage directionnel
  | 'command_link'     // brouillage ciblant le lien de commande
  | 'gps';             // brouillage ciblant le GPS simulé

export interface JammingConfig {
  type: JammingType;
  power: number;             // 0-1, puissance relative
  range: number;             // meters, rayon d'effet
  dutyCycle: number;         // 0-1, pour intermittent (1 = continu)
  directionAngle: number;    // radians, pour directionnel
  directionWidth: number;    // radians, largeur du faisceau
  affectedBands: string[];   // 'radar' | 'rf' | 'gps' | 'acoustic'
}

export interface JammingEffect {
  sourceId: string;
  jammingType: JammingType;
  affectedSensor: string;
  degradationFactor: number; // 0-1 (0 = fully jammed, 1 = unaffected)
  isActive: boolean;
  position: Vec3;
  range: number;
}

export interface JammerDroneState extends DroneState {
  isJammer: true;
  jammingConfig: JammingConfig;
  jammingActive: boolean;
  jammedSensorCount: number;
}

// ===================== BIOMIMETIC DRONES =====================

export interface BiomimeticConfig {
  wingFlapFrequency: number;   // Hz, fréquence de battement
  silhouetteMatch: number;     // 0-1 how bird-like the shape is
  thermalMimicry: number;      // 0-1 how well it mimics bird thermal
  acousticMimicry: number;     // 0-1 how silent / bird-like
  radarMimicry: number;        // 0-1 how well it mimics bird RCS
  behaviorMimicry: number;     // 0-1 how bird-like the flight path
}

export interface BiomimeticDroneState extends DroneState {
  isBiomimetic: true;
  biomimeticConfig: BiomimeticConfig;
  currentFlapPhase: number;    // 0-2π
  mimicryEffectiveness: number; // computed overall mimicry score
}

// ===================== REALISTIC BIRDS =====================

export type BirdSpecies = 'sparrow' | 'hawk' | 'pigeon' | 'seagull' | 'eagle' | 'starling';
export type BirdBehavior = 'solo_flight' | 'flock' | 'hovering' | 'diving' | 'migrating' | 'circling';

export interface BirdConfig {
  species: BirdSpecies;
  size: number;               // meters wingspan
  speed: number;              // m/s
  thermalSignature: number;
  acousticSignature: number;
  radarCrossSection: number;
  behavior: BirdBehavior;
  flockId?: string;           // group identifier for flocks
}

export interface BirdState {
  id: string;
  config: BirdConfig;
  position: Vec3;
  velocity: Vec3;
  heading: number;
  wingFlapPhase: number;
  trajectory: Vec3[];
  spawnTime: number;
}

// ===================== RF SENSOR =====================

export interface RFSensorConfig extends SensorConfig {
  sensitivityDbm: number;     // minimum detectable signal in dBm
  frequencyBands: RFBand[];
  directionFinding: boolean;  // can estimate direction
  directionAccuracy: number;  // degrees
  jammingDetection: boolean;  // can detect anomalous emissions
}

export interface RFBand {
  name: string;
  centerFreqMHz: number;
  bandwidthMHz: number;
}

export interface RFReading {
  sensorType: 'rf';
  timestamp: number;
  signals: RFSignal[];
  jammingIndicators: JammingIndicator[];
  noiseFloor: number;        // dBm
}

export interface RFSignal {
  frequencyMHz: number;
  signalStrength: number;    // dBm (normalized 0-1 for display)
  bearing: number;           // degrees, if direction finding enabled
  bearingConfidence: number;
  isControlLink: boolean;    // drone-operator link
  isAutonomous: boolean;     // no RF emission detected
  protocol: string;          // e.g. 'wifi', '2.4ghz_proprietary', 'none', 'unknown'
  confidence: number;
}

export interface JammingIndicator {
  band: string;
  severity: number;          // 0-1
  type: JammingType | 'unknown';
  estimatedBearing: number;
  estimatedRange: number;
  confidence: number;
}

// ===================== ADVANCED CLASSIFICATION =====================

export type TargetCategory = 'classic_drone' | 'jammer_drone' | 'biomimetic_drone' | 'real_bird' | 'unknown';

export interface ClassificationResult {
  targetId: string;
  timestamp: number;
  probabilities: Record<TargetCategory, number>; // sum = 1
  bestCategory: TargetCategory;
  confidence: number;
  threatLevel: 'none' | 'low' | 'medium' | 'high' | 'critical';
  justification: string[];   // human-readable reasons
  features: ClassificationFeatures;
}

export interface ClassificationFeatures {
  hasRFEmission: boolean;
  rfSignalType: string;
  radarCrossSection: number;
  thermalIntensity: number;
  acousticProfile: string;
  flightPatternScore: number;    // 0=bird-like, 1=drone-like
  sizeEstimate: number;
  speedEstimate: number;
  altitudeEstimate: number;
  wingFlapDetected: boolean;
  jammingDetected: boolean;
  silhouetteScore: number;       // 0=bird, 1=drone
}

// ===================== INTERCEPTION =====================

export type InterceptionAction =
  | 'alert_reinforced'         // alerte renforcée
  | 'pursuit'                  // poursuite
  | 'lock_on'                  // verrouillage de cible
  | 'defender_launch'          // interception par drone défenseur
  | 'electronic_neutralization' // neutralisation électronique
  | 'mission_abort';           // annulation

export type InterceptionStatus =
  | 'idle'
  | 'alert'
  | 'pursuing'
  | 'locked'
  | 'engaging'
  | 'success'
  | 'failed'
  | 'aborted';

export interface InterceptionMission {
  id: string;
  targetTrackId: string;
  action: InterceptionAction;
  status: InterceptionStatus;
  startTime: number;
  endTime?: number;
  defenderPosition?: Vec3;
  defenderVelocity?: Vec3;
  engagementDistance: number;
  reactionTime: number;          // seconds from detection to action
  successProbability: number;    // 0-1
  jammingImpact: number;         // 0-1, how much jamming reduces success
  targetEvasionFactor: number;   // 0-1, target evasion effectiveness
  outcome?: 'neutralized' | 'escaped' | 'lost_track' | 'jammed';
  log: string[];
}

export interface InterceptionConfig {
  enabled: boolean;
  autoEngage: boolean;           // automatic vs manual
  minThreatLevel: 'low' | 'medium' | 'high' | 'critical';
  defenderSpeed: number;         // m/s
  defenderRange: number;         // meters
  reactionTimeBase: number;      // seconds
  electronicRange: number;       // meters for electronic neutralization
}

// ===================== SCENARIOS =====================

export interface ScenarioConfig {
  id: string;
  name: string;
  description: string;
  category: 'jamming' | 'biomimetic' | 'mixed' | 'stealth' | 'interception' | 'confusion';
  environment: {
    type: string;
    timeOfDay: string;
    weather: string;
  };
  drones: ScenarioDroneSpawn[];
  birds: ScenarioBirdSpawn[];
  duration: number;              // suggested duration in seconds
  objectives: string[];
}

export interface ScenarioDroneSpawn {
  type: string;
  count: number;
  delay: number;                 // seconds after scenario start
  isJammer?: boolean;
  jammingType?: JammingType;
  isBiomimetic?: boolean;
  hasRF?: boolean;               // emits RF or silent
}

export interface ScenarioBirdSpawn {
  species: BirdSpecies;
  count: number;
  behavior: BirdBehavior;
  delay: number;
}

// ===================== ADVANCED METRICS =====================

export interface AdvancedMetrics {
  // Bird/drone confusion
  birdDroneConfusionRate: number;     // birds misclassified as drones
  droneBirdConfusionRate: number;     // drones misclassified as birds
  biomimeticDetectionRate: number;    // correctly identified biomimetics
  biomimeticMissRate: number;         // biomimetics missed entirely

  // Jammer metrics
  jammerDetectionRate: number;
  jammerIdentificationRate: number;   // detected AND classified as jammer
  avgJammingImpact: number;           // average confidence degradation under jamming

  // RF metrics
  rfDetectionRate: number;            // detection rate with RF
  noRfDetectionRate: number;          // detection rate without RF
  rfGainFactor: number;               // ratio of performance with/without RF
  silentDroneDetectionRate: number;   // drones with no RF emission

  // Robustness under jamming
  robustnessUnderJamming: number;     // detection rate under active jamming
  sensorDegradationMap: Record<string, number>; // per-sensor degradation 0-1

  // Interception
  interceptionSuccessRate: number;
  avgInterceptionTime: number;        // seconds from alert to outcome
  avgReactionTime: number;
  interceptionsByAction: Record<InterceptionAction, { attempts: number; successes: number }>;

  // Classification accuracy
  classificationAccuracy: number;     // overall
  perCategoryAccuracy: Record<TargetCategory, { correct: number; total: number }>;
}

// ===================== EXTENDED STATE =====================

export interface AdvancedSimulationState {
  // Jammer drones (subset of drones but with jamming capability)
  jammerDrones: JammerDroneState[];
  jammingEffects: JammingEffect[];

  // Biomimetic drones
  biomimeticDrones: BiomimeticDroneState[];

  // Realistic birds
  birds: BirdState[];

  // RF sensor
  rfSensorConfig: RFSensorConfig;
  rfReading: RFReading | null;

  // Classification
  classifications: ClassificationResult[];

  // Interception
  interceptionConfig: InterceptionConfig;
  interceptionMissions: InterceptionMission[];

  // Scenarios
  activeScenario: ScenarioConfig | null;
  scenarioElapsed: number;
  scenarioSpawnQueue: { time: number; spawned: boolean; spawn: ScenarioDroneSpawn | ScenarioBirdSpawn; isBird: boolean }[];

  // Advanced metrics
  advancedMetrics: AdvancedMetrics;
}
