// Pasted custom lists, ported from normalize.py and `paste_custom_list` in app.py.
import type { Disc } from "./types";

const PATTERN = /^(\d{2}\.\d{2}\.\d+)(.*)$/;

/**
 * Laser Juke references are written with varying suffixes ("10.04.03 EURO", "10.04.03.EURO");
 * use the suffix of the first disc that shares the "10.04.03" base.
 */
export function normalizeReference(references: string[], reference: string): string {
  const match = PATTERN.exec(reference);
  if (!match) return reference;
  const base = match[1];
  const found = references.find((ref) => ref.startsWith(base));
  return found === undefined ? reference : base + found.slice(base.length);
}

export interface ParsedList {
  refs: string[];
  /** Lines that match no disc, as typed. */
  unmatched: string[];
}

/** One reference per line; blank lines are skipped. */
export function parseCustomList(discs: Disc[], text: string): ParsedList {
  const references = discs.map((disc) => disc.reference);
  const known = new Set(references);
  const refs = new Set<string>();
  const unmatched: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const reference = line.trim();
    if (!reference) continue;
    const normalized = normalizeReference(references, reference);
    if (known.has(normalized)) refs.add(normalized);
    else unmatched.push(reference);
  }
  return { refs: [...refs], unmatched };
}
