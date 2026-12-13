import { describe, expect, it } from "vitest";
import raw from "../generated/data.json";
import {
  cascade,
  discsOnly,
  evaluate,
  loadData,
  rotateAfter,
  search,
  sortRows,
  wholeDiscs,
} from "./filter";
import { normalizeReference, parseCustomList } from "./normalize";
import { computeStats } from "./stats";
import { CUSTOM_LIST, type RawData } from "./types";
import { defaultState, fromQuery, toQuery } from "./url";

const fixture: RawData = {
  discs: [
    ["Laser Juke", "10.04.03.EURO", 3, 1988, "10.04.03.EURO", "Europe"],
    ["Laser Juke", "10.05.01 AU", 5, 1990, "10.05.01 AU", "Australia"],
    ["ETV", "E-1", null, null, "E-1", null],
    ["The Box", "BOX-1", 5, 1990, "Box One", "United States"],
    ["The Box", "BOX-2", 5, 1990, "Box One", "United States"],
  ],
  titles: [
    [0, "A2", "Sting", "Fields Of Gold"],
    [0, "A1", "Pet Shop Boys", "Can You Forgive Her?"],
    [0, "A10", "Abba", "SOS"],
    [1, "A1", "Sting", "Fields Of Gold"],
    [1, "A2", "Madonna", "Vogue"],
    [2, "1", "Madonna", "Vogue"],
    [3, "1", "Prince", "Kiss"],
    [4, "1", "Prince", "Kiss"],
  ],
  lists: [
    { name: "Owned", refs: ["10.04.03.EURO", "E-1"] },
    { name: "Grails", refs: ["10.05.01 AU"] },
  ],
  aliases: {},
};
const data = loadData(fixture);
const none = () => defaultState().selections;

describe("cascade", () => {
  it("offers only values left by earlier selects and prunes stale picks", () => {
    const result = cascade(data.rows, { ...none(), series: ["ETV"], artist: ["Sting", "Madonna"] });
    expect(result.options.series).toEqual(["ETV", "Laser Juke", "The Box"]);
    expect(result.options.country).toEqual([]);
    expect(result.options.artist).toEqual(["Madonna"]);
    expect(result.selections.artist).toEqual(["Madonna"]);
    expect(result.rows.map((row) => row.disc.reference)).toEqual(["E-1"]);
  });

  it("ignores null values in options", () => {
    expect(cascade(data.rows, none()).options.country).toEqual([
      "Australia",
      "Europe",
      "United States",
    ]);
  });

  it("rotates artist options after the last pick", () => {
    expect(rotateAfter(["A", "B", "C", "D"], ["C"])).toEqual(["D", "A", "B", "C"]);
    expect(rotateAfter(["A", "B"], ["Z"])).toEqual(["A", "B"]);
    const result = cascade(data.rows, { ...none(), artist: ["Pet Shop Boys"] });
    expect(result.options.artist).toEqual(["Prince", "Sting", "Abba", "Madonna", "Pet Shop Boys"]);
  });
});

describe("evaluate", () => {
  it("filters on any chosen list and drops lists that are not shown", () => {
    const state = {
      ...defaultState(),
      lists: ["Owned", "Grails", "Missing"],
      filterOn: ["Owned", "Grails"],
    };
    const result = evaluate(data, new Set(), state);
    expect(result.state.lists).toEqual(["Owned", "Grails"]);
    expect(new Set(result.cascade.rows.map((row) => row.disc.reference))).toEqual(
      new Set(["10.04.03.EURO", "10.05.01 AU", "E-1"]),
    );
    const hidden = evaluate(data, new Set(), { ...state, lists: ["Grails"] });
    expect(hidden.state.filterOn).toEqual(["Grails"]);
  });

  it("uses the pasted list as Custom", () => {
    const state = { ...defaultState(), lists: [CUSTOM_LIST], filterOn: [CUSTOM_LIST] };
    const result = evaluate(data, new Set(["BOX-2"]), state);
    expect(result.cascade.rows.map((row) => row.disc.reference)).toEqual(["BOX-2"]);
  });

  it("keeps the same state object when nothing is pruned", () => {
    const state = defaultState();
    expect(evaluate(data, new Set(), state).state).toBe(state);
  });
});

