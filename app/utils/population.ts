import type { DemographicFilter, GeoServerDistrictProps } from '../types/geo';

export const DEFAULT_DEMOGRAPHIC_FILTER: DemographicFilter = {
  search: '',
  male: true,
  female: true,
  ageLessthan18: true,
  age18To25: true,
  age26To35: true,
  age36To45: true,
  age46To60: true,
  ageMorethan60: true,
  affVeryHigh: true,
  affHigh: true,
  affMedium: true,
  affLow: true,
};

export interface MobilityRawBreakdown {
  gender_male?: number;
  gender_female?: number;
  male_count?: number;
  female_count?: number;
  male_percent?: number;
  female_percent?: number;
  age_lessthan_18?: number;
  age_18to25?: number;
  age_26to35?: number;
  age_36to45?: number;
  age_46to60?: number;
  age_morethan_60?: number;
  age_lessthan_18_percent?: number;
  age_18to25_percent?: number;
  age_26to35_percent?: number;
  age_36to45_percent?: number;
  age_46to60_percent?: number;
  age_morethan_60_percent?: number;
  affordability_veryhigh?: number;
  affordability_high?: number;
  affordability_medium?: number;
  affordability_low?: number;
  affordability_veryhigh_percent?: number;
  affordability_high_percent?: number;
  affordability_medium_percent?: number;
  affordability_low_percent?: number;
}

export function getFilterRatio(
  props: MobilityRawBreakdown,
  filter: DemographicFilter,
): { genderRatio: number; ageRatio: number; affordabilityRatio: number } {
  let genderRatio = 1;
  if (
    props.male_percent !== undefined &&
    props.female_percent !== undefined
  ) {
    const genderPct =
      (filter.male ? Number(props.male_percent) : 0) +
      (filter.female ? Number(props.female_percent) : 0);
    genderRatio = genderPct / 100;
  } else {
    const m = Number(props.gender_male ?? props.male_count ?? 0);
    const f = Number(props.gender_female ?? props.female_count ?? 0);
    const tot = m + f;
    if (tot > 0) {
      genderRatio = ((filter.male ? m : 0) + (filter.female ? f : 0)) / tot;
    } else if (!filter.male && !filter.female) {
      genderRatio = 0;
    }
  }

  let ageRatio = 1;
  if (props.age_lessthan_18_percent !== undefined) {
    const agePct =
      (filter.ageLessthan18 ? Number(props.age_lessthan_18_percent) : 0) +
      (filter.age18To25 ? Number(props.age_18to25_percent ?? 0) : 0) +
      (filter.age26To35 ? Number(props.age_26to35_percent ?? 0) : 0) +
      (filter.age36To45 ? Number(props.age_36to45_percent ?? 0) : 0) +
      (filter.age46To60 ? Number(props.age_46to60_percent ?? 0) : 0) +
      (filter.ageMorethan60 ? Number(props.age_morethan_60_percent ?? 0) : 0);
    ageRatio = agePct / 100;
  } else {
    const a1 = Number(props.age_lessthan_18 ?? 0);
    const a2 = Number(props.age_18to25 ?? 0);
    const a3 = Number(props.age_26to35 ?? 0);
    const a4 = Number(props.age_36to45 ?? 0);
    const a5 = Number(props.age_46to60 ?? 0);
    const a6 = Number(props.age_morethan_60 ?? 0);
    const tot = a1 + a2 + a3 + a4 + a5 + a6;
    if (tot > 0) {
      const sel =
        (filter.ageLessthan18 ? a1 : 0) +
        (filter.age18To25 ? a2 : 0) +
        (filter.age26To35 ? a3 : 0) +
        (filter.age36To45 ? a4 : 0) +
        (filter.age46To60 ? a5 : 0) +
        (filter.ageMorethan60 ? a6 : 0);
      ageRatio = sel / tot;
    } else if (
      !filter.ageLessthan18 &&
      !filter.age18To25 &&
      !filter.age26To35 &&
      !filter.age36To45 &&
      !filter.age46To60 &&
      !filter.ageMorethan60
    ) {
      ageRatio = 0;
    }
  }

  let affordabilityRatio = 1;
  if (props.affordability_veryhigh_percent !== undefined) {
    const affPct =
      (filter.affVeryHigh ? Number(props.affordability_veryhigh_percent) : 0) +
      (filter.affHigh ? Number(props.affordability_high_percent ?? 0) : 0) +
      (filter.affMedium ? Number(props.affordability_medium_percent ?? 0) : 0) +
      (filter.affLow ? Number(props.affordability_low_percent ?? 0) : 0);
    affordabilityRatio = affPct / 100;
  } else {
    const af1 = Number(props.affordability_veryhigh ?? 0);
    const af2 = Number(props.affordability_high ?? 0);
    const af3 = Number(props.affordability_medium ?? 0);
    const af4 = Number(props.affordability_low ?? 0);
    const tot = af1 + af2 + af3 + af4;
    if (tot > 0) {
      const sel =
        (filter.affVeryHigh ? af1 : 0) +
        (filter.affHigh ? af2 : 0) +
        (filter.affMedium ? af3 : 0) +
        (filter.affLow ? af4 : 0);
      affordabilityRatio = sel / tot;
    } else if (
      !filter.affVeryHigh &&
      !filter.affHigh &&
      !filter.affMedium &&
      !filter.affLow
    ) {
      affordabilityRatio = 0;
    }
  }

  return {
    genderRatio: Math.min(1, Math.max(0, genderRatio)),
    ageRatio: Math.min(1, Math.max(0, ageRatio)),
    affordabilityRatio: Math.min(1, Math.max(0, affordabilityRatio)),
  };
}

