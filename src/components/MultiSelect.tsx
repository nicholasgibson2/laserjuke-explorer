import { useVirtualizer } from "@tanstack/react-virtual";
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

interface Props {
  label: string;
  options: string[];
  selected: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
}

const OPTION_HEIGHT = 40;

/** A searchable multi-select with chips; picked values leave the option list. */
export function MultiSelect({
  label,
  options,
  selected,
  onChange,
  placeholder = "Choose…",
}: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const available = useMemo(() => {
    const picked = new Set(selected);
    const needle = query.trim().toLowerCase();
    return options.filter(
      (option) => !picked.has(option) && (!needle || option.toLowerCase().includes(needle)),
    );
  }, [options, selected, query]);

  const virtualizer = useVirtualizer({
    count: available.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => OPTION_HEIGHT,
    overscan: 8,
  });

  const activeIndex = Math.min(active, available.length - 1);
  const optionId = (index: number) => `${id}-option-${index}`;

  const pick = (value: string) => {
    onChange([...selected, value]);
    setQuery("");
    inputRef.current?.focus();
  };
  const remove = (value: string) => onChange(selected.filter((item) => item !== value));
  const move = (index: number) => {
    const next = Math.max(0, Math.min(index, available.length - 1));
    setActive(next);
    virtualizer.scrollToIndex(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (!open) setOpen(true);
        else move(activeIndex + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        move(activeIndex - 1);
        break;
      case "Enter":
        if (open && available[activeIndex] !== undefined) {
          event.preventDefault();
          pick(available[activeIndex]);
        }
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
        }
        break;
      case "Backspace":
        if (!query && selected.length) remove(selected[selected.length - 1]);
        break;
    }
  };

  return (
    <div className="ms">
      <div className="field-label">
        <label htmlFor={`${id}-input`}>{label}</label>
        {options.length > 0 && (
          <span
            className="count"
            title={`${options.length.toLocaleString()} ${options.length === 1 ? "option" : "options"}`}
          >
            {options.length.toLocaleString()}
          </span>
        )}
      </div>
      <div className="ms-control" onClick={() => inputRef.current?.focus()}>
        {selected.map((value) => (
          <span className="chip" key={value}>
            <span className="chip-text">{value}</span>
            <button
              type="button"
              className="chip-remove"
              aria-label={`Remove ${value}`}
              onClick={(event) => {
                event.stopPropagation();
                remove(value);
              }}
            >
              ×
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          id={`${id}-input`}
          className="ms-input"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="done"
          placeholder={selected.length ? "" : placeholder}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
            listRef.current?.scrollTo({ top: 0 });
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        {selected.length > 0 && (
          <button
            type="button"
            className="ms-clear"
            aria-label={`Clear ${label}`}
            onClick={(event) => {
              event.stopPropagation();
              onChange([]);
            }}
          >
            ×
          </button>
        )}
      </div>
      {open && (
        <div
          ref={listRef}
          id={`${id}-list`}
          className="ms-list"
          role="listbox"
          aria-label={label}
          aria-multiselectable="true"
          // Keep focus in the input so a tap picks instead of closing the list.
          onMouseDown={(event) => event.preventDefault()}
        >
          {available.length === 0 ? (
            <div className="ms-empty">{options.length ? "No matches" : "No options"}</div>
          ) : (
            <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
              {virtualizer.getVirtualItems().map((item) => (
                <div
                  key={item.key}
                  id={optionId(item.index)}
                  role="option"
                  aria-selected={false}
                  className={`ms-option${item.index === activeIndex ? " active" : ""}`}
                  style={{ height: OPTION_HEIGHT, transform: `translateY(${item.start}px)` }}
                  onMouseEnter={() => setActive(item.index)}
                  onClick={() => pick(available[item.index])}
                >
                  {available[item.index]}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
