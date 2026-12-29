#!/usr/bin/env node
/**
 * Streaming converter for AIS CSV files (~300MB+).
 * Automatically detects and supports:
 *   1) Population_Density:       province,month,hour,grid_id,lat,long,unique_visitor,gender_male,...
 *   2) Migration Report:         province,district,sub-district,migration,month,unique_visitor,gender_male,...
 *   3) OD Trip Analysis Profile: date,hour,trip_origination,trip_destination,no_of_trip,total_distance,total_time,gender_male,...
 *
 * Converts demographic/affordability ratios or percentages (gender 2, affordability 4, age 6)
 * into exact integer counts summing to `unique_visitor` / `no_of_trip`, while preserving
 * intermediate decimal metrics (`total_distance`, `total_time`) for full precision.
 *
 * Usage:
 *   node scripts/data/convert-ais-csv-to-int.mjs <input.csv> [output.csv] [--masked=0|keep]
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

function allocateIntegers(total, weights) {
  const sumWeights = weights.reduce((s, w) => s + w, 0);
  if (total <= 0 || sumWeights <= 0) {
    return weights.map(() => 0);
  }
  const exact = weights.map((w) => (total * w) / sumWeights);
  const floors = exact.map((v) => Math.floor(v));
  const remainder = total - floors.reduce((s, v) => s + v, 0);

  const ranked = exact
    .map((v, index) => ({ index, frac: v - floors[index] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder; i++) {
    floors[ranked[i % ranked.length].index] += 1;
  }
  return floors;
}

function parseArgs(argv) {
  const positional = [];
  let maskedMode = '0';

  for (const arg of argv) {
    if (arg.startsWith('--masked=')) {
      maskedMode = arg.slice('--masked='.length);
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node scripts/data/convert-ais-csv-to-int.mjs <input.csv> [output.csv] [--masked=0|keep]',
      );
      process.exit(0);
    } else {
      positional.push(arg);
    }
  }

  if (positional.length === 0) {
    console.error(
      'Error: Missing input CSV path.\nUsage: node scripts/data/convert-ais-csv-to-int.mjs <input.csv> [output.csv] [--masked=0|keep]',
    );
    process.exit(1);
  }

  const inputPath = path.resolve(positional[0]);
  const parsed = path.parse(inputPath);
  const outputPath = positional[1]
    ? path.resolve(positional[1])
    : path.join(parsed.dir, `${parsed.name}_int${parsed.ext}`);

  return { inputPath, outputPath, maskedMode };
}

async function main() {
  const { inputPath, outputPath, maskedMode } = parseArgs(process.argv.slice(2));

  if (!fs.existsSync(inputPath)) {
    console.error(`Input file not found: ${inputPath}`);
    process.exit(1);
  }

  const rl = readline.createInterface({
    input: fs.createReadStream(inputPath, { encoding: 'utf8', highWaterMark: 256 * 1024 }),
    crlfDelay: Infinity,
  });

  const out = fs.createWriteStream(outputPath, {
    encoding: 'utf8',
    highWaterMark: 256 * 1024,
  });

  let lineNo = 0;
  let totalIdx = -1;
  let genderIdx = -1;
  let hourIdx = -1;
  let totalRows = 0;
  let maskedRows = 0;

  for await (const line of rl) {
    lineNo++;
    if (!line) continue;

    if (lineNo === 1) {
      const normalized = line.replace(/^\uFEFF/, '').trim();
      const headers = normalized.split(',');
      totalIdx = headers.indexOf('unique_visitor');
      if (totalIdx < 0) totalIdx = headers.indexOf('no_of_trip');
      genderIdx = headers.indexOf('gender_male');
      hourIdx = headers.indexOf('hour');

      if (
        totalIdx < 0 ||
        genderIdx <= totalIdx ||
        headers.length < genderIdx + 12
      ) {
        console.error(
          `Unsupported CSV header: expected 'unique_visitor' or 'no_of_trip' and 12 demographic/affordability columns starting at 'gender_male'.\nGot: ${normalized}`,
        );
        process.exit(1);
      }
      out.write(`${normalized}\n`);
      continue;
    }

    const cols = line.split(',');
    if (cols.length < genderIdx + 12) continue;

    const prefixCols = cols.slice(0, totalIdx);
    if (hourIdx >= 0 && hourIdx < totalIdx) {
      prefixCols[hourIdx] = String(Math.round(Number(prefixCols[hourIdx]) || 0));
    }

    const midCols = cols
      .slice(totalIdx + 1, genderIdx)
      .map((val) => val.trim());

    const rawTotal = cols[totalIdx].trim();
    totalRows++;

    if (!rawTotal || rawTotal.startsWith('<')) {
      maskedRows++;
      const totalOut = maskedMode === 'keep' ? rawTotal : '0';
      const breakdownOut =
        maskedMode === 'keep' ? ',,,,,,,,,,,'.slice(0, 11) : '0,0,0,0,0,0,0,0,0,0,0,0';
      const midPart = midCols.length > 0 ? `${midCols.join(',')},` : '';
      out.write(`${prefixCols.join(',')},${totalOut},${midPart}${breakdownOut}\n`);
      continue;
    }

    const total = Math.round(Number(rawTotal) || 0);
    const genderInts = allocateIntegers(total, [
      Number(cols[genderIdx]) || 0,
      Number(cols[genderIdx + 1]) || 0,
    ]);
    const affordInts = allocateIntegers(total, [
      Number(cols[genderIdx + 2]) || 0,
      Number(cols[genderIdx + 3]) || 0,
      Number(cols[genderIdx + 4]) || 0,
      Number(cols[genderIdx + 5]) || 0,
    ]);
    const ageInts = allocateIntegers(total, [
      Number(cols[genderIdx + 6]) || 0,
      Number(cols[genderIdx + 7]) || 0,
      Number(cols[genderIdx + 8]) || 0,
      Number(cols[genderIdx + 9]) || 0,
      Number(cols[genderIdx + 10]) || 0,
      Number(cols[genderIdx + 11]) || 0,
    ]);

    const midPart = midCols.length > 0 ? `${midCols.join(',')},` : '';
    const rowOut = `${prefixCols.join(',')},${total},${midPart}${genderInts.join(',')},${affordInts.join(',')},${ageInts.join(',')}\n`;
    if (!out.write(rowOut)) {
      await new Promise((resolve) => out.once('drain', resolve));
    }
  }

  await new Promise((resolve, reject) => {
    out.on('finish', resolve);
    out.on('error', reject);
    out.end();
  });

  console.log(
    `Done! Wrote ${totalRows.toLocaleString()} rows (${maskedRows.toLocaleString()} masked) -> ${outputPath}`,
  );
}

main().catch((err) => {
  console.error('Conversion failed:', err);
  process.exit(1);
});
