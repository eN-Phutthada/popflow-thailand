'use client';

import { useId } from 'react';
import { useLocale } from '../../i18n';

interface ThresholdSliderProps {
  label: string;
  value: number;
  max: number;
  step: number;
  unit: string;
  onChange: (val: number) => void;
}

export default function ThresholdSlider({
  label,
  value,
  max,
  step,
  unit,
  onChange,
}: ThresholdSliderProps) {
  const { t } = useLocale();
  const inputId = useId();

  return (
    <div className="space-y-2 border-t border-zinc-200 pt-2 pb-1">
      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-semibold text-zinc-700">
          <label htmlFor={inputId}>{label}</label>
          <span className="font-bold text-zinc-900 tabular-nums">
            {value > 0 ? `≥ ${value.toLocaleString()} ${unit}` : t.common.all}
          </span>
        </div>
        <input
          id={inputId}
          name={inputId}
          type="range"
          min={0}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="modern-range w-full cursor-pointer"
        />
        <div className="mt-0.5 flex items-center justify-between text-[10px] font-medium text-zinc-600 tabular-nums">
          <span>0</span>
          <span>
            {max.toLocaleString()}+ {unit}
          </span>
        </div>
      </div>
    </div>
  );
}
