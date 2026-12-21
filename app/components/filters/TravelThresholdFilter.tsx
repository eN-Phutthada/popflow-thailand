'use client';

interface TravelThresholdFilterProps {
  routeMinCommuters: number;
  onRouteMinCommutersChange: (val: number) => void;
}

export default function TravelThresholdFilter({
  routeMinCommuters,
  onRouteMinCommutersChange,
}: TravelThresholdFilterProps) {
  return (
    <div className="space-y-2 border-t border-zinc-200 pt-2 pb-1">
      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-semibold text-zinc-700">
          <span>ปริมาณเดินทางขั้นต่ำ</span>
          <span className="font-bold text-zinc-900 tabular-nums">
            {routeMinCommuters > 0
              ? `≥ ${routeMinCommuters.toLocaleString()} เที่ยว/ชม.`
              : 'ทั้งหมด'}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={20000}
          step={500}
          value={routeMinCommuters}
          onChange={(e) => onRouteMinCommutersChange(Number(e.target.value))}
          className="modern-range w-full cursor-pointer"
        />
      </div>
    </div>
  );
}
