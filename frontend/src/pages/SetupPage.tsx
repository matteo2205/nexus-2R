'use client';

import { useEffect, useRef, useState } from 'react';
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
type KinematicsMode = Extract<
  SetupCommandMode,
  'DIRECT_KINEMATICS' | 'INVERSE_KINEMATICS'
>;
type PreliminaryMode = Extract<
  SetupCommandMode,
  'SET_GRIPPER' | 'PLACE_OBJECT'
>;

const PRELIMINARY_OPTIONS: { id: PreliminaryMode; label: string }[] = [
  { id: 'SET_GRIPPER', label: 'SET GRIPPER' },
  { id: 'PLACE_OBJECT', label: 'PLACE OBJECT' },
];

const KINEMATICS_OPTIONS: { id: KinematicsMode; label: string }[] = [
  { id: 'DIRECT_KINEMATICS', label: 'DIRECT KINEMATICS' },
  { id: 'INVERSE_KINEMATICS', label: 'INVERSE KINEMATICS' },
];

const formatReadableMode = (mode: SetupCommandMode) => mode.replace(/_/g, ' ');

export function SetupPage({
  state,
  onSendCommand,
  isSimulationActive,
  onSimulationActiveChange,
}: SetupPageProps) {
  const [l1, setL1] = useState('0.35');
  const [l2, setL2] = useState('0.28');
  const [isGeometryFixed, setIsGeometryFixed] = useState(false);
  const [linkErrors, setLinkErrors] = useState<
    Partial<Record<LinkErrorKey, string>>
  >({});

  const [kinematicsMode, setKinematicsMode] =
    useState<KinematicsMode>('DIRECT_KINEMATICS');
  const [preliminaryMode, setPreliminaryMode] =
    useState<PreliminaryMode | null>(null);
  const mode: SetupCommandMode = preliminaryMode ?? kinematicsMode;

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

  const isRobotMoving = state?.motionState === 'MOVING' || isSimulationActive;
  const wasMovingRef = useRef(false);

  useEffect(() => {
    const currentlyMoving =
      state?.motionState === 'MOVING' || isSimulationActive;

    if (currentlyMoving) {
      wasMovingRef.current = true;
    } else if (wasMovingRef.current) {
      // La simulazione in corso è terminata o è stata fermata: sblocca la possibilità di modificare L1 e L2
      wasMovingRef.current = false;
      setIsGeometryFixed(false);
      if (isSimulationActive) {
        onSimulationActiveChange(false);
      }
    }
  }, [state?.motionState, isSimulationActive, onSimulationActiveChange]);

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
    unit: '[m]',
    min: 0.001,
    max: 5,
    allowZero: false,
  });
  const l2Check = parseAndValidateNumber(l2, {
    label: 'L2',
    unit: '[m]',
    min: 0.001,
    max: 5,
    allowZero: false,
  });

  const parsedL1 = l1Check.valid ? l1Check.value : null;
  const parsedL2 = l2Check.valid ? l2Check.value : null;
  const validLengths = parsedL1 !== null && parsedL2 !== null;

  const validateLinkLengths = (): { l1Val: number; l2Val: number } | null => {
    const nextErrors: Partial<Record<LinkErrorKey, string>> = {};

    if (!l1Check.valid || parsedL1 === null) {
      nextErrors.l1 = (l1Check.error ?? 'INVALID NUMBER').replace(/_/g, ' ');
    }
    if (!l2Check.valid || parsedL2 === null) {
      nextErrors.l2 = (l2Check.error ?? 'INVALID NUMBER').replace(/_/g, ' ');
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

  const handleFixGeometry = (e: React.FormEvent) => {
    e.preventDefault();

    if (isRobotMoving) {
      setFeedback(
        'SIMULATION RUNNING: STOP THE SIMULATION BEFORE CHANGING L1 [m] AND L2 [m].'
      );
      return;
    }

    const validated = validateLinkLengths();
    if (!validated) {
      setFeedback(
        'CHECK L1 [m] AND L2 [m] VALUES: INVALID FORMAT OR OUT OF BOUNDS.'
      );
      return;
    }

    const sent = onSendCommand({
      type: 'INIT_ROBOT',
      l1: validated.l1Val,
      l2: validated.l2Val,
    });

    onSimulationActiveChange(false);
    setLinkErrors({});
    setIsGeometryFixed(true);
    setFeedback(
      sent
        ? `GEOMETRY FIXED (L1=${validated.l1Val} [m], L2=${validated.l2Val} [m]). SELECT A MODE BELOW.`
        : 'GEOMETRY FIXED LOCALLY (WEBSOCKET OFFLINE). SELECT A MODE BELOW.'
    );
  };

  const handleTerminateSimulation = () => {
    wasMovingRef.current = false;
    onSimulationActiveChange(false);
    onSendCommand({ type: 'STOP_SIMULATION' });
    setIsGeometryFixed(false);
    setFeedback('SIMULATION TERMINATED.');
  };

  const buildValidatedCommand = (): CommandMessage | null => {
    const nextErrors: Partial<Record<SetupFieldErrorKey, string>> = {};

    if (mode === 'DIRECT_KINEMATICS') {
      const t1Check = parseAndValidateNumber(formValues.theta1Deg, {
        label: 'THETA 1',
        unit: '[deg]',
        min: -360,
        max: 360,
      });
      const t2Check = parseAndValidateNumber(formValues.theta2Deg, {
        label: 'THETA 2',
        unit: '[deg]',
        min: -360,
        max: 360,
      });

      const t1Deg = t1Check.valid ? t1Check.value : null;
      const t2Deg = t2Check.valid ? t2Check.value : null;

      if (t1Deg === null) {
        nextErrors.theta1Deg =
          t1Check.error === 'INVALID NUMBER'
            ? 'INVALID [deg]'
            : '-360..360 [deg]';
      }

      if (t2Deg === null) {
        nextErrors.theta2Deg =
          t2Check.error === 'INVALID NUMBER'
            ? 'INVALID [deg]'
            : '-360..360 [deg]';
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

    if (mode === 'INVERSE_KINEMATICS') {
      const xCheck = parseAndValidateNumber(formValues.x, {
        label: 'X',
        unit: '[m]',
      });
      const yCheck = parseAndValidateNumber(formValues.y, {
        label: 'Y',
        unit: '[m]',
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
          nextErrors.y = reachErr.replace(/_/g, ' ');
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

    if (mode === 'PLACE_OBJECT') {
      const xCheck = parseAndValidateNumber(formValues.x, {
        label: 'X',
        unit: '[m]',
      });
      const yCheck = parseAndValidateNumber(formValues.y, {
        label: 'Y',
        unit: '[m]',
      });

      const xVal = xCheck.valid ? xCheck.value : null;
      const yVal = yCheck.valid ? yCheck.value : null;

      if (xVal === null) nextErrors.x = 'INVALID NUMBER';
      if (yVal === null) nextErrors.y = 'INVALID NUMBER';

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

  const handleSendCommand = (e: React.FormEvent) => {
    e.preventDefault();

    if (!isGeometryFixed) {
      setFeedback('FIX L1 [m] AND L2 [m] FIRST BEFORE STARTING COMMANDS.');
      return;
    }

    const payload = buildValidatedCommand();
    if (!payload) {
      setFeedback('INVALID OR OUT-OF-RANGE INPUTS: FIX HIGHLIGHTED FIELDS.');
      return;
    }

    const sent = onSendCommand(payload);
    const locksMotion =
      payload.type === 'INVERSE_KINEMATICS' ||
      payload.type === 'DIRECT_KINEMATICS';
    if (locksMotion) {
      wasMovingRef.current = true;
    }
    onSimulationActiveChange(locksMotion);

    const readableType = formatReadableMode(mode);
    const isPlaceOutOfReach =
      payload.type === 'PLACE_OBJECT' &&
      payload.x !== undefined &&
      payload.y !== undefined &&
      validLengths &&
      parsedL1 !== null &&
      parsedL2 !== null &&
      Boolean(validatePlanarReach(payload.x, payload.y, parsedL1, parsedL2));

    setFeedback(
      sent
        ? locksMotion
          ? `STARTED ${readableType}. SIMULATION ACTIVE UNTIL COMPLETION OR TERMINATE.`
          : isPlaceOutOfReach
          ? `PLACED OBJECT OUTSIDE CURRENT ARM REACH (${payload.x} [m], ${payload.y} [m]).`
          : `SENT ${readableType}. YOU CAN STILL UPDATE L1 [m] AND L2 [m].`
        : `QUEUED ${readableType} (WEBSOCKET OFFLINE).`
    );
  };

  const linkInputsDisabled = isGeometryFixed || isRobotMoving;
  const modeBarDisabled = !isGeometryFixed;

  const getLinkInputClass = (key: LinkErrorKey) => {
    const hasError = Boolean(linkErrors[key]);
    return `w-24 sm:w-28 rounded-md border bg-[#0b0f17] px-2.5 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none ${
      hasError
        ? 'border-rose-500 focus:border-rose-400'
        : 'border-gray-700 focus:border-cyan-400'
    }`;
  };

  const renderOptionsForm = () => (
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
          link1={parsedL1}
          link2={parsedL2}
          onChange={patchForm}
        />
      </div>

      <button
        type="submit"
        disabled={modeBarDisabled}
        className="rounded-lg bg-cyan-400 px-4 py-2 text-xs font-black tracking-wider text-[#0b0f17] transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
      >
        {`START ${formatReadableMode(mode)}`}
      </button>
    </form>
  );

  return (
    <div className="space-y-4">
      {feedback && (
        <div className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-semibold tracking-wider text-cyan-200">
          {feedback}
        </div>
      )}

      {/* BAR 1: L1 [m] & L2 [m] */}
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
                L1 [m]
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
                L2 [m]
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
                {Math.abs(parsedL1 - parsedL2).toFixed(2)} [m] -{' '}
                {(parsedL1 + parsedL2).toFixed(2)} [m]
              </strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {isRobotMoving ? (
            <button
              type="button"
              onClick={handleTerminateSimulation}
              className="rounded-lg border border-rose-500/60 bg-rose-500/15 px-4 py-2 text-xs font-bold tracking-wider text-rose-200 transition hover:bg-rose-500/25 cursor-pointer"
            >
              TERMINATE
            </button>
          ) : (
            !isGeometryFixed && (
              <button
                type="submit"
                className="rounded-lg bg-cyan-400 px-4 py-2 text-xs font-black tracking-wider text-[#0b0f17] transition hover:bg-cyan-300 cursor-pointer"
              >
                FIX L1 & L2
              </button>
            )
          )}
        </div>
      </form>

      {/* BAR 1B: PRELIMINARY OPERATIONS (OPTIONAL) */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-800 bg-[#111827] px-5 py-3.5 transition ${
          modeBarDisabled ? 'opacity-60' : 'opacity-100'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-black tracking-wider text-cyan-400">
            PRELIMINARY OPERATIONS
          </span>
          <span className="rounded border border-gray-700 bg-[#0b0f17] px-2 py-0.5 text-[10px] font-bold tracking-wider text-gray-400">
            OPTIONAL
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PRELIMINARY_OPTIONS.map((item) => {
            const active = preliminaryMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={modeBarDisabled}
                onClick={() => {
                  setPreliminaryMode((prev) =>
                    prev === item.id ? null : item.id
                  );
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

      {/* Opzioni subito sotto PRELIMINARY OPERATIONS quando è attivo SET GRIPPER o PLACE OBJECT */}
      {preliminaryMode !== null && renderOptionsForm()}

      {/* BAR 2: Modalità */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-800 bg-[#111827] px-5 py-3.5 transition ${
          modeBarDisabled ? 'opacity-60' : 'opacity-100'
        }`}
      >
        <span className="text-xs font-black tracking-wider text-cyan-400">
          OPERATION MODE
        </span>

        <div className="flex flex-wrap items-center gap-2">
          {KINEMATICS_OPTIONS.map((item) => {
            const active = preliminaryMode === null && kinematicsMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={modeBarDisabled}
                onClick={() => {
                  setPreliminaryMode(null);
                  setKinematicsMode(item.id);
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

      {/* Opzioni sotto OPERATION MODE quando è selezionata la cinematica diretta o inversa */}
      {preliminaryMode === null && renderOptionsForm()}

      {/* Barra stato rapida in basso */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-800/80 bg-[#111827]/70 px-5 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-gray-400">
          <span>
            DTO L1/L2:{' '}
            <strong className="text-gray-200">
              {state
                ? `${state.l1.toFixed(2)} [m] / ${state.l2.toFixed(2)} [m]`
                : '— / —'}
            </strong>
          </span>
          <span>
            TARGET:{' '}
            <strong className="text-cyan-300">
              {state
                ? `(${state.targetX.toFixed(2)} [m], ${state.targetY.toFixed(2)} [m])`
                : '—'}
            </strong>
          </span>
          <span>
            OBJECT:{' '}
            <strong className="text-emerald-300">
              {state
                ? `(${state.objectX.toFixed(2)} [m], ${state.objectY.toFixed(2)} [m]) · ${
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
              setFeedback(ok ? 'SENT GET STATE.' : 'WEBSOCKET OFFLINE.');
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
                ok ? 'SENT RELEASE OBJECT.' : 'WEBSOCKET OFFLINE.'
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