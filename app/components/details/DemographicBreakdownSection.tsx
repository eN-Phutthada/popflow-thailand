'use client';

import { useLocale } from '../../i18n';
import type { DemographicFilter } from '../../types/geo';
import {
  getFilterRatio,
  isFullDemographicFilter,
  type MobilityRawBreakdown,
} from '../../utils/population';

interface DemographicBreakdownSectionProps {
  data: MobilityRawBreakdown;
  filter?: DemographicFilter;
}

export default function DemographicBreakdownSection({
  data,
  filter,
}: DemographicBreakdownSectionProps) {
  const { t } = useLocale();
  const isFiltered = Boolean(filter && !isFullDemographicFilter(filter));
  const { genderRatio, ageRatio, affordabilityRatio } = filter
    ? getFilterRatio(data, filter)
    : { genderRatio: 1, ageRatio: 1, affordabilityRatio: 1 };

  const rawMaleCount = Number(data.male_count ?? data.gender_male ?? 0);
  const rawFemaleCount = Number(data.female_count ?? data.gender_female ?? 0);
  const maleCount = isFiltered
    ? filter!.male
      ? Math.round(rawMaleCount * ageRatio * affordabilityRatio)
      : 0
    : rawMaleCount;
  const femaleCount = isFiltered
    ? filter!.female
      ? Math.round(rawFemaleCount * ageRatio * affordabilityRatio)
      : 0
    : rawFemaleCount;
  const genderSum = maleCount + femaleCount;
  const malePct =
    !isFiltered && data.male_percent !== undefined
      ? Number(data.male_percent)
      : genderSum > 0
        ? (maleCount * 100) / genderSum
        : 0;
  const femalePct =
    !isFiltered && data.female_percent !== undefined
      ? Number(data.female_percent)
      : genderSum > 0
        ? (femaleCount * 100) / genderSum
        : 0;

  const ageRaw = [
    {
      label: t.filters.ageUnder18,
      enabled: filter ? filter.ageLessthan18 : true,
      pctProp: data.age_lessthan_18_percent,
      count: Number(data.age_lessthan_18 ?? 0),
    },
    {
      label: t.filters.age18To25,
      enabled: filter ? filter.age18To25 : true,
      pctProp: data.age_18to25_percent,
      count: Number(data.age_18to25 ?? 0),
    },
    {
      label: t.filters.age26To35,
      enabled: filter ? filter.age26To35 : true,
      pctProp: data.age_26to35_percent,
      count: Number(data.age_26to35 ?? 0),
    },
    {
      label: t.filters.age36To45,
      enabled: filter ? filter.age36To45 : true,
      pctProp: data.age_36to45_percent,
      count: Number(data.age_36to45 ?? 0),
    },
    {
      label: t.filters.age46To60,
      enabled: filter ? filter.age46To60 : true,
      pctProp: data.age_46to60_percent,
      count: Number(data.age_46to60 ?? 0),
    },
    {
      label: t.filters.ageOver60,
      enabled: filter ? filter.ageMorethan60 : true,
      pctProp: data.age_morethan_60_percent,
      count: Number(data.age_morethan_60 ?? 0),
    },
  ];
  const ageScaled = ageRaw.map((item) => ({
    ...item,
    scaledCount: isFiltered
      ? item.enabled
        ? Math.round(item.count * genderRatio * affordabilityRatio)
        : 0
      : item.count,
  }));
  const ageSum = ageScaled.reduce((sum, item) => sum + item.scaledCount, 0);
  const ageItems = ageScaled.map((item) => ({
    label: item.label,
    count: item.scaledCount,
    pct:
      !isFiltered && item.pctProp !== undefined
        ? Number(item.pctProp)
        : ageSum > 0
          ? (item.scaledCount * 100) / ageSum
          : 0,
  }));

  const affRaw = [
    {
      label: t.filters.affVeryHigh,
      enabled: filter ? filter.affVeryHigh : true,
      pctProp: data.affordability_veryhigh_percent,
      count: Number(data.affordability_veryhigh ?? 0),
    },
    {
      label: t.filters.affHigh,
      enabled: filter ? filter.affHigh : true,
      pctProp: data.affordability_high_percent,
      count: Number(data.affordability_high ?? 0),
    },
    {
      label: t.filters.affMedium,
      enabled: filter ? filter.affMedium : true,
      pctProp: data.affordability_medium_percent,
      count: Number(data.affordability_medium ?? 0),
    },
    {
      label: t.filters.affLow,
      enabled: filter ? filter.affLow : true,
      pctProp: data.affordability_low_percent,
      count: Number(data.affordability_low ?? 0),
    },
  ];
  const affScaled = affRaw.map((item) => ({
    ...item,
    scaledCount: isFiltered
      ? item.enabled
        ? Math.round(item.count * genderRatio * ageRatio)
        : 0
      : item.count,
  }));
  const affSum = affScaled.reduce((sum, item) => sum + item.scaledCount, 0);
  const affItems = affScaled.map((item) => ({
    label: item.label,
    count: item.scaledCount,
    pct:
      !isFiltered && item.pctProp !== undefined
        ? Number(item.pctProp)
        : affSum > 0
          ? (item.scaledCount * 100) / affSum
          : 0,
  }));

  const hasGender = maleCount + femaleCount > 0 || malePct + femalePct > 0;
  const maxAgePct = Math.max(...ageItems.map((a) => a.pct));
  const maxAffPct = Math.max(...affItems.map((a) => a.pct));
  if (!hasGender && maxAgePct <= 0 && maxAffPct <= 0) {
    return null;
  }

  return (
    <>
      {hasGender && (
        <div>
          <div className="mb-1 flex items-baseline justify-between font-semibold text-zinc-700">
            <span>{t.details.genderShareTitle}</span>
            <span className="text-[10px] font-medium text-zinc-600">
              ({t.common.peopleUnit})
            </span>
          </div>
          <div className="mb-1 h-1.5 w-full overflow-hidden rounded-full bg-rose-400">
            <div
              className="h-full w-full origin-left bg-sky-600 transition-transform duration-200 ease-out motion-reduce:transition-none"
              style={{
                transform: `scaleX(${Math.min(100, Math.max(0, malePct)) / 100})`,
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-lg bg-zinc-50 px-2.5 py-0.5 text-zinc-900 ring-1 ring-zinc-200/70">
              <div className="flex items-center justify-between text-[11px] text-zinc-600">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-sky-600" />
                  {t.filters.male}
                </span>
                <span className="font-medium tabular-nums">
                  {malePct.toFixed(1)}%
                </span>
              </div>
              <div className="font-semibold tabular-nums">
                {maleCount.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg bg-zinc-50 px-2.5 py-0.5 text-zinc-900 ring-1 ring-zinc-200/70">
              <div className="flex items-center justify-between text-[11px] text-zinc-600">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-rose-400" />
                  {t.filters.female}
                </span>
                <span className="font-medium tabular-nums">
                  {femalePct.toFixed(1)}%
                </span>
              </div>
              <div className="font-semibold tabular-nums">
                {femaleCount.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      )}

      {maxAgePct > 0 && (
        <div className="border-t border-zinc-100 pt-2">
          <div className="mb-1 flex items-baseline justify-between font-semibold text-zinc-700">
            <span>{t.details.ageGroupsTitle}</span>
            {!hasGender && (
              <span className="text-[10px] font-medium text-zinc-600">
                ({t.common.peopleUnit})
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {ageItems.map((age) => {
              const isTop = age.pct === maxAgePct;
              return (
                <div
                  key={age.label}
                  className={`rounded-lg border px-2 py-0.5 ${
                    isTop
                      ? 'border-violet-300 bg-violet-50/50'
                      : 'border-zinc-200/80 bg-zinc-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-600">{age.label}</span>
                    <span
                      className={`tabular-nums ${
                        isTop
                          ? 'font-semibold text-violet-700'
                          : 'font-medium text-zinc-700'
                      }`}
                    >
                      {age.pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-zinc-900 tabular-nums">
                    {age.count.toLocaleString()}
                  </div>
                  <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-zinc-200">
                    <div
                      className={`h-full w-full origin-left rounded-full transition-transform duration-200 ease-out motion-reduce:transition-none ${
                        isTop ? 'bg-violet-600' : 'bg-violet-300'
                      }`}
                      style={{
                        transform: `scaleX(${Math.min(100, Math.max(0, age.pct)) / 100})`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {maxAffPct > 0 && (
        <div className="border-t border-zinc-100 pt-2">
          <div className="mb-1 flex items-baseline justify-between font-semibold text-zinc-700">
            <span>{t.details.affordabilityTitle}</span>
            {!hasGender && maxAgePct <= 0 && (
              <span className="text-[10px] font-medium text-zinc-600">
                ({t.common.peopleUnit})
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {affItems.map((aff) => {
              const isTop = aff.pct === maxAffPct;
              return (
                <div
                  key={aff.label}
                  className={`rounded-lg border px-2 py-0.5 ${
                    isTop
                      ? 'border-violet-300 bg-violet-50/50'
                      : 'border-zinc-200/80 bg-zinc-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-600">{aff.label}</span>
                    <span
                      className={`tabular-nums ${
                        isTop
                          ? 'font-semibold text-violet-700'
                          : 'font-medium text-zinc-700'
                      }`}
                    >
                      {aff.pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-zinc-900 tabular-nums">
                    {aff.count.toLocaleString()}
                  </div>
                  <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-zinc-200">
                    <div
                      className={`h-full w-full origin-left rounded-full transition-transform duration-200 ease-out motion-reduce:transition-none ${
                        isTop ? 'bg-violet-600' : 'bg-violet-300'
                      }`}
                      style={{
                        transform: `scaleX(${Math.min(100, Math.max(0, aff.pct)) / 100})`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
