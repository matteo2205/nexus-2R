'use client';

import { useEffect, useRef, useState } from 'react';
import type { RobotStateDTO } from '../types/simulator';

interface Viewport3DProps {
  state: RobotStateDTO | null;
}

interface Camera3DState {
  yawDeg: number;   // 360° rotation around vertical Z axis
  pitchDeg: number; // Vertical tilt from top-down (90 deg) to side/underneath (-90 deg)
  zoom: number;
  panX: number;
  panY: number;
}

const DEFAULT_CAMERA: Camera3DState = {
  yawDeg: 38,
  pitchDeg: 28,
  zoom: 1,
  panX: 0,
  panY: 0,
};

export function Viewport3D({ state }: Viewport3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [camera, setCamera] = useState<Camera3DState>(DEFAULT_CAMERA);
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<{
    active: boolean;
    mode: 'ORBIT' | 'PAN';
    lastX: number;
    lastY: number;
  }>({
    active: false,
    mode: 'ORBIT',
    lastX: 0,
    lastY: 0,
  });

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
    const maxReach = Math.max(0.25, l1 + l2);
    const scale = ((Math.min(width, height) * 0.36) / maxReach) * camera.zoom;

    const yaw = (camera.yawDeg * Math.PI) / 180;
    const pitch = (camera.pitchDeg * Math.PI) / 180;

    const originX = width * 0.5 + camera.panX;
    const originY = height * 0.55 + camera.panY;

    // Full 3D rotation (yaw around Z + pitch tilt) with orthographic projection
    const project = (x: number, y: number, z = 0) => {
      const rx = x * Math.cos(yaw) - y * Math.sin(yaw);
      const ry = x * Math.sin(yaw) + y * Math.cos(yaw);

      const screenX = originX + rx * scale;
      const screenY =
        originY + (ry * Math.sin(pitch) - z * Math.cos(pitch)) * scale;
      return { x: screenX, y: screenY };
    };

    // 3D reference floor grid (XY plane at Z = 0, 0.1 m step)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
    ctx.lineWidth = 1;
    const extent = Number((Math.ceil(maxReach * 10) / 10).toFixed(1));
    const step = 0.1;

    for (let g = -extent; g <= extent + 1e-6; g += step) {
      const a = project(-extent, g, 0);
      const b = project(extent, g, 0);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      const c = project(g, -extent, 0);
      const d = project(g, extent, 0);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }

    // 3D XYZ coordinate axes from base origin
    const axO = project(0, 0, 0);
    const axX = project(0.16, 0, 0);
    const axY = project(0, 0.16, 0);
    const axZ = project(0, 0, 0.16);

    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.75)';
    ctx.beginPath();
    ctx.moveTo(axO.x, axO.y);
    ctx.lineTo(axX.x, axX.y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)';
    ctx.beginPath();
    ctx.moveTo(axO.x, axO.y);
    ctx.lineTo(axY.x, axY.y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
    ctx.beginPath();
    ctx.moveTo(axO.x, axO.y);
    ctx.lineTo(axZ.x, axZ.y);
    ctx.stroke();

    // Base pedestal column (Z = 0 -> Z = baseLift)
    const theta1 = state?.theta1 ?? 0.5;
    const theta2 = state?.theta2 ?? 0.6;
    const baseLift = 0.08;

    const elbowX = l1 * Math.cos(theta1);
    const elbowY = l1 * Math.sin(theta1);
    const eeX =
      state?.endEffectorX ?? elbowX + l2 * Math.cos(theta1 + theta2);
    const eeY =
      state?.endEffectorY ?? elbowY + l2 * Math.sin(theta1 + theta2);

    const pBaseFloor = project(0, 0, 0);
    const p0 = project(0, 0, baseLift);
    const p1 = project(elbowX, elbowY, baseLift);
    const p2 = project(eeX, eeY, baseLift);
    const pTip = project(eeX, eeY, state?.gripper === 'CLOSED' ? 0.025 : 0.045);

    // Base vertical column
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pBaseFloor.x, pBaseFloor.y);
    ctx.lineTo(p0.x, p0.y);
    ctx.stroke();

    // Vertical projection guides onto floor (Z = 0)
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1;
    const g1 = project(elbowX, elbowY, 0);
    const g2 = project(eeX, eeY, 0);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(g1.x, g1.y);
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(g2.x, g2.y);
    ctx.stroke();
    ctx.restore();

    // Link 1 & Link 2
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();

    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // Gripper vertical drop
    ctx.strokeStyle = state?.gripper === 'CLOSED' ? '#34d399' : '#22d3ee';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(pTip.x, pTip.y);
    ctx.stroke();

    // Object marker in 3D space
    if (state) {
      const objPt = project(
        state.objectX,
        state.objectY,
        state.objectAttached ? 0.025 : 0.015
      );
      ctx.fillStyle = state.objectAttached ? '#34d399' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(objPt.x, objPt.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Joints & end-effector
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(p0.x, p0.y, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(p1.x, p1.y, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = state?.gripper === 'CLOSED' ? '#34d399' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(pTip.x, pTip.y, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }, [state, camera]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      mode: e.button === 2 || e.shiftKey ? 'PAN' : 'ORBIT',
      lastX: e.clientX,
      lastY: e.clientY,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;

    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;

    if (dragRef.current.mode === 'PAN') {
      setCamera((prev) => ({
        ...prev,
        panX: prev.panX + dx,
        panY: prev.panY + dy,
      }));
      return;
    }

    // Free 3D orbit in all directions
    setCamera((prev) => {
      const nextYaw = (((prev.yawDeg + dx * 0.55 + 180) % 360) + 360) % 360 - 180;
      const nextPitch = Math.max(-89, Math.min(89, prev.pitchDeg + dy * 0.45));
      return {
        ...prev,
        yawDeg: nextYaw,
        pitchDeg: nextPitch,
      };
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      setIsDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setCamera((prev) => ({
      ...prev,
      zoom: Math.max(0.4, Math.min(3.5, prev.zoom * factor)),
    }));
  };

  return (
    <div className="relative h-[440px] w-full overflow-hidden rounded-xl border border-gray-800 bg-[#0b0f17]">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => setCamera(DEFAULT_CAMERA)}
        onContextMenu={(e) => e.preventDefault()}
        onWheel={handleWheel}
        className={`block h-full w-full touch-none select-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      />

      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-3 rounded-lg border border-gray-800/90 bg-[#111827]/85 px-3 py-1.5 text-[11px] font-semibold tracking-wider text-gray-300">
        <span className="text-cyan-400">3D VIEW</span>
        <span>YAW: {camera.yawDeg.toFixed(0)} deg</span>
        <span>PITCH: {camera.pitchDeg.toFixed(0)} deg</span>
        <span className="text-gray-400">DRAG TO ORBIT · SCROLL TO ZOOM · DOUBLE-CLICK RESET</span>
      </div>
    </div>
  );
}