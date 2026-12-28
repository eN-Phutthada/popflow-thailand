'use client';

import { useState } from 'react';
import { useLocale } from '../../i18n';
import type { DemographicFilter } from '../../types/geo';
import { isFullDemographicFilter } from '../../utils/population';

interface DemographicFiltersProps {
  filter: DemographicFilter;
  onFilterChange: (next: DemographicFilter) => void;
  defaultExpanded?: boolean;
  hideHeader?: boolean;
}

export default function DemographicFilters({
  filter,
  onFilterChange,
  defaultExpanded = true,
  hideHeader = false,
}: DemographicFiltersProps) {
  const { t } = useLocale();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const isFiltered = !isFullDemographicFilter(filter);
  const showBody = hideHeader || expanded;

  const ageGroups: Array<[keyof Omit<DemographicFilter, 'search'>, string]> = [
    ['ageLessthan18', t.filters.ageUnder18],
    ['age18To25', t.filters.age18To25],
    ['age26To35', t.filters.age26To35],
    ['age36To45', t.filters.age36To45],
    ['age46To60', t.filters.age46To60],
    ['ageMorethan60', t.filters.ageOver60],
  ];

  const affordabilityTiers: Array<
    [keyof Omit<DemographicFilter, 'search'>, string]
  > = [
    ['affVeryHigh', t.filters.affVeryHigh],
    ['affHigh', t.filters.affHigh],
    ['affMedium', t.filters.affMedium],
    ['affLow', t.filters.affLow],
  ];

  const toggle = (key: keyof Omit<DemographicFilter, 'search'>) => {
    onFilterChange({ ...filter, [key]: !filter[key] });
  };

  const isGenderFiltered = !filter.male || !filter.female;
  const isAgeFiltered =
    !filter.ageLessthan18 ||
    !filter.age18To25 ||
    !filter.age26To35 ||
    !filter.age36To45 ||
    !filter.age46To60 ||
    !filter.ageMorethan60;
  const isAffFiltered =
    !filter.affVeryHigh ||
    !filter.affHigh ||
    !filter.affMedium ||
    !filter.affLow;

  const getChipClass = (groupFiltered: boolean, checked: boolean) => {
    if (!groupFiltered) {
      return 'bg-zinc-100 font-medium text-zinc-800 ring-1 ring-zinc-300/80 hover:bg-zinc-200/75';
    }
    if (checked) {
      return 'bg-violet-50 font-medium text-violet-900 ring-1 ring-violet-300 hover:bg-violet-100/80';
    }
    return 'bg-white font-medium text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50 hover:text-zinc-900';
  };

  return (
    <div className="space-y-2">
      {!hideHeader && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex w-full items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50/80 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100"
        >
          <span className="flex items-center gap-1.5">
            <span>{t.filters.demographicsHeader}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                isFiltered
                  ? 'bg-violet-100 text-violet-900'
                  : 'bg-white text-zinc-600 ring-1 ring-zinc-200'
              }`}
            >
              {isFiltered ? t.filters.demographicsFiltering : t.common.all}
            </span>
          </span>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${
              expanded ? 'rotate-180' : ''
            }`}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m6 9 6 6 6-6"
            />
          </svg>
        </button>
      )}

      {showBody && (
        <div className="flex flex-col gap-2">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-zinc-600">
                {t.filters.genderLabel}
              </span>
              {isGenderFiltered && (
                <button
                  type="button"
                  onClick={() =>
                    onFilterChange({ ...filter, male: true, female: true })
                  }
                  className="rounded px-1 py-0.5 text-[10px] font-semibold text-violet-700 transition-colors hover:bg-violet-50 hover:text-violet-900"
                >
                  {t.common.all}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['male', t.filters.male, 'bg-sky-500'],
                  ['female', t.filters.female, 'bg-rose-500'],
                ] as const
              ).map(([key, label, dotCls]) => (
                <label
                  key={key}
                  className={`flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1 text-[11px] leading-tight whitespace-nowrap transition-colors md:min-h-8 ${getChipClass(isGenderFiltered, filter[key])}`}
                >
                  <input
                    id={`demographic-gender-${key}`}
                    name={`gender-${key}`}
                    type="checkbox"
                    checked={filter[key]}
                    onChange={() => toggle(key)}
                    className="sr-only"
                  />
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full transition-opacity ${dotCls} ${
                      filter[key] ? 'opacity-100' : 'opacity-40'
                    }`}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="border-t border-zinc-100 pt-1.5">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-zinc-600">
                {t.filters.ageGroupLabel}
              </span>
              {isAgeFiltered && (
                <button
                  type="button"
                  onClick={() =>
                    onFilterChange({
                      ...filter,
                      ageLessthan18: true,
                      age18To25: true,
                      age26To35: true,
                      age36To45: true,
                      age46To60: true,
                      ageMorethan60: true,
                    })
                  }
                  className="rounded px-1 py-0.5 text-[10px] font-semibold text-violet-700 transition-colors hover:bg-violet-50 hover:text-violet-900"
                >
                  {t.common.all}
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {ageGroups.map(([key, label]) => (
                <label
                  key={key}
                  className={`flex min-h-9 cursor-pointer items-center justify-center rounded-lg px-1 py-1 text-[10.5px] leading-tight whitespace-nowrap transition-colors md:min-h-8 ${getChipClass(isAgeFiltered, filter[key])}`}
                >
                  <input
                    id={`demographic-age-${key}`}
                    name={`age-${key}`}
                    type="checkbox"
                    checked={filter[key]}
                    onChange={() => toggle(key)}
                    className="sr-only"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="border-t border-zinc-100 pt-1.5">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-zinc-600">
                {t.filters.affordabilityLabel}
              </span>
              {isAffFiltered && (
                <button
                  type="button"
                  onClick={() =>
                    onFilterChange({
                      ...filter,
                      affVeryHigh: true,
                      affHigh: true,
                      affMedium: true,
                      affLow: true,
                    })
                  }
                  className="rounded px-1 py-0.5 text-[10px] font-semibold text-violet-700 transition-colors hover:bg-violet-50 hover:text-violet-900"
                >
                  {t.common.all}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {affordabilityTiers.map(([key, label]) => (
                <label
                  key={key}
                  className={`flex min-h-9 cursor-pointer items-center justify-center rounded-lg px-2 py-1 text-[10.5px] leading-tight whitespace-nowrap transition-colors md:min-h-8 ${getChipClass(isAffFiltered, filter[key])}`}
                >
                  <input
                    id={`demographic-aff-${key}`}
                    name={`aff-${key}`}
                    type="checkbox"
                    checked={filter[key]}
                    onChange={() => toggle(key)}
                    className="sr-only"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
