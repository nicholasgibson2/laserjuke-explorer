// Turns data/*.csv and custom_lists/*.csv into src/generated/data.json for the app.
// The CSVs stay the source of truth; run with `npm run data` (dev and build run it too).
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "csv-parse/sync";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "src/generated/data.json");

const read = (path) =>
  parse(readFileSync(path, "utf8"), {
    columns: true,
    bom: true,
    skip_empty_lines: true,
    relax_column_count: true,
  });
// Polars reads empty cells as null.
const text = (value) => (value === undefined || value === "" ? null : value);
const int = (value) => (text(value) === null ? null : Math.trunc(Number(value)));
// Like polars `.unique()`: drop rows that repeat every column.
const unique = (rows) => {
  const seen = new Set();
  return rows.filter((row) => {
    const key = JSON.stringify(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const discs = unique(read(join(root, "data/discs.csv"))).map((row) => [
  row.SERIES,
  row.REFERENCE,
  int(row.MONTH),
  int(row.YEAR),
  text(row.NAME) ?? row.REFERENCE,
  text(row.COUNTRY),
]);
const discIndex = new Map(discs.map((disc, i) => [disc[1], i]));

// data/artists.csv: credits that need a cleaner display name or several artists ("|"-separated).
const artistMap = new Map(
  read(join(root, "data/artists.csv")).map((row) => [
    row.CREDIT,
    { display: row.DISPLAY, artists: row.ARTISTS.split("|") },
  ]),
);
// An old solo credit that now has another spelling, so bookmarked picks still work.
const aliases = Object.fromEntries(
  [...artistMap]
    .filter(([, { artists }]) => artists.length === 1)
    .map(([credit, { artists }]) => [credit, artists[0]]),
);

// Inner join on REFERENCE, as the Streamlit app did: titles need a disc and discs need titles.
const titles = [];
for (const row of unique(read(join(root, "data/titles.csv")))) {
  const disc = discIndex.get(row.REFERENCE);
  if (disc === undefined) continue;
  const credit = text(row.ARTIST);
  const mapped = credit === null ? undefined : artistMap.get(credit);
  const title = [disc, text(row.POSITION), mapped?.display ?? credit, text(row.TITLE)];
  // The artist list is left out when it is just the display name.
  if (mapped && (mapped.artists.length > 1 || mapped.artists[0] !== mapped.display)) {
    title.push(mapped.artists);
  }
  titles.push(title);
}

// "original_collection.csv" -> "Original Collection"
const listName = (file) =>
  basename(file, ".csv")
    .replace(/_/g, " ")
    .replace(/\w\S*/g, (word) => word[0].toUpperCase() + word.slice(1).toLowerCase());

const lists = readdirSync(join(root, "custom_lists"))
  .filter((file) => file.endsWith(".csv"))
  .sort()
  .map((file) => ({
    name: listName(file),
    refs: [...new Set(read(join(root, "custom_lists", file)).map((row) => row.REFERENCE))],
  }));

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ discs, titles, lists, aliases }));
console.log(`data.json: ${discs.length} discs, ${titles.length} titles, ${lists.length} lists`);
