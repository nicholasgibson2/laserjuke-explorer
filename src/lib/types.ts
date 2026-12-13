/** Shape of src/generated/data.json, written by scripts/build-data.mjs. */
export interface RawData {
  /** [series, reference, month, year, name, country] */
  discs: [string, string, number | null, number | null, string, string | null][];
  /** [disc index, position, artist as displayed, title, artists when not just the display name] */
  titles: [number, string | null, string | null, string | null, string[]?][];
  lists: { name: string; refs: string[] }[];
  /** Old artist credits and the single artist each is now spelled as (data/artists.csv). */
  aliases: Record<string, string>;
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
  /** The credit as displayed, e.g. "Dr. Dre feat. Snoop Dogg". */
  artist: string | null;
  /** Each artist in the credit, e.g. ["Dr. Dre", "Snoop Dogg"]; empty without a credit. */
  artists: string[];
  title: string | null;
}

export interface Data {
  discs: Disc[];
  rows: Row[];
  /** Lists from custom_lists/*.csv, by display name. */
  lists: Map<string, Set<string>>;
  aliases: Map<string, string>;
}

export const FILTER_FIELDS = ["series", "country", "artist", "title", "name"] as const;
export type FilterField = (typeof FILTER_FIELDS)[number];

export const FIELD_LABELS: Record<FilterField, string> = {
  series: "Series",
  country: "Country",
  artist: "Artist",
  title: "Title",
  name: "Disc",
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
