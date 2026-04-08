import React, { useRef, useEffect } from 'react';
import { SimulationState, Vec3, Track } from '../types';

interface Props {
  state: SimulationState;
}

const CANVAS_SIZE = 600;
const WORLD_SIZE = 2000; // meters radius

function worldToCanvas(pos: Vec3): { x: number; y: number } {
  return {
    x: (pos.x / WORLD_SIZE + 0.5) * CANVAS_SIZE,
    y: (0.5 - pos.y / WORLD_SIZE) * CANVAS_SIZE,
  };
}

const SceneView: React.FC<Props> = ({ state }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = CANVAS_SIZE * dpr;
    canvas.height = CANVAS_SIZE * dpr;
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = '#0a0f1a';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Grid
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.08)';
    ctx.lineWidth = 0.5;
    const gridStep = CANVAS_SIZE / 20;
    for (let i = 0; i <= 20; i++) {
      ctx.beginPath();
      ctx.moveTo(i * gridStep, 0);
      ctx.lineTo(i * gridStep, CANVAS_SIZE);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * gridStep);
      ctx.lineTo(CANVAS_SIZE, i * gridStep);
      ctx.stroke();
    }

    // Range rings
    const center = CANVAS_SIZE / 2;
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.12)';
    ctx.lineWidth = 1;
    for (const r of [250, 500, 750, 1000, 1500]) {
      const pr = (r / WORLD_SIZE) * CANVAS_SIZE;
      ctx.beginPath();
      ctx.arc(center, center, pr / 2, 0, Math.PI * 2);
      ctx.stroke();
      // Range label
      ctx.fillStyle = 'rgba(59, 130, 246, 0.3)';
      ctx.font = '9px monospace';
      ctx.fillText(`${r}m`, center + pr / 2 + 3, center - 2);
    }

    // Sensor origin marker
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.arc(center, center, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(center, center, 10, 0, Math.PI * 2);
    ctx.stroke();

    // Draw disturbances
    for (const d of state.disturbances) {
      const p = worldToCanvas(d.position);
      if (p.x < 0 || p.x > CANVAS_SIZE || p.y < 0 || p.y > CANVAS_SIZE) continue;

      let color = 'rgba(107, 114, 128, 0.5)';
      let size = 3;
      switch (d.type) {
        case 'bird': color = 'rgba(251, 191, 36, 0.5)'; size = 2; break;
        case 'airplane': color = 'rgba(156, 163, 175, 0.6)'; size = 5; break;
        case 'vehicle': color = 'rgba(107, 114, 128, 0.4)'; size = 4; break;
        case 'cloud': color = 'rgba(148, 163, 184, 0.2)'; size = 8; break;
        case 'noise': color = 'rgba(239, 68, 68, 0.15)'; size = 12; break;
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw drone trajectories
    for (const drone of state.drones) {
      if (drone.trajectory.length < 2) continue;
      ctx.strokeStyle = drone.isDetected
        ? 'rgba(239, 68, 68, 0.3)'
        : 'rgba(34, 197, 94, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const start = worldToCanvas(drone.trajectory[0]);
      ctx.moveTo(start.x, start.y);
      for (let i = 1; i < drone.trajectory.length; i++) {
        const pt = worldToCanvas(drone.trajectory[i]);
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }

    // Draw drones
    for (const drone of state.drones) {
      const p = worldToCanvas(drone.position);
      if (p.x < 0 || p.x > CANVAS_SIZE || p.y < 0 || p.y > CANVAS_SIZE) continue;

      // Drone body
      const droneColor = drone.isDetected ? '#ef4444' : '#22c55e';
      ctx.fillStyle = droneColor;
      ctx.shadowColor = droneColor;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Direction indicator
      ctx.strokeStyle = droneColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(
        p.x + Math.cos(drone.heading) * 12,
        p.y - Math.sin(drone.heading) * 12
      );
      ctx.stroke();

      // Label
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = '10px monospace';
      ctx.fillText(
        `${drone.config.type} z:${drone.position.z.toFixed(0)}m`,
        p.x + 8,
        p.y - 8
      );
    }

    // Draw jammer drones with jamming radius
    for (const jammer of state.advanced.jammerDrones) {
      const p = worldToCanvas(jammer.position);
      if (p.x < -50 || p.x > CANVAS_SIZE + 50 || p.y < -50 || p.y > CANVAS_SIZE + 50) continue;

      // Jamming radius circle
      if (jammer.jammingActive) {
        const radiusPx = (jammer.jammingConfig.range / WORLD_SIZE) * CANVAS_SIZE / 2;
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.15)';
        ctx.fillStyle = 'rgba(239, 68, 68, 0.04)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radiusPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Jammer body (diamond shape)
      ctx.fillStyle = '#ef4444';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 7);
      ctx.lineTo(p.x + 7, p.y);
      ctx.lineTo(p.x, p.y + 7);
      ctx.lineTo(p.x - 7, p.y);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = 'rgba(255,200,200,0.7)';
      ctx.font = '9px monospace';
      ctx.fillText(`JAM ${jammer.jammingConfig.type}`, p.x + 10, p.y - 5);
    }

    // Draw birds (amber small triangles)
    for (const bird of state.advanced.birds) {
      const p = worldToCanvas(bird.position);
      if (p.x < 0 || p.x > CANVAS_SIZE || p.y < 0 || p.y > CANVAS_SIZE) continue;

      ctx.fillStyle = 'rgba(251, 191, 36, 0.6)';
      ctx.beginPath();
      const s = 3;
      ctx.moveTo(p.x, p.y - s);
      ctx.lineTo(p.x + s, p.y + s);
      ctx.lineTo(p.x - s, p.y + s);
      ctx.closePath();
      ctx.fill();
    }

    // Draw active tracks
    for (const track of state.tracks.filter(t => t.isActive)) {
      const p = worldToCanvas(track.currentPosition);
      if (p.x < 0 || p.x > CANVAS_SIZE || p.y < 0 || p.y > CANVAS_SIZE) continue;

      // Track ring
      let ringColor = '#22c55e';
      if (track.threatLevel === 'medium') ringColor = '#f59e0b';
      if (track.threatLevel === 'high') ringColor = '#ef4444';
      if (track.threatLevel === 'critical') ringColor = '#dc2626';

      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Predicted position
      const pp = worldToCanvas(track.predictedPosition);
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.3)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(pp.x, pp.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Track trajectory
      if (track.trajectory.length > 1) {
        ctx.strokeStyle = `${ringColor}40`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const ts = worldToCanvas(track.trajectory[0]);
        ctx.moveTo(ts.x, ts.y);
        for (let i = 1; i < track.trajectory.length; i++) {
          const tp = worldToCanvas(track.trajectory[i]);
          ctx.lineTo(tp.x, tp.y);
        }
        ctx.stroke();
      }

      // Track info
      ctx.fillStyle = ringColor;
      ctx.font = 'bold 9px monospace';
      ctx.fillText(
        `TRK ${track.id.slice(-4)} ${(track.confidence * 100).toFixed(0)}%`,
        p.x + 16,
        p.y + 4
      );
    }

    // Environment info overlay
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 0, 200, 55);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px monospace';
    ctx.fillText(`ENV: ${state.environment.type} | ${state.environment.timeOfDay}`, 8, 16);
    ctx.fillText(`Météo: ${state.environment.weather} | Vent: ${state.environment.windSpeed.toFixed(0)}m/s`, 8, 30);
    const totalDrones = state.drones.length + state.advanced.jammerDrones.length;
    ctx.fillText(`T: ${state.time.elapsed.toFixed(1)}s | D:${totalDrones} B:${state.advanced.birds.length} J:${state.advanced.jammerDrones.length}`, 8, 44);

    // Visibility indicator (fog/rain reduces visible area)
    if (state.environment.weather === 'fog' || state.environment.weather === 'rain') {
      const visRatio = state.environment.visibility / 10000;
      const visRadius = (visRatio * CANVAS_SIZE) / 2;
      const gradient = ctx.createRadialGradient(center, center, visRadius, center, center, CANVAS_SIZE * 0.7);
      gradient.addColorStop(0, 'rgba(0,0,0,0)');
      gradient.addColorStop(1, 'rgba(100,116,139,0.3)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    }

    // Night overlay
    if (state.environment.timeOfDay === 'night') {
      ctx.fillStyle = 'rgba(0, 0, 30, 0.3)';
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    }

  }, [state]);

  return (
    <div className="panel p-0 overflow-hidden">
      <div className="px-4 pt-3 pb-2">
        <div className="panel-header mb-0">
          <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></div>
          Vue de la scène
        </div>
      </div>
      <canvas
        ref={canvasRef}
        style={{ width: CANVAS_SIZE, height: CANVAS_SIZE }}
        className="w-full border-t border-gray-800"
      />
    </div>
  );
};

export default SceneView;
