import React from 'react';
import { SimulationMetrics } from '../types';
import { BarChart3, TrendingUp, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';

interface Props {
  metrics: SimulationMetrics;
}

const MetricsPanel: React.FC<Props> = ({ metrics }) => {
  const precision = metrics.truePositives + metrics.falsePositives > 0
    ? metrics.truePositives / (metrics.truePositives + metrics.falsePositives)
    : 0;

  return (
    <div className="panel">
      <div className="panel-header">
        <BarChart3 size={14} />
        Métriques de performance
      </div>

      {/* Main KPIs */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="bg-gray-800/50 rounded-lg p-3 text-center">
          <div className={`stat-value ${metrics.detectionRate > 0.7 ? 'text-emerald-400' : metrics.detectionRate > 0.4 ? 'text-amber-400' : 'text-red-400'}`}>
            {(metrics.detectionRate * 100).toFixed(1)}%
          </div>
          <div className="stat-label">Taux détection</div>
        </div>
        <div className="bg-gray-800/50 rounded-lg p-3 text-center">
          <div className={`stat-value ${metrics.falsePositiveRate < 0.2 ? 'text-emerald-400' : metrics.falsePositiveRate < 0.5 ? 'text-amber-400' : 'text-red-400'}`}>
            {(metrics.falsePositiveRate * 100).toFixed(1)}%
          </div>
          <div className="stat-label">Taux faux +</div>
        </div>
        <div className="bg-gray-800/50 rounded-lg p-3 text-center">
          <div className={`stat-value ${precision > 0.7 ? 'text-emerald-400' : precision > 0.4 ? 'text-amber-400' : 'text-red-400'}`}>
            {(precision * 100).toFixed(1)}%
          </div>
          <div className="stat-label">Précision</div>
        </div>
      </div>

      {/* Detailed counters */}
      <div className="grid grid-cols-2 gap-2 mb-4">
        <StatRow icon={<CheckCircle size={12} />} label="Vrais positifs" value={metrics.truePositives} color="text-emerald-400" />
        <StatRow icon={<XCircle size={12} />} label="Faux positifs" value={metrics.falsePositives} color="text-red-400" />
        <StatRow icon={<AlertTriangle size={12} />} label="Faux négatifs" value={metrics.falseNegatives} color="text-amber-400" />
        <StatRow icon={<TrendingUp size={12} />} label="Err. localisation" value={`${metrics.avgLocalizationError.toFixed(1)}m`} color="text-blue-400" />
      </div>

      {/* Per-sensor performance */}
      <div className="text-xs text-gray-400 font-medium uppercase tracking-wider mb-2">Performance par capteur</div>
      <div className="space-y-1.5">
        {(Object.entries(metrics.perSensorMetrics) as [string, import('../types').SensorMetric][]).map(([sensor, m]) => (
          <div key={sensor} className="flex items-center gap-2 text-xs">
            <span className="w-16 text-gray-400 capitalize">{sensor}</span>
            <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, m.avgConfidence * 100)}%` }}
              />
            </div>
            <span className="text-gray-300 w-16 text-right tabular-nums">
              {m.detections} dét.
            </span>
            <span className="text-red-400/70 w-12 text-right tabular-nums">
              {m.falseAlarms} fp
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

interface StatRowProps {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  color: string;
}

const StatRow: React.FC<StatRowProps> = ({ icon, label, value, color }) => (
  <div className="flex items-center gap-2 bg-gray-800/30 rounded-lg px-3 py-2">
    <span className={color}>{icon}</span>
    <span className="text-xs text-gray-400 flex-1">{label}</span>
    <span className={`text-sm font-bold tabular-nums ${color}`}>{value}</span>
  </div>
);

export default MetricsPanel;
