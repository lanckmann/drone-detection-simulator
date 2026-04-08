import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  SimulationState, DroneType, EnvironmentType, TimeOfDay,
  WeatherCondition, SensorsConfig
} from './types';
import { InterceptionAction, ScenarioConfig, JammingType, BirdSpecies, BirdBehavior } from './types/advanced';
import {
  createInitialState, tick, spawnNewDrone, changeEnvironment,
  toggleSensor, resetSimulation, spawnJammerDrone, spawnBirdGroup,
  launchInterceptionAction, activateScenario, toggleAutoEngage
} from './engine/SimulationEngine';
import { exportResults } from './engine/metrics';
import SceneView from './components/SceneView';
import ControlPanel from './components/ControlPanel';
import SensorPanel from './components/SensorPanel';
import TracksPanel from './components/TracksPanel';
import MetricsPanel from './components/MetricsPanel';
import EventLog from './components/EventLog';
import RadarView from './components/RadarView';
import AdvancedPanel from './components/AdvancedPanel';
import { Shield, Activity, Zap, Bug, Bird } from 'lucide-react';

const TICK_RATE = 100; // ms between simulation ticks

const App: React.FC = () => {
  const [state, setState] = useState<SimulationState>(createInitialState);
  const lastTickRef = useRef<number>(Date.now());
  const frameRef = useRef<number>(0);

  // Simulation loop
  useEffect(() => {
    let animId: number;
    const loop = () => {
      const now = Date.now();
      const dt = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;

      setState(prev => {
        if (!prev.running) return prev;
        return tick(prev, Math.min(dt, 0.1)); // Cap dt to avoid spiral
      });

      animId = requestAnimationFrame(loop);
    };
    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, []);

  const handleToggleRun = useCallback(() => {
    setState(prev => {
      lastTickRef.current = Date.now();
      return { ...prev, running: !prev.running };
    });
  }, []);

  const handleReset = useCallback(() => {
    setState(resetSimulation());
  }, []);

  const handleSpawnDrone = useCallback((type: DroneType) => {
    setState(prev => spawnNewDrone(prev, type));
  }, []);

  const handleChangeEnvironment = useCallback((type: EnvironmentType, tod: TimeOfDay, weather: WeatherCondition) => {
    setState(prev => changeEnvironment(prev, type, tod, weather));
  }, []);

  const handleToggleSensor = useCallback((sensor: keyof SensorsConfig) => {
    setState(prev => toggleSensor(prev, sensor));
  }, []);

  const handleSetSpeed = useCallback((speed: number) => {
    setState(prev => ({ ...prev, speed }));
  }, []);

  const handleSetDroneType = useCallback((type: DroneType) => {
    setState(prev => ({ ...prev, selectedDroneType: type }));
  }, []);

  const handleExport = useCallback(() => {
    const json = exportResults(state.metrics, state.events, state.tracks);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `simulation-results-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [state.metrics, state.events, state.tracks]);

  // Advanced action handlers
  const handleSpawnJammer = useCallback((jammingType: string) => {
    setState(prev => spawnJammerDrone(prev, jammingType as JammingType));
  }, []);

  const handleSpawnBirds = useCallback((species: string, behavior: string, count: number) => {
    setState(prev => spawnBirdGroup(prev, species as BirdSpecies, behavior as BirdBehavior, count));
  }, []);

  const handleLaunchInterception = useCallback((trackId: string, action: InterceptionAction) => {
    setState(prev => launchInterceptionAction(prev, trackId, action));
  }, []);

  const handleActivateScenario = useCallback((scenario: ScenarioConfig) => {
    setState(prev => {
      const newState = activateScenario(prev, scenario);
      return { ...newState, running: true };
    });
    lastTickRef.current = Date.now();
  }, []);

  const handleToggleAutoEngage = useCallback(() => {
    setState(prev => toggleAutoEngage(prev));
  }, []);

  const activeTracks = state.tracks.filter(t => t.isActive);
  const highThreats = activeTracks.filter(t => t.threatLevel === 'high' || t.threatLevel === 'critical');
  const enabledSensors = Object.values(state.sensors).filter(s => s.enabled).length;
  const jammingActive = state.advanced.jammingEffects.length > 0;

  return (
    <div className="min-h-screen bg-gray-950 grid-bg">
      {/* Header */}
      <header className="bg-gray-900/90 backdrop-blur-sm border-b border-gray-800 px-6 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600/20 rounded-lg">
              <Shield size={24} className="text-blue-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight">
                Drone Detection Simulator
              </h1>
              <p className="text-xs text-gray-500">
                Simulation multi-capteurs de détection de drones
              </p>
            </div>
          </div>

          {/* Status bar */}
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${state.running ? 'bg-emerald-500 animate-pulse' : 'bg-gray-600'}`} />
              <span className="text-xs text-gray-400">
                {state.running ? 'En cours' : 'Arrêté'}
              </span>
            </div>
            <div className="flex items-center gap-4 text-xs text-gray-400">
              <span className="flex items-center gap-1">
                <Activity size={12} />
                T+{state.time.elapsed.toFixed(1)}s
              </span>
              <span className="flex items-center gap-1">
                <Zap size={12} />
                {state.speed}x
              </span>
              <span>Capteurs: {enabledSensors}/6</span>
              <span>Drones: {state.drones.length + state.advanced.jammerDrones.length}</span>
              {state.advanced.birds.length > 0 && (
                <span className="flex items-center gap-1">
                  <Bird size={12} className="text-amber-400" />
                  {state.advanced.birds.length}
                </span>
              )}
              <span>Pistes: {activeTracks.length}</span>
              {jammingActive && (
                <span className="badge bg-red-500/20 text-red-400 border border-red-500/30 alert-pulse">
                  <Zap size={10} /> Brouillage
                </span>
              )}
              {highThreats.length > 0 && (
                <span className="badge-red alert-pulse">
                  {highThreats.length} menace(s)
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main layout */}
      <main className="p-4 grid grid-cols-12 gap-4 max-w-[1920px] mx-auto">
        {/* Left sidebar - Controls + Advanced */}
        <aside className="col-span-3 space-y-4 max-h-[calc(100vh-5rem)] overflow-y-auto">
          <ControlPanel
            state={state}
            onToggleRun={handleToggleRun}
            onReset={handleReset}
            onSpawnDrone={handleSpawnDrone}
            onChangeEnvironment={handleChangeEnvironment}
            onToggleSensor={handleToggleSensor}
            onSetSpeed={handleSetSpeed}
            onSetDroneType={handleSetDroneType}
          />
          <AdvancedPanel
            state={state}
            onSpawnBirds={handleSpawnBirds}
            onSpawnJammer={handleSpawnJammer}
            onLaunchInterception={handleLaunchInterception}
            onActivateScenario={handleActivateScenario}
            onToggleAutoEngage={handleToggleAutoEngage}
          />
        </aside>

        {/* Center - Scene + Radar */}
        <div className="col-span-5 space-y-4">
          <SceneView state={state} />
          <div className="grid grid-cols-2 gap-4">
            <RadarView state={state} />
            <SensorPanel readings={state.sensorReadings} />
          </div>
        </div>

        {/* Right sidebar - Info */}
        <aside className="col-span-4 space-y-4 max-h-[calc(100vh-5rem)] overflow-y-auto">
          <MetricsPanel metrics={state.metrics} />
          <TracksPanel tracks={state.tracks} />
          <EventLog events={state.events} onExport={handleExport} />
        </aside>
      </main>
    </div>
  );
};

export default App;
