import type { DemographicFilter, GeoServerDistrictProps } from '../types/geo';

export const DEFAULT_DEMOGRAPHIC_FILTER: DemographicFilter = {
  search: '',
  male: true,
  female: true,
  age0To14: true,
  age15To24: true,
  age25To59: true,
  age60Plus: true,
};

export function getFilterRatio(
  props: Pick<
    GeoServerDistrictProps,
    | 'male_percent'
    | 'female_percent'
    | 'age_0_14_percent'
    | 'age_15_24_percent'
    | 'age_25_59_percent'
    | 'age_60_plus_percent'
  >,
  filter: DemographicFilter,
): { genderRatio: number; ageRatio: number } {
  const genderPct =
    (filter.male ? Number(props.male_percent) : 0) +
    (filter.female ? Number(props.female_percent) : 0);

  const agePct =
    (filter.age0To14 ? Number(props.age_0_14_percent) : 0) +
    (filter.age15To24 ? Number(props.age_15_24_percent) : 0) +
    (filter.age25To59 ? Number(props.age_25_59_percent) : 0) +
    (filter.age60Plus ? Number(props.age_60_plus_percent) : 0);

  return {
    genderRatio: Math.min(1, Math.max(0, genderPct / 100)),
    ageRatio: Math.min(1, Math.max(0, agePct / 100)),
  };
}

export function computeFilteredPopulation(
  props: GeoServerDistrictProps,
  filter: DemographicFilter,
): number {
  const allGenders = filter.male && filter.female;
  const allAges =
    filter.age0To14 && filter.age15To24 && filter.age25To59 && filter.age60Plus;

  if (allGenders && allAges) return Number(props.population);
  if (allAges && filter.male && !filter.female) return Number(props.male_count);
  if (allAges && filter.female && !filter.male) return Number(props.female_count);

  const { genderRatio, ageRatio } = getFilterRatio(props, filter);
  return Math.round(Number(props.population) * genderRatio * ageRatio);
}

export function computeEntryExitByGender(
  props: GeoServerDistrictProps,
  filter: DemographicFilter,
) {
  const entryTotal = Number(props.daily_entry) || 0;
  const exitTotal = Number(props.daily_exit) || 0;
  const malePct = Number(props.male_percent) || 50;
  const femalePct = Number(props.female_percent) || 50;

  const [entryMale, entryFemale] = allocateCountsByPercent(entryTotal, [
    malePct,
    femalePct,
  ]);
  const [exitMale, exitFemale] = allocateCountsByPercent(exitTotal, [
    malePct,
    femalePct,
  ]);

  const { ageRatio } = getFilterRatio(props, filter);
  const scaleAge = (n: number) => Math.round(n * ageRatio);

  const filteredEntryMale = filter.male ? scaleAge(entryMale) : 0;
  const filteredEntryFemale = filter.female ? scaleAge(entryFemale) : 0;
  const filteredExitMale = filter.male ? scaleAge(exitMale) : 0;
  const filteredExitFemale = filter.female ? scaleAge(exitFemale) : 0;

  const filteredEntry = filteredEntryMale + filteredEntryFemale;
  const filteredExit = filteredExitMale + filteredExitFemale;

  return {
    entryMale: filteredEntryMale,
    entryFemale: filteredEntryFemale,
    exitMale: filteredExitMale,
    exitFemale: filteredExitFemale,
    entryTotal: filteredEntry,
    exitTotal: filteredExit,
    netFlow: filteredEntry - filteredExit,
    trafficVolume: filteredEntry + filteredExit,
  };
}

export function allocateCountsByPercent(total: number, percents: number[]): number[] {
  const exact = percents.map((p) => (total * p) / 100);
  const floors = exact.map((v) => Math.floor(v));
  const remainder = total - floors.reduce((sum, v) => sum + v, 0);

  const rankedIndices = exact
    .map((v, index) => ({ index, frac: v - floors[index] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder; i++) {
    const target = rankedIndices[i % rankedIndices.length];
    floors[target.index] += 1;
  }

  return floors;
}