export function isFullDemographicFilter(filter: DemographicFilter): boolean {
  return (
    filter.male &&
    filter.female &&
    filter.ageLessthan18 &&
    filter.age18To25 &&
    filter.age26To35 &&
    filter.age36To45 &&
    filter.age46To60 &&
    filter.ageMorethan60 &&
    filter.affVeryHigh &&
    filter.affHigh &&
    filter.affMedium &&
    filter.affLow
  );
}

export function computeFilteredCountFromBreakdown(
  total: number,
  props: MobilityRawBreakdown,
  filter: DemographicFilter,
): number {
  if (isFullDemographicFilter(filter)) return Math.round(total);
  const { genderRatio, ageRatio, affordabilityRatio } = getFilterRatio(
    props,
    filter,
  );
  return Math.round(total * genderRatio * ageRatio * affordabilityRatio);
}

export function computeFilteredPopulation(
  props: GeoServerDistrictProps,
  filter: DemographicFilter,
): number {
  const allAgesAndAff =
    filter.ageLessthan18 &&
    filter.age18To25 &&
    filter.age26To35 &&
    filter.age36To45 &&
    filter.age46To60 &&
    filter.ageMorethan60 &&
    filter.affVeryHigh &&
    filter.affHigh &&
    filter.affMedium &&
    filter.affLow;

  if (filter.male && filter.female && allAgesAndAff) {
    return Number(props.population);
  }
  if (allAgesAndAff && filter.male && !filter.female) {
    return Number(props.male_count);
  }
  if (allAgesAndAff && filter.female && !filter.male) {
    return Number(props.female_count);
  }

  return computeFilteredCountFromBreakdown(
    Number(props.population),
    props,
    filter,
  );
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

  const allAgesAndAff =
    filter.ageLessthan18 &&
    filter.age18To25 &&
    filter.age26To35 &&
    filter.age36To45 &&
    filter.age46To60 &&
    filter.ageMorethan60 &&
    filter.affVeryHigh &&
    filter.affHigh &&
    filter.affMedium &&
    filter.affLow;

  const { ageRatio, affordabilityRatio } = allAgesAndAff
    ? { ageRatio: 1, affordabilityRatio: 1 }
    : getFilterRatio(props, filter);
  const scaleOther = (n: number) => Math.round(n * ageRatio * affordabilityRatio);

  const filteredEntryMale = filter.male ? scaleOther(entryMale) : 0;
  const filteredEntryFemale = filter.female ? scaleOther(entryFemale) : 0;
  const filteredExitMale = filter.male ? scaleOther(exitMale) : 0;
  const filteredExitFemale = filter.female ? scaleOther(exitFemale) : 0;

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
