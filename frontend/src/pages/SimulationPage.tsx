'use client';

import { useState } from 'react';
import { Viewport2D } from '../components/Viewport2D';
import { Viewport3D } from '../components/Viewport3D';
import type { CommandMessage, RobotStateDTO } from '../types/simulator';

interface SimulationPageProps {
  state: RobotStateDTO | null;
  onSendCommand: (cmd: CommandMessage) => boolean;
  isSimulationActive: boolean;
  onSimulationActiveChange: (active: boolean) => void;
}

type ViewportMode = '2D' | '3D';

export function SimulationPage({
  state,
  onSendCommand,
  isSimulationActive,
  onSimulationActiveChange,
}: SimulationPageProps) {
  const [viewMode, setViewMode] = useState<ViewportMode>('2D');
  const [showWorkspace, setShowWorkspace] = useState(true);

  const theta1Deg = state ? ((state.theta1 * 180) / Math.PI).toFixed(1) : '—';
  const theta2Deg = state ? ((state.theta2 * 180) / Math.PI).toFixed(1) : '—';

  const handleTerminate = () => {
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

          {isSimulationActive && (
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
            <Viewport2D state={state} showWorkspace={showWorkspace} />
          ) : (
            <Viewport3D state={state} />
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
                ? `L1=${state.l1.toFixed(2)} m, L2=${state.l2.toFixed(2)} m`
                : '—'}
            </strong>
          </span>
          <span>
            EE POS:{' '}
            <strong className="text-cyan-300">
              {state
                ? `(${state.endEffectorX.toFixed(3)} m, ${state.endEffectorY.toFixed(3)} m)`
                : '—'}
            </strong>
          </span>
          <span>
            EE VEL:{' '}
            <strong className="text-gray-200">
              {state ? `${state.endEffectorVel.toFixed(3)} m/s` : '—'}
            </strong>
          </span>
          <span>
            JOINTS:{' '}
            <strong className="text-gray-200">
              {state
                ? `q1=${state.theta1.toFixed(2)} rad (${theta1Deg} deg), q2=${state.theta2.toFixed(2)} rad (${theta2Deg} deg)`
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