'use client';

import { useState } from 'react';
import {
  SetupModeFields,
  type SetupCommandMode,
  type SetupFieldErrorKey,
  type SetupFormValues,
} from '../components/SetupModeFields';
import type { CommandMessage, RobotStateDTO } from '../types/simulator';
import {
  parseAndValidateNumber,
  validatePlanarReach,
} from '../utils/numericValidation';

interface SetupPageProps {
  state: RobotStateDTO | null;
  onSendCommand: (cmd: CommandMessage) => boolean;
  isSimulationActive: boolean;
  onSimulationActiveChange: (active: boolean) => void;
}

type LinkErrorKey = 'l1' | 'l2';

const MODE_OPTIONS: { id: SetupCommandMode; label: string }[] = [
  { id: 'INVERSE_KINEMATICS', label: 'INVERSE KINEMATICS' },
  { id: 'DIRECT_KINEMATICS', label: 'DIRECT KINEMATICS' },
  { id: 'PLACE_OBJECT', label: 'PLACE OBJECT' },
  { id: 'SET_GRIPPER', label: 'SET GRIPPER' },
];

export function SetupPage({
  state,
  onSendCommand,
  isSimulationActive,
  onSimulationActiveChange,
}: SetupPageProps) {
  // Step 1: A-priori link lengths must be fixed before selecting/sending commands
  const [l1, setL1] = useState('0.35');
  const [l2, setL2] = useState('0.28');
  const [isGeometryFixed, setIsGeometryFixed] = useState(false);
  const [linkErrors, setLinkErrors] = useState<
    Partial<Record<LinkErrorKey, string>>
  >({});

  // Step 2 & 3: Selected mode, contextual options, and field validation errors
  const [mode, setMode] = useState<SetupCommandMode>('INVERSE_KINEMATICS');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<SetupFieldErrorKey, string>>
  >({});

  const [formValues, setFormValues] = useState<SetupFormValues>({
    x: '0.25',
    y: '0.20',
    elbow: 'UP',
    theta1Deg: '35',
    theta2Deg: '45',
    gripper: 'OPEN',
  });

  const patchForm = (patch: Partial<SetupFormValues>) => {
    setFormValues((prev) => ({ ...prev, ...patch }));
    setFieldErrors((prev) => {
      const next = { ...prev };
      (Object.keys(patch) as SetupFieldErrorKey[]).forEach((key) => {
        delete next[key];
      });
      return next;
    });
  };

  const l1Check = parseAndValidateNumber(l1, {
    label: 'L1',
    unit: 'm',
    min: 0.001,
    max: 5,
    allowZero: false,
  });
  const l2Check = parseAndValidateNumber(l2, {
    label: 'L2',
    unit: 'm',
    min: 0.001,
    max: 5,
    allowZero: false,
  });

  const parsedL1 = l1Check.valid ? l1Check.value : null;
  const parsedL2 = l2Check.valid ? l2Check.value : null;
  const validLengths = parsedL1 !== null && parsedL2 !== null;

  // Validate L1 and L2 format and physical bounds before fixing geometry
  const validateLinkLengths = (): { l1Val: number; l2Val: number } | null => {
    const nextErrors: Partial<Record<LinkErrorKey, string>> = {};

    if (!l1Check.valid || parsedL1 === null) {
      nextErrors.l1 = l1Check.error ?? 'INVALID NUMBER';
    }
    if (!l2Check.valid || parsedL2 === null) {
      nextErrors.l2 = l2Check.error ?? 'INVALID NUMBER';
    }

    setLinkErrors(nextErrors);
    if (
      Object.keys(nextErrors).length > 0 ||
      parsedL1 === null ||
      parsedL2 === null
    ) {
      return null;
    }

    return { l1Val: parsedL1, l2Val: parsedL2 };
  };

  // Fix and lock L1 & L2 a priori via INIT_ROBOT
  const handleFixGeometry = (e: React.FormEvent) => {
    e.preventDefault();

    if (isSimulationActive) {
      setFeedback(
        'SIMULATION RUNNING: L1 AND L2 ARE LOCKED UNTIL TERMINATION.'
      );
      return;
    }

    const validated = validateLinkLengths();
    if (!validated) {
      setFeedback('CHECK L1 AND L2 VALUES: INVALID FORMAT OR OUT OF BOUNDS.');
      return;
    }

    const sent = onSendCommand({
      type: 'INIT_ROBOT',
      l1: validated.l1Val,
      l2: validated.l2Val,
    });

    setIsGeometryFixed(true);
    setFeedback(
      sent
        ? `GEOMETRY FIXED (L1=${validated.l1Val} m, L2=${validated.l2Val} m). SELECT A MODE BELOW.`
        : 'GEOMETRY FIXED LOCALLY (WEBSOCKET OFFLINE). SELECT A MODE BELOW.'
    );
  };

  // Unlock L1 & L2 only when no simulation is running
  const handleUnlockGeometry = () => {
    if (isSimulationActive) {
      setFeedback('CANNOT UNLOCK L1/L2 WHILE SIMULATION IS ACTIVE.');
      return;
    }
    setIsGeometryFixed(false);
    setFeedback('GEOMETRY UNLOCKED. UPDATE L1/L2 AND FIX BEFORE SENDING.');
  };

  // Validate format and physical plausibility for the active command mode
  const buildValidatedCommand = (): CommandMessage | null => {
    const nextErrors: Partial<Record<SetupFieldErrorKey, string>> = {};

    if (mode === 'INVERSE_KINEMATICS') {
      const xCheck = parseAndValidateNumber(formValues.x, {
        label: 'X',
        unit: 'm',
      });
      const yCheck = parseAndValidateNumber(formValues.y, {
        label: 'Y',
        unit: 'm',
      });

      const xVal = xCheck.valid ? xCheck.value : null;
      const yVal = yCheck.valid ? yCheck.value : null;

      if (xVal === null) nextErrors.x = 'INVALID NUMBER';
      if (yVal === null) nextErrors.y = 'INVALID NUMBER';

      if (
        xVal !== null &&
        yVal !== null &&
        validLengths &&
        parsedL1 !== null &&
        parsedL2 !== null
      ) {
        const reachErr = validatePlanarReach(xVal, yVal, parsedL1, parsedL2);
        if (reachErr) {
          nextErrors.x = 'OUT OF REACH';
          nextErrors.y = reachErr;
        }
      }

      setFieldErrors(nextErrors);
      if (Object.keys(nextErrors).length > 0 || xVal === null || yVal === null) {
        return null;
      }

      return {
        type: 'INVERSE_KINEMATICS',
        x: xVal,
        y: yVal,
        elbow: formValues.elbow,
      };
    }

    if (mode === 'DIRECT_KINEMATICS') {
      const t1Check = parseAndValidateNumber(formValues.theta1Deg, {
        label: 'THETA 1',
        unit: 'deg',
        min: -360,
        max: 360,
      });
      const t2Check = parseAndValidateNumber(formValues.theta2Deg, {
        label: 'THETA 2',
        unit: 'deg',
        min: -360,
        max: 360,
      });

      const t1Deg = t1Check.valid ? t1Check.value : null;
      const t2Deg = t2Check.valid ? t2Check.value : null;

      if (t1Deg === null) {
        nextErrors.theta1Deg =
          t1Check.error === 'INVALID NUMBER' ? 'INVALID deg' : '-360..360 deg';
      }

      if (t2Deg === null) {
        nextErrors.theta2Deg =
          t2Check.error === 'INVALID NUMBER' ? 'INVALID deg' : '-360..360 deg';
      }

      setFieldErrors(nextErrors);
      if (Object.keys(nextErrors).length > 0 || t1Deg === null || t2Deg === null) {
        return null;
      }

      return {
        type: 'DIRECT_KINEMATICS',
        theta1: (t1Deg * Math.PI) / 180,
        theta2: (t2Deg * Math.PI) / 180,
      };
    }

    if (mode === 'PLACE_OBJECT') {
      const xCheck = parseAndValidateNumber(formValues.x, {
        label: 'X',
        unit: 'm',
      });
      const yCheck = parseAndValidateNumber(formValues.y, {
        label: 'Y',
        unit: 'm',
      });

      const xVal = xCheck.valid ? xCheck.value : null;
      const yVal = yCheck.valid ? yCheck.value : null;

      if (xVal === null) nextErrors.x = 'INVALID NUMBER';
      if (yVal === null) nextErrors.y = 'INVALID NUMBER';

      if (
        xVal !== null &&
        yVal !== null &&
        validLengths &&
        parsedL1 !== null &&
        parsedL2 !== null
      ) {
        const reachErr = validatePlanarReach(xVal, yVal, parsedL1, parsedL2);
        if (reachErr) {
          nextErrors.x = 'OUT OF REACH';
          nextErrors.y = reachErr;
        }
      }

      setFieldErrors(nextErrors);
      if (Object.keys(nextErrors).length > 0 || xVal === null || yVal === null) {
        return null;
      }

      return {
        type: 'PLACE_OBJECT',
        x: xVal,
        y: yVal,
      };
    }

    setFieldErrors({});
    return {
      type: 'SET_GRIPPER',
      gripper: formValues.gripper === 'CLOSED' ? 'CLOSED' : 'OPEN',
    };
  };

  // Start/send validated command and lock L1/L2 for the duration of the simulation run
  const handleSendCommand = (e: React.FormEvent) => {
    e.preventDefault();

    if (!isGeometryFixed) {
      setFeedback('FIX L1 AND L2 FIRST BEFORE STARTING COMMANDS.');
      return;
    }

    const payload = buildValidatedCommand();
    if (!payload) {
      setFeedback('INVALID OR OUT-OF-RANGE INPUTS: FIX HIGHLIGHTED FIELDS.');
      return;
    }

    const sent = onSendCommand(payload);
    onSimulationActiveChange(true);
    setFeedback(
      sent
        ? `STARTED ${payload.type}. SIMULATION ACTIVE — L1 AND L2 LOCKED.`
        : `QUEUED ${payload.type} (WEBSOCKET OFFLINE). SIMULATION ACTIVE — L1 AND L2 LOCKED.`
    );
  };

  // End active simulation run so a new session or new L1/L2 geometry can be started
  const handleTerminateSimulation = () => {
    onSendCommand({ type: 'GET_STATE' });
    onSimulationActiveChange(false);
    setFeedback('SIMULATION TERMINATED. START A NEW RUN OR UNLOCK L1/L2.');
  };

  const linkInputsDisabled = isGeometryFixed || isSimulationActive;
  const modeBarDisabled = !isGeometryFixed;

  const getLinkInputClass = (key: LinkErrorKey) => {
    const hasError = Boolean(linkErrors[key]);
    return `w-24 sm:w-28 rounded-md border bg-[#0b0f17] px-2.5 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none ${
      hasError
        ? 'border-rose-500 focus:border-rose-400'
        : 'border-gray-700 focus:border-cyan-400'
    }`;
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-semibold tracking-wider text-cyan-200">
          {feedback}
        </div>
      )}

      {/* BAR 1: Single horizontal bar for L1 & L2 a-priori setup */}
      <form
        onSubmit={handleFixGeometry}
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-800 bg-[#111827] px-5 py-4"
      >
        <div className="flex flex-wrap items-start gap-4">
          <span className="py-1.5 text-xs font-black tracking-wider text-cyan-400">
            LINK LENGTHS
          </span>

          <div className="flex flex-col gap-1">
            <label className="flex items-center gap-2">
              <span className="text-[11px] font-bold tracking-wider text-gray-400">
                L1[m]
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={l1}
                disabled={linkInputsDisabled}
                onChange={(e) => {
                  setL1(e.target.value);
                  setLinkErrors((prev) => ({ ...prev, l1: undefined }));
                }}
                className={getLinkInputClass('l1')}
              />
            </label>
            {linkErrors.l1 && (
              <span className="text-[10px] font-semibold text-rose-400">
                {linkErrors.l1}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label className="flex items-center gap-2">
              <span className="text-[11px] font-bold tracking-wider text-gray-400">
                L2[m]
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={l2}
                disabled={linkInputsDisabled}
                onChange={(e) => {
                  setL2(e.target.value);
                  setLinkErrors((prev) => ({ ...prev, l2: undefined }));
                }}
                className={getLinkInputClass('l2')}
              />
            </label>
            {linkErrors.l2 && (
              <span className="text-[10px] font-semibold text-rose-400">
                {linkErrors.l2}
              </span>
            )}
          </div>

          {validLengths && parsedL1 !== null && parsedL2 !== null && (
            <span className="hidden py-1.5 text-xs text-gray-400 xl:inline">
              REACH:{' '}
              <strong className="text-cyan-300">
                {Math.abs(parsedL1 - parsedL2).toFixed(2)}m - {(parsedL1 + parsedL2).toFixed(2)}m
              </strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {isSimulationActive ? (
            <button
              type="button"
              onClick={handleTerminateSimulation}
              className="rounded-lg border border-rose-500/60 bg-rose-500/15 px-4 py-2 text-xs font-bold tracking-wider text-rose-200 transition hover:bg-rose-500/25 cursor-pointer"
            >
              TERMINATE SIMULATION
            </button>
          ) : isGeometryFixed ? (
            <button
              type="button"
              onClick={handleUnlockGeometry}
              className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-4 py-2 text-xs font-bold tracking-wider text-amber-200 transition hover:bg-amber-500/20 cursor-pointer"
            >
              CHANGE L1 / L2
            </button>
          ) : (
            <button
              type="submit"
              className="rounded-lg bg-cyan-400 px-4 py-2 text-xs font-black tracking-wider text-[#0b0f17] transition hover:bg-cyan-300 cursor-pointer"
            >
              FIX L1 & L2
            </button>
          )}
        </div>
      </form>

      {/* BAR 2: Horizontal bar with the 4 mode selections */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-800 bg-[#111827] px-5 py-3.5 transition ${
          modeBarDisabled ? 'opacity-60' : 'opacity-100'
        }`}
      >
        <span className="text-xs font-black tracking-wider text-cyan-400">
          OPERATION MODE
        </span>

        <div className="flex flex-wrap items-center gap-2">
          {MODE_OPTIONS.map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={modeBarDisabled}
                onClick={() => {
                  setMode(item.id);
                  setFieldErrors({});
                }}
                className={`rounded-lg border px-3.5 py-2 text-xs font-bold tracking-wider transition disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
                  active
                    ? 'border-cyan-400 bg-cyan-400/15 text-cyan-300'
                    : 'border-gray-800 bg-[#0b0f17] text-gray-400 hover:border-gray-700 hover:text-gray-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* BAR 3: Horizontal options bar based on selected mode + start action */}
      <form
        onSubmit={handleSendCommand}
        className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-800 bg-[#111827] px-5 py-4 transition ${
          modeBarDisabled ? 'opacity-60' : 'opacity-100'
        }`}
      >
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-xs font-black tracking-wider text-cyan-400">
            OPTIONS
          </span>

          <SetupModeFields
            mode={mode}
            values={formValues}
            errors={fieldErrors}
            disabled={modeBarDisabled}
            onChange={patchForm}
          />
        </div>

        <button
          type="submit"
          disabled={modeBarDisabled}
          className="rounded-lg bg-cyan-400 px-4 py-2 text-xs font-black tracking-wider text-[#0b0f17] transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          {`START ${mode}`}
        </button>
      </form>

      {/* Compact bottom strip for live status & quick commands */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-800/80 bg-[#111827]/70 px-5 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-gray-400">
          <span>
            DTO L1/L2:{' '}
            <strong className="text-gray-200">
              {state
                ? `${state.l1.toFixed(2)} m / ${state.l2.toFixed(2)} m`
                : '— / —'}
            </strong>
          </span>
          <span>
            TARGET:{' '}
            <strong className="text-cyan-300">
              {state
                ? `(${state.targetX.toFixed(2)}, ${state.targetY.toFixed(2)})`
                : '—'}
            </strong>
          </span>
          <span>
            OBJECT:{' '}
            <strong className="text-emerald-300">
              {state
                ? `(${state.objectX.toFixed(2)}, ${state.objectY.toFixed(2)}) · ${
                    state.objectAttached ? 'ATTACHED' : 'FREE'
                  }`
                : '—'}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const ok = onSendCommand({ type: 'GET_STATE' });
              setFeedback(ok ? 'SENT GET_STATE.' : 'WEBSOCKET OFFLINE.');
            }}
            className="rounded-lg border border-gray-700 bg-[#0b0f17] px-3 py-1.5 text-[11px] font-bold tracking-wider text-gray-200 hover:border-cyan-400/50 hover:text-cyan-200 cursor-pointer"
          >
            SYNC STATE
          </button>
          <button
            type="button"
            onClick={() => {
              const ok = onSendCommand({ type: 'RELEASE_OBJECT' });
              setFeedback(
                ok ? 'SENT RELEASE_OBJECT.' : 'WEBSOCKET OFFLINE.'
              );
            }}
            className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] font-bold tracking-wider text-amber-200 hover:bg-amber-500/20 cursor-pointer"
          >
            RELEASE OBJECT
          </button>
        </div>
      </div>
    </div>
  );
}