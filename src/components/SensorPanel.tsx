import React from 'react';
import { SensorReading, CameraReading, ThermalReading, AcousticReading, RadarReading, LidarReading } from '../types';
import { Camera, Thermometer, Mic, Radio, ScanLine } from 'lucide-react';

interface Props {
  readings: SensorReading[];
}

const SensorPanel: React.FC<Props> = ({ readings }) => {
  const camera = readings.find(r => r.sensorType === 'camera') as CameraReading | undefined;
  const thermal = readings.find(r => r.sensorType === 'thermal') as ThermalReading | undefined;
  const acoustic = readings.find(r => r.sensorType === 'acoustic') as AcousticReading | undefined;
  const radar = readings.find(r => r.sensorType === 'radar') as RadarReading | undefined;
  const lidar = readings.find(r => r.sensorType === 'lidar') as LidarReading | undefined;

  return (
    <div className="panel">
      <div className="panel-header">
        <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
        État des capteurs
      </div>
      <div className="space-y-3">
        {/* Camera */}
        <SensorRow
          icon={<Camera size={14} />}
          name="Caméra RGB"
          detections={camera?.detections.length ?? 0}
          detail={camera ? `${camera.detections.filter(d => d.label === 'drone').length} drone(s)` : 'OFF'}
          active={!!camera}
          color="blue"
        />

        {/* Thermal */}
        <SensorRow
          icon={<Thermometer size={14} />}
          name="Thermique"
          detections={thermal?.hotspots.length ?? 0}
          detail={thermal ? `max: ${Math.max(0, ...thermal.hotspots.map(h => h.intensity)).toFixed(2)}` : 'OFF'}
          active={!!thermal}
          color="orange"
        />

        {/* Acoustic */}
        <SensorRow
          icon={<Mic size={14} />}
          name="Acoustique"
          detections={acoustic?.signals.length ?? 0}
          detail={acoustic ? `${acoustic.signals.filter(s => s.isDroneSignature).length} sig. drone` : 'OFF'}
          active={!!acoustic}
          color="purple"
        />

        {/* Radar */}
        <SensorRow
          icon={<Radio size={14} />}
          name="Radar"
          detections={radar?.contacts.length ?? 0}
          detail={radar ? `${radar.contacts.filter(c => !c.isClutter).length} contacts` : 'OFF'}
          active={!!radar}
          color="green"
        />

        {/* LiDAR */}
        <SensorRow
          icon={<ScanLine size={14} />}
          name="LiDAR"
          detections={lidar?.clusters.length ?? 0}
          detail={lidar ? `${lidar.clusters.reduce((s, c) => s + c.pointCount, 0)} pts` : 'OFF'}
          active={!!lidar}
          color="cyan"
        />
      </div>
    </div>
  );
};

interface SensorRowProps {
  icon: React.ReactNode;
  name: string;
  detections: number;
  detail: string;
  active: boolean;
  color: string;
}

const colorMap: Record<string, string> = {
  blue: 'text-blue-400',
  orange: 'text-orange-400',
  purple: 'text-purple-400',
  green: 'text-emerald-400',
  cyan: 'text-cyan-400',
};

const bgColorMap: Record<string, string> = {
  blue: 'bg-blue-500/10',
  orange: 'bg-orange-500/10',
  purple: 'bg-purple-500/10',
  green: 'bg-emerald-500/10',
  cyan: 'bg-cyan-500/10',
};

const SensorRow: React.FC<SensorRowProps> = ({ icon, name, detections, detail, active, color }) => (
  <div className={`flex items-center gap-3 p-2 rounded-lg ${active ? bgColorMap[color] : 'bg-gray-800/30'}`}>
    <div className={`${active ? colorMap[color] : 'text-gray-600'}`}>{icon}</div>
    <div className="flex-1 min-w-0">
      <div className={`text-xs font-medium ${active ? 'text-gray-200' : 'text-gray-500'}`}>{name}</div>
      <div className="text-xs text-gray-500">{detail}</div>
    </div>
    <div className={`text-sm font-bold tabular-nums ${active ? colorMap[color] : 'text-gray-600'}`}>
      {detections}
    </div>
  </div>
);

export default SensorPanel;
