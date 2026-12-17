'use client';

import { useMemo } from 'react';
import { useBottomSheetDrag } from '../../hooks/useBottomSheetDrag';
import type { GeoServerDistrictProps, MenuTab } from '../../types/geo';
import type { computeEntryExitByGender } from '../../utils/population';
import CloseIcon from './CloseIcon';

interface DistrictDetailCardProps {
  activeTab: MenuTab;
  district: GeoServerDistrictProps;
  districts: GeoServerDistrictProps[];
  isDemographicFiltered: boolean;
  filteredPop: number;
  entryExit: ReturnType<typeof computeEntryExitByGender>;
  onClose: () => void;
  onStartCompare?: (district: GeoServerDistrictProps) => void;
}

export default function DistrictDetailCard({
  activeTab,
  district,
  districts,
  isDemographicFiltered,
  filteredPop,
  entryExit,
  onClose,
  onStartCompare,
}: DistrictDetailCardProps) {
  const {
    sheetRef,
    snap,
    snapHeightClass,
    cycleSnap,
    sheetTouchHandlers,
    handlePointerHandlers,
  } = useBottomSheetDrag({ onClose });

  const subDistrictList = useMemo(
    () =>
      district.sub_districts
        ? district.sub_districts
            .split(';')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    [district],
  );

  const districtInsights = useMemo(() => {
    const badges: { label: string; cls: string }[] = [];
    if (Number(district.age_60_plus_percent) >= 20) {
      badges.push({
        label: `ผู้สูงอายุ ${district.age_60_plus_percent}%`,
        cls: 'bg-zinc-100 text-zinc-700 ring-zinc-200',
      });
    }
    if (entryExit.netFlow >= 8000) {
      badges.push({
        label: 'ศูนย์กลางงาน/เข้าสุทธิสูง',
        cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
      });
    } else if (entryExit.netFlow <= -8000) {
      badges.push({
        label: 'ย่านที่อยู่อาศัย/ออกสุทธิสูง',
        cls: 'bg-amber-50 text-amber-800 ring-amber-200',
      });
    }
    const densityPerSqKm =
      district.area_sqkm > 0
        ? Number(district.population) / district.area_sqkm
        : 0;
    if (densityPerSqKm >= 10000) {
      badges.push({
        label: `${Math.round(densityPerSqKm).toLocaleString()} คน/ตร.กม.`,
        cls: 'bg-zinc-100 text-zinc-700 ring-zinc-200',
      });
    }

    const totalAvg =
      districts.length > 0
        ? districts.reduce((sum, d) => sum + Number(d.population), 0) /
          districts.length
        : 0;
    const ratioToAvg = totalAvg > 0 ? Number(district.population) / totalAvg : 1;
    const rankIndex =
      districts.length > 0
        ? [...districts]
            .sort((a, b) => Number(b.population) - Number(a.population))
            .findIndex((d) => d.amp_code === district.amp_code) + 1
        : 0;

    return { badges, ratioToAvg, rankIndex };
  }, [district, entryExit, districts]);

  return (
    <div
      ref={sheetRef}
      {...sheetTouchHandlers}
      className={`animate-sheet-in md:animate-panel-in pointer-events-auto thin-scrollbar w-full shrink-0 overflow-y-auto overscroll-y-contain rounded-t-2xl border border-zinc-200/85 bg-white p-4 text-sm text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.1)] ring-1 ring-black/[0.03] transition-[max-height] duration-200 md:max-h-[calc(100vh-3.5rem)] md:w-72 md:rounded-2xl md:p-3.5 lg:w-96 lg:p-5 ${snapHeightClass}`}
    >
      <div
        className="-mx-4 -mt-4 mb-2 cursor-grab touch-none pt-3 pb-1.5 active:cursor-grabbing md:hidden"
        {...handlePointerHandlers}
      >
        <button
          type="button"
          onClick={cycleSnap}
          aria-label={
            snap === 'expanded'
              ? 'ย่อหน้าต่าง'
              : snap === 'peek'
                ? 'เปิดขนาดกลาง'
                : 'ขยายหน้าต่าง'
          }
          className="mx-auto block h-1.5 w-11 rounded-full bg-zinc-300 transition-colors hover:bg-zinc-400"
        />
      </div>
      <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
        <div>
          <h2 className="text-base font-bold text-zinc-900 md:text-lg">
            {district.amp_th} ({district.amp_en})
          </h2>
          <p className="text-xs text-zinc-500">
            รหัส {district.csv_id || district.amp_code} • {district.pro_th}
          </p>
          {districtInsights.badges.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {districtInsights.badges.map((b) => (
                <span
                  key={b.label}
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${b.cls}`}
                >
                  {b.label}
                </span>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดรายละเอียดเขต"
          className="hidden h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900 md:flex"
        >
          <CloseIcon />
        </button>
      </div>

      <div className="mt-3.5 space-y-3.5 text-sm">
        {activeTab === 'density' && (
          <>
            <div className="rounded-lg bg-zinc-50 p-3">
              <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                <span>
                  {isDemographicFiltered
                    ? 'จำนวนประชากรตามตัวกรอง'
                    : 'จำนวนประชากรทั้งหมด'}
                </span>
                {districtInsights.rankIndex > 0 && (
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-zinc-700 ring-1 ring-zinc-200">
                    อันดับ #{districtInsights.rankIndex}/{districts.length}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-1.5">
                <div className="text-xl font-bold text-zinc-900 tabular-nums">
                  {filteredPop.toLocaleString()} คน
                  {isDemographicFiltered && (
                    <span className="ml-1.5 text-xs font-normal text-zinc-500">
                      (ยอดเต็ม {Number(district.population).toLocaleString()})
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-medium text-zinc-600">
                  {districtInsights.ratioToAvg >= 1
                    ? `สูงกว่าค่าเฉลี่ย ${districtInsights.ratioToAvg.toFixed(1)}x`
                    : `เทียบค่าเฉลี่ย ${districtInsights.ratioToAvg.toFixed(1)}x`}
                </span>
              </div>
            </div>

            <div>
              <div className="mb-1.5 font-semibold text-zinc-700">
                สัดส่วนเพศ
              </div>
              <div className="mb-2 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-zinc-200">
                <div
                  className="h-full bg-sky-600 transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(0, Number(district.male_percent)))}%`,
                  }}
                />
                <div
                  className="h-full bg-rose-400 transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(0, Number(district.female_percent)))}%`,
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg bg-zinc-50 p-2.5 text-zinc-900 ring-1 ring-zinc-200/70">
                  <div className="flex items-center gap-1.5 text-xs text-zinc-600">
                    <span className="h-2 w-2 rounded-full bg-sky-600" />
                    <span>ชาย ({district.male_percent}%)</span>
                  </div>
                  <div className="mt-0.5 font-semibold tabular-nums">
                    {Number(district.male_count).toLocaleString()} คน
                  </div>
                </div>
                <div className="rounded-lg bg-zinc-50 p-2.5 text-zinc-900 ring-1 ring-zinc-200/70">
                  <div className="flex items-center gap-1.5 text-xs text-zinc-600">
                    <span className="h-2 w-2 rounded-full bg-rose-400" />
                    <span>หญิง ({district.female_percent}%)</span>
                  </div>
                  <div className="mt-0.5 font-semibold tabular-nums">
                    {Number(district.female_count).toLocaleString()} คน
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 font-semibold text-zinc-700">ช่วงอายุ</div>
              <div className="space-y-2.5 rounded-lg border border-zinc-200 p-3">
                {[
                  {
                    label: '0–14 ปี',
                    pct: Number(district.age_0_14_percent),
                    count: Number(district.age_0_14_count),
                  },
                  {
                    label: '15–24 ปี',
                    pct: Number(district.age_15_24_percent),
                    count: Number(district.age_15_24_count),
                  },
                  {
                    label: '25–59 ปี',
                    pct: Number(district.age_25_59_percent),
                    count: Number(district.age_25_59_count),
                  },
                  {
                    label: '60+ ปี',
                    pct: Number(district.age_60_plus_percent),
                    count: Number(district.age_60_plus_count),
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
                        className="h-full rounded-full bg-zinc-800 transition-all duration-300"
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
                {entryExit.trafficVolume.toLocaleString()} คน/วัน
              </div>
              <div className="mt-0.5 text-xs text-zinc-600">
                สุทธิ:{' '}
                <span
                  className={
                    entryExit.netFlow >= 0
                      ? 'font-semibold text-emerald-700'
                      : 'font-semibold text-amber-700'
                  }
                >
                  {entryExit.netFlow >= 0 ? '+' : ''}
                  {entryExit.netFlow.toLocaleString()} คน/วัน
                </span>
              </div>
              {entryExit.trafficVolume > 0 && (
                <div className="mt-2">
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-200">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{
                        width: `${(entryExit.entryTotal / entryExit.trafficVolume) * 100}%`,
                      }}
                    />
                    <div
                      className="h-full bg-amber-500 transition-all duration-300"
                      style={{
                        width: `${(entryExit.exitTotal / entryExit.trafficVolume) * 100}%`,
                      }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between text-[10px] font-medium text-zinc-500">
                    <span className="text-emerald-700">
                      เข้า{' '}
                      {Math.round(
                        (entryExit.entryTotal / entryExit.trafficVolume) * 100,
                      )}
                      %
                    </span>
                    <span className="text-amber-700">
                      ออก{' '}
                      {Math.round(
                        (entryExit.exitTotal / entryExit.trafficVolume) * 100,
                      )}
                      %
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg bg-emerald-50 p-3 text-emerald-950">
                <div className="text-xs font-medium text-emerald-700">
                  เข้าเขต/วัน
                </div>
                <div className="text-base font-bold">
                  +{entryExit.entryTotal.toLocaleString()}
                </div>
                <div className="mt-1 space-y-0.5 text-xs text-emerald-800">
                  <div>ชาย: {entryExit.entryMale.toLocaleString()}</div>
                  <div>หญิง: {entryExit.entryFemale.toLocaleString()}</div>
                </div>
              </div>

              <div className="rounded-lg bg-amber-50 p-3 text-amber-950">
                <div className="text-xs font-medium text-amber-700">
                  ออกเขต/วัน
                </div>
                <div className="text-base font-bold">
                  -{entryExit.exitTotal.toLocaleString()}
                </div>
                <div className="mt-1 space-y-0.5 text-xs text-amber-800">
                  <div>ชาย: {entryExit.exitMale.toLocaleString()}</div>
                  <div>หญิง: {entryExit.exitFemale.toLocaleString()}</div>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-zinc-400">
              * ค่าประมาณการจากแบบจำลองอ้างอิงประชากรจริงปี 2023, HRSL
              และเส้นทางหลัก
            </p>
          </div>
        )}

        {subDistrictList.length > 0 && (
          <div className="border-t border-zinc-200 pt-2 text-[11px] text-zinc-500">
            <span className="font-medium text-zinc-700">แขวง/ตำบล: </span>
            {subDistrictList.join(', ')}
          </div>
        )}
        {onStartCompare && (
          <button
            type="button"
            onClick={() => onStartCompare(district)}
            className="w-full rounded-lg border border-blue-200 bg-blue-50/80 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100"
          >
            เปรียบเทียบกับเขตอื่น →
          </button>
        )}
        {activeTab === 'density' && (
          <p className="text-[11px] text-zinc-400">
            ที่มา: HDX Thailand Subnational Population (2023)
          </p>
        )}
      </div>
    </div>
  );
}
