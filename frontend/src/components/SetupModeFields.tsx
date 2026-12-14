'use client';

import type { ElbowConfig } from '../types/simulator';

// Four supported command modes selectable on the second horizontal bar
export type SetupCommandMode =
  | 'INVERSE_KINEMATICS'
  | 'DIRECT_KINEMATICS'
  | 'PLACE_OBJECT'
  | 'SET_GRIPPER';

export interface SetupFormValues {
  x: string;
  y: string;
  elbow: ElbowConfig;
  theta1Deg: string;
  theta2Deg: string;
  gripper: 'OPEN' | 'CLOSED';
}

export type SetupFieldErrorKey = 'x' | 'y' | 'theta1Deg' | 'theta2Deg';

interface SetupModeFieldsProps {
  mode: SetupCommandMode;
  values: SetupFormValues;
  errors?: Partial<Record<SetupFieldErrorKey, string>>;
  disabled?: boolean;
  onChange: (patch: Partial<SetupFormValues>) => void;
}

export function SetupModeFields({
  mode,
  values,
  errors = {},
  disabled = false,
  onChange,
}: SetupModeFieldsProps) {
  // Use text + decimal inputMode to avoid browser up/down number spinners
  const getInputClass = (fieldKey: SetupFieldErrorKey) => {
    const hasError = Boolean(errors[fieldKey]);
    return `w-28 sm:w-32 rounded-md border bg-[#0b0f17] px-2.5 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none ${
      hasError
        ? 'border-rose-500 focus:border-rose-400'
        : 'border-gray-700 focus:border-cyan-400'
    }`;
  };

  const labelClass =
    'text-[11px] font-bold tracking-wider text-gray-400 whitespace-nowrap';

  // Bar 3 options for INVERSE_KINEMATICS
  if (mode === 'INVERSE_KINEMATICS') {
    return (
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex flex-col gap-1">
          <label className="flex items-center gap-2">
            <span className={labelClass}>TARGET X (m)</span>
            <input
              type="text"
              inputMode="decimal"
              disabled={disabled}
              value={values.x}
              onChange={(e) => onChange({ x: e.target.value })}
              className={getInputClass('x')}
            />
          </label>
          {errors.x && (
            <span className="text-[10px] font-semibold text-rose-400">
              {errors.x}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <label className="flex items-center gap-2">
            <span className={labelClass}>TARGET Y (m)</span>
            <input
              type="text"
              inputMode="decimal"
              disabled={disabled}
              value={values.y}
              onChange={(e) => onChange({ y: e.target.value })}
              className={getInputClass('y')}
            />
          </label>
          {errors.y && (
            <span className="text-[10px] font-semibold text-rose-400">
              {errors.y}
            </span>
          )}
        </div>

        <label className="flex items-center gap-2 py-0.5">
          <span className={labelClass}>ELBOW</span>
          <select
            disabled={disabled}
            value={values.elbow}
            onChange={(e) =>
              onChange({ elbow: e.target.value as ElbowConfig })
            }
            className="w-24 rounded-md border border-gray-700 bg-[#0b0f17] px-2.5 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 focus:border-cyan-400 focus:outline-none"
          >
            <option value="UP">UP</option>
            <option value="DOWN">DOWN</option>
          </select>
        </label>
      </div>
    );
  }

  // Bar 3 options for DIRECT_KINEMATICS
  if (mode === 'DIRECT_KINEMATICS') {
    return (
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex flex-col gap-1">
          <label className="flex items-center gap-2">
            <span className={labelClass}>THETA 1 (deg)</span>
            <input
              type="text"
              inputMode="decimal"
              disabled={disabled}
              value={values.theta1Deg}
              onChange={(e) => onChange({ theta1Deg: e.target.value })}
              className={getInputClass('theta1Deg')}
            />
          </label>
          {errors.theta1Deg && (
            <span className="text-[10px] font-semibold text-rose-400">
              {errors.theta1Deg}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <label className="flex items-center gap-2">
            <span className={labelClass}>THETA 2 (deg)</span>
            <input
              type="text"
              inputMode="decimal"
              disabled={disabled}
              value={values.theta2Deg}
              onChange={(e) => onChange({ theta2Deg: e.target.value })}
              className={getInputClass('theta2Deg')}
            />
          </label>
          {errors.theta2Deg && (
            <span className="text-[10px] font-semibold text-rose-400">
              {errors.theta2Deg}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Bar 3 options for PLACE_OBJECT
  if (mode === 'PLACE_OBJECT') {
    return (
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex flex-col gap-1">
          <label className="flex items-center gap-2">
            <span className={labelClass}>OBJECT X (m)</span>
            <input
              type="text"
              inputMode="decimal"
              disabled={disabled}
              value={values.x}
              onChange={(e) => onChange({ x: e.target.value })}
              className={getInputClass('x')}
            />
          </label>
          {errors.x && (
            <span className="text-[10px] font-semibold text-rose-400">
              {errors.x}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <label className="flex items-center gap-2">
            <span className={labelClass}>OBJECT Y (m)</span>
            <input
              type="text"
              inputMode="decimal"
              disabled={disabled}
              value={values.y}
              onChange={(e) => onChange({ y: e.target.value })}
              className={getInputClass('y')}
            />
          </label>
          {errors.y && (
            <span className="text-[10px] font-semibold text-rose-400">
              {errors.y}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Bar 3 options for SET_GRIPPER
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <span className={labelClass}>GRIPPER</span>
      {(['OPEN', 'CLOSED'] as const).map((option) => {
        const active = values.gripper === option;
        return (
          <button
            key={option}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ gripper: option })}
            className={`rounded-md border px-4 py-1.5 text-xs font-bold tracking-wider transition disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
              active
                ? 'border-cyan-400 bg-cyan-400/15 text-cyan-300'
                : 'border-gray-800 bg-[#0b0f17] text-gray-400 hover:border-gray-700 hover:text-gray-200'
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}