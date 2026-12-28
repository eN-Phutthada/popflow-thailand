'use client';

import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useLocale } from '../../i18n';
import type { DemographicFilter } from '../../types/geo';
import { isFullDemographicFilter } from '../../utils/population';

interface DemographicFiltersProps {
  filter: DemographicFilter;
  onFilterChange: (next: DemographicFilter) => void;
  defaultExpanded?: boolean;
  hideHeader?: boolean;
}

type DemographicToggleKey = keyof Omit<DemographicFilter, 'search'>;

const GENDER_KEYS: readonly DemographicToggleKey[] = ['male', 'female'];
const AGE_KEYS: readonly DemographicToggleKey[] = [
  'ageLessthan18',
  'age18To25',
  'age26To35',
  'age36To45',
  'age46To60',
  'ageMorethan60',
];
const AFF_KEYS: readonly DemographicToggleKey[] = [
  'affVeryHigh',
  'affHigh',
  'affMedium',
  'affLow',
];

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

  const ageGroups: Array<[DemographicToggleKey, string]> = [
    ['ageLessthan18', t.filters.ageUnder18],
    ['age18To25', t.filters.age18To25],
    ['age26To35', t.filters.age26To35],
    ['age36To45', t.filters.age36To45],
    ['age46To60', t.filters.age46To60],
    ['ageMorethan60', t.filters.ageOver60],
  ];

  const affordabilityTiers: Array<[DemographicToggleKey, string]> = [
    ['affVeryHigh', t.filters.affVeryHigh],
    ['affHigh', t.filters.affHigh],
    ['affMedium', t.filters.affMedium],
    ['affLow', t.filters.affLow],
  ];

  const toggle = (key: DemographicToggleKey) => {
    onFilterChange({ ...filter, [key]: !filter[key] });
  };

  const selectOnlyInGroup = (
    keys: readonly DemographicToggleKey[],
    targetKey: DemographicToggleKey,
  ) => {
    const next = { ...filter };
    for (const k of keys) {
      next[k] = k === targetKey;
    }
    onFilterChange(next);
  };

  const selectAllInGroup = (keys: readonly DemographicToggleKey[]) => {
    const next = { ...filter };
    for (const k of keys) {
      next[k] = true;
    }
    onFilterChange(next);
  };

  const activeGenderCount = GENDER_KEYS.filter((k) => filter[k]).length;
  const activeAgeCount = AGE_KEYS.filter((k) => filter[k]).length;
  const activeAffCount = AFF_KEYS.filter((k) => filter[k]).length;

  const isGenderFiltered = activeGenderCount < GENDER_KEYS.length;
  const isAgeFiltered = activeAgeCount < AGE_KEYS.length;
  const isAffFiltered = activeAffCount < AFF_KEYS.length;

  const getChipClass = (groupFiltered: boolean, checked: boolean) => {
    if (!groupFiltered) {
      return 'bg-zinc-100 font-medium text-zinc-800 ring-1 ring-zinc-300/80 hover:bg-zinc-200/75';
    }
    if (checked) {
      return 'bg-violet-50 font-medium text-violet-900 ring-1 ring-violet-300 hover:bg-violet-100/80';
    }
    return 'bg-white font-medium text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50 hover:text-zinc-900';
  };

  const focusChipClass =
    'focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-zinc-900';

  const chipRowClass =
    'group relative [@media(hover:none)]:flex [@media(hover:none)]:items-stretch';

  const touchSplitLabelClass = (hasOnlyBtn: boolean) =>
    hasOnlyBtn
      ? '[@media(hover:none)]:min-w-0 [@media(hover:none)]:flex-1 [@media(hover:none)]:rounded-r-none'
      : '';

  const onlyBtnClass =
    'pointer-events-none absolute top-1/2 right-1 z-10 -translate-y-1/2 rounded bg-white/95 px-1.5 py-0.5 text-[9.5px] font-semibold text-zinc-800 opacity-0 shadow-xs ring-1 ring-zinc-300 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 hover:bg-violet-50 hover:text-violet-900 hover:ring-violet-300 focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:static [@media(hover:none)]:top-auto [@media(hover:none)]:right-auto [@media(hover:none)]:translate-y-0 [@media(hover:none)]:shrink-0 [@media(hover:none)]:rounded-l-none [@media(hover:none)]:rounded-r-lg [@media(hover:none)]:bg-zinc-50 [@media(hover:none)]:px-1.5 [@media(hover:none)]:py-1 [@media(hover:none)]:text-[10px] [@media(hover:none)]:text-zinc-700 [@media(hover:none)]:opacity-100 [@media(hover:none)]:shadow-none [@media(hover:none)]:ring-1 [@media(hover:none)]:ring-zinc-300/80';

  return (
    <div className="space-y-1.5">
      {!hideHeader && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex w-full items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50/80 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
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
          <ChevronDown
            aria-hidden="true"
            className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </button>
      )}

      {showBody && (
        <div className="flex flex-col gap-1.5">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-zinc-600">
                {t.filters.genderLabel}
              </span>
              {isGenderFiltered ? (
                <button
                  type="button"
                  onClick={() => selectAllInGroup(GENDER_KEYS)}
                  className="rounded px-1 py-0.5 text-[10px] font-semibold text-violet-700 transition-colors hover:bg-violet-50 hover:text-violet-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
                >
                  {t.common.all}
                </button>
              ) : (
                <span className="text-[10px] font-medium text-zinc-600">
                  {t.filters.allIncludedBadge}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['male', t.filters.male, 'bg-sky-500'],
                  ['female', t.filters.female, 'bg-rose-500'],
                ] as const
              ).map(([key, label, dotCls]) => {
                const checked = filter[key];
                const isAlreadyOnly =
                  isGenderFiltered && checked && activeGenderCount === 1;
                return (
                  <div key={key} className={chipRowClass}>
                    <label
                      className={`flex min-h-9 w-full cursor-pointer items-center justify-center gap-1 rounded-lg px-2 py-1 text-[11px] leading-tight whitespace-nowrap transition-colors md:min-h-8 ${focusChipClass} ${touchSplitLabelClass(!isAlreadyOnly)} ${getChipClass(isGenderFiltered, checked)}`}
                    >
                      <input
                        id={`demographic-gender-${key}`}
                        name={`gender-${key}`}
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(key)}
                        className="sr-only"
                      />
                      {checked && (
                        <Check
                          className={`h-3 w-3 shrink-0 ${
                            isGenderFiltered
                              ? 'text-violet-700'
                              : 'text-zinc-600'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full transition-opacity ${dotCls} ${
                          checked ? 'opacity-100' : 'opacity-40'
                        }`}
                      />
                      <span>{label}</span>
                    </label>
                    {!isAlreadyOnly && (
                      <button
                        type="button"
                        onClick={() => selectOnlyInGroup(GENDER_KEYS, key)}
                        aria-label={t.filters.onlyOptionAriaLabel(label)}
                        className={onlyBtnClass}
                      >
                        {t.filters.onlyButton}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-zinc-100 pt-1.5">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-zinc-600">
                {t.filters.ageGroupLabel}
              </span>
              {isAgeFiltered ? (
                <button
                  type="button"
                  onClick={() => selectAllInGroup(AGE_KEYS)}
                  className="rounded px-1 py-0.5 text-[10px] font-semibold text-violet-700 transition-colors hover:bg-violet-50 hover:text-violet-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
                >
                  {t.common.all}
                </button>
              ) : (
                <span className="text-[10px] font-medium text-zinc-600">
                  {t.filters.allIncludedBadge}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1 md:grid-cols-3 short:grid-cols-2">
              {ageGroups.map(([key, label]) => {
                const checked = filter[key];
                const isAlreadyOnly =
                  isAgeFiltered && checked && activeAgeCount === 1;
                return (
                  <div key={key} className={chipRowClass}>
                    <label
                      className={`flex min-h-9 w-full cursor-pointer items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10.5px] leading-tight whitespace-nowrap transition-colors md:min-h-8 ${focusChipClass} ${touchSplitLabelClass(!isAlreadyOnly)} ${getChipClass(isAgeFiltered, checked)}`}
                    >
                      <input
                        id={`demographic-age-${key}`}
                        name={`age-${key}`}
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(key)}
                        className="sr-only"
                      />
                      {checked && (
                        <Check
                          className={`h-3 w-3 shrink-0 ${
                            isAgeFiltered ? 'text-violet-700' : 'text-zinc-600'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span>{label}</span>
                    </label>
                    {!isAlreadyOnly && (
                      <button
                        type="button"
                        onClick={() => selectOnlyInGroup(AGE_KEYS, key)}
                        aria-label={t.filters.onlyOptionAriaLabel(label)}
                        className={onlyBtnClass}
                      >
                        {t.filters.onlyButton}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-zinc-100 pt-1.5">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-zinc-600">
                {t.filters.affordabilityLabel}
              </span>
              {isAffFiltered ? (
                <button
                  type="button"
                  onClick={() => selectAllInGroup(AFF_KEYS)}
                  className="rounded px-1 py-0.5 text-[10px] font-semibold text-violet-700 transition-colors hover:bg-violet-50 hover:text-violet-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
                >
                  {t.common.all}
                </button>
              ) : (
                <span className="text-[10px] font-medium text-zinc-600">
                  {t.filters.allIncludedBadge}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {affordabilityTiers.map(([key, label]) => {
                const checked = filter[key];
                const isAlreadyOnly =
                  isAffFiltered && checked && activeAffCount === 1;
                return (
                  <div key={key} className={chipRowClass}>
                    <label
                      className={`flex min-h-9 w-full cursor-pointer items-center justify-center gap-1 rounded-lg px-2 py-1 text-[10.5px] leading-tight whitespace-nowrap transition-colors md:min-h-8 ${focusChipClass} ${touchSplitLabelClass(!isAlreadyOnly)} ${getChipClass(isAffFiltered, checked)}`}
                    >
                      <input
                        id={`demographic-aff-${key}`}
                        name={`aff-${key}`}
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(key)}
                        className="sr-only"
                      />
                      {checked && (
                        <Check
                          className={`h-3 w-3 shrink-0 ${
                            isAffFiltered ? 'text-violet-700' : 'text-zinc-600'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span>{label}</span>
                    </label>
                    {!isAlreadyOnly && (
                      <button
                        type="button"
                        onClick={() => selectOnlyInGroup(AFF_KEYS, key)}
                        aria-label={t.filters.onlyOptionAriaLabel(label)}
                        className={onlyBtnClass}
                      >
                        {t.filters.onlyButton}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
