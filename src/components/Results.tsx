import { useVirtualizer, useWindowVirtualizer } from "@tanstack/react-virtual";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useStoredString } from "../hooks";
import type { DiscRow } from "../lib/filter";
import type { Disc, Row, Sort, SortKey } from "../lib/types";

export type ViewRows = { kind: "songs"; rows: Row[] } | { kind: "discs"; rows: DiscRow[] };

export interface Column {
  key: Exclude<SortKey, "default">;
  label: string;
  value: (row: Row | DiscRow) => string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const song = (row: Row | DiscRow) => ("position" in row ? row : null);

const DISC_COLUMNS: Column[] = [
  { key: "series", label: "Series", value: (row) => row.disc.series },
  { key: "country", label: "Country", value: (row) => row.disc.country ?? "" },
  { key: "name", label: "Name", value: (row) => row.disc.name },
  { key: "year", label: "Year", value: (row) => String(row.disc.year ?? "") },
  { key: "month", label: "Month", value: (row) => String(row.disc.month ?? "") },
];
const SONG_COLUMNS: Column[] = [
  { key: "position", label: "Position", value: (row) => song(row)?.position ?? "" },
  { key: "artist", label: "Artist", value: (row) => song(row)?.artist ?? "" },
  { key: "title", label: "Title", value: (row) => song(row)?.title ?? "" },
];

export const columnsFor = (kind: ViewRows["kind"]) =>
  kind === "discs" ? DISC_COLUMNS : [...DISC_COLUMNS, ...SONG_COLUMNS];

export const refsOf = (row: Row | DiscRow) => ("refs" in row ? row.refs : [row.disc.reference]);

interface Props {
  view: ViewRows;
  sets: Map<string, Set<string>>;
  /** Songs the search found, when whole discs are shown; the rest are dimmed. */
  matches: Set<number> | null;
  sort: Sort;
  onSort: (sort: Sort) => void;
  wide: boolean;
}

export function Results(props: Props) {
  if (!props.view.rows.length) {
    return <p className="empty">No discs match these filters.</p>;
  }
  return props.wide ? <Table {...props} /> : <Cards {...props} />;
}

/** Offset of the list from the top of the page, for window virtualizing. */
function useScrollMargin() {
  const ref = useRef<HTMLDivElement>(null);
  const [margin, setMargin] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setMargin(element.getBoundingClientRect().top + window.scrollY);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);
  return [ref, margin] as const;
}

function Badges({ sets, refs }: { sets: Map<string, Set<string>>; refs: string[] }) {
  const names = [...sets]
    .filter(([, set]) => refs.some((ref) => set.has(ref)))
    .map(([name]) => name);
  if (!names.length) return null;
  return (
    <span className="badges">
      {names.map((name) => (
        <span className="badge" key={name}>
          {name}
        </span>
      ))}
    </span>
  );
}

const matchClass = (matches: Set<number> | null, id: number) =>
  matches ? (matches.has(id) ? "match" : "other") : "";

const when = (disc: Disc) =>
  [disc.month ? MONTHS[disc.month - 1] : null, disc.year].filter(Boolean).join(" ");

interface Card {
  key: number;
  disc: Disc;
  refs: string[];
  songs: Row[];
}

