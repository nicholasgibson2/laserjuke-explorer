import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Filters } from "./components/Filters";
import { columnsFor, refsOf, Results, type ViewRows } from "./components/Results";
import { StatsView } from "./components/StatsView";
import { useMediaQuery, useStoredString } from "./hooks";
import { discsOnly, evaluate, listNames, search, sortRows, wholeDiscs } from "./lib/filter";
import { parseCustomList } from "./lib/normalize";
import { computeStats } from "./lib/stats";
import { CUSTOM_LIST, FILTER_FIELDS, type Data, type FilterState, type SortKey } from "./lib/types";
import { defaultState, fromQuery, toQuery } from "./lib/url";

const CUSTOM_KEY = "laserjuke-custom-list";
// Desktop filter sidebar, closed until opened.
const SIDEBAR_KEY = "laserjuke-filters-open";

const SORT_LABELS: Record<SortKey, string> = {
  default: "Newest first",
  series: "Series",
  country: "Country",
  name: "Name",
  year: "Year",
  month: "Month",
  position: "Position",
  artist: "Artist",
  title: "Title",
};

function csvCell(value: string) {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function download(view: ViewRows, sets: Map<string, Set<string>>, matches: Set<number> | null) {
  const columns = columnsFor(view.kind);
  const lists = [...sets];
  const lines = [
    [
      ...columns.map((column) => column.label),
      ...lists.map(([name]) => name),
      ...(matches ? ["Match"] : []),
    ],
  ];
  for (const row of view.rows) {
    const refs = refsOf(row);
    lines.push([
      ...columns.map((column) => column.value(row)),
      ...lists.map(([, set]) => (refs.some((ref) => set.has(ref)) ? "true" : "false")),
      ...(matches ? [matches.has(row.id) ? "true" : "false"] : []),
    ]);
  }
  const blob = new Blob([lines.map((line) => line.map(csvCell).join(",")).join("\n")], {
    type: "text/csv",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "laserjuke-explorer.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

export function App({ data }: { data: Data }) {
  // Sidebar from 1024px; the table needs more room beside it than cards do.
  const wide = useMediaQuery("(min-width: 1024px)");
  const table = useMediaQuery("(min-width: 1280px)");
  const names = useMemo(() => listNames(data), [data]);

  const [customText, setCustomText] = useStoredString(CUSTOM_KEY);
  const custom = useMemo(() => parseCustomList(data.discs, customText), [data, customText]);
  const customSet = useMemo(() => new Set(custom.refs), [custom]);

  const [state, setState] = useState<FilterState>(
    () => evaluate(data, customSet, fromQuery(window.location.search)).state,
  );
  const update = useCallback(
    (patch: Partial<FilterState>, set = customSet) =>
      setState((previous) => evaluate(data, set, { ...previous, ...patch }).state),
    [data, customSet],
  );

  const [sheetOpen, setSheetOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useStoredString(SIDEBAR_KEY);
  const sidebar = wide && sidebarOpen === "1";
  const toolbarRef = useRef<HTMLDivElement>(null);

  // The table header sticks just under the toolbar, whose height depends on wrapping.
  useEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar) return;
    const observer = new ResizeObserver(() =>
      document.documentElement.style.setProperty("--toolbar-height", `${toolbar.offsetHeight}px`),
    );
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const query = toQuery(state);
    window.history.replaceState(null, "", query || window.location.pathname);
  }, [state]);

  useEffect(() => {
    if (!sheetOpen || wide) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setSheetOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.classList.add("locked");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("locked");
    };
  }, [sheetOpen, wide]);

  const evaluated = useMemo(() => evaluate(data, customSet, state), [data, customSet, state]);
  const query = useDeferredValue(state.query);
  const rows = useMemo(() => search(evaluated.cascade.rows, query), [evaluated, query]);
  // All tracks: every song on the discs the search found, the found ones highlighted.
  const canExpand = query.trim() !== "" && !state.discsOnly;
  const expanded = canExpand && state.wholeDiscs;
  const matches = useMemo(
    () => (expanded ? new Set(rows.map((row) => row.id)) : null),
    [expanded, rows],
  );
  const view: ViewRows = useMemo(
    () =>
      state.discsOnly
        ? { kind: "discs", rows: discsOnly(rows, state.sort) }
        : {
            kind: "songs",
            rows: sortRows(expanded ? wholeDiscs(data.rows, rows) : rows, state.sort),
          },
    [data, rows, expanded, state.discsOnly, state.sort],
  );
  const stats = useMemo(
    () => (state.view === "stats" ? computeStats(rows, evaluated.sets) : null),
    [state.view, rows, evaluated.sets],
  );
  const discCount = useMemo(() => new Set(rows.map((row) => row.disc.reference)).size, [rows]);

  const activeFilters =
    FILTER_FIELDS.reduce((sum, field) => sum + state.selections[field].length, 0) +
    state.filterOn.length +
    (state.discsOnly ? 1 : 0);

  const applyCustom = (text: string) => {
    setCustomText(text);
    const set = new Set(parseCustomList(data.discs, text).refs);
    const lists =
      text && !state.lists.includes(CUSTOM_LIST) ? [...state.lists, CUSTOM_LIST] : state.lists;
    update({ lists }, set);
  };

  const clear = () => {
    const fresh = defaultState();
    update({ filterOn: [], selections: fresh.selections, discsOnly: false, query: "" });
  };

  const filters = (
    <Filters
      state={state}
      options={evaluated.cascade.options}
      listNames={names}
      onChange={update}
      onClear={clear}
      customText={customText}
      customErrors={custom.unmatched}
      onApplyCustom={applyCustom}
    />
  );

  const summary = `${rows.length.toLocaleString()} ${rows.length === 1 ? "song" : "songs"} · ${discCount.toLocaleString()} ${discCount === 1 ? "disc" : "discs"}`;
  const sortKeys = (Object.keys(SORT_LABELS) as SortKey[]).filter(
    (key) => !state.discsOnly || !["position", "artist", "title"].includes(key),
  );

  return (
    <div className="app">
      <header className="masthead">
        <img src="/laserjuke.webp" alt="Laser Juke Explorer" width={936} height={180} />
      </header>
      <div className={sidebar ? "layout" : "layout full"}>
        {sidebar && (
          <aside className="sidebar" id="filters-panel" aria-label="Filters">
            {filters}
          </aside>
        )}
        <main className="main">
          <div className="toolbar" ref={toolbarRef}>
            <div className="search">
              <input
                type="search"
                aria-label="Search artists, songs and discs"
                placeholder="Search artists, songs, discs"
                value={state.query}
                enterKeyHint="search"
                onChange={(event) => update({ query: event.target.value })}
              />
            </div>
            {wide ? (
              <button
                type="button"
                className="button menu-button"
                aria-label="Filters"
                aria-controls="filters-panel"
                aria-expanded={sidebar}
                title={sidebar ? "Hide filters" : "Show filters"}
                onClick={() => setSidebarOpen(sidebar ? "" : "1")}
              >
                <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
                  <path
                    d="M3 5h14M3 10h14M3 15h14"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                {activeFilters > 0 && <span className="pill">{activeFilters}</span>}
              </button>
            ) : (
              <button
                type="button"
                className="button filters-button"
                aria-haspopup="dialog"
                aria-expanded={sheetOpen}
                onClick={() => setSheetOpen(true)}
              >
                Filters{activeFilters > 0 && <span className="pill">{activeFilters}</span>}
              </button>
            )}
          </div>

          <div className="summary-bar">
            <p className="summary" aria-live="polite">
              {summary}
            </p>
            {state.view === "stats" ? (
              <div className="summary-actions">
                <button
                  type="button"
                  className="link-button"
                  onClick={() => update({ view: "results" })}
                >
                  Back to results
                </button>
              </div>
            ) : (
              <div className="summary-actions">
                {canExpand && (
                  <label className="switch small">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={state.wholeDiscs}
                      onChange={(event) => update({ wholeDiscs: event.target.checked })}
                    />
                    <span>All tracks</span>
                  </label>
                )}
                {!table && (
                  <label className="sort-select">
                    <span className="sr-only">Sort by</span>
                    <select
                      value={`${state.sort.key}:${state.sort.desc ? "desc" : "asc"}`}
                      onChange={(event) => {
                        const [key, dir] = event.target.value.split(":");
                        update({ sort: { key: key as SortKey, desc: dir === "desc" } });
                      }}
                    >
                      {sortKeys.flatMap((key) =>
                        key === "default"
                          ? [
                              <option key={key} value="default:asc">
                                {SORT_LABELS[key]}
                              </option>,
                            ]
                          : [
                              <option key={`${key}:asc`} value={`${key}:asc`}>
                                {SORT_LABELS[key]} ↑
                              </option>,
                              <option key={`${key}:desc`} value={`${key}:desc`}>
                                {SORT_LABELS[key]} ↓
                              </option>,
                            ],
                      )}
                    </select>
                  </label>
                )}
                {wide && (
                  <button
                    type="button"
                    className="link-button"
                    disabled={!view.rows.length}
                    onClick={() => download(view, evaluated.sets, matches)}
                  >
                    Download CSV
                  </button>
                )}
              </div>
            )}
          </div>

          {stats ? (
            <StatsView stats={stats} />
          ) : (
            <Results
              view={view}
              sets={evaluated.sets}
              matches={matches}
              sort={state.sort}
              onSort={(sort) => update({ sort })}
              wide={table}
            />
          )}
        </main>
      </div>

      {!wide && sheetOpen && (
        <div className="sheet-backdrop" onClick={() => setSheetOpen(false)}>
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Filters"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sheet-body">{filters}</div>
            <div className="sheet-foot">
              <button type="button" className="button primary" onClick={() => setSheetOpen(false)}>
                Show {summary}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
