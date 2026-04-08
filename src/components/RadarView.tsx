import React, { useRef, useEffect } from 'react';
import { SimulationState, RadarReading } from '../types';

interface Props {
  state: SimulationState;
}

const SIZE = 280;
const CENTER = SIZE / 2;
const MAX_RANGE = 2000;

const RadarView: React.FC<Props> = ({ state }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = SIZE * dpr;
    canvas.height = SIZE * dpr;
    ctx.scale(dpr, dpr);

    // Dark background
    ctx.fillStyle = '#0a1628';
    ctx.fillRect(0, 0, SIZE, SIZE);

    // Radar rings
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.12)';
    ctx.lineWidth = 0.5;
    for (let r = 1; r <= 4; r++) {
      const radius = (r / 4) * (SIZE / 2 - 10);
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, radius, 0, Math.PI * 2);
      ctx.stroke();
      // Range label
      ctx.fillStyle = 'rgba(34, 197, 94, 0.3)';
      ctx.font = '8px monospace';
      ctx.fillText(`${(r / 4 * MAX_RANGE).toFixed(0)}m`, CENTER + 3, CENTER - radius + 10);
    }

    // Cross lines
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.08)';
    ctx.beginPath();
    ctx.moveTo(CENTER, 0);
    ctx.lineTo(CENTER, SIZE);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, CENTER);
    ctx.lineTo(SIZE, CENTER);
    ctx.stroke();

    // Sweep line
    const sweepAngle = (state.time.elapsed * 2) % (Math.PI * 2);
    const gradient = ctx.createConicGradient(sweepAngle - 0.5, CENTER, CENTER);
    gradient.addColorStop(0, 'rgba(34, 197, 94, 0)');
    gradient.addColorStop(0.08, 'rgba(34, 197, 94, 0.15)');
    gradient.addColorStop(0.1, 'rgba(34, 197, 94, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, SIZE / 2 - 10, 0, Math.PI * 2);
    ctx.fill();

    // Sweep line
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(CENTER, CENTER);
    const sweepLen = SIZE / 2 - 10;
    ctx.lineTo(
      CENTER + Math.cos(sweepAngle) * sweepLen,
      CENTER - Math.sin(sweepAngle) * sweepLen
    );
    ctx.stroke();

    // Get radar reading
    const radarReading = state.sensorReadings.find(r => r.sensorType === 'radar') as RadarReading | undefined;

    // Plot radar contacts
    if (radarReading) {
      for (const contact of radarReading.contacts) {
        const range = contact.range / MAX_RANGE;
        if (range > 1) continue;

        const azRad = (contact.azimuth * Math.PI) / 180;
        const px = CENTER + Math.sin(azRad) * range * (SIZE / 2 - 10);
        const py = CENTER - Math.cos(azRad) * range * (SIZE / 2 - 10);

        if (contact.isClutter) {
          ctx.fillStyle = 'rgba(34, 197, 94, 0.2)';
          ctx.beginPath();
          ctx.arc(px, py, 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const brightness = Math.min(1, contact.confidence * 1.5);
          ctx.fillStyle = `rgba(34, 197, 94, ${brightness})`;
          ctx.shadowColor = 'rgba(34, 197, 94, 0.6)';
          ctx.shadowBlur = 6;
          ctx.beginPath();
          ctx.arc(px, py, 3 + contact.confidence * 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    }

    // Plot tracked targets
    for (const track of state.tracks.filter(t => t.isActive)) {
      const range = Math.sqrt(track.currentPosition.x ** 2 + track.currentPosition.y ** 2) / MAX_RANGE;
      if (range > 1) continue;
      const az = Math.atan2(track.currentPosition.x, track.currentPosition.y);
      const px = CENTER + Math.sin(az) * range * (SIZE / 2 - 10);
      const py = CENTER - Math.cos(az) * range * (SIZE / 2 - 10);

      // Track marker (hollow diamond)
      ctx.strokeStyle = track.threatLevel === 'critical' ? '#ef4444' :
        track.threatLevel === 'high' ? '#f59e0b' : '#22c55e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py - 6);
      ctx.lineTo(px + 6, py);
      ctx.lineTo(px, py + 6);
      ctx.lineTo(px - 6, py);
      ctx.closePath();
      ctx.stroke();
    }

    // Center dot
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, 3, 0, Math.PI * 2);
    ctx.fill();

  }, [state]);

  return (
    <div className="panel p-0 overflow-hidden">
      <div className="px-4 pt-3 pb-2">
        <div className="panel-header mb-0">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
          Vue Radar
        </div>
      </div>
      <canvas
        ref={canvasRef}
        style={{ width: SIZE, height: SIZE }}
        className="w-full border-t border-gray-800"
      />
    </div>
  );
};

export default RadarView;
