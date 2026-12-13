import { useState } from "react";
import { FIELD_LABELS, FILTER_FIELDS, type FilterField, type FilterState } from "../lib/types";
import { MultiSelect } from "./MultiSelect";

interface Props {
  state: FilterState;
  options: Record<FilterField, string[]>;
  listNames: string[];
  onChange: (patch: Partial<FilterState>) => void;
  onClear: () => void;
  customText: string;
  customErrors: string[];
  onApplyCustom: (text: string) => void;
}

export function Filters({
  state,
  options,
  listNames,
  onChange,
  onClear,
  customText,
  customErrors,
  onApplyCustom,
}: Props) {
  const [draft, setDraft] = useState(customText);
  const setSelection = (field: FilterField, values: string[]) =>
    onChange({ selections: { ...state.selections, [field]: values } });

  return (
    <div className="filters">
      <section className="filter-group" aria-labelledby="filters-songs">
        <div className="group-head">
          <h2 id="filters-songs">Filters</h2>
          <button type="button" className="link-button" onClick={onClear}>
            Clear all
          </button>
        </div>
        {FILTER_FIELDS.map((field) => (
          <MultiSelect
            key={field}
            label={FIELD_LABELS[field]}
            options={options[field]}
            selected={state.selections[field]}
            onChange={(values) => setSelection(field, values)}
          />
        ))}
        <label className="switch">
          <input
            type="checkbox"
            role="switch"
            checked={state.discsOnly}
            onChange={(event) => onChange({ discsOnly: event.target.checked })}
          />
          <span>Discs only</span>
        </label>
        <label className="switch">
          <input
            type="checkbox"
            role="switch"
            checked={state.view === "stats"}
            onChange={(event) => onChange({ view: event.target.checked ? "stats" : "results" })}
          />
          <span>Show stats</span>
        </label>
      </section>

      <section className="filter-group" aria-labelledby="filters-lists">
        <h2 id="filters-lists">Lists</h2>
        <MultiSelect
          label="Show lists"
          options={listNames}
          selected={state.lists}
          onChange={(lists) => onChange({ lists })}
        />
        <MultiSelect
          label="Filter on"
          options={state.lists}
          selected={state.filterOn}
          onChange={(filterOn) => onChange({ filterOn })}
          placeholder={state.lists.length ? "Any disc" : "Show a list first"}
        />
        <label className="field-label" htmlFor="custom-list">
          Custom list
        </label>
        <textarea
          id="custom-list"
          className="custom-list"
          rows={4}
          placeholder={"One reference per line\n10.04.03 EURO"}
          value={draft}
          spellCheck={false}
          autoCapitalize="off"
          onChange={(event) => setDraft(event.target.value)}
        />
        <div className="custom-actions">
          <button
            type="button"
            className="button"
            disabled={draft === customText}
            onClick={() => onApplyCustom(draft)}
          >
            Apply list
          </button>
          {customText && (
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setDraft("");
                onApplyCustom("");
              }}
            >
              Clear
            </button>
          )}
        </div>
        {customErrors.length > 0 && (
          <ul className="errors" role="alert">
            {customErrors.map((line) => (
              <li key={line}>No match for {line}</li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
