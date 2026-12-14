'use client';

import { useState } from 'react';
import { TelemetryChart } from '../components/TelemetryChart';
import type { CommandMessage, RobotStateDTO } from '../types/simulator';

export interface SimulationHistoryBuffer {
  theta1: number[];
  theta2: number[];
  targetTheta1: number[];
  targetTheta2: number[];
  errTheta1: number[];
  errTheta2: number[];
  vel1: number[];
  vel2: number[];
  endEffectorX: number[];
  endEffectorY: number[];
  targetX: number[];
  targetY: number[];
  posError: number[];
  objectDist: number[];
  velX: number[];
  velY: number[];
  endEffectorVel: number[];
}

export const EMPTY_SIMULATION_HISTORY: SimulationHistoryBuffer = {
  theta1: [],
  theta2: [],
  targetTheta1: [],
  targetTheta2: [],
  errTheta1: [],
  errTheta2: [],
  vel1: [],
  vel2: [],
  endEffectorX: [],
  endEffectorY: [],
  targetX: [],
  targetY: [],
  posError: [],
  objectDist: [],
  velX: [],
  velY: [],
  endEffectorVel: [],
};

interface DataPageProps {
  state: RobotStateDTO | null;
  history: SimulationHistoryBuffer;
  onSendCommand: (cmd: CommandMessage) => boolean;
}

export function DataPage({ state, history, onSendCommand }: DataPageProps) {
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleGetData = () => {
    const sent = onSendCommand({ type: 'GET_STATE' });
    setFeedback(
      sent
        ? 'REQUESTED STATE FROM BACKEND (GET_STATE).'
        : 'WEBSOCKET OFFLINE: SHOWING RECORDED ITERATIONS.'
    );
  };

  return (
    <div className="space-y-4">
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-800 bg-[#111827] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-black tracking-wider text-cyan-400">
            SIMULATION DATA
          </span>
          {state && (
            <span className="rounded border border-gray-700 bg-[#0b0f17] px-2.5 py-1 text-[10px] font-bold tracking-wider text-gray-300">
              {state.mode} · {state.motionState} · ELBOW {state.elbowConfiguration}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleGetData}
          className="rounded-lg bg-cyan-400 px-4 py-1.5 text-xs font-black tracking-wider text-[#0b0f17] transition hover:bg-cyan-300 cursor-pointer"
        >
          GET DATA
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-semibold tracking-wider text-cyan-200">
          {feedback}
        </div>
      )}

      {/* Full-width stacked plots */}
      <div className="grid grid-cols-1 gap-4">
        <TelemetryChart
          title="JOINT ANGLES VS TARGET"
          unit="[rad]"
          series={[
            { label: 'THETA 1', color: '#22d3ee', values: history.theta1, unit: '[rad]' },
            { label: 'THETA 2', color: '#34d399', values: history.theta2, unit: '[rad]' },
            {
              label: 'TARGET 1',
              color: '#38bdf8',
              values: history.targetTheta1,
              unit: '[rad]',
            },
            {
              label: 'TARGET 2',
              color: '#a7f3d0',
              values: history.targetTheta2,
              unit: '[rad]',
            },
          ]}
        />

        <TelemetryChart
          title="JOINT TRACKING ERROR"
          unit="[rad]"
          series={[
            { label: 'ERR Q1', color: '#22d3ee', values: history.errTheta1, unit: '[rad]' },
            { label: 'ERR Q2', color: '#fbbf24', values: history.errTheta2, unit: '[rad]' },
          ]}
        />

        <TelemetryChart
          title="JOINT VELOCITIES"
          unit="[rad/s]"
          series={[
            { label: 'VEL 1', color: '#22d3ee', values: history.vel1, unit: '[rad/s]' },
            { label: 'VEL 2', color: '#fbbf24', values: history.vel2, unit: '[rad/s]' },
          ]}
        />

        <TelemetryChart
          title="END-EFFECTOR POSITION VS TARGET"
          unit="[m]"
          series={[
            { label: 'EE X', color: '#22d3ee', values: history.endEffectorX, unit: '[m]' },
            { label: 'EE Y', color: '#34d399', values: history.endEffectorY, unit: '[m]' },
            { label: 'TARGET X', color: '#818cf8', values: history.targetX, unit: '[m]' },
            { label: 'TARGET Y', color: '#f472b6', values: history.targetY, unit: '[m]' },
          ]}
        />

        <TelemetryChart
          title="CARTESIAN TARGET ERROR & OBJECT DISTANCE"
          unit="[m]"
          fixedMin={0}
          series={[
            { label: 'TARGET ERR', color: '#f87171', values: history.posError, unit: '[m]' },
            { label: 'OBJ DIST', color: '#34d399', values: history.objectDist, unit: '[m]' },
          ]}
        />

        <TelemetryChart
          title="END-EFFECTOR SPEED"
          unit="[m/s]"
          fixedMin={0}
          series={[
            {
              label: 'SPEED',
              color: '#22d3ee',
              values: history.endEffectorVel,
              unit: '[m/s]',
            },
          ]}
        />

        <TelemetryChart
          title="CARTESIAN VELOCITY COMPONENTS"
          unit="[m/s]"
          series={[
            { label: 'VEL X', color: '#22d3ee', values: history.velX, unit: '[m/s]' },
            { label: 'VEL Y', color: '#a78bfa', values: history.velY, unit: '[m/s]' },
          ]}
        />
      </div>

      {/* SI summary snapshot */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-gray-800 bg-[#111827] p-5 text-xs sm:grid-cols-3">
        <div>
          <div className="text-[10px] font-bold tracking-wider text-gray-500">
            JOINT LIMITS [rad]
          </div>
          <div className="mt-1.5 space-y-1 text-gray-200">
            <div>
              q1:{' '}
              <strong>
                {state
                  ? `[${state.minTheta1.toFixed(2)}, ${state.maxTheta1.toFixed(2)}] [rad]`
                  : '—'}
              </strong>
            </div>
            <div>
              q2:{' '}
              <strong>
                {state
                  ? `[${state.minTheta2.toFixed(2)}, ${state.maxTheta2.toFixed(2)}] [rad]`
                  : '—'}
              </strong>
            </div>
          </div>
        </div>

        <div>
          <div className="text-[10px] font-bold tracking-wider text-gray-500">
            CARTESIAN VELOCITY [m/s]
          </div>
          <div className="mt-1.5 space-y-1 text-gray-200">
            <div>
              vx / vy:{' '}
              <strong>
                {state
                  ? `${state.velX.toFixed(3)} [m/s] / ${state.velY.toFixed(3)} [m/s]`
                  : '—'}
              </strong>
            </div>
            <div>
              |v|:{' '}
              <strong className="text-cyan-300">
                {state ? `${state.endEffectorVel.toFixed(3)} [m/s]` : '—'}
              </strong>
            </div>
          </div>
        </div>

        <div>
          <div className="text-[10px] font-bold tracking-wider text-gray-500">
            OBJECT & GRIPPER
          </div>
          <div className="mt-1.5 space-y-1 text-gray-200">
            <div>
              POS:{' '}
              <strong className="text-emerald-300">
                {state
                  ? `(${state.objectX.toFixed(3)} [m], ${state.objectY.toFixed(3)} [m])`
                  : '—'}
              </strong>
            </div>
            <div>
              STATUS:{' '}
              <strong>
                {state
                  ? `${state.objectDetected ? 'DETECTED' : 'UNDETECTED'} · ${
                      state.objectAttached ? 'ATTACHED' : 'FREE'
                    } · ${state.gripper}`
                  : '—'}
              </strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}