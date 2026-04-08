import React, { useRef, useEffect } from 'react';
import { SimulationEvent } from '../types';
import { ScrollText, AlertTriangle, Target, Bell, XOctagon, Info } from 'lucide-react';

interface Props {
  events: SimulationEvent[];
  onExport: () => void;
}

const eventIcons: Record<string, React.ReactNode> = {
  detection: <Target size={12} className="text-blue-400" />,
  new_track: <Target size={12} className="text-emerald-400" />,
  lost_track: <XOctagon size={12} className="text-gray-500" />,
  classification: <Info size={12} className="text-purple-400" />,
  alert: <AlertTriangle size={12} className="text-red-400" />,
  false_alarm: <Bell size={12} className="text-amber-400" />,
};

const eventColors: Record<string, string> = {
  detection: 'border-l-blue-500',
  new_track: 'border-l-emerald-500',
  lost_track: 'border-l-gray-500',
  classification: 'border-l-purple-500',
  alert: 'border-l-red-500',
  false_alarm: 'border-l-amber-500',
};

const EventLog: React.FC<Props> = ({ events, onExport }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [events.length]);

  const recentEvents = events.slice(-50);

  return (
    <div className="panel flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <div className="panel-header mb-0">
          <ScrollText size={14} />
          Journal des événements ({events.length})
        </div>
        <button className="btn-secondary btn-sm" onClick={onExport}>
          Exporter
        </button>
      </div>
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto space-y-1 max-h-48"
      >
        {recentEvents.length === 0 ? (
          <div className="text-gray-600 text-sm text-center py-4">
            Aucun événement enregistré
          </div>
        ) : (
          recentEvents.map(evt => (
            <div
              key={evt.id}
              className={`flex items-start gap-2 px-2 py-1.5 rounded bg-gray-800/30 border-l-2 ${eventColors[evt.type] || 'border-l-gray-600'}`}
            >
              <span className="mt-0.5 shrink-0">{eventIcons[evt.type] || <Info size={12} />}</span>
              <div className="min-w-0 flex-1">
                <span className="text-xs text-gray-300 break-words">{evt.message}</span>
              </div>
              <span className="text-[10px] text-gray-600 tabular-nums shrink-0 mt-0.5">
                {evt.timestamp.toFixed(1)}s
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default EventLog;
