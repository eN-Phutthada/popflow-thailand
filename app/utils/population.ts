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

export interface DistrictPopulationStats {
  id: string;
  district: string;
  subDistricts: string[];
  population: number;
  malePercent: number;
  femalePercent: number;
  maleCount: number;
  femaleCount: number;
  age0To14Percent: number;
  age15To24Percent: number;
  age25To59Percent: number;
  age60PlusPercent: number;
  age0To14Count: number;
  age15To24Count: number;
  age25To59Count: number;
  age60PlusCount: number;
  dailyEntry: number;
  dailyExit: number;
}

/**
 * แปลงเปอร์เซ็นต์เป็นจำนวนเต็มด้วย Largest Remainder Method
 * เพื่อให้ผลรวมของทุกกลุ่มเท่ากับ total พอดี
 */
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

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  values.push(current.trim());
  return values;
}

export function parseDistrictsPopulationCsv(csvText: string): DistrictPopulationStats[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]);
  const colIndex = (name: string) => headers.indexOf(name);

  return lines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    const get = (name: string) => cols[colIndex(name)] ?? '';

    const population = Number(get('population')) || 0;
    const malePercent = Number(get('male_percent')) || 0;
    const femalePercent = Number(get('female_percent')) || 0;
    const age0To14Percent = Number(get('age_0_14_percent')) || 0;
    const age15To24Percent = Number(get('age_15_24_percent')) || 0;
    const age25To59Percent = Number(get('age_25_59_percent')) || 0;
    const age60PlusPercent = Number(get('age_60_plus_percent')) || 0;

    const [maleCount, femaleCount] = allocateCountsByPercent(population, [
      malePercent,
      femalePercent,
    ]);
    const [age0To14Count, age15To24Count, age25To59Count, age60PlusCount] =
      allocateCountsByPercent(population, [
        age0To14Percent,
        age15To24Percent,
        age25To59Percent,
        age60PlusPercent,
      ]);

    return {
      id: get('id'),
      district: get('district'),
      subDistricts: get('sub_districts')
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean),
      population,
      malePercent,
      femalePercent,
      maleCount,
      femaleCount,
      age0To14Percent,
      age15To24Percent,
      age25To59Percent,
      age60PlusPercent,
      age0To14Count,
      age15To24Count,
      age25To59Count,
      age60PlusCount,
      dailyEntry: Number(get('daily_entry')) || 0,
      dailyExit: Number(get('daily_exit')) || 0,
    };
  });
}
