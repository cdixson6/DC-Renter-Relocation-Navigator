import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import type { WorkArea } from "../engine";

interface WorkAreaComboboxProps {
  id: string;
  label: string;
  workAreas: WorkArea[];
  value: string;
  onChange: (workAreaId: string) => void;
}

export function WorkAreaCombobox({ id, label, workAreas, value, onChange }: WorkAreaComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedArea = useMemo(
    () => workAreas.find((w) => w.id === value) ?? null,
    [workAreas, value]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  // Keep input text synced with selected item when closed
  const displayValue = isOpen ? query : selectedArea?.name ?? "";

  // Group and order: "named" first, then "station", then "zip"
  const orderedAreas = useMemo(() => {
    const named = workAreas.filter((w) => w.kind === "named");
    const stations = workAreas.filter((w) => w.kind === "station");
    const zips = workAreas.filter((w) => w.kind === "zip");
    return [...named, ...stations, ...zips];
  }, [workAreas]);

  const filteredAreas = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orderedAreas;
    return orderedAreas.filter(
      (w) => w.name.toLowerCase().includes(q) || w.id.toLowerCase().includes(q)
    );
  }, [orderedAreas, query]);

  const namedFiltered = useMemo(
    () => filteredAreas.filter((w) => w.kind === "named"),
    [filteredAreas]
  );
  const stationFiltered = useMemo(
    () => filteredAreas.filter((w) => w.kind === "station"),
    [filteredAreas]
  );
  const zipFiltered = useMemo(
    () => filteredAreas.filter((w) => w.kind === "zip"),
    [filteredAreas]
  );

  // Flat list in visual order for keyboard navigation
  const flatOptions = useMemo(
    () => [...namedFiltered, ...stationFiltered, ...zipFiltered],
    [namedFiltered, stationFiltered, zipFiltered]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query, isOpen]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function openDropdown() {
    setIsOpen(true);
    setQuery("");
  }

  function selectOption(area: WorkArea) {
    onChange(area.id);
    setIsOpen(false);
    setQuery("");
  }

  function handleClear() {
    onChange("");
    setQuery("");
    setIsOpen(true);
    inputRef.current?.focus();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      openDropdown();
      return;
    }

    if (!isOpen) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (flatOptions.length ? (prev + 1) % flatOptions.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        flatOptions.length ? (prev - 1 + flatOptions.length) % flatOptions.length : 0
      );
    } else if (e.key === "Enter") {
      if (flatOptions[activeIndex]) {
        e.preventDefault();
        selectOption(flatOptions[activeIndex]);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setIsOpen(false);
      setQuery("");
    } else if (e.key === "Tab") {
      setIsOpen(false);
      setQuery("");
    }
  }

  const activeOption = isOpen && flatOptions[activeIndex] ? flatOptions[activeIndex] : null;

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="block text-sm font-semibold text-slate-800 mb-1.5">
        {label}
      </label>
      <div className="relative flex items-center">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
        />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={activeOption ? `${listboxId}-${activeOption.id}` : undefined}
          placeholder="Search work area or ZIP code..."
          value={displayValue}
          onFocus={() => {
            if (!isOpen) openDropdown();
          }}
          onChange={(e) => {
            if (!isOpen) setIsOpen(true);
            setQuery(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          className="w-full min-h-[44px] rounded-md border border-slate-300 bg-white pl-9 pr-16 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear selected work area"
              className="flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => (isOpen ? setIsOpen(false) : openDropdown())}
            aria-label={isOpen ? "Close work area list" : "Open work area list"}
            tabIndex={-1}
            className="flex h-8 w-8 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={label}
          className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg"
        >
          {flatOptions.length === 0 ? (
            <div className="px-3 py-3 text-sm text-slate-500">
              No matching work areas or ZIP codes.
            </div>
          ) : (
            <>
              {namedFiltered.length > 0 && (
                <div role="group" aria-label="Named work areas">
                  <div className="px-3 py-1.5 text-xs font-semibold text-slate-500 bg-slate-50 border-b border-slate-100">
                    Named work areas
                  </div>
                  {namedFiltered.map((area) => {
                    const idx = flatOptions.indexOf(area);
                    const isSelected = area.id === value;
                    const isHighlighted = idx === activeIndex;
                    return (
                      <div
                        key={area.id}
                        id={`${listboxId}-${area.id}`}
                        role="option"
                        aria-selected={isSelected}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          selectOption(area);
                        }}
                        onMouseEnter={() => setActiveIndex(idx)}
                        className={`cursor-pointer px-3 py-2.5 text-sm min-h-[40px] flex items-center justify-between ${
                          isHighlighted
                            ? "bg-teal-50 text-teal-900"
                            : isSelected
                              ? "bg-slate-50 font-medium text-slate-900"
                              : "text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <span>{area.name}</span>
                        {isSelected && (
                          <span className="text-xs font-semibold text-teal-700 ml-2 shrink-0">
                            Selected
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {stationFiltered.length > 0 && (
                <div role="group" aria-label="Metro stations">
                  <div className="px-3 py-1.5 text-xs font-semibold text-slate-500 bg-slate-50 border-y border-slate-100">
                    Metro stations
                  </div>
                  {stationFiltered.map((area) => {
                    const idx = flatOptions.indexOf(area);
                    const isSelected = area.id === value;
                    const isHighlighted = idx === activeIndex;
                    return (
                      <div
                        key={area.id}
                        id={`${listboxId}-${area.id}`}
                        role="option"
                        aria-selected={isSelected}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          selectOption(area);
                        }}
                        onMouseEnter={() => setActiveIndex(idx)}
                        className={`cursor-pointer px-3 py-2.5 text-sm min-h-[40px] flex items-center justify-between ${
                          isHighlighted
                            ? "bg-teal-50 text-teal-900"
                            : isSelected
                              ? "bg-slate-50 font-medium text-slate-900"
                              : "text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <span>{area.name}</span>
                        {isSelected && (
                          <span className="text-xs font-semibold text-teal-700 ml-2 shrink-0">
                            Selected
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {zipFiltered.length > 0 && (
                <div role="group" aria-label="ZIP codes">
                  <div className="px-3 py-1.5 text-xs font-semibold text-slate-500 bg-slate-50 border-y border-slate-100">
                    ZIP codes
                  </div>
                  {zipFiltered.map((area) => {
                    const idx = flatOptions.indexOf(area);
                    const isSelected = area.id === value;
                    const isHighlighted = idx === activeIndex;
                    return (
                      <div
                        key={area.id}
                        id={`${listboxId}-${area.id}`}
                        role="option"
                        aria-selected={isSelected}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          selectOption(area);
                        }}
                        onMouseEnter={() => setActiveIndex(idx)}
                        className={`cursor-pointer px-3 py-2.5 text-sm min-h-[40px] flex items-center justify-between ${
                          isHighlighted
                            ? "bg-teal-50 text-teal-900"
                            : isSelected
                              ? "bg-slate-50 font-medium text-slate-900"
                              : "text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <span>{area.name}</span>
                        {isSelected && (
                          <span className="text-xs font-semibold text-teal-700 ml-2 shrink-0">
                            Selected
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
