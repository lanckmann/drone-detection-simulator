// ============================================================
// Core type definitions for the Drone Detection Simulator
// ============================================================

// --- Geometry ---
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Vec2 {
  x: number;
  y: number;
}

// --- Time ---
export interface SimulationTime {
  elapsed: number;       // seconds since start
  delta: number;         // seconds since last tick
  tickCount: number;
  realTime: number;      // Date.now()
}

// --- Environment ---
export type EnvironmentType = 'urban' | 'rural' | 'industrial' | 'sensitive_zone';
export type TimeOfDay = 'day' | 'night' | 'dawn' | 'dusk';
export type WeatherCondition = 'clear' | 'fog' | 'rain' | 'wind' | 'backlight';

export interface EnvironmentConfig {
  type: EnvironmentType;
  timeOfDay: TimeOfDay;
  weather: WeatherCondition;
  ambientNoise: number;         // 0-1 scale
  windSpeed: number;            // m/s
  visibility: number;           // meters
  temperature: number;          // celsius
}

export interface Disturbance {
  id: string;
  type: 'bird' | 'airplane' | 'vehicle' | 'noise' | 'cloud';
  position: Vec3;
  velocity: Vec3;
  size: number;
  thermalSignature: number;
  acousticSignature: number;
  radarCrossSection: number;
}

// --- Drone Models ---
export type DroneType = 'micro' | 'quadcopter' | 'fast' | 'autonomous' | 'swarm' | 'jammer' | 'biomimetic';

export interface DroneConfig {
  type: DroneType;
  speed: number;                // m/s
  altitude: number;             // meters
  thermalSignature: number;     // 0-1 intensity
  acousticLevel: number;        // 0-1 intensity
  radarCrossSection: number;    // m² equivalent
  size: number;                 // meters wingspan/diameter
  flightBehavior: FlightBehavior;
  rfEmission: boolean;          // emits RF signals
  rfPower: number;              // 0-1 RF emission power
}

export type FlightBehavior = 'linear' | 'hover' | 'circular' | 'erratic' | 'evasive' | 'patrol' | 'bird_mimic' | 'flock';

export interface DroneState {
  id: string;
  config: DroneConfig;
  position: Vec3;
  velocity: Vec3;
  heading: number;              // radians
  isDetected: boolean;
  trajectory: Vec3[];
  spawnTime: number;
}

// --- Sensors ---
export interface SensorConfig {
  enabled: boolean;
  range: number;                // meters
  noiseLevel: number;           // 0-1
}

export interface CameraConfig extends SensorConfig {
  fov: number;                  // degrees
  resolution: Vec2;
  occlusionProbability: number;
}

export interface ThermalConfig extends SensorConfig {
  sensitivity: number;          // min detectable delta-T
  resolution: Vec2;
}

export interface AcousticConfig extends SensorConfig {
  backgroundNoise: number;      // 0-1
  frequencyRange: [number, number]; // Hz
  directional: boolean;
}

export interface RadarConfig extends SensorConfig {
  maxRange: number;
  clutterLevel: number;         // 0-1
  sweepRate: number;            // Hz
  minDetectableRCS: number;     // m²
}

export interface LidarConfig extends SensorConfig {
  pointDensity: number;         // points per scan
  angularResolution: number;    // degrees
  maxRange: number;
}

export interface SensorsConfig {
  camera: CameraConfig;
  thermal: ThermalConfig;
  acoustic: AcousticConfig;
  radar: RadarConfig;
  lidar: LidarConfig;
  rf: import('./advanced').RFSensorConfig;
}

// --- Sensor Readings ---
export interface CameraReading {
  sensorType: 'camera';
  timestamp: number;
  detections: CameraDetection[];
}

export interface CameraDetection {
  boundingBox: { x: number; y: number; w: number; h: number };
  confidence: number;
  label: string;
  pixelSize: number;
}

export interface ThermalReading {
  sensorType: 'thermal';
  timestamp: number;
  hotspots: ThermalHotspot[];
}

export interface ThermalHotspot {
  position: Vec2;
  intensity: number;
  size: number;
  confidence: number;
}

export interface AcousticReading {
  sensorType: 'acoustic';
  timestamp: number;
  signals: AcousticSignal[];
}

export interface AcousticSignal {
  bearing: number;              // degrees
  intensity: number;
  frequencyPeak: number;        // Hz
  confidence: number;
  isDroneSignature: boolean;
}

export interface RadarReading {
  sensorType: 'radar';
  timestamp: number;
  contacts: RadarContact[];
}

export interface RadarContact {
  range: number;
  azimuth: number;
  elevation: number;
  velocity: number;
  rcs: number;
  confidence: number;
  isClutter: boolean;
}

export interface LidarReading {
  sensorType: 'lidar';
  timestamp: number;
  clusters: LidarCluster[];
}

export interface LidarCluster {
  centroid: Vec3;
  pointCount: number;
  boundingSize: Vec3;
  confidence: number;
}

export type SensorReading = CameraReading | ThermalReading | AcousticReading | RadarReading | LidarReading | import('./advanced').RFReading;

// --- Detection & Tracking ---
export type DetectionMethod = 'threshold' | 'vision' | 'classification' | 'fusion';

export interface Detection {
  id: string;
  timestamp: number;
  position: Vec3;
  velocity: Vec3;
  heading: number;
  confidence: number;
  method: DetectionMethod;
  sensorSources: string[];
  classification: string;
  threatLevel: 'low' | 'medium' | 'high' | 'critical';
  isTrue: boolean;              // ground truth for metrics
  droneId?: string;             // matched drone id
}

export interface Track {
  id: string;
  detections: Detection[];
  currentPosition: Vec3;
  currentVelocity: Vec3;
  heading: number;
  confidence: number;
  classification: string;
  threatLevel: 'low' | 'medium' | 'high' | 'critical';
  trajectory: Vec3[];
  firstSeen: number;
  lastSeen: number;
  isActive: boolean;
  predictedPosition: Vec3;
  droneId?: string;
  classificationResult?: import('./advanced').ClassificationResult;
  interceptionId?: string;
}

// --- Metrics ---
export interface SimulationMetrics {
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  trueNegatives: number;
  detectionRate: number;
  falsePositiveRate: number;
  avgDetectionTime: number;
  avgLocalizationError: number;
  perSensorMetrics: Record<string, SensorMetric>;
}

export interface SensorMetric {
  detections: number;
  missedDetections: number;
  falseAlarms: number;
  avgConfidence: number;
}

// --- Events ---
export interface SimulationEvent {
  id: string;
  timestamp: number;
  type: 'detection' | 'lost_track' | 'new_track' | 'classification' | 'alert' | 'false_alarm'
    | 'jamming_detected' | 'jamming_ended' | 'interception_start' | 'interception_result'
    | 'biomimetic_identified' | 'bird_classified' | 'rf_anomaly' | 'scenario_event';
  message: string;
  data?: Record<string, unknown>;
}

// --- Simulation State ---
export interface SimulationState {
  running: boolean;
  time: SimulationTime;
  environment: EnvironmentConfig;
  drones: DroneState[];
  disturbances: Disturbance[];
  sensors: SensorsConfig;
  sensorReadings: SensorReading[];
  detections: Detection[];
  tracks: Track[];
  metrics: SimulationMetrics;
  events: SimulationEvent[];
  selectedDroneType: DroneType;
  speed: number;                // simulation speed multiplier
  advanced: import('./advanced').AdvancedSimulationState;
}
