+'use client';

import { useEffect, useRef } from 'react';
import type { RobotStateDTO } from '../types/simulator';

export interface TrailPoint2D {
  x: number; // [m]
  y: number; // [m]
}

export interface Trails2D {
  joint1: TrailPoint2D[];
  joint2: TrailPoint2D[];
  endEffector: TrailPoint2D[];
}

interface Viewport2DProps {
  state: RobotStateDTO | null;
  showWorkspace: boolean;
  trails: Trails2D;
  trailTick: number;
  onClearTrails: () => void;
}

export function Viewport2D({
  state,
  showWorkspace,
  trails,
  trailTick,
  onClearTrails,
}: Viewport2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(320, rect.width);
    const height = Math.max(320, rect.height);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#0b0f17';
    ctx.fillRect(0, 0, width, height);

    const l1 = state?.l1 ?? 0.35;
    const l2 = state?.l2 ?? 0.28;
    const maxReach = Math.max(0.2, l1 + l2);
    const minReach = Math.abs(l1 - l2);

    const scale = (Math.min(width, height) * 0.42) / maxReach;
    const originX = width * 0.5;
    const originY = height * 0.54;

    const toPxX = (xMeters: number) => originX + xMeters * scale;
    const toPxY = (yMeters: number) => originY - yMeters * scale;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    const gridStepMeters = 0.1;
    const maxMetersX = (width * 0.5) / scale;
    const maxMetersY = (height * 0.5) / scale;

    for (
      let gx = -Math.ceil(maxMetersX / gridStepMeters) * gridStepMeters;
      gx <= Math.ceil(maxMetersX / gridStepMeters) * gridStepMeters;
      gx += gridStepMeters
    ) {
      const px = toPxX(gx);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();
    }

    for (
      let gy = -Math.ceil(maxMetersY / gridStepMeters) * gridStepMeters;
      gy <= Math.ceil(maxMetersY / gridStepMeters) * gridStepMeters;
      gy += gridStepMeters
    ) {
      const py = toPxY(gy);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, originY);
    ctx.lineTo(width, originY);
    ctx.moveTo(originX, 0);
    ctx.lineTo(originX, height);
    ctx.stroke();

    if (showWorkspace) {
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(originX, originY, (l1 + l2) * scale, 0, Math.PI * 2);
      ctx.stroke();

      if (minReach > 1e-4) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.beginPath();
        ctx.arc(originX, originY, minReach * scale, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    const drawTrail = (
      points: TrailPoint2D[],
      strokeStyle: string,
      lineWidth: number
    ) => {
      if (points.length < 2) return;
      ctx.save();
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(toPxX(points[0].x), toPxY(points[0].y));
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(toPxX(points[i].x), toPxY(points[i].y));
      }
      ctx.stroke();
      ctx.restore();
    };

    drawTrail(trails.joint1, 'rgba(148, 163, 184, 0.55)', 2);
    drawTrail(trails.joint2, 'rgba(248, 250, 252, 0.55)', 2);
    drawTrail(trails.endEffector, 'rgba(34, 211, 238, 0.85)', 2.5);

    if (state) {
      const tx = toPxX(state.targetX);
      const ty = toPxY(state.targetY);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tx - 8, ty);
      ctx.lineTo(tx + 8, ty);
      ctx.moveTo(tx, ty - 8);
      ctx.lineTo(tx, ty + 8);
      ctx.stroke();

      const ox = toPxX(state.objectX);
      const oy = toPxY(state.objectY);

      if (state.objectDetected) {
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ox, oy, 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = state.objectAttached
        ? 'rgba(52, 211, 153, 0.92)'
        : 'rgba(251, 191, 36, 0.88)';
      ctx.beginPath();
      ctx.arc(ox, oy, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    const theta1 = state?.theta1 ?? 0.5;
    const theta2 = state?.theta2 ?? 0.6;

    const elbowX = l1 * Math.cos(theta1);
    const elbowY = l1 * Math.sin(theta1);
    const eeX =
      state?.endEffectorX ?? elbowX + l2 * Math.cos(theta1 + theta2);
    const eeY =
      state?.endEffectorY ?? elbowY + l2 * Math.sin(theta1 + theta2);

    const p0x = toPxX(0);
    const p0y = toPxY(0);
    const p1x = toPxX(elbowX);
    const p1y = toPxY(elbowY);
    const p2x = toPxX(eeX);
    const p2y = toPxY(eeY);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p0x, p0y);
    ctx.lineTo(p1x, p1y);
    ctx.stroke();

    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(p1x, p1y);
    ctx.lineTo(p2x, p2y);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(p0x, p0y, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(p1x, p1y, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = state?.gripper === 'CLOSED' ? '#34d399' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(p2x, p2y, 6, 0, Math.PI * 2);
    ctx.fill();
  }, [state, showWorkspace, trails, trailTick]);

  return (
    <div className="relative h-[420px] w-full overflow-hidden rounded-xl border border-gray-800 bg-[#0b0f17]">
      <canvas ref={canvasRef} className="h-full w-full block" />
      <div className="absolute left-3 top-3 flex flex-wrap items-center gap-3 rounded-lg border border-gray-800/90 bg-[#111827]/85 px-3 py-1.5 text-[11px] font-semibold tracking-wider text-gray-300">
        <span className="pointer-events-none text-cyan-400">2D PLANAR VIEW</span>
        <span className="pointer-events-none">GRID: 0.1 [m]</span>
        <span className="pointer-events-none text-slate-400">— J1</span>
        <span className="pointer-events-none text-slate-100">— J2</span>
        <span className="pointer-events-none text-cyan-300">— EE</span>
        <button
          type="button"
          onClick={onClearTrails}
          className="rounded border border-gray-700 bg-[#0b0f17] px-2 py-0.5 text-[10px] font-bold text-gray-300 transition hover:border-cyan-400 hover:text-cyan-300 cursor-pointer"
        >
          CLEAR TRAILS
        </button>
      </div>
    </div>
  );
}