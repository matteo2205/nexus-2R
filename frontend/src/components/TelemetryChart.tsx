'use client';

import { useEffect, useRef, useState } from 'react';

export interface ChartSeries {
  label: string;
  color: string;
  values: number[];
  unit: string;
}

interface TelemetryChartProps {
  title: string;
  unit: string;
  series: ChartSeries[];
  fixedMin?: number;
  fixedMax?: number;
}

const formatBracketUnit = (rawUnit: string) => {
  const trimmed = rawUnit.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) return trimmed;
  return `[${trimmed}]`;
};

export function TelemetryChart({
  title,
  unit,
  series,
  fixedMin,
  fixedMax,
}: TelemetryChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sizeTick, setSizeTick] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      setSizeTick((prev) => prev + 1);
    });
    observer.observe(canvas);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, Math.round(rect.width));
    const height = Math.max(190, Math.round(rect.height));

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#0b0f17';
    ctx.fillRect(0, 0, width, height);

    const allVals = series.flatMap((s) => s.values).filter(Number.isFinite);

    let minVal = fixedMin ?? (allVals.length > 0 ? Math.min(...allVals) : -1);
    let maxVal = fixedMax ?? (allVals.length > 0 ? Math.max(...allVals) : 1);

    if (fixedMin === undefined && fixedMax === undefined) {
      if (minVal === maxVal) {
        minVal -= 0.5;
        maxVal += 0.5;
      } else {
        const pad = (maxVal - minVal) * 0.12;
        minVal -= pad;
        maxVal += pad;
      }
    } else if (fixedMin !== undefined && fixedMax === undefined) {
      const topCandidate =
        allVals.length > 0 ? Math.max(fixedMin + 0.1, ...allVals) : fixedMin + 1;
      maxVal = topCandidate + (topCandidate - fixedMin) * 0.12;
    }

    const padLeft = 56;
    const padRight = 16;
    const padTop = 16;
    const padBottom = 24;
    const plotW = Math.max(40, width - padLeft - padRight);
    const plotH = Math.max(40, height - padTop - padBottom);

    // Horizontal grid lines & Y axis labels
    const rows = 4;
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= rows; i++) {
      const ratio = i / rows;
      const y = padTop + ratio * plotH;
      const val = maxVal - ratio * (maxVal - minVal);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.fillText(val.toFixed(3), padLeft - 7, y);
    }

    // Zero reference line if inside range
    if (minVal < 0 && maxVal > 0) {
      const zeroY = padTop + ((maxVal - 0) / (maxVal - minVal)) * plotH;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padLeft, zeroY);
      ctx.lineTo(width - padRight, zeroY);
      ctx.stroke();
    }

    // Plot each series
    for (const s of series) {
      if (s.values.length === 0) continue;

      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.beginPath();

      s.values.forEach((v, idx) => {
        const safeV = Number.isFinite(v) ? v : 0;
        const denom = Math.max(1, s.values.length - 1);
        const x =
          s.values.length === 1
            ? padLeft + plotW
            : padLeft + (idx / denom) * plotW;
        const clamped = Math.max(minVal, Math.min(maxVal, safeV));
        const y = padTop + ((maxVal - clamped) / (maxVal - minVal)) * plotH;

        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });

      ctx.stroke();
    }

    const sampleCount = series[0]?.values.length ?? 0;
    const approxSeconds = (sampleCount * 0.04).toFixed(1);
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      `SAMPLES: ${sampleCount} (~${approxSeconds} [s] @ 25 [Hz])`,
      padLeft,
      height - 4
    );
  }, [series, fixedMin, fixedMax, sizeTick]);

  return (
    <div className="w-full rounded-xl border border-gray-800 bg-[#111827] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-black tracking-wider text-cyan-400">
            {title}
          </span>
          <span className="rounded border border-gray-700 bg-[#0b0f17] px-1.5 py-0.5 text-[10px] font-bold text-gray-400">
            {formatBracketUnit(unit)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
          {series.map((s) => {
            const latest =
              s.values.length > 0 ? s.values[s.values.length - 1] : null;
            return (
              <span
                key={s.label}
                className="inline-flex items-center gap-1.5 text-gray-300"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <span>{s.label}:</span>
                <strong className="text-white">
                  {latest !== null && Number.isFinite(latest)
                    ? `${latest.toFixed(3)} ${formatBracketUnit(s.unit)}`
                    : '—'}
                </strong>
              </span>
            );
          })}
        </div>
      </div>

      <canvas
        ref={canvasRef}
        className="block h-[220px] w-full rounded-lg border border-gray-800/80"
      />
    </div>
  );
}