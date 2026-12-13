// Filtering and sorting, ported from app.py.
import {
  CUSTOM_LIST,
  FILTER_FIELDS,
  type Data,
  type Disc,
  type FilterField,
  type FilterState,
  type RawData,
  type Row,
  type Sort,
} from "./types";

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
export const compareText = (a: string, b: string) =>
  collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);

export function loadData(raw: RawData): Data {
  const discs: Disc[] = raw.discs.map(([series, reference, month, year, name, country]) => ({
    series,
    reference,
    month,
    year,
    name,
    country,
  }));
  const rows: Row[] = raw.titles.map(([disc, position, artist, title, artists], id) => ({
    id,
    disc: discs[disc],
    position,
    artist,
    artists: artists ?? (artist === null ? [] : [artist]),
    title,
  }));
  const lists = new Map(raw.lists.map((list) => [list.name, new Set(list.refs)]));
  return { discs, rows, lists, aliases: new Map(Object.entries(raw.aliases)) };
}

export function fieldValue(row: Row, field: FilterField): string | null {
  switch (field) {
    case "series":
      return row.disc.series;
    case "country":
      return row.disc.country;
    case "name":
      return row.disc.name;
    default:
      return row[field];
  }
}

/** The values a select matches a row on: each artist of a collab, one value otherwise. */
export function fieldValues(row: Row, field: FilterField): string[] {
  if (field === "artist") return row.artists;
  const value = fieldValue(row, field);
  return value === null ? [] : [value];
}

/** Every list name, sorted, with the pasted Custom list. */
export function listNames(data: Data): string[] {
  return [...data.lists.keys(), CUSTOM_LIST].sort(compareText);
}

export function listSets(
  data: Data,
  custom: Set<string>,
  names: string[],
): Map<string, Set<string>> {
  return new Map(
    names.map((name) => [
      name,
      name === CUSTOM_LIST ? custom : (data.lists.get(name) ?? new Set()),
    ]),
  );
}

/**
 * The ARTIST options start after the last artist picked, wrapping around, so the list
 * continues alphabetically from there (`cut_list` in app.py).
 */
export function rotateAfter(options: string[], selected: string[]): string[] {
  const last = selected.at(-1);
  if (last === undefined) return options;
  const index = options.indexOf(last);
  if (index === -1) return options;
  return [...options.slice(index + 1), ...options.slice(0, index + 1)];
}

const ROTATED: FilterField[] = ["artist"];

export interface Cascade {
  options: Record<FilterField, string[]>;
  /** Selections with values no longer offered removed. */
  selections: Record<FilterField, string[]>;
  rows: Row[];
}

/**
 * Each select offers the values left by the selects before it, in FILTER_FIELDS order,
 * and drops picks that are no longer offered (`dynamic_dropdown` / `create_filters`).
 */
export function cascade(rows: Row[], selections: Record<FilterField, string[]>): Cascade {
  const options = {} as Record<FilterField, string[]>;
  const pruned = {} as Record<FilterField, string[]>;
  let current = rows;
  for (const field of FILTER_FIELDS) {
    const values = new Set<string>();
    for (const row of current) for (const value of fieldValues(row, field)) values.add(value);
    let fieldOptions = [...values].sort(compareText);
    const kept = selections[field].filter((value) => values.has(value));
    if (ROTATED.includes(field)) fieldOptions = rotateAfter(fieldOptions, kept);
    options[field] = fieldOptions;
    pruned[field] = kept;
    if (kept.length) {
      const keep = new Set(kept);
      current = current.filter((row) => fieldValues(row, field).some((value) => keep.has(value)));
    }
  }
  return { options, selections: pruned, rows: current };
}

/** Rows on any of the "Filter On" lists, or every row when none is chosen. */
export function filterOnLists(
  rows: Row[],
  sets: Map<string, Set<string>>,
  filterOn: string[],
): Row[] {
  const chosen = filterOn.map((name) => sets.get(name)).filter((set) => set !== undefined);
  if (!chosen.length) return rows;
  return rows.filter((row) => chosen.some((set) => set.has(row.disc.reference)));
}

export interface Evaluated {
  state: FilterState;
  sets: Map<string, Set<string>>;
  cascade: Cascade;
}

/** Applies the lists and selects, and returns the state with picks no longer offered removed. */
export function evaluate(data: Data, custom: Set<string>, state: FilterState): Evaluated {
  const available = new Set(listNames(data));
  const lists = state.lists.filter((name) => available.has(name));
  const filterOn = state.filterOn.filter((name) => lists.includes(name));
  const sets = listSets(data, custom, lists);
  // Artists picked under an old spelling (bookmarks from before data/artists.csv).
  const artist = [
    ...new Set(state.selections.artist.map((name) => data.aliases.get(name) ?? name)),
  ];
  const selections = { ...state.selections, artist };
  const result = cascade(filterOnLists(data.rows, sets, filterOn), selections);
  const same =
    lists.length === state.lists.length &&
    filterOn.length === state.filterOn.length &&
    FILTER_FIELDS.every(
      (field) =>
        result.selections[field].length === state.selections[field].length &&
        result.selections[field].every((value, i) => value === state.selections[field][i]),
    );
  return {
    state: same ? state : { ...state, lists, filterOn, selections: result.selections },
    sets,
    cascade: result,
  };
}

