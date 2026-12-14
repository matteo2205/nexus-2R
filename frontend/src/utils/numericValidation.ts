export interface NumericValidationResult {
  valid: boolean;
  value: number | null;
  error: string | null;
}

export interface NumericBoundsOptions {
  label: string;
  unit: string;
  min?: number;
  max?: number;
  minInclusive?: boolean;
  maxInclusive?: boolean;
  allowZero?: boolean;
}

export function parseAndValidateNumber(
  raw: string | number,
  options: NumericBoundsOptions
): NumericValidationResult {
  const {
    label,
    unit,
    min,
    max,
    minInclusive = true,
    maxInclusive = true,
    allowZero = true,
  } = options;

  const trimmed = typeof raw === 'number' ? String(raw) : raw.trim();
  if (trimmed === '' || trimmed === '-' || trimmed === '+' || trimmed === '.') {
    return {
      valid: false,
      value: null,
      error: `${label} REQUIRED (${unit})`,
    };
  }

  const normalized = trimmed.replace(',', '.');
  const parsed = Number(normalized);

  if (!Number.isFinite(parsed)) {
    return {
      valid: false,
      value: null,
      error: 'INVALID NUMBER',
    };
  }

  if (!allowZero && parsed === 0) {
    return {
      valid: false,
      value: parsed,
      error: 'MUST BE > 0',
    };
  }

  if (min !== undefined) {
    const passesMin = minInclusive ? parsed >= min : parsed > min;
    if (!passesMin) {
      const op = minInclusive ? '>=' : '>';
      return {
        valid: false,
        value: parsed,
        error: `MUST BE ${op} ${min} ${unit}`,
      };
    }
  }

  if (max !== undefined) {
    const passesMax = maxInclusive ? parsed <= max : parsed < max;
    if (!passesMax) {
      const op = maxInclusive ? '<=' : '<';
      return {
        valid: false,
        value: parsed,
        error: `MAX ${max} ${unit}`,
      };
    }
  }

  return {
    valid: true,
    value: parsed,
    error: null,
  };
}

export function validatePlanarReach(
  x: number,
  y: number,
  l1: number,
  l2: number,
  minReach = 0
): string | null {
  if (![x, y, l1, l2, minReach].every(Number.isFinite)) {
    return 'INVALID KINEMATICS';
  }

  const dist = Math.hypot(x, y);
  const rMax = l1 + l2;
  const rMin = Math.max(0, minReach, Math.abs(l1 - l2));

  if (dist > rMax + 1e-6 || dist < rMin - 1e-6) {
    return `${rMin.toFixed(2)}..${rMax.toFixed(2)} m`;
  }

  return null;
}