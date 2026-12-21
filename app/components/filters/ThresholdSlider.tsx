'use client';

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
  return (
    <div className="space-y-2 border-t border-zinc-200 pt-2 pb-1">
      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-semibold text-zinc-700">
          <span>{label}</span>
          <span className="font-bold text-zinc-900 tabular-nums">
            {value > 0 ? `≥ ${value.toLocaleString()} ${unit}` : 'ทั้งหมด'}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="modern-range w-full cursor-pointer"
        />
      </div>
    </div>
  );
}
