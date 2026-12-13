// Statistics, ported from statistics.py.
import { compareText } from "./filter";
import type { Row } from "./types";

export interface Summary {
  label: string;
  total: number;
  /** One value per list, in list order. */
  lists: number[];
}

export interface Count {
  country?: string | null;
  year?: number | null;
  total: number;
  lists: number[];
}

export interface Ranked {
  rank: number;
  artist: string | null;
  title?: string | null;
  count: number;
}

export interface Stats {
  lists: string[];
  summary: Summary[];
  byCountry: Count[];
  byYear: Count[];
  byCountryYear: Count[];
  artists: Ranked[];
  songs: Ranked[];
}

const songKey = (row: Row) => JSON.stringify([row.title, row.artist]);

function summarize(rows: Row[]): number[] {
  return [
    // Each artist of a collab counts; songs without an artist count as one, as before.
    new Set(rows.flatMap((row) => (row.artists.length ? row.artists : [null]))).size,
    new Set(rows.map(songKey)).size,
    rows.length,
    new Set(rows.map((row) => row.disc.reference)).size,
  ];
}

const nullsLast = <T>(
  a: T | null | undefined,
  b: T | null | undefined,
  compare: (a: T, b: T) => number,
) => (a == null || b == null ? (a == b ? 0 : a == null ? 1 : -1) : compare(a, b));

/** Unique discs per group, overall and on each list. */
function countDiscs(
  rows: Row[],
  members: ((row: Row) => boolean)[],
  group: (row: Row) => Pick<Count, "country" | "year">,
): Count[] {
  const groups = new Map<string, { base: Pick<Count, "country" | "year">; refs: Set<string>[] }>();
  for (const row of rows) {
    const base = group(row);
    const key = JSON.stringify(base);
    let entry = groups.get(key);
    if (!entry) {
      entry = { base, refs: [new Set(), ...members.map(() => new Set<string>())] };
      groups.set(key, entry);
    }
    entry.refs[0].add(row.disc.reference);
    members.forEach((member, i) => {
      if (member(row)) entry.refs[i + 1].add(row.disc.reference);
    });
  }
  return [...groups.values()].map(({ base, refs }) => ({
    ...base,
    total: refs[0].size,
    lists: refs.slice(1).map((set) => set.size),
  }));
}

/** Count of rows per key (a row can count for several), ranked with ties sharing the lowest rank (polars `rank("min")`). */
function rank<T extends Omit<Ranked, "rank" | "count">>(
  rows: Row[],
  pick: (row: Row) => T[],
): Ranked[] {
  const counts = new Map<string, { item: T; count: number }>();
  for (const row of rows) {
    for (const item of pick(row)) {
      const key = JSON.stringify(item);
      const entry = counts.get(key);
      if (entry) entry.count++;
      else counts.set(key, { item, count: 1 });
    }
  }
  const sorted = [...counts.values()].sort(
    (a, b) =>
      b.count - a.count ||
      compareText(a.item.artist ?? "", b.item.artist ?? "") ||
      compareText(a.item.title ?? "", b.item.title ?? ""),
  );
  let previous = -1;
  let current = 0;
  return sorted.map(({ item, count }, i) => {
    if (count !== previous) current = i + 1;
    previous = count;
    return { rank: current, ...item, count };
  });
}

export function computeStats(rows: Row[], sets: Map<string, Set<string>>): Stats {
  const lists = [...sets.keys()];
  const members = [...sets.values()].map((set) => (row: Row) => set.has(row.disc.reference));
  const total = summarize(rows);
  const perList = members.map((member) => summarize(rows.filter(member)));
  const labels = ["Unique Artists", "Unique Songs", "Total Songs", "Total Discs"];
  const summary = labels.map((label, i) => ({
    label,
    total: total[i],
    lists: perList.map((values) => values[i]),
  }));

  const byCountry = countDiscs(rows, members, (row) => ({ country: row.disc.country })).sort(
    (a, b) => nullsLast(a.country, b.country, compareText),
  );
  const byYear = countDiscs(rows, members, (row) => ({ year: row.disc.year })).sort((a, b) =>
    nullsLast(a.year, b.year, (x, y) => y - x),
  );
  const byCountryYear = countDiscs(rows, members, (row) => ({
    country: row.disc.country,
    year: row.disc.year,
  })).sort(
    (a, b) =>
      nullsLast(a.year, b.year, (x, y) => y - x) || nullsLast(a.country, b.country, compareText),
  );

  return {
    lists,
    summary,
    byCountry,
    byYear,
    byCountryYear,
    artists: rank<Pick<Ranked, "artist">>(rows, (row) =>
      row.artists.length ? row.artists.map((artist) => ({ artist })) : [{ artist: null }],
    ),
    songs: rank(rows, (row) => [{ artist: row.artist, title: row.title }]),
  };
}
