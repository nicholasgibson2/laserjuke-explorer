// Filter state <-> query string, so a view can be bookmarked, shared and reloaded.
import { DEFAULT_LISTS, FILTER_FIELDS, type FilterState, type SortKey } from "./types";

const SORT_KEYS: SortKey[] = [
  "default",
  "series",
  "country",
  "name",
  "year",
  "month",
  "position",
  "artist",
  "title",
];

export function defaultState(): FilterState {
  return {
    lists: [...DEFAULT_LISTS],
    filterOn: [],
    selections: { series: [], country: [], artist: [], title: [], name: [] },
    query: "",
    discsOnly: false,
    wholeDiscs: false,
    view: "results",
    sort: { key: "default", desc: false },
  };
}

// Values can hold commas ("Earth, Wind & Fire"), so each one is its own parameter.
const values = (params: URLSearchParams, key: string) => params.getAll(key).filter(Boolean);

export function fromQuery(search: string): FilterState {
  const params = new URLSearchParams(search);
  const state = defaultState();
  // An empty `lists=` means none were chosen; no parameter means the default.
  if (params.has("lists")) state.lists = values(params, "lists");
  state.filterOn = values(params, "on");
  for (const field of FILTER_FIELDS) state.selections[field] = values(params, field);
  state.query = params.get("q") ?? "";
  state.discsOnly = params.get("discs") === "1";
  state.wholeDiscs = params.get("whole") === "1";
  state.view = params.get("view") === "stats" ? "stats" : "results";
  const sort = params.get("sort") as SortKey | null;
  if (sort && SORT_KEYS.includes(sort))
    state.sort = { key: sort, desc: params.get("desc") === "1" };
  return state;
}

export function toQuery(state: FilterState): string {
  const params = new URLSearchParams();
  const lists = state.lists.join("\n");
  if (lists !== DEFAULT_LISTS.join("\n")) {
    if (state.lists.length) state.lists.forEach((name) => params.append("lists", name));
    else params.set("lists", "");
  }
  state.filterOn.forEach((name) => params.append("on", name));
  for (const field of FILTER_FIELDS)
    state.selections[field].forEach((value) => params.append(field, value));
  if (state.query) params.set("q", state.query);
  if (state.discsOnly) params.set("discs", "1");
  if (state.wholeDiscs) params.set("whole", "1");
  if (state.view === "stats") params.set("view", "stats");
  if (state.sort.key !== "default") {
    params.set("sort", state.sort.key);
    if (state.sort.desc) params.set("desc", "1");
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}
