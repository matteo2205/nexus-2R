'use client';

import { useEffect, useRef, useState } from 'react';
import type { RobotStateDTO } from '../types/simulator';

export interface TrailPoint3D {
  x: number; // [m]
  y: number; // [m]
  z: number; // [m]
}

export interface Trails3D {
  joint1: TrailPoint3D[];
  joint2: TrailPoint3D[];
  endEffector: TrailPoint3D[];
}

interface Viewport3DProps {
  state: RobotStateDTO | null;
  trails?: Trails3D;
  trailTick?: number;
  onClearTrails?: () => void;
}

interface Camera3DState {
  yawDeg: number;   // 360 [deg] rotation around vertical Z [m] axis
  pitchDeg: number; // Vertical tilt from top-down (90 [deg]) to side/underneath (-90 [deg])
  zoom: number;
  panX: number;
  panY: number;
}

interface Projected3D {
  x: number;
  y: number;
  depth: number;
}

interface Drawable3D {
  depth: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

const DEFAULT_CAMERA: Camera3DState = {
  yawDeg: 38,
  pitchDeg: 28,
  zoom: 1,
  panX: 0,
  panY: 0,
};

const MAX_TRAIL_POINTS = 600;
const ARM_ELEVATION_Z = 0.22; // [m] altezza del piano di lavoro del braccio rispetto a terra Z = 0 [m]

function drawShadedCapsule(
  ctx: CanvasRenderingContext2D,
  a: Projected3D,
  b: Projected3D,
  radiusPx: number,
  lightColor: string,
  darkColor: string,
  strokeColor: string
) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);

  if (len < 0.5) {
    const grad = ctx.createRadialGradient(
      a.x - radiusPx * 0.3,
      a.y - radiusPx * 0.3,
      radiusPx * 0.15,
      a.x,
      a.y,
      radiusPx
    );
    grad.addColorStop(0, lightColor);
    grad.addColorStop(1, darkColor);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(a.x, a.y, radiusPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    return;
  }

  const nx = -dy / len;
  const ny = dx / len;
  const midX = (a.x + b.x) * 0.5;
  const midY = (a.y + b.y) * 0.5;

  const grad = ctx.createLinearGradient(
    midX - nx * radiusPx,
    midY - ny * radiusPx,
    midX + nx * radiusPx,
    midY + ny * radiusPx
  );
  grad.addColorStop(0, lightColor);
  grad.addColorStop(0.55, darkColor);
  grad.addColorStop(1, strokeColor);

  ctx.fillStyle = grad;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.4;

  const angle = Math.atan2(dy, dx);
  ctx.beginPath();
  ctx.arc(a.x, a.y, radiusPx, angle + Math.PI * 0.5, angle + Math.PI * 1.5);
  ctx.arc(b.x, b.y, radiusPx, angle - Math.PI * 0.5, angle + Math.PI * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawShadedSphere(
  ctx: CanvasRenderingContext2D,
  p: Projected3D,
  radiusPx: number,
  highlightColor: string,
  baseColor: string,
  rimColor: string
) {
  const grad = ctx.createRadialGradient(
    p.x - radiusPx * 0.35,
    p.y - radiusPx * 0.35,
    Math.max(1, radiusPx * 0.15),
    p.x,
    p.y,
    radiusPx
  );
  grad.addColorStop(0, highlightColor);
  grad.addColorStop(0.65, baseColor);
  grad.addColorStop(1, rimColor);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(p.x, p.y, radiusPx, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

export function Viewport3D({
  state,
  trails: externalTrails,
  trailTick: externalTrailTick,
  onClearTrails: externalClearTrails,
}: Viewport3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [camera, setCamera] = useState<Camera3DState>(DEFAULT_CAMERA);
  const [isDragging, setIsDragging] = useState(false);
  const [internalTrailTick, setInternalTrailTick] = useState(0);

  const localTrailsRef = useRef<Trails3D>({
    joint1: [],
    joint2: [],
    endEffector: [],
  });
  const lastGeometryRef = useRef<{ l1: number; l2: number } | null>(null);

  const trailsRef = externalTrails
    ? { current: externalTrails }
    : localTrailsRef;
  const trailTick = externalTrailTick ?? internalTrailTick;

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
    if (externalTrails) return;

    const l1 = state?.l1 ?? 0.35;
    const l2 = state?.l2 ?? 0.28;

    if (
      lastGeometryRef.current &&
      (Math.abs(lastGeometryRef.current.l1 - l1) > 1e-6 ||
        Math.abs(lastGeometryRef.current.l2 - l2) > 1e-6)
    ) {
      localTrailsRef.current = { joint1: [], joint2: [], endEffector: [] };
    }
    lastGeometryRef.current = { l1, l2 };

    if (!state) return;

    const elbowX = l1 * Math.cos(state.theta1);
    const elbowY = l1 * Math.sin(state.theta1);
    const eeX =
      state.endEffectorX ?? elbowX + l2 * Math.cos(state.theta1 + state.theta2);
    const eeY =
      state.endEffectorY ?? elbowY + l2 * Math.sin(state.theta1 + state.theta2);
    const isGripping =
      state.gripper === 'CLOSED' ||
      state.gripper === 'HOLDING' ||
      state.objectAttached;
    const tipZ = isGripping
      ? ARM_ELEVATION_Z - 0.04
      : ARM_ELEVATION_Z - 0.025; // [m]

    const pushIfMoved = (
      arr: TrailPoint3D[],
      x: number,
      y: number,
      z: number
    ) => {
      const last = arr[arr.length - 1];
      if (
        !last ||
        Math.hypot(x - last.x, y - last.y) + Math.abs(z - last.z) > 0.0015
      ) {
        arr.push({ x, y, z });
        if (arr.length > MAX_TRAIL_POINTS) {
          arr.shift();
        }
      }
    };

    pushIfMoved(localTrailsRef.current.joint1, 0, 0, ARM_ELEVATION_Z);
    pushIfMoved(localTrailsRef.current.joint2, elbowX, elbowY, ARM_ELEVATION_Z);
    pushIfMoved(localTrailsRef.current.endEffector, eeX, eeY, tipZ);
    setInternalTrailTick((t) => t + 1);
  }, [state, externalTrails]);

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

    const bgGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      20,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.7
    );
    bgGrad.addColorStop(0, '#111827');
    bgGrad.addColorStop(1, '#070a10');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const l1 = state?.l1 ?? 0.35;
    const l2 = state?.l2 ?? 0.28;
    const maxReach = Math.max(0.25, l1 + l2);
    const scale = ((Math.min(width, height) * 0.36) / maxReach) * camera.zoom;

    const yaw = (camera.yawDeg * Math.PI) / 180;
    const pitch = (camera.pitchDeg * Math.PI) / 180;

    const originX = width * 0.5 + camera.panX;
    const originY = height * 0.58 + camera.panY;

    const project = (x: number, y: number, z = 0): Projected3D => {
      const rx = x * Math.cos(yaw) - y * Math.sin(yaw);
      const ry = x * Math.sin(yaw) + y * Math.cos(yaw);

      const screenX = originX + rx * scale;
      const screenY =
        originY + (ry * Math.sin(pitch) - z * Math.cos(pitch)) * scale;
      const depth = ry * Math.cos(pitch) + z * Math.sin(pitch);

      return { x: screenX, y: screenY, depth };
    };

    // 3D reference floor grid (XY plane at Z = 0 [m], 0.1 [m] step)
    const extent = Number((Math.ceil(maxReach * 10) / 10).toFixed(1));
    const step = 0.1;

    ctx.lineWidth = 1;
    for (let g = -extent; g <= extent + 1e-6; g += step) {
      const isMajor = Math.abs(Math.round(g * 10) % 5) === 0;
      ctx.strokeStyle = isMajor
        ? 'rgba(148, 163, 184, 0.18)'
        : 'rgba(148, 163, 184, 0.08)';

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

    // Reachable workspace ring on floor Z = 0 [m]
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const ringSegs = 72;
    for (let i = 0; i <= ringSegs; i++) {
      const ang = (i / ringSegs) * Math.PI * 2;
      const pt = project(
        (l1 + l2) * Math.cos(ang),
        (l1 + l2) * Math.sin(ang),
        0
      );
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.restore();

    // 3D XYZ coordinate axes from base origin [m]
    const axO = project(0, 0, 0);
    const axX = project(0.18, 0, 0);
    const axY = project(0, 0.18, 0);
    const axZ = project(0, 0, 0.18);

    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.82)';
    ctx.beginPath();
    ctx.moveTo(axO.x, axO.y);
    ctx.lineTo(axX.x, axX.y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(52, 211, 153, 0.82)';
    ctx.beginPath();
    ctx.moveTo(axO.x, axO.y);
    ctx.lineTo(axY.x, axY.y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.82)';
    ctx.beginPath();
    ctx.moveTo(axO.x, axO.y);
    ctx.lineTo(axZ.x, axZ.y);
    ctx.stroke();

    // 3D movement trails: Joint 1, Joint 2, and End-Effector
    const drawTrail3D = (
      points: TrailPoint3D[],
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
      const first = project(points[0].x, points[0].y, points[0].z);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < points.length; i++) {
        const pt = project(points[i].x, points[i].y, points[i].z);
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.restore();
    };

    drawTrail3D(trailsRef.current.joint1, 'rgba(148, 163, 184, 0.5)', 1.8);
    drawTrail3D(trailsRef.current.joint2, 'rgba(248, 250, 252, 0.55)', 2);
    drawTrail3D(trailsRef.current.endEffector, 'rgba(34, 211, 238, 0.85)', 2.5);

    // Robot kinematics in 3D space [m], rialzato a ARM_ELEVATION_Z [m] e con volume pieno
    const theta1 = state?.theta1 ?? 0.5;
    const theta2 = state?.theta2 ?? 0.6;
    const linkRadiusPx = Math.max(7, Math.min(16, 11 * camera.zoom));
    const jointRadiusPx = Math.max(8, Math.min(18, 12.5 * camera.zoom));

    const elbowX = l1 * Math.cos(theta1);
    const elbowY = l1 * Math.sin(theta1);
    const eeX =
      state?.endEffectorX ?? elbowX + l2 * Math.cos(theta1 + theta2);
    const eeY =
      state?.endEffectorY ?? elbowY + l2 * Math.sin(theta1 + theta2);

    const pBaseFloor = project(0, 0, 0);
    const pBasePlateTop = project(0, 0, 0.024);
    const p0 = project(0, 0, ARM_ELEVATION_Z);
    const p1 = project(elbowX, elbowY, ARM_ELEVATION_Z);
    const p2 = project(eeX, eeY, ARM_ELEVATION_Z);

    const eeAngle = theta1 + theta2;
    const isHolding =
      state?.gripper === 'HOLDING' || Boolean(state?.objectAttached);
    const isClosed = state?.gripper === 'CLOSED' || isHolding;

    const jawSpread = isHolding ? 0.01 : isClosed ? 0.012 : 0.028; // [m]
    const jawLen = isClosed ? 0.04 : 0.036; // [m]
    const perpX = -Math.sin(eeAngle);
    const perpY = Math.cos(eeAngle);
    const dirX = Math.cos(eeAngle);
    const dirY = Math.sin(eeAngle);

    const jaw1Start = project(
      eeX + perpX * jawSpread,
      eeY + perpY * jawSpread,
      ARM_ELEVATION_Z
    );
    const jaw1End = project(
      eeX + perpX * (jawSpread * 0.65) + dirX * jawLen,
      eeY + perpY * (jawSpread * 0.65) + dirY * jawLen,
      ARM_ELEVATION_Z - 0.018
    );

    const jaw2Start = project(
      eeX - perpX * jawSpread,
      eeY - perpY * jawSpread,
      ARM_ELEVATION_Z
    );
    const jaw2End = project(
      eeX - perpX * (jawSpread * 0.65) + dirX * jawLen,
      eeY - perpY * (jawSpread * 0.65) + dirY * jawLen,
      ARM_ELEVATION_Z - 0.018
    );

    // Proiezioni verticali a terra Z = 0 [m]
    const g1 = project(elbowX, elbowY, 0);
    const g2 = project(eeX, eeY, 0);

    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(g1.x, g1.y);
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(g2.x, g2.y);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(148, 163, 184, 0.4)';
    ctx.beginPath();
    ctx.arc(g1.x, g1.y, 3.5, 0, Math.PI * 2);
    ctx.arc(g2.x, g2.y, 4, 0, Math.PI * 2);
    ctx.fill();

    const drawables: Drawable3D[] = [];

    // Colonna verticale di supporto da Z = 0 [m] fino a ARM_ELEVATION_Z [m]
    drawables.push({
      depth: (pBaseFloor.depth + p0.depth) * 0.5,
      draw: (c) => {
        drawShadedCapsule(
          c,
          pBaseFloor,
          p0,
          jointRadiusPx * 1.05,
          '#94a3b8',
          '#475569',
          '#1e293b'
        );
        drawShadedCapsule(
          c,
          pBaseFloor,
          pBasePlateTop,
          jointRadiusPx * 1.65,
          '#64748b',
          '#334155',
          '#0f172a'
        );
      },
    });

    // Link 1 rialzato e pieno
    drawables.push({
      depth: (p0.depth + p1.depth) * 0.5,
      draw: (c) => {
        drawShadedCapsule(
          c,
          p0,
          p1,
          linkRadiusPx,
          '#f8fafc',
          '#94a3b8',
          '#334155'
        );
      },
    });

    // Link 2 rialzato e pieno
    drawables.push({
      depth: (p1.depth + p2.depth) * 0.5,
      draw: (c) => {
        drawShadedCapsule(
          c,
          p1,
          p2,
          linkRadiusPx * 0.92,
          '#67e8f9',
          '#0891b2',
          '#164e63'
        );
      },
    });

    // Giunto 1 (base rialzata)
    drawables.push({
      depth: p0.depth + 0.002,
      draw: (c) => {
        drawShadedSphere(
          c,
          p0,
          jointRadiusPx,
          '#e2e8f0',
          '#64748b',
          '#1e293b'
        );
      },
    });

    // Giunto 2 (gomito)
    drawables.push({
      depth: p1.depth + 0.004,
      draw: (c) => {
        drawShadedSphere(
          c,
          p1,
          jointRadiusPx * 0.98,
          '#ffffff',
          '#cbd5e1',
          '#334155'
        );
      },
    });

    // End-effector e ganasce
    drawables.push({
      depth: p2.depth + 0.006,
      draw: (c) => {
        const jawLight = isHolding ? '#6ee7b7' : isClosed ? '#fde68a' : '#67e8f9';
        const jawDark = isHolding ? '#059669' : isClosed ? '#d97706' : '#0284c7';
        const jawRim = isHolding ? '#064e3b' : isClosed ? '#78350f' : '#0c4a6e';

        drawShadedCapsule(
          c,
          jaw1Start,
          jaw1End,
          Math.max(3.5, linkRadiusPx * 0.48),
          jawLight,
          jawDark,
          jawRim
        );
        drawShadedCapsule(
          c,
          jaw2Start,
          jaw2End,
          Math.max(3.5, linkRadiusPx * 0.48),
          jawLight,
          jawDark,
          jawRim
        );
        drawShadedSphere(
          c,
          p2,
          jointRadiusPx * 0.9,
          jawLight,
          jawDark,
          jawRim
        );
      },
    });

    // Target e oggetto alla quota del braccio con ombra a terra
    if (state) {
      const txPt = project(state.targetX, state.targetY, ARM_ELEVATION_Z);
      drawables.push({
        depth: txPt.depth - 0.005,
        draw: (c) => {
          c.strokeStyle = 'rgba(34, 211, 238, 0.75)';
          c.lineWidth = 1.5;
          c.beginPath();
          c.moveTo(txPt.x - 8, txPt.y);
          c.lineTo(txPt.x + 8, txPt.y);
          c.moveTo(txPt.x, txPt.y - 8);
          c.lineTo(txPt.x, txPt.y + 8);
          c.stroke();
        },
      });

      const renderObjX = isHolding
        ? eeX + dirX * (jawLen * 0.68)
        : state.objectX;
      const renderObjY = isHolding
        ? eeY + dirY * (jawLen * 0.68)
        : state.objectY;
      const objZ = isHolding
        ? ARM_ELEVATION_Z - 0.015
        : isClosed
          ? ARM_ELEVATION_Z - 0.025
          : ARM_ELEVATION_Z - 0.02;

      const objShadow = project(renderObjX, renderObjY, 0);
      const objPt = project(renderObjX, renderObjY, objZ);

      drawables.push({
        depth: objPt.depth + 0.009,
        draw: (c) => {
          c.fillStyle = 'rgba(0, 0, 0, 0.45)';
          c.beginPath();
          c.ellipse(
            objShadow.x,
            objShadow.y,
            jointRadiusPx * 0.9,
            jointRadiusPx * 0.48,
            0,
            0,
            Math.PI * 2
          );
          c.fill();

          c.save();
          c.setLineDash([3, 3]);
          c.strokeStyle = isHolding
            ? 'rgba(52, 211, 153, 0.45)'
            : 'rgba(251, 191, 36, 0.35)';
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(objPt.x, objPt.y);
          c.lineTo(objShadow.x, objShadow.y);
          c.stroke();
          c.restore();

          if (isHolding) {
            c.save();
            c.strokeStyle = 'rgba(52, 211, 153, 0.85)';
            c.lineWidth = 1.8;
            c.beginPath();
            c.arc(objPt.x, objPt.y, jointRadiusPx * 1.25, 0, Math.PI * 2);
            c.stroke();
            c.restore();
          }

          drawShadedSphere(
            c,
            objPt,
            jointRadiusPx * 0.9,
            isHolding ? '#a7f3d0' : '#fde68a',
            isHolding ? '#10b981' : '#f59e0b',
            isHolding ? '#064e3b' : '#78350f'
          );
        },
      });
    }

    drawables.sort((a, b) => a.depth - b.depth);
    for (const item of drawables) {
      item.draw(ctx);
    }
  }, [state, camera, trailTick, trailsRef]);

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

    setCamera((prev) => {
      const nextYaw =
        ((((prev.yawDeg + dx * 0.55 + 180) % 360) + 360) % 360) - 180;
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

  const handleClearTrails = () => {
    if (externalClearTrails) {
      externalClearTrails();
      return;
    }
    localTrailsRef.current = { joint1: [], joint2: [], endEffector: [] };
    setInternalTrailTick((t) => t + 1);
  };

  const gripperLabel =
    state?.gripper === 'HOLDING' || state?.objectAttached
      ? 'HOLDING'
      : state?.gripper ?? 'OPEN';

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

      <div className="absolute left-3 top-3 flex flex-wrap items-center gap-3 rounded-lg border border-gray-800/90 bg-[#111827]/85 px-3 py-1.5 text-[11px] font-semibold tracking-wider text-gray-300">
        <span className="pointer-events-none text-cyan-400">3D VIEW</span>
        <span className="pointer-events-none">
          Z: {ARM_ELEVATION_Z.toFixed(2)} [m]
        </span>
        <span
          className={`pointer-events-none ${
            gripperLabel === 'HOLDING'
              ? 'text-emerald-400'
              : gripperLabel === 'CLOSED'
                ? 'text-amber-300'
                : 'text-gray-300'
          }`}
        >
          GRIPPER: {gripperLabel}
        </span>
        <span className="pointer-events-none">
          YAW: {camera.yawDeg.toFixed(0)} [deg]
        </span>
        <span className="pointer-events-none">
          PITCH: {camera.pitchDeg.toFixed(0)} [deg]
        </span>
        <span className="pointer-events-none text-slate-400">— J1</span>
        <span className="pointer-events-none text-slate-100">— J2</span>
        <span className="pointer-events-none text-cyan-300">— EE</span>
        <button
          type="button"
          onClick={handleClearTrails}
          className="rounded border border-gray-700 bg-[#0b0f17] px-2 py-0.5 text-[10px] font-bold text-gray-300 transition hover:border-cyan-400 hover:text-cyan-300 cursor-pointer"
        >
          CLEAR TRAILS
        </button>
        <span className="pointer-events-none text-gray-400">
          DRAG TO ORBIT · SCROLL TO ZOOM · DOUBLE-CLICK RESET
        </span>
      </div>
    </div>
  );
}