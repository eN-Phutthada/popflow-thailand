'use client';

import { memo, useMemo } from 'react';
import type {
  GeoServerDistrictProps,
  MenuTab,
  TravelRouteStats,
} from '../types/geo';
import type { HotspotProps } from '../utils/geoserver';
import type { computeEntryExitByGender } from '../utils/population';

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className="h-4 w-4"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M18 6 6 18M6 6l12 12"
      />
    </svg>
  );
}

interface DetailCardsProps {
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  selectedDistrict: GeoServerDistrictProps | null;
  selectedRoute: (TravelRouteStats & { filteredCommuters: number }) | null;
  activeSelectedHotspot: HotspotProps | null;
  districts: GeoServerDistrictProps[];
  isDemographicFiltered: boolean;
  selectedFilteredPop: number;
  selectedEntryExit: ReturnType<typeof computeEntryExitByGender> | null;
  onCloseDistrict: () => void;
  onCloseRoute: () => void;
  onCloseHotspot: () => void;
  onSelectDistrictFromHotspot: (district: GeoServerDistrictProps) => void;
}

const DetailCards = memo(function DetailCards({
  activeTab,
  densityViewMode,
  selectedDistrict,
  selectedRoute,
  activeSelectedHotspot,
  districts,
  isDemographicFiltered,
  selectedFilteredPop,
  selectedEntryExit,
  onCloseDistrict,
  onCloseRoute,
  onCloseHotspot,
  onSelectDistrictFromHotspot,
}: DetailCardsProps) {
  const subDistrictList = useMemo(
    () =>
      selectedDistrict?.sub_districts
        ? selectedDistrict.sub_districts
            .split(';')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    [selectedDistrict],
  );

  const matchedHotspotDistrict = useMemo(
    () =>
      activeSelectedHotspot
        ? (districts.find(
            (d) =>
              d.amp_code === activeSelectedHotspot.amp_code ||
              d.amp_th === activeSelectedHotspot.amp_th,
          ) ?? null)
        : null,
    [districts, activeSelectedHotspot],
  );

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-end md:absolute md:inset-auto md:top-3 md:right-14 md:z-10">
      {activeTab !== 'travel' && selectedDistrict && selectedEntryExit && (
        <div className="pointer-events-auto thin-scrollbar max-h-[62dvh] w-full shrink-0 overflow-y-auto rounded-t-2xl bg-white p-4 text-sm text-zinc-800 shadow-2xl md:max-h-[calc(100vh-3.5rem)] md:w-96 md:rounded-xl md:bg-white/95 md:p-5 md:shadow-lg">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-zinc-300 md:hidden" />
          <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
            <div>
              <h2 className="text-base font-bold text-zinc-900 md:text-lg">
                {selectedDistrict.amp_th} ({selectedDistrict.amp_en})
              </h2>
              <p className="text-xs text-zinc-500">
                รหัส {selectedDistrict.csv_id || selectedDistrict.amp_code} •{' '}
                {selectedDistrict.pro_th}
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseDistrict}
              aria-label="ปิดรายละเอียดเขต"
              className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900"
            >
              <CloseIcon />
            </button>
          </div>

          <div className="mt-3.5 space-y-3.5 text-sm">
            {activeTab === 'density' && (
              <>
                <div className="rounded-lg bg-zinc-50 p-3">
                  <div className="text-xs text-zinc-500">
                    {isDemographicFiltered
                      ? 'จำนวนประชากรตามตัวกรอง'
                      : 'จำนวนประชากรทั้งหมด'}
                  </div>
                  <div className="text-xl font-bold text-zinc-900">
                    {selectedFilteredPop.toLocaleString()} คน
                    {isDemographicFiltered && (
                      <span className="ml-1.5 text-xs font-normal text-zinc-500">
                        (ยอดเต็ม{' '}
                        {Number(selectedDistrict.population).toLocaleString()})
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 font-semibold text-zinc-700">
                    สัดส่วนเพศ
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-lg bg-blue-50 p-2.5 text-blue-900">
                      <div className="text-xs text-blue-600">
                        ชาย ({selectedDistrict.male_percent}%)
                      </div>
                      <div className="font-semibold">
                        {Number(selectedDistrict.male_count).toLocaleString()} คน
                      </div>
                    </div>
                    <div className="rounded-lg bg-pink-50 p-2.5 text-pink-900">
                      <div className="text-xs text-pink-600">
                        หญิง ({selectedDistrict.female_percent}%)
                      </div>
                      <div className="font-semibold">
                        {Number(selectedDistrict.female_count).toLocaleString()}{' '}
                        คน
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 font-semibold text-zinc-700">
                    ช่วงอายุ
                  </div>
                  <div className="space-y-2.5 rounded-lg border border-zinc-200 p-3">
                    {[
                      {
                        label: '0–14 ปี',
                        pct: Number(selectedDistrict.age_0_14_percent),
                        count: Number(selectedDistrict.age_0_14_count),
                      },
                      {
                        label: '15–24 ปี',
                        pct: Number(selectedDistrict.age_15_24_percent),
                        count: Number(selectedDistrict.age_15_24_count),
                      },
                      {
                        label: '25–59 ปี',
                        pct: Number(selectedDistrict.age_25_59_percent),
                        count: Number(selectedDistrict.age_25_59_count),
                      },
                      {
                        label: '60+ ปี',
                        pct: Number(selectedDistrict.age_60_plus_percent),
                        count: Number(selectedDistrict.age_60_plus_count),
                      },
                    ].map((age) => (
                      <div key={age.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-zinc-700">
                            {age.label} ({age.pct}%)
                          </span>
                          <span className="font-semibold text-zinc-900 tabular-nums">
                            {age.count.toLocaleString()} คน
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
                          <div
                            className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                            style={{
                              width: `${Math.min(100, Math.max(0, age.pct))}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'entry-exit' && (
              <div className="space-y-3">
                <div className="rounded-lg bg-zinc-50 p-3">
                  <div className="text-xs text-zinc-500">
                    ปริมาณเข้า–ออกรวม (ตามตัวกรอง)
                  </div>
                  <div className="text-xl font-bold text-zinc-900">
                    {selectedEntryExit.trafficVolume.toLocaleString()} คน/วัน
                  </div>
                  <div className="mt-0.5 text-xs text-zinc-600">
                    สุทธิ:{' '}
                    <span
                      className={
                        selectedEntryExit.netFlow >= 0
                          ? 'font-semibold text-emerald-700'
                          : 'font-semibold text-amber-700'
                      }
                    >
                      {selectedEntryExit.netFlow >= 0 ? '+' : ''}
                      {selectedEntryExit.netFlow.toLocaleString()} คน/วัน
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-lg bg-emerald-50 p-3 text-emerald-950">
                    <div className="text-xs font-medium text-emerald-700">
                      เข้าเขต/วัน
                    </div>
                    <div className="text-base font-bold">
                      +{selectedEntryExit.entryTotal.toLocaleString()}
                    </div>
                    <div className="mt-1 space-y-0.5 text-xs text-emerald-800">
                      <div>
                        ชาย: {selectedEntryExit.entryMale.toLocaleString()}
                      </div>
                      <div>
                        หญิง: {selectedEntryExit.entryFemale.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-amber-50 p-3 text-amber-950">
                    <div className="text-xs font-medium text-amber-700">
                      ออกเขต/วัน
                    </div>
                    <div className="text-base font-bold">
                      -{selectedEntryExit.exitTotal.toLocaleString()}
                    </div>
                    <div className="mt-1 space-y-0.5 text-xs text-amber-800">
                      <div>
                        ชาย: {selectedEntryExit.exitMale.toLocaleString()}
                      </div>
                      <div>
                        หญิง: {selectedEntryExit.exitFemale.toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {subDistrictList.length > 0 && (
              <div className="border-t border-zinc-200 pt-2 text-[11px] text-zinc-500">
                <span className="font-medium text-zinc-700">แขวง/ตำบล: </span>
                {subDistrictList.join(', ')}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'travel' && selectedRoute && (
        <div className="pointer-events-auto w-full shrink-0 rounded-t-2xl bg-white/95 p-4 text-sm text-zinc-800 shadow-2xl md:w-96 md:rounded-xl md:p-5 md:shadow-lg">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-zinc-300 md:hidden" />
          <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
            <div>
              <h2 className="text-base font-bold text-zinc-900">
                {selectedRoute.fromName} → {selectedRoute.toName}
              </h2>
              <p className="text-xs text-zinc-500">
                เส้นทางการเดินทาง (OSRM)
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseRoute}
              aria-label="ปิดรายละเอียดเส้นทาง"
              className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900"
            >
              <CloseIcon />
            </button>
          </div>
          <div className="mt-3 space-y-2 text-sm">
            <div className="rounded-lg bg-zinc-50 p-3">
              <div className="text-xs text-zinc-500">ความหนาแน่นผู้เดินทาง</div>
              <div className="text-xl font-bold text-rose-600">
                {Number(selectedRoute.filteredCommuters).toLocaleString()} คน/วัน
              </div>
            </div>
            <div className="flex justify-between text-xs text-zinc-600">
              <span>ระยะทาง / เวลา</span>
              <span className="font-semibold text-zinc-900">
                {selectedRoute.distanceKm > 0
                  ? `${selectedRoute.distanceKm} กม. (${selectedRoute.durationMin} นาที)`
                  : '-'}
              </span>
            </div>
            <div className="flex justify-between text-xs text-zinc-600">
              <span>ช่วงเวลาเร่งด่วน</span>
              <span className="font-semibold text-zinc-900">
                {selectedRoute.peakHour}
              </span>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'density' &&
        densityViewMode === 'circles' &&
        activeSelectedHotspot &&
        !selectedDistrict && (
          <div className="pointer-events-auto w-full shrink-0 rounded-t-2xl bg-white/95 p-4 text-sm text-zinc-800 shadow-2xl md:w-96 md:rounded-xl md:p-5 md:shadow-lg">
            <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-zinc-300 md:hidden" />
            <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
              <div>
                <h2 className="text-base font-bold text-zinc-900 md:text-lg">
                  {activeSelectedHotspot.amp_th}
                </h2>
                <p className="text-xs text-zinc-500">
                  {activeSelectedHotspot.pro_th} • จุดความหนาแน่นประชากร
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseHotspot}
                aria-label="ปิดรายละเอียดจุดพิกัด"
                className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900"
              >
                <CloseIcon />
              </button>
            </div>

            <div className="mt-3 space-y-2.5 text-sm">
              <div className="rounded-lg bg-zinc-50 p-3">
                <div className="text-xs text-zinc-500">
                  {isDemographicFiltered
                    ? 'ความหนาแน่นระดับพิกัด (ตามตัวกรอง)'
                    : 'ความหนาแน่นระดับพิกัด'}
                </div>
                <div className="text-xl font-bold text-indigo-600 tabular-nums">
                  {Number(activeSelectedHotspot.density).toLocaleString()} คน/จุด
                  {isDemographicFiltered &&
                    activeSelectedHotspot.raw_density !== undefined && (
                      <span className="ml-1.5 text-xs font-normal text-zinc-500">
                        (ยอดเต็ม{' '}
                        {Number(
                          activeSelectedHotspot.raw_density,
                        ).toLocaleString()}
                        )
                      </span>
                    )}
                </div>
              </div>

              <div className="flex justify-between text-xs text-zinc-600">
                <span>พิกัด (Lat, Lng)</span>
                <span className="font-mono font-semibold text-zinc-900">
                  {Number(activeSelectedHotspot.lat).toFixed(5)},{' '}
                  {Number(activeSelectedHotspot.lng).toFixed(5)}
                </span>
              </div>

              {matchedHotspotDistrict && (
                <button
                  type="button"
                  onClick={() =>
                    onSelectDistrictFromHotspot(matchedHotspotDistrict)
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-100"
                >
                  ดูข้อมูลประชากรทั้งเขต {activeSelectedHotspot.amp_th} →
                </button>
              )}
            </div>
          </div>
        )}
    </div>
  );
});

export default DetailCards;
