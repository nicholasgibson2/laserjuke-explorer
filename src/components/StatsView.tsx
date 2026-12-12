import { useState, type ReactNode } from "react";
import type { Count, Ranked, Stats } from "../lib/stats";

const n = (value: number) => value.toLocaleString();
const PREVIEW = 100;

interface TableProps<T> {
  caption: string;
  head: string[];
  rows: T[];
  cells: (row: T) => ReactNode[];
  /** Columns after this many are numbers. */
  textColumns: number;
}

function StatTable<T>({ caption, head, rows, cells, textColumns }: TableProps<T>) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, PREVIEW);
  return (
    <div className="stat-table">
      <h3>{caption}</h3>
      <div className="stat-scroll">
        <table>
          <thead>
            <tr>
              {head.map((label, i) => (
                <th key={label} scope="col" className={i >= textColumns ? "num" : undefined}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, index) => (
              <tr key={index}>
                {cells(row).map((cell, i) => (
                  <td key={i} className={i >= textColumns ? "num" : undefined}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > PREVIEW && (
        <button type="button" className="link-button" onClick={() => setAll(!all)}>
          {all ? `Show top ${PREVIEW}` : `Show all ${n(rows.length)}`}
        </button>
      )}
    </div>
  );
}

export function StatsView({ stats }: { stats: Stats }) {
  const listHead = stats.lists;
  const countCells = (keys: (row: Count) => ReactNode[]) => (row: Count) => [
    ...keys(row),
    n(row.total),
    ...row.lists.map(n),
  ];
  const rankCells = (row: Ranked, title: boolean) => [
    row.rank,
    row.artist ?? "—",
    ...(title ? [row.title ?? "—"] : []),
    n(row.count),
  ];

  return (
    <div className="stats">
      <section aria-labelledby="stats-discs">
        <h2 id="stats-discs">Discs</h2>
        <StatTable
          caption="Summary"
          head={["Statistic", "Total", ...listHead]}
          rows={stats.summary}
          cells={(row) => [row.label, n(row.total), ...row.lists.map(n)]}
          textColumns={1}
        />
        <div className="stat-grid three">
          <StatTable
            caption="By country"
            head={["Country", "Total", ...listHead]}
            rows={stats.byCountry}
            cells={countCells((row) => [row.country ?? "—"])}
            textColumns={1}
          />
          <StatTable
            caption="By year"
            head={["Year", "Total", ...listHead]}
            rows={stats.byYear}
            cells={countCells((row) => [row.year ?? "—"])}
            textColumns={1}
          />
          <StatTable
            caption="By country and year"
            head={["Country", "Year", "Total", ...listHead]}
            rows={stats.byCountryYear}
            cells={countCells((row) => [row.country ?? "—", row.year ?? "—"])}
            textColumns={2}
          />
        </div>
      </section>
      <section aria-labelledby="stats-songs">
        <h2 id="stats-songs">Artists and songs</h2>
        <div className="stat-grid two">
          <StatTable
            caption="Top artists"
            head={["Rank", "Artist", "Songs"]}
            rows={stats.artists}
            cells={(row) => rankCells(row, false)}
            textColumns={2}
          />
          <StatTable
            caption="Top songs"
            head={["Rank", "Artist", "Song", "Count"]}
            rows={stats.songs}
            cells={(row) => rankCells(row, true)}
            textColumns={3}
          />
        </div>
      </section>
    </div>
  );
}
