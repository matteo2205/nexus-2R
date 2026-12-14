'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { TopNav } from '../components/TopNav';
import { SetupPage } from '../pages/SetupPage';
import { SimulationPage } from '../pages/SimulationPage';
import {
  DataPage,
  EMPTY_SIMULATION_HISTORY,
  type SimulationHistoryBuffer,
} from '../pages/DataPage';
import { MorePage } from '../pages/MorePage';
import { SimulatorWebSocketService } from '../services/websocket';
import type {
  CommandMessage,
  RobotStateDTO,
  TabId,
} from '../types/simulator';

// 900 campioni a 25 [Hz] (~36 [s]) per conservare l'intera traiettoria fino al target
const MAX_SAMPLES = 900;

function pushSample(arr: number[], value: number): number[] {
  const safe = Number.isFinite(value) ? value : 0;
  const next = [...arr, safe];
  return next.length > MAX_SAMPLES ? next.slice(next.length - MAX_SAMPLES) : next;
}

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<TabId>('setup' as TabId);
  const [state, setState] = useState<RobotStateDTO | null>(null);
  const [history, setHistory] = useState<SimulationHistoryBuffer>(
    EMPTY_SIMULATION_HISTORY
  );
  const [connected, setConnected] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [isSimulationActive, setIsSimulationActive] = useState(false);

  const wsRef = useRef<SimulatorWebSocketService | null>(null);
  const prevMotionStateRef = useRef<RobotStateDTO['motionState'] | null>(null);
  const recordingStoppedAtTargetRef = useRef<boolean>(false);

  useEffect(() => {
    const service = new SimulatorWebSocketService(undefined, {
      onStatusChange: (status) => {
        const isOpen = status === 'CONNECTED';
        setConnected(isOpen);
        if (isOpen) setLastError(null);
      },
      onState: (dto) => {
        setState(dto);

        const prevMotion = prevMotionStateRef.current;
        prevMotionStateRef.current = dto.motionState;

        if (dto.motionState === 'MOVING') {
          setIsSimulationActive(true);
          // All'inizio di un nuovo movimento, ripulisce lo storico e riattiva la registrazione
          if (prevMotion !== 'MOVING') {
            recordingStoppedAtTargetRef.current = false;
            setHistory(EMPTY_SIMULATION_HISTORY);
          }
        } else if (
          dto.motionState === 'TARGET_REACHED' ||
          dto.motionState === 'IDLE'
        ) {
          setIsSimulationActive(false);
        }

        const err1 = dto.targetTheta1 - dto.theta1;
        const err2 = dto.targetTheta2 - dto.theta2;
        const posErr = Math.hypot(
          dto.targetX - dto.endEffectorX,
          dto.targetY - dto.endEffectorY
        );
        const objDist = Math.hypot(
          dto.objectX - dto.endEffectorX,
          dto.objectY - dto.endEffectorY
        );

        const sample = {
          theta1: dto.theta1,
          theta2: dto.theta2,
          targetTheta1: dto.targetTheta1,
          targetTheta2: dto.targetTheta2,
          errTheta1: err1,
          errTheta2: err2,
          vel1: dto.vel1,
          vel2: dto.vel2,
          endEffectorX: dto.endEffectorX,
          endEffectorY: dto.endEffectorY,
          targetX: dto.targetX,
          targetY: dto.targetY,
          posError: posErr,
          objectDist: objDist,
          velX: dto.velX,
          velY: dto.velY,
          endEffectorVel: dto.endEffectorVel,
        };

        // Registra durante il movimento; quando viene raggiunto l'obiettivo (TARGET_REACHED),
        // registra l'ultimo campione a target e poi ferma l'aggiornamento dei grafici
        if (dto.motionState === 'MOVING') {
          setHistory((prev) => ({
            theta1: pushSample(prev.theta1, sample.theta1),
            theta2: pushSample(prev.theta2, sample.theta2),
            targetTheta1: pushSample(prev.targetTheta1, sample.targetTheta1),
            targetTheta2: pushSample(prev.targetTheta2, sample.targetTheta2),
            errTheta1: pushSample(prev.errTheta1, sample.errTheta1),
            errTheta2: pushSample(prev.errTheta2, sample.errTheta2),
            vel1: pushSample(prev.vel1, sample.vel1),
            vel2: pushSample(prev.vel2, sample.vel2),
            endEffectorX: pushSample(prev.endEffectorX, sample.endEffectorX),
            endEffectorY: pushSample(prev.endEffectorY, sample.endEffectorY),
            targetX: pushSample(prev.targetX, sample.targetX),
            targetY: pushSample(prev.targetY, sample.targetY),
            posError: pushSample(prev.posError, sample.posError),
            objectDist: pushSample(prev.objectDist, sample.objectDist),
            velX: pushSample(prev.velX, sample.velX),
            velY: pushSample(prev.velY, sample.velY),
            endEffectorVel: pushSample(prev.endEffectorVel, sample.endEffectorVel),
          }));
        } else if (
          dto.motionState === 'TARGET_REACHED' &&
          !recordingStoppedAtTargetRef.current
        ) {
          recordingStoppedAtTargetRef.current = true;
          setHistory((prev) => ({
            theta1: pushSample(prev.theta1, sample.theta1),
            theta2: pushSample(prev.theta2, sample.theta2),
            targetTheta1: pushSample(prev.targetTheta1, sample.targetTheta1),
            targetTheta2: pushSample(prev.targetTheta2, sample.targetTheta2),
            errTheta1: pushSample(prev.errTheta1, sample.errTheta1),
            errTheta2: pushSample(prev.errTheta2, sample.errTheta2),
            vel1: pushSample(prev.vel1, sample.vel1),
            vel2: pushSample(prev.vel2, sample.vel2),
            endEffectorX: pushSample(prev.endEffectorX, sample.endEffectorX),
            endEffectorY: pushSample(prev.endEffectorY, sample.endEffectorY),
            targetX: pushSample(prev.targetX, sample.targetX),
            targetY: pushSample(prev.targetY, sample.targetY),
            posError: pushSample(prev.posError, sample.posError),
            objectDist: pushSample(prev.objectDist, sample.objectDist),
            velX: pushSample(prev.velX, sample.velX),
            velY: pushSample(prev.velY, sample.velY),
            endEffectorVel: pushSample(prev.endEffectorVel, sample.endEffectorVel),
          }));
        }
      },
      onErrorMessage: (err) => setLastError(err.message),
    });

    wsRef.current = service;
    service.connect();

    return () => {
      service.disconnect();
      wsRef.current = null;
    };
  }, []);

  const sendCommand = useCallback((cmd: CommandMessage) => {
    setLastError(null);
    if (cmd.type === 'INIT_ROBOT' || cmd.type === 'SET_LENGTHS' || cmd.type === 'RESET_SIMULATION') {
      recordingStoppedAtTargetRef.current = false;
      setHistory(EMPTY_SIMULATION_HISTORY);
    }
    return wsRef.current?.sendCommand(cmd) ?? false;
  }, []);

  const handleSimulationActiveChange = useCallback((active: boolean) => {
    setIsSimulationActive(active);
    if (active) {
      setActiveTab('simulation' as TabId);
    }
  }, []);

  const currentTab = String(activeTab);

  return (
    <div className="min-h-screen bg-[#0b0f17] font-mono text-[#f3f4f6]">
      <TopNav activeTab={activeTab} onSelectTab={setActiveTab} />

      <main className="mx-auto max-w-7xl px-4 py-6">
        {lastError && currentTab !== 'more' && (
          <div className="mb-4 rounded border border-rose-500/50 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            SERVER ERROR: {lastError}
          </div>
        )}

        {/* Quick live telemetry recap bar + single WS status indicator (hidden on MORE tab) */}
        {currentTab !== 'more' && (
          <div className="mb-6 grid grid-cols-2 gap-3 rounded-lg border border-gray-800 bg-[#111827] p-4 text-xs sm:grid-cols-5">
            <div>
              <div className="text-[10px] text-gray-500">THETA 1 / THETA 2</div>
              <div className="mt-1 font-semibold text-cyan-300">
                {state
                  ? `${((state.theta1 * 180) / Math.PI).toFixed(1)} [deg] / ${(
                      (state.theta2 * 180) /
                      Math.PI
                    ).toFixed(1)} [deg]`
                  : '0.0 [deg] / 0.0 [deg]'}
              </div>
            </div>

            <div>
              <div className="text-[10px] text-gray-500">END EFFECTOR (X, Y)</div>
              <div className="mt-1 font-semibold text-emerald-300">
                {state
                  ? `(${state.endEffectorX.toFixed(3)} [m], ${state.endEffectorY.toFixed(3)} [m])`
                  : '(0.000 [m], 0.000 [m])'}
              </div>
            </div>

            <div>
              <div className="text-[10px] text-gray-500">MODE / MOTION</div>
              <div className="mt-1 font-semibold text-indigo-300">
                {state ? `${state.mode} · ${state.motionState}` : 'IDLE'}
              </div>
            </div>

            <div>
              <div className="text-[10px] text-gray-500">GRIPPER</div>
              <div className="mt-1 font-semibold text-amber-300">
                {state?.gripper ?? 'OPEN'}
              </div>
            </div>

            <div className="col-span-2 flex flex-col justify-center sm:col-span-1 sm:items-end">
              <div className="text-[10px] text-gray-500">WS SERVER</div>
              <button
                type="button"
                onClick={() => {
                  if (!connected) {
                    wsRef.current?.connect();
                  } else {
                    sendCommand({ type: 'GET_STATE' });
                  }
                }}
                title={
                  connected
                    ? 'WebSocket connected (click to sync state)'
                    : 'WebSocket disconnected (click to reconnect)'
                }
                className={`mt-1 inline-flex items-center gap-2 rounded-md border px-3 py-1 text-[11px] font-bold tracking-wider transition cursor-pointer ${
                  connected
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    : 'border-rose-500/60 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    connected ? 'bg-emerald-400' : 'bg-rose-500'
                  }`}
                />
                {connected ? 'WS ONLINE' : 'WS OFFLINE'}
              </button>
            </div>
          </div>
        )}

        {/* Render active tab view */}
        {currentTab === 'setup' && (
          <SetupPage
            state={state}
            onSendCommand={sendCommand}
            isSimulationActive={isSimulationActive}
            onSimulationActiveChange={handleSimulationActiveChange}
          />
        )}

        {currentTab === 'simulation' && (
          <SimulationPage
            state={state}
            onSendCommand={sendCommand}
            isSimulationActive={isSimulationActive}
            onSimulationActiveChange={handleSimulationActiveChange}
          />
        )}

        {currentTab === 'data' && (
          <DataPage
            state={state}
            history={history}
            onSendCommand={sendCommand}
          />
        )}

        {currentTab === 'more' && <MorePage />}
      </main>
    </div>
  );
}