describe("sorting", () => {
  it("sorts year and month descending, then name and position, nulls last", () => {
    const sorted = sortRows(data.rows, { key: "default", desc: false });
    expect(sorted.map((row) => `${row.disc.reference} ${row.position}`)).toEqual([
      "10.05.01 AU A1",
      "10.05.01 AU A2",
      "BOX-1 1",
      "BOX-2 1",
      "10.04.03.EURO A1",
      "10.04.03.EURO A2",
      "10.04.03.EURO A10",
      "E-1 1",
    ]);
  });

  it("sorts by a column with nulls last either way", () => {
    const asc = sortRows(data.rows, { key: "country", desc: false }).map((row) => row.disc.country);
    const desc = sortRows(data.rows, { key: "country", desc: true }).map((row) => row.disc.country);
    expect(asc.at(-1)).toBeNull();
    expect(desc.at(-1)).toBeNull();
    expect(desc[0]).toBe("United States");
  });

  it("collapses songs to discs by series, country, name, year and month", () => {
    const discs = discsOnly(data.rows, { key: "default", desc: false });
    expect(discs.map((disc) => disc.disc.name)).toEqual([
      "10.05.01 AU",
      "Box One",
      "10.04.03.EURO",
      "E-1",
    ]);
    expect(discs[1].refs).toEqual(["BOX-1", "BOX-2"]);
  });
});

describe("search", () => {
  it("matches every word across fields, ignoring case", () => {
    expect(search(data.rows, "sting euro").map((row) => row.id)).toEqual([0]);
    expect(search(data.rows, "  ")).toHaveLength(data.rows.length);
  });

  it("expands matches to every song on their discs, in the order discs first match", () => {
    const matches = search(data.rows, "vogue");
    expect(matches.map((row) => row.id)).toEqual([4, 5]);
    expect(wholeDiscs(data.rows, matches).map((row) => row.id)).toEqual([3, 4, 5]);
    expect(wholeDiscs(data.rows, [])).toEqual([]);
  });
});

describe("normalize", () => {
  const refs = data.discs.map((disc) => disc.reference);
  it("takes the suffix from the disc with the same base", () => {
    expect(normalizeReference(refs, "10.04.03 EURO")).toBe("10.04.03.EURO");
    expect(normalizeReference(refs, "10.05.01")).toBe("10.05.01 AU");
    expect(normalizeReference(refs, "99.99.99 X")).toBe("99.99.99 X");
    expect(normalizeReference(refs, "BOX-1")).toBe("BOX-1");
  });

  it("parses one reference per line and reports misses", () => {
    expect(parseCustomList(data.discs, "10.04.03 EURO\r\n\n BOX-1 \nnope\n10.04.03.EURO")).toEqual({
      refs: ["10.04.03.EURO", "BOX-1"],
      unmatched: ["nope"],
    });
  });
});

describe("stats", () => {
  const stats = computeStats(data.rows, new Map([["Owned", data.lists.get("Owned")!]]));
  it("summarizes songs and discs overall and per list", () => {
    expect(stats.summary.map((row) => [row.label, row.total, ...row.lists])).toEqual([
      ["Unique Artists", 5, 4],
      ["Unique Songs", 5, 4],
      ["Total Songs", 8, 4],
      ["Total Discs", 5, 2],
    ]);
  });

  it("counts discs by country and year, nulls last", () => {
    expect(stats.byCountry.map((row) => [row.country, row.total, ...row.lists])).toEqual([
      ["Australia", 1, 0],
      ["Europe", 1, 1],
      ["United States", 2, 0],
      [null, 1, 1],
    ]);
    expect(stats.byYear.map((row) => [row.year, row.total])).toEqual([
      [1990, 3],
      [1988, 1],
      [null, 1],
    ]);
    expect(stats.byCountryYear[0]).toMatchObject({ country: "Australia", year: 1990 });
  });

  it("ranks with ties sharing the lowest rank", () => {
    expect(stats.artists.map((row) => [row.rank, row.artist, row.count])).toEqual([
      [1, "Madonna", 2],
      [1, "Prince", 2],
      [1, "Sting", 2],
      [4, "Abba", 1],
      [4, "Pet Shop Boys", 1],
    ]);
    expect(stats.songs[0]).toEqual({ rank: 1, artist: "Madonna", title: "Vogue", count: 2 });
  });
});

