/** Shape of src/generated/data.json, written by scripts/build-data.mjs. */
export interface RawData {
  /** [series, reference, month, year, name, country] */
  discs: [string, string, number | null, number | null, string, string | null][];
  /** [disc index, position, artist, title] */
  titles: [number, string | null, string | null, string | null][];
  lists: { name: string; refs: string[] }[];
}

export interface Disc {
  series: string;
  reference: string;
  month: number | null;
  year: number | null;
  name: string;
  country: string | null;
}

/** One song on one disc: a row of the Streamlit table. */
export interface Row {
  id: number;
  disc: Disc;
  position: string | null;
  artist: string | null;
  title: string | null;
}

export interface Data {
  discs: Disc[];
  rows: Row[];
  /** Lists from custom_lists/*.csv, by display name. */
  lists: Map<string, Set<string>>;
}

export const FILTER_FIELDS = ["series", "country", "artist", "title", "name"] as const;
export type FilterField = (typeof FILTER_FIELDS)[number];

export const FIELD_LABELS: Record<FilterField, string> = {
  series: "Series",
  country: "Country",
  artist: "Artist",
  title: "Title",
  name: "Name",
};

/** The pasted list, always offered next to the file lists. */
export const CUSTOM_LIST = "Custom";
export const DEFAULT_LISTS = ["Owned"];

export type SortKey =
  "default" | "series" | "country" | "name" | "year" | "month" | "position" | "artist" | "title";

export interface Sort {
  key: SortKey;
  desc: boolean;
}

export interface FilterState {
  /** Lists shown as columns (the sidebar "Lists" select). */
  lists: string[];
  /** Lists rows must belong to, any of them ("Filter On"). */
  filterOn: string[];
  selections: Record<FilterField, string[]>;
  query: string;
  discsOnly: boolean;
  /** With a search, also list the other songs on each matching disc. */
  wholeDiscs: boolean;
  view: "results" | "stats";
  sort: Sort;
}
