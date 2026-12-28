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

  const getChipContainerClass = (groupFiltered: boolean, checked: boolean) => {
    if (!groupFiltered) {
      return 'bg-zinc-100 ring-zinc-300/80';
    }
    if (checked) {
      return 'bg-violet-50 ring-violet-300';
    }
    return 'bg-white ring-zinc-200';
  };

  const getChipLabelClass = (groupFiltered: boolean, checked: boolean) => {
    if (!groupFiltered) {
      return 'font-medium text-zinc-800 hover:bg-zinc-200/75';
    }
    if (checked) {
      return 'font-medium text-violet-900 hover:bg-violet-100/80';
    }
    return 'font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900';
  };

  const focusChipClass =
    'focus-within:z-10 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-zinc-900';

  const onlyBtnClass =
    'flex shrink-0 cursor-pointer items-center rounded-r-lg border-l border-zinc-300/75 bg-transparent px-1.5 py-1 text-[10px] font-medium leading-tight whitespace-nowrap text-zinc-600 transition-[opacity,background-color,color] duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none hover:bg-white hover:text-zinc-900 active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-zinc-900 short:px-1 short:text-[9px] [@media(hover:hover)]:md:opacity-0 [@media(hover:hover)]:md:group-hover/chip:opacity-100 [@media(hover:hover)]:md:group-focus-within/chip:opacity-100';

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
            <div className="grid grid-cols-2 gap-1.5 short:gap-1">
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
                  <div
                    key={key}
                    className={`group/chip flex items-stretch rounded-lg ring-1 ${getChipContainerClass(isGenderFiltered, checked)}`}
                  >
                    <label
                      className={`flex min-h-9 min-w-0 flex-1 cursor-pointer items-center justify-start gap-[3px] pl-2 pr-1 py-1 text-[10.5px] leading-tight whitespace-nowrap transition-colors md:min-h-8 short:gap-0.5 short:pl-1.5 short:pr-0.5 short:text-[9.5px] ${
                        isAlreadyOnly ? 'rounded-lg' : 'rounded-l-lg'
                      } ${focusChipClass} ${getChipLabelClass(isGenderFiltered, checked)}`}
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
                          className={`h-3 w-3 shrink-0 short:h-2.5 short:w-2.5 ${
                            isGenderFiltered
                              ? 'text-violet-700'
                              : 'text-zinc-600'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full transition-opacity short:h-1.5 short:w-1.5 ${dotCls} ${
                          checked ? 'opacity-100' : 'opacity-40'
                        }`}
                      />
                      <span className="min-w-0 truncate tabular-nums">
                        {label}
                      </span>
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
            <div className="grid grid-cols-2 gap-1.5 short:gap-1">
              {ageGroups.map(([key, label]) => {
                const checked = filter[key];
                const isAlreadyOnly =
                  isAgeFiltered && checked && activeAgeCount === 1;
                return (
                  <div
                    key={key}
                    className={`group/chip flex items-stretch rounded-lg ring-1 ${getChipContainerClass(isAgeFiltered, checked)}`}
                  >
                    <label
                      className={`flex min-h-9 min-w-0 flex-1 cursor-pointer items-center justify-start gap-1 pl-2 pr-1 py-1 text-[10.5px] leading-tight whitespace-nowrap transition-colors md:min-h-8 short:gap-0.5 short:pl-1.5 short:pr-0.5 short:text-[9.5px] ${
                        isAlreadyOnly ? 'rounded-lg' : 'rounded-l-lg'
                      } ${focusChipClass} ${getChipLabelClass(isAgeFiltered, checked)}`}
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
                          className={`h-3 w-3 shrink-0 short:h-2.5 short:w-2.5 ${
                            isAgeFiltered ? 'text-violet-700' : 'text-zinc-600'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span className="min-w-0 truncate tabular-nums">
                        {label}
                      </span>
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
            <div className="grid grid-cols-2 gap-1.5 short:gap-1">
              {affordabilityTiers.map(([key, label]) => {
                const checked = filter[key];
                const isAlreadyOnly =
                  isAffFiltered && checked && activeAffCount === 1;
                return (
                  <div
                    key={key}
                    className={`group/chip flex items-stretch rounded-lg ring-1 ${getChipContainerClass(isAffFiltered, checked)}`}
                  >
                    <label
                      className={`flex min-h-9 min-w-0 flex-1 cursor-pointer items-center justify-start gap-1 pl-2 pr-1 py-1 text-[10.5px] leading-tight whitespace-nowrap transition-colors md:min-h-8 short:gap-0.5 short:pl-1.5 short:pr-0.5 short:text-[9.5px] ${
                        isAlreadyOnly ? 'rounded-lg' : 'rounded-l-lg'
                      } ${focusChipClass} ${getChipLabelClass(isAffFiltered, checked)}`}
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
                          className={`h-3 w-3 shrink-0 short:h-2.5 short:w-2.5 ${
                            isAffFiltered ? 'text-violet-700' : 'text-zinc-600'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span className="min-w-0 truncate tabular-nums">
                        {label}
                      </span>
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