describe("artists", () => {
  const collabs = loadData({
    discs: [["Laser Juke", "LJ-1", 1, 2000, "LJ-1", "Europe"]],
    titles: [
      [0, "1", "Dr. Dre feat. Snoop Dogg", "Still D.R.E.", ["Dr. Dre", "Snoop Dogg"]],
      [0, "2", "Snoop Dogg", "Gin and Juice"],
      [0, "3", "*NSYNC", "Bye Bye Bye"],
      [0, "4", null, "Untitled"],
    ],
    lists: [],
    aliases: { "N-Sync": "*NSYNC" },
  });

  it("offers and matches each artist of a collab", () => {
    expect(collabs.rows[1].artists).toEqual(["Snoop Dogg"]);
    expect(collabs.rows[3].artists).toEqual([]);
    expect(cascade(collabs.rows, none()).options.artist).toEqual([
      "*NSYNC",
      "Dr. Dre",
      "Snoop Dogg",
    ]);
    const result = cascade(collabs.rows, { ...none(), artist: ["Snoop Dogg"] });
    expect(result.rows.map((row) => row.title)).toEqual(["Still D.R.E.", "Gin and Juice"]);
    expect(result.options.title).toEqual(["Gin and Juice", "Still D.R.E."]);
  });

  it("moves picks made under an old spelling to the new one", () => {
    const state = { ...defaultState(), lists: [], selections: { ...none(), artist: ["N-Sync"] } };
    const result = evaluate(collabs, new Set(), state);
    expect(result.state.selections.artist).toEqual(["*NSYNC"]);
    expect(result.cascade.rows.map((row) => row.title)).toEqual(["Bye Bye Bye"]);
  });

  it("counts each artist in the stats", () => {
    const stats = computeStats(collabs.rows, new Map());
    expect(stats.summary[0]).toMatchObject({ label: "Unique Artists", total: 4 });
    expect(stats.artists[0]).toEqual({ rank: 1, artist: "Snoop Dogg", count: 2 });
    expect(stats.songs.find((song) => song.title === "Still D.R.E.")?.artist).toBe(
      "Dr. Dre feat. Snoop Dogg",
    );
  });
});

describe("url", () => {
  it("round-trips state, including values with commas", () => {
    const state = {
      ...defaultState(),
      lists: [],
      selections: { ...none(), artist: ["Earth, Wind & Fire", "Sting"] },
      query: "gold",
      discsOnly: true,
      wholeDiscs: true,
      view: "stats" as const,
      sort: { key: "artist" as const, desc: true },
    };
    expect(fromQuery(toQuery(state))).toEqual(state);
    expect(toQuery(defaultState())).toBe("");
    expect(fromQuery("").lists).toEqual(["Owned"]);
  });
});

describe("real data", () => {
  it("loads and every list reference is a string", () => {
    const real = loadData(raw as unknown as RawData);
    expect(real.rows.length).toBeGreaterThan(10000);
    expect(real.lists.has("Owned")).toBe(true);
    expect(real.aliases.get("N-Sync")).toBe("*NSYNC");
    expect(real.rows.every((row) => row.artists.every((name) => name && !name.includes("|")))).toBe(
      true,
    );
  });
});
