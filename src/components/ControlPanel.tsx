import React from 'react';
import {
  SimulationState, DroneType, EnvironmentType, TimeOfDay,
  WeatherCondition, SensorsConfig
} from '../types';
import {
  Play, Pause, RotateCcw, PlusCircle, Camera, Thermometer,
  Mic, Radio, ScanLine, Gauge, Wifi
} from 'lucide-react';

interface Props {
  state: SimulationState;
  onToggleRun: () => void;
  onReset: () => void;
  onSpawnDrone: (type: DroneType) => void;
  onChangeEnvironment: (type: EnvironmentType, tod: TimeOfDay, weather: WeatherCondition) => void;
  onToggleSensor: (sensor: keyof SensorsConfig) => void;
  onSetSpeed: (speed: number) => void;
  onSetDroneType: (type: DroneType) => void;
}

const DRONE_TYPES: { value: DroneType; label: string }[] = [
  { value: 'micro', label: 'Micro-drone' },
  { value: 'quadcopter', label: 'Quadcopter' },
  { value: 'fast', label: 'Drone rapide' },
  { value: 'autonomous', label: 'Drone autonome (sans RF)' },
  { value: 'swarm', label: 'Essaim' },
  { value: 'jammer', label: 'Drone brouilleur' },
  { value: 'biomimetic', label: 'Drone biomimétique' },
];

const ENV_TYPES: { value: EnvironmentType; label: string }[] = [
  { value: 'urban', label: 'Urbain' },
  { value: 'rural', label: 'Rural' },
  { value: 'industrial', label: 'Industriel' },
  { value: 'sensitive_zone', label: 'Zone sensible' },
];

const TIME_OPTIONS: { value: TimeOfDay; label: string }[] = [
  { value: 'day', label: 'Jour' },
  { value: 'night', label: 'Nuit' },
  { value: 'dawn', label: 'Aube' },
  { value: 'dusk', label: 'Crépuscule' },
];

const WEATHER_OPTIONS: { value: WeatherCondition; label: string }[] = [
  { value: 'clear', label: 'Dégagé' },
  { value: 'fog', label: 'Brouillard' },
  { value: 'rain', label: 'Pluie' },
  { value: 'wind', label: 'Vent fort' },
  { value: 'backlight', label: 'Contre-jour' },
];

const SENSOR_LIST: { key: keyof SensorsConfig; label: string; icon: React.ReactNode }[] = [
  { key: 'camera', label: 'Caméra RGB', icon: <Camera size={14} /> },
  { key: 'thermal', label: 'Thermique', icon: <Thermometer size={14} /> },
  { key: 'acoustic', label: 'Acoustique', icon: <Mic size={14} /> },
  { key: 'radar', label: 'Radar', icon: <Radio size={14} /> },
  { key: 'lidar', label: 'LiDAR', icon: <ScanLine size={14} /> },
  { key: 'rf', label: 'Capteur RF', icon: <Wifi size={14} /> },
];

const ControlPanel: React.FC<Props> = ({
  state, onToggleRun, onReset, onSpawnDrone, onChangeEnvironment,
  onToggleSensor, onSetSpeed, onSetDroneType
}) => {
  return (
    <div className="space-y-4">
      {/* Simulation controls */}
      <div className="panel">
        <div className="panel-header">
          <Gauge size={14} />
          Contrôles de simulation
        </div>
        <div className="flex gap-2 mb-3">
          <button
            className={state.running ? 'btn-danger' : 'btn-success'}
            onClick={onToggleRun}
          >
            {state.running ? <><Pause size={16} /> Pause</> : <><Play size={16} /> Démarrer</>}
          </button>
          <button className="btn-secondary" onClick={onReset}>
            <RotateCcw size={16} /> Reset
          </button>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-gray-400">Vitesse:</span>
          {[0.5, 1, 2, 5].map(s => (
            <button
              key={s}
              className={`btn-sm ${state.speed === s ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'} rounded`}
              onClick={() => onSetSpeed(s)}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      {/* Drone spawning */}
      <div className="panel">
        <div className="panel-header">
          <PlusCircle size={14} />
          Drones
        </div>
        <select
          className="select-control w-full mb-2"
          value={state.selectedDroneType}
          onChange={e => onSetDroneType(e.target.value as DroneType)}
        >
          {DRONE_TYPES.map(dt => (
            <option key={dt.value} value={dt.value}>{dt.label}</option>
          ))}
        </select>
        <button
          className="btn-primary w-full btn-sm"
          onClick={() => onSpawnDrone(state.selectedDroneType)}
        >
          <PlusCircle size={14} /> Ajouter un drone
        </button>
        <div className="mt-2 text-xs text-gray-500">
          Drones actifs: <span className="text-white font-medium">{state.drones.length}</span>
          {' '} | Pistes: <span className="text-white font-medium">{state.tracks.filter(t => t.isActive).length}</span>
        </div>
      </div>

      {/* Environment */}
      <div className="panel">
        <div className="panel-header">Environnement</div>
        <div className="space-y-2">
          <select
            className="select-control w-full"
            value={state.environment.type}
            onChange={e =>
              onChangeEnvironment(
                e.target.value as EnvironmentType,
                state.environment.timeOfDay,
                state.environment.weather
              )
            }
          >
            {ENV_TYPES.map(et => (
              <option key={et.value} value={et.value}>{et.label}</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              className="select-control"
              value={state.environment.timeOfDay}
              onChange={e =>
                onChangeEnvironment(
                  state.environment.type,
                  e.target.value as TimeOfDay,
                  state.environment.weather
                )
              }
            >
              {TIME_OPTIONS.map(t => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
            <select
              className="select-control"
              value={state.environment.weather}
              onChange={e =>
                onChangeEnvironment(
                  state.environment.type,
                  state.environment.timeOfDay,
                  e.target.value as WeatherCondition
                )
              }
            >
              {WEATHER_OPTIONS.map(w => (
                <option key={w.value} value={w.value}>{w.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Sensors */}
      <div className="panel">
        <div className="panel-header">Capteurs</div>
        <div className="space-y-1.5">
          {SENSOR_LIST.map(s => (
            <button
              key={s.key}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all ${
                state.sensors[s.key].enabled
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'bg-gray-800/50 text-gray-500 border border-gray-700/50'
              }`}
              onClick={() => onToggleSensor(s.key)}
            >
              {s.icon}
              <span className="flex-1 text-left">{s.label}</span>
              <span className={`w-2 h-2 rounded-full ${state.sensors[s.key].enabled ? 'bg-emerald-400' : 'bg-gray-600'}`} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ControlPanel;