/** Phones: one card per disc, its songs listed under it. */
function Cards({ view, sets, matches }: Props) {
  const cards = useMemo(() => {
    const result: Card[] = [];
    if (view.kind === "discs") {
      for (const row of view.rows)
        result.push({ key: row.id, disc: row.disc, refs: row.refs, songs: [] });
      return result;
    }
    // Consecutive songs from the same disc share a card.
    for (const row of view.rows) {
      const last = result.at(-1);
      if (last && last.disc === row.disc) last.songs.push(row);
      else result.push({ key: row.id, disc: row.disc, refs: [row.disc.reference], songs: [row] });
    }
    return result;
  }, [view]);

  const [ref, scrollMargin] = useScrollMargin();
  const virtualizer = useWindowVirtualizer({
    count: cards.length,
    estimateSize: (index) => 72 + cards[index].songs.length * 26,
    overscan: 6,
    scrollMargin,
    getItemKey: (index) => cards[index].key,
  });

  return (
    <div ref={ref} className="cards" style={{ height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map((item) => {
        const card = cards[item.index];
        const { disc } = card;
        return (
          <article
            key={item.key}
            data-index={item.index}
            ref={virtualizer.measureElement}
            className="card"
            style={{ transform: `translateY(${item.start - scrollMargin}px)` }}
          >
            <header className="card-head">
              <h3>{disc.name}</h3>
              <Badges sets={sets} refs={card.refs} />
            </header>
            <p className="card-meta">
              {[disc.series, disc.country, when(disc)].filter(Boolean).join(" · ")}
            </p>
            {card.songs.length > 0 && (
              <ol className="songs">
                {card.songs.map((row) => (
                  <li key={row.id} className={matchClass(matches, row.id)}>
                    <span className="pos">{row.position}</span>
                    <span className="song">
                      <span className="artist">{row.artist}</span>
                      {row.title && <span className="title">{row.title}</span>}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </article>
        );
      })}
    </div>
  );
}

const ROW_HEIGHT = 34;
const COLUMN_WIDTHS: Record<Column["key"], string> = {
  series: "minmax(0, 1fr)",
  country: "minmax(0, 1fr)",
  name: "minmax(0, 1.2fr)",
  year: "3.75rem",
  month: "4.25rem",
  position: "4.5rem",
  artist: "minmax(0, 1.8fr)",
  title: "minmax(0, 2fr)",
};

const WIDTHS_KEY = "laserjuke-column-widths";
const MIN_WIDTH = 48;

/** Column widths the reader dragged, in pixels, kept between visits. */
function useColumnWidths() {
  const [stored, setStored] = useStoredString(WIDTHS_KEY);
  const widths = useMemo(() => {
    try {
      const parsed: unknown = JSON.parse(stored || "{}");
      return parsed && typeof parsed === "object" ? (parsed as Record<string, number>) : {};
    } catch {
      return {};
    }
  }, [stored]);
  const setWidth = (key: string, width: number | null) => {
    const next = { ...widths };
    if (width === null) delete next[key];
    else next[key] = Math.round(width);
    setStored(Object.keys(next).length ? JSON.stringify(next) : "");
  };
  return [widths, setWidth] as const;
}

/** Wider screens: the Streamlit table, sortable by any column, scrolling inside its own box. */
function Table({ view, sets, matches, sort, onSort }: Props) {
  const columns = columnsFor(view.kind);
  const lists = [...sets.keys()];
  const [widths, setWidth] = useColumnWidths();
  const template = [
    ...columns.map((column) =>
      widths[column.key] ? `${widths[column.key]}px` : COLUMN_WIDTHS[column.key],
    ),
    ...lists.map(() => "5rem"),
  ].join(" ");

  // Drag a header's right edge to resize its column; double-click the edge to reset it.
  const startResize = (key: string, event: ReactPointerEvent<HTMLSpanElement>) => {
    event.preventDefault();
    const handle = event.currentTarget;
    const cell = handle.parentElement;
    if (!cell) return;
    const startX = event.clientX;
    const startWidth = cell.getBoundingClientRect().width;
    handle.setPointerCapture(event.pointerId);
    const move = (moveEvent: PointerEvent) =>
      setWidth(key, Math.max(MIN_WIDTH, startWidth + moveEvent.clientX - startX));
    const stop = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", stop);
      handle.removeEventListener("pointercancel", stop);
      document.body.classList.remove("resizing");
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
    document.body.classList.add("resizing");
  };

  const scrollRef = useRef<HTMLDivElement>(null);
  const rows = view.rows;
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });

  const nextSort = (key: Column["key"]): Sort =>
    sort.key !== key
      ? { key, desc: false }
      : sort.desc
        ? { key: "default", desc: false }
        : { key, desc: true };

  return (
    <div ref={scrollRef} className="table" role="table" aria-rowcount={rows.length + 1}>
      <div className="table-head" role="row" style={{ gridTemplateColumns: template }}>
        {columns.map((column) => {
          const sorted = sort.key === column.key;
          return (
            <div
              key={column.key}
              role="columnheader"
              aria-sort={sorted ? (sort.desc ? "descending" : "ascending") : "none"}
            >
              <button type="button" onClick={() => onSort(nextSort(column.key))}>
                {column.label}
                <span className="sort-mark" aria-hidden="true">
                  {sorted ? (sort.desc ? "▼" : "▲") : ""}
                </span>
              </button>
              <span
                className="col-resize"
                aria-hidden="true"
                title="Drag to resize, double-click to reset"
                onPointerDown={(event) => startResize(column.key, event)}
                onDoubleClick={() => setWidth(column.key, null)}
              />
            </div>
          );
        })}
        {lists.map((name) => (
          <div key={name} role="columnheader" className="list-col">
            {name}
          </div>
        ))}
      </div>
      <div className="table-body" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((item) => {
          const row = rows[item.index];
          const refs = refsOf(row);
          // A song row whose disc differs from the row above starts a new disc.
          const discStart =
            view.kind === "songs" && item.index > 0 && rows[item.index - 1].disc !== row.disc;
          return (
            <div
              key={item.key}
              role="row"
              aria-rowindex={item.index + 2}
              className={`table-row ${matchClass(matches, row.id)}${discStart ? " disc-start" : ""}`}
              style={{
                transform: `translateY(${item.start}px)`,
                height: ROW_HEIGHT,
                gridTemplateColumns: template,
              }}
            >
              {columns.map((column) => {
                const value = column.value(row);
                return (
                  <div key={column.key} role="cell" title={value}>
                    {value}
                  </div>
                );
              })}
              {lists.map((name) => {
                const member = refs.some((reference) => sets.get(name)?.has(reference));
                return (
                  <div key={name} role="cell" className="list-col">
                    {member ? <span aria-label="Yes">✓</span> : <span className="sr-only">No</span>}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