/** Every word must appear in the artist, title, name, reference, series or country. */
export function search(rows: Row[], query: string): Row[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((row) => {
    const { disc } = row;
    const text = [
      row.artist,
      ...row.artists,
      row.title,
      disc.name,
      disc.reference,
      disc.series,
      disc.country,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/**
 * Every song on the discs the matches are on, from all rows (other songs on a disc may
 * not match the search or the artist and title filters), in the order discs first match.
 */
export function wholeDiscs(allRows: Row[], matches: Row[]): Row[] {
  const byDisc = new Map<Disc, Row[]>();
  for (const row of allRows) {
    const songs = byDisc.get(row.disc);
    if (songs) songs.push(row);
    else byDisc.set(row.disc, [row]);
  }
  const discs = new Set(matches.map((row) => row.disc));
  return [...discs].flatMap((disc) => byDisc.get(disc) ?? []);
}

type Value = string | number | null;

/** Nulls sort last in either direction, as polars `nulls_last=True`. */
function compareValues(a: Value, b: Value, desc = false): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  const order =
    typeof a === "number" && typeof b === "number" ? a - b : compareText(String(a), String(b));
  return desc ? -order : order;
}

function sortValue(row: Row, key: Exclude<Sort["key"], "default">): Value {
  switch (key) {
    case "year":
      return row.disc.year;
    case "month":
      return row.disc.month;
    case "position":
      return row.position;
    default:
      return fieldValue(row, key);
  }
}

/** YEAR desc, MONTH desc, NAME, POSITION, nulls last (reference keeps a disc's songs together). */
function compareDefault(a: Row, b: Row): number {
  return (
    compareValues(a.disc.year, b.disc.year, true) ||
    compareValues(a.disc.month, b.disc.month, true) ||
    compareValues(a.disc.name, b.disc.name) ||
    compareValues(a.disc.reference, b.disc.reference) ||
    compareValues(a.position, b.position) ||
    a.id - b.id
  );
}

export function sortRows(rows: Row[], sort: Sort): Row[] {
  const { key, desc } = sort;
  const sorted = [...rows];
  if (key === "default") return sorted.sort(compareDefault);
  return sorted.sort(
    (a, b) => compareValues(sortValue(a, key), sortValue(b, key), desc) || compareDefault(a, b),
  );
}

const DISC_SORT_KEYS = ["series", "country", "name", "year", "month"] as const;
const isDiscSortKey = (key: string): key is (typeof DISC_SORT_KEYS)[number] =>
  (DISC_SORT_KEYS as readonly string[]).includes(key);

/** A disc in the "Discs Only" view: one entry per SERIES, COUNTRY, NAME, YEAR and MONTH. */
export interface DiscRow {
  id: number;
  disc: Disc;
  /** Every reference with this name, for list membership. */
  refs: string[];
}

/**
 * Collapses songs to discs, keyed like app.py's `unique(subset=...)`, sorted YEAR desc,
 * MONTH desc, REFERENCE unless another sort is chosen.
 */
export function discsOnly(rows: Row[], sort: Sort): DiscRow[] {
  const groups = new Map<string, DiscRow>();
  for (const row of rows) {
    const { disc } = row;
    const key = JSON.stringify([disc.series, disc.country, disc.name, disc.year, disc.month]);
    const group = groups.get(key);
    if (!group) groups.set(key, { id: row.id, disc, refs: [disc.reference] });
    else if (!group.refs.includes(disc.reference)) group.refs.push(disc.reference);
  }
  const byDefault = (a: DiscRow, b: DiscRow) =>
    compareValues(a.disc.year, b.disc.year, true) ||
    compareValues(a.disc.month, b.disc.month, true) ||
    compareValues(a.disc.reference, b.disc.reference);
  const { key, desc } = sort;
  const sorted = [...groups.values()];
  // Song columns (artist, title, position) are not shown for discs.
  if (!isDiscSortKey(key)) return sorted.sort(byDefault);
  const discKey = key;
  return sorted.sort(
    (a, b) => compareValues(a.disc[discKey], b.disc[discKey], desc) || byDefault(a, b),
  );
}

export function inLists(sets: Map<string, Set<string>>, refs: string[]): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  for (const [name, set] of sets) result[name] = refs.some((ref) => set.has(ref));
  return result;
}
