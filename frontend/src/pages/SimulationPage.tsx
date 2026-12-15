'use client';

import { useEffect, useRef, useState } from 'react';
import { Viewport2D, type TrailPoint2D, type Trails2D } from '../components/Viewport2D';
import { Viewport3D, type TrailPoint3D, type Trails3D } from '../components/Viewport3D';
import type { CommandMessage, RobotStateDTO } from '../types/simulator';

interface SimulationPageProps {
  state: RobotStateDTO | null;
  onSendCommand: (cmd: CommandMessage) => boolean;
  isSimulationActive: boolean;
  onSimulationActiveChange: (active: boolean) => void;
}

type ViewportMode = '2D' | '3D';

const MAX_TRAIL_POINTS = 600;
const ARM_ELEVATION_Z = 0.22; // [m]

export function SimulationPage({
  state,
  onSendCommand,
  isSimulationActive,
  onSimulationActiveChange,
}: SimulationPageProps) {
  const [viewMode, setViewMode] = useState<ViewportMode>('2D');
  const [showWorkspace, setShowWorkspace] = useState(true);
  const [trailTick, setTrailTick] = useState(0);

  const trails2DRef = useRef<Trails2D>({
    joint1: [],
    joint2: [],
    endEffector: [],
  });

  const trails3DRef = useRef<Trails3D>({
    joint1: [],
    joint2: [],
    endEffector: [],
  });

  const lastGeometryRef = useRef<{ l1: number; l2: number } | null>(null);

  useEffect(() => {
    const l1 = state?.l1 ?? 0.35;
    const l2 = state?.l2 ?? 0.28;

    if (
      lastGeometryRef.current &&
      (Math.abs(lastGeometryRef.current.l1 - l1) > 1e-6 ||
        Math.abs(lastGeometryRef.current.l2 - l2) > 1e-6)
    ) {
      trails2DRef.current = { joint1: [], joint2: [], endEffector: [] };
      trails3DRef.current = { joint1: [], joint2: [], endEffector: [] };
      setTrailTick((t) => t + 1);
    }
    lastGeometryRef.current = { l1, l2 };

    if (!state) return;

    const elbowX = l1 * Math.cos(state.theta1);
    const elbowY = l1 * Math.sin(state.theta1);
    const eeX =
      state.endEffectorX ?? elbowX + l2 * Math.cos(state.theta1 + state.theta2);
    const eeY =
      state.endEffectorY ?? elbowY + l2 * Math.sin(state.theta1 + state.theta2);

    const push2DIfMoved = (arr: TrailPoint2D[], x: number, y: number) => {
      const last = arr[arr.length - 1];
      if (!last || Math.hypot(x - last.x, y - last.y) > 0.0015) {
        arr.push({ x, y });
        if (arr.length > MAX_TRAIL_POINTS) {
          arr.shift();
        }
      }
    };

    push2DIfMoved(trails2DRef.current.joint1, 0, 0);
    push2DIfMoved(trails2DRef.current.joint2, elbowX, elbowY);
    push2DIfMoved(trails2DRef.current.endEffector, eeX, eeY);

    const isGripping =
      state.gripper === 'CLOSED' ||
      state.gripper === 'HOLDING' ||
      state.objectAttached;
    const tipZ = isGripping
      ? ARM_ELEVATION_Z - 0.04
      : ARM_ELEVATION_Z - 0.025; // [m]

    const push3DIfMoved = (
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

    push3DIfMoved(trails3DRef.current.joint1, 0, 0, ARM_ELEVATION_Z);
    push3DIfMoved(trails3DRef.current.joint2, elbowX, elbowY, ARM_ELEVATION_Z);
    push3DIfMoved(trails3DRef.current.endEffector, eeX, eeY, tipZ);

    setTrailTick((t) => t + 1);
  }, [state]);

  const handleClearTrails = () => {
    trails2DRef.current = { joint1: [], joint2: [], endEffector: [] };
    trails3DRef.current = { joint1: [], joint2: [], endEffector: [] };
    setTrailTick((t) => t + 1);
  };

  const theta1Deg = state ? ((state.theta1 * 180) / Math.PI).toFixed(1) : '—';
  const theta2Deg = state ? ((state.theta2 * 180) / Math.PI).toFixed(1) : '—';

  const handleTerminate = () => {
    onSendCommand({ type: 'STOP_SIMULATION' });
    onSendCommand({ type: 'GET_STATE' });
    onSimulationActiveChange(false);
  };

  return (
    <div className="space-y-4">
      {/* Side control bar on the left + large map on the right */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="flex flex-col items-center justify-center gap-3 rounded-xl border border-gray-800 bg-[#111827] p-5">
          <div className="flex w-full items-center justify-center gap-2.5">
            {(['2D', '3D'] as const).map((mode) => {
              const active = viewMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`flex-1 rounded-lg border px-4 py-2.5 text-sm font-bold tracking-wider transition cursor-pointer ${
                    active
                      ? 'border-cyan-400 bg-cyan-400/15 text-cyan-300'
                      : 'border-gray-800 bg-[#0b0f17] text-gray-400 hover:border-gray-700 hover:text-gray-200'
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>

          {viewMode === '2D' && (
            <button
              type="button"
              onClick={() => setShowWorkspace((prev) => !prev)}
              className={`w-full rounded-lg border px-4 py-2.5 text-sm font-bold tracking-wider transition cursor-pointer ${
                showWorkspace
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200'
                  : 'border-gray-800 bg-[#0b0f17] text-gray-400 hover:text-gray-200'
              }`}
            >
              WORKSPACE: {showWorkspace ? 'ON' : 'OFF'}
            </button>
          )}

          {(isSimulationActive || state?.motionState === 'MOVING') && (
            <button
              type="button"
              onClick={handleTerminate}
              className="mt-1 w-full rounded-lg border border-rose-500/60 bg-rose-500/15 px-4 py-2.5 text-sm font-bold tracking-wider text-rose-200 transition hover:bg-rose-500/25 cursor-pointer"
            >
              TERMINATE SIMULATION
            </button>
          )}
        </aside>

        <div className="min-w-0">
          {viewMode === '2D' ? (
            <Viewport2D
              state={state}
              showWorkspace={showWorkspace}
              trails={trails2DRef.current}
              trailTick={trailTick}
              onClearTrails={handleClearTrails}
            />
          ) : (
            <Viewport3D
              state={state}
              trails={trails3DRef.current}
              trailTick={trailTick}
              onClearTrails={handleClearTrails}
            />
          )}
        </div>
      </div>

      {/* Telemetry strip in SI units */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-800 bg-[#111827] px-5 py-3.5 text-xs">
        <div className="flex flex-wrap items-center gap-5 text-gray-400">
          <span>
            LINKS:{' '}
            <strong className="text-gray-200">
              {state
                ? `L1=${state.l1.toFixed(2)} [m], L2=${state.l2.toFixed(2)} [m]`
                : '—'}
            </strong>
          </span>
          <span>
            EE POS:{' '}
            <strong className="text-cyan-300">
              {state
                ? `(${state.endEffectorX.toFixed(3)} [m], ${state.endEffectorY.toFixed(3)} [m])`
                : '—'}
            </strong>
          </span>
          <span>
            EE VEL:{' '}
            <strong className="text-gray-200">
              {state ? `${state.endEffectorVel.toFixed(3)} [m/s]` : '—'}
            </strong>
          </span>
          <span>
            JOINTS:{' '}
            <strong className="text-gray-200">
              {state
                ? `q1=${state.theta1.toFixed(2)} [rad] (${theta1Deg} [deg]), q2=${state.theta2.toFixed(2)} [rad] (${theta2Deg} [deg])`
                : '—'}
            </strong>
          </span>
          <span>
            GRIPPER:{' '}
            <strong className="text-emerald-300">
              {state ? state.gripper : '—'}
            </strong>
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSendCommand({ type: 'GET_STATE' })}
          className="rounded-lg border border-gray-700 bg-[#0b0f17] px-3 py-1.5 text-[11px] font-bold tracking-wider text-gray-200 hover:border-cyan-400/50 hover:text-cyan-200 cursor-pointer"
        >
          REFRESH STATE
        </button>
      </div>
    </div>
  );
}