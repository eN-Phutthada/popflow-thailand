'use client';

import { useId } from 'react';
import { useDebouncedSliderValue } from '../../hooks/useDebouncedSliderValue';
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
  const { displayValue, handleSliderChange, inputInteractionHandlers } =
    useDebouncedSliderValue({
      value,
      onCommit: onChange,
    });

  return (
    <div className="space-y-2 border-t border-zinc-200 pt-2 pb-1">
      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-semibold text-zinc-700">
          <label htmlFor={inputId}>{label}</label>
          <span className="font-bold text-zinc-900 tabular-nums">
            {displayValue > 0
              ? `≥ ${displayValue.toLocaleString()} ${unit}`
              : t.common.all}
          </span>
        </div>
        <input
          id={inputId}
          name={inputId}
          type="range"
          min={0}
          max={max}
          step={step}
          value={displayValue}
          onChange={(e) => handleSliderChange(Number(e.target.value))}
          {...inputInteractionHandlers}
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
