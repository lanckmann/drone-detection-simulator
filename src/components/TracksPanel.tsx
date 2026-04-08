import React from 'react';
import { Track } from '../types';
import { Target, TrendingUp } from 'lucide-react';

interface Props {
  tracks: Track[];
}

const threatColors: Record<string, string> = {
  low: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30',
  medium: 'text-amber-400 bg-amber-500/15 border-amber-500/30',
  high: 'text-red-400 bg-red-500/15 border-red-500/30',
  critical: 'text-red-500 bg-red-500/20 border-red-500/40',
};

const threatLabels: Record<string, string> = {
  low: 'Faible',
  medium: 'Moyen',
  high: 'Élevé',
  critical: 'Critique',
};

const TracksPanel: React.FC<Props> = ({ tracks }) => {
  const activeTracks = tracks.filter(t => t.isActive);

  return (
    <div className="panel">
      <div className="panel-header">
        <Target size={14} />
        Pistes actives ({activeTracks.length})
      </div>
      {activeTracks.length === 0 ? (
        <div className="text-gray-600 text-sm text-center py-4">Aucune piste active</div>
      ) : (
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {activeTracks.map(track => {
            const speed = Math.sqrt(
              track.currentVelocity.x ** 2 +
              track.currentVelocity.y ** 2 +
              track.currentVelocity.z ** 2
            );
            const dist = Math.sqrt(
              track.currentPosition.x ** 2 +
              track.currentPosition.y ** 2 +
              track.currentPosition.z ** 2
            );

            return (
              <div
                key={track.id}
                className="bg-gray-800/50 rounded-lg p-3 border border-gray-700/50"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-mono text-gray-300">
                    {track.id.slice(-7).toUpperCase()}
                  </span>
                  <span className={`badge border ${threatColors[track.threatLevel]}`}>
                    {threatLabels[track.threatLevel]}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                  <div>
                    <span className="text-gray-500">Distance: </span>
                    <span className="text-gray-200 font-medium">{dist.toFixed(0)}m</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Altitude: </span>
                    <span className="text-gray-200 font-medium">{track.currentPosition.z.toFixed(0)}m</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Vitesse: </span>
                    <span className="text-gray-200 font-medium">{speed.toFixed(1)}m/s</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Cap: </span>
                    <span className="text-gray-200 font-medium">{((track.heading + 360) % 360).toFixed(0)}°</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Confiance: </span>
                    <span className="text-gray-200 font-medium">{(track.confidence * 100).toFixed(0)}%</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Class: </span>
                    <span className="text-gray-200 font-medium">{track.classification}</span>
                  </div>
                </div>
                {/* Mini confidence bar */}
                <div className="mt-2 h-1 bg-gray-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      track.confidence > 0.7 ? 'bg-emerald-500' :
                      track.confidence > 0.4 ? 'bg-amber-500' : 'bg-red-500'
                    }`}
                    style={{ width: `${track.confidence * 100}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default TracksPanel;
