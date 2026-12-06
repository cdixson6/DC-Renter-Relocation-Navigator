import { type FormEvent } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  checkRent,
  INCOME_RANGES,
  type BR,
  type IncomeRangeId,
  type RentCheckResult,
} from "../engine";
import type { AppDataset } from "../types";
import { RentCheckResultView } from "./RentCheckResultView";

export interface InlineRentCheckState {
  open: boolean;
  rent: string;
  utilitiesIncluded: boolean;
  utilitiesEstimate: string;
  listingTextOpen: boolean;
  listingText: string;
  errors: string[];
  result: RentCheckResult | null;
}

export function createEmptyInlineRentCheckState(open = false): InlineRentCheckState {
  return {
    open,
    rent: "",
    utilitiesIncluded: false,
    utilitiesEstimate: "",
    listingTextOpen: false,
    listingText: "",
    errors: [],
    result: null,
  };
}

export interface OpenInRentCheckPayload {
  zip: string;
  bedrooms: BR;
  isSuburb: boolean;
  incomeRange: IncomeRangeId | null;
  rent: string;
  utilitiesIncluded: boolean;
  utilitiesEstimate: string;
  listingText: string;
  carriedResult: RentCheckResult | null;
}

interface InlineZipRentCheckProps {
  data: AppDataset;
  zip: string;
  isSuburb: boolean;
  bedrooms: BR;
  incomeRange: IncomeRangeId | null;
  idPrefix: string;
  state: InlineRentCheckState;
  onUpdate: (updater: (prev: InlineRentCheckState) => InlineRentCheckState) => void;
  onOpenInRentCheck: (payload: OpenInRentCheckPayload) => void;
}

export function InlineZipRentCheck({
  data,
  zip,
  isSuburb,
  bedrooms,
  incomeRange,
  idPrefix,
  state,
  onUpdate,
  onOpenInRentCheck,
}: InlineZipRentCheckProps) {
  const scamLink = data.meta.resources.scams?.[0];
  const rentId = `${idPrefix}-inline-rent-${zip}`;
  const utilIncludedId = `${idPrefix}-inline-util-inc-${zip}`;
  const utilEstId = `${idPrefix}-inline-util-est-${zip}`;
  const listingId = `${idPrefix}-inline-listing-${zip}`;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors: string[] = [];

    const rentNum = state.rent.trim() === "" ? NaN : Number(state.rent);
    if (!Number.isFinite(rentNum) || rentNum <= 0) {
      nextErrors.push("Enter a valid monthly rent greater than $0.");
    }

    const utilNum =
      !state.utilitiesIncluded && state.utilitiesEstimate.trim() !== ""
        ? Number(state.utilitiesEstimate)
        : null;
    if (utilNum !== null && (!Number.isFinite(utilNum) || utilNum < 0)) {
      nextErrors.push("Utilities estimate must be $0 or more.");
    }

    if (nextErrors.length > 0) {
      onUpdate((prev) => ({ ...prev, errors: nextErrors, result: null }));
      return;
    }

    try {
      const checked = checkRent(data, {
        zip,
        bedrooms,
        rent: rentNum,
        utilitiesIncluded: state.utilitiesIncluded,
        utilitiesEstimate: utilNum,
        incomeRange,
        listingText: state.listingText,
      });
      onUpdate((prev) => ({ ...prev, errors: [], result: checked }));
    } catch (err) {
      onUpdate((prev) => ({
        ...prev,
        errors: [err instanceof Error ? err.message : "Unable to check this rent."],
        result: null,
      }));
    }
  }

  function handleOpenInTab() {
    let carriedResult: RentCheckResult | null = null;
    if (state.result) {
      const rentNum = state.rent.trim() === "" ? NaN : Number(state.rent);
      const utilNum =
        !state.utilitiesIncluded && state.utilitiesEstimate.trim() !== ""
          ? Number(state.utilitiesEstimate)
          : null;
      const matchesCurrent =
        state.result.input.zip === zip &&
        state.result.input.bedrooms === bedrooms &&
        state.result.input.rent === rentNum &&
        state.result.input.utilitiesIncluded === state.utilitiesIncluded &&
        (state.result.input.utilitiesEstimate ?? null) === utilNum &&
        (state.result.input.listingText ?? "").trim() === state.listingText.trim();
      if (matchesCurrent) {
        carriedResult = state.result;
      }
    }

    onOpenInRentCheck({
      zip,
      bedrooms,
      isSuburb,
      incomeRange,
      rent: state.rent,
      utilitiesIncluded: state.utilitiesIncluded,
      utilitiesEstimate: state.utilitiesEstimate,
      listingText: state.listingText,
      carriedResult,
    });
  }

  const bedroomText = bedrooms === 0 ? "Studio" : `${bedrooms} BR`;
  const incomeText = incomeRange ? INCOME_RANGES[incomeRange].label : null;

  return (
    <div className="mt-3 rounded-lg border border-slate-200 bg-white p-4 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-medium text-slate-600 tabular-nums">
          Using ZIP <strong className="text-slate-900">{zip}</strong> ·{" "}
          <strong className="text-slate-900">{bedroomText}</strong>
          {incomeText ? (
            <>
              {" "}
              · Income <strong className="text-slate-900">{incomeText}</strong>
            </>
          ) : null}
        </p>

        <button
          type="button"
          onClick={handleOpenInTab}
          className="text-xs font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded"
        >
          Open in Is this rent fair?
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor={rentId} className="block text-sm font-semibold text-slate-800 mb-1">
              Monthly rent ($/mo)
            </label>
            <input
              id={rentId}
              type="number"
              inputMode="numeric"
              min={1}
              step="any"
              placeholder="e.g. 2100"
              value={state.rent}
              onChange={(e) => onUpdate((prev) => ({ ...prev, rent: e.target.value }))}
              className="w-full min-h-[40px] rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div className="flex items-end">
            <label
              htmlFor={utilIncludedId}
              className="flex w-full min-h-[40px] cursor-pointer items-center gap-2.5 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-1.5 hover:bg-slate-50"
            >
              <input
                id={utilIncludedId}
                type="checkbox"
                checked={state.utilitiesIncluded}
                onChange={(e) =>
                  onUpdate((prev) => ({ ...prev, utilitiesIncluded: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span className="text-sm font-medium text-slate-800">Utilities included?</span>
            </label>
          </div>
        </div>

        {!state.utilitiesIncluded && (
          <div>
            <label htmlFor={utilEstId} className="block text-sm font-semibold text-slate-800 mb-1">
              Your utilities estimate ($/mo){" "}
              <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <input
              id={utilEstId}
              type="number"
              inputMode="numeric"
              min={0}
              step="any"
              placeholder="Leave blank if unknown"
              value={state.utilitiesEstimate}
              onChange={(e) =>
                onUpdate((prev) => ({ ...prev, utilitiesEstimate: e.target.value }))
              }
              className="w-full sm:max-w-xs min-h-[40px] rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        )}

        {/* Collapsible optional listing text */}
        <div>
          <button
            type="button"
            onClick={() =>
              onUpdate((prev) => ({ ...prev, listingTextOpen: !prev.listingTextOpen }))
            }
            aria-expanded={state.listingTextOpen}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded py-0.5"
          >
            {state.listingTextOpen ? (
              <ChevronDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            )}
            <span>
              Paste listing text (optional)
              {state.listingText.trim() ? " · text added" : ""}
            </span>
          </button>

          {state.listingTextOpen && (
            <div className="mt-2">
              <div className="flex items-baseline justify-between mb-1">
                <label htmlFor={listingId} className="block text-xs font-medium text-slate-700">
                  Listing text (treated as data, never sent to AI)
                </label>
                <span className="text-xs text-slate-500 tabular-nums">
                  {state.listingText.length.toLocaleString("en-US")} / 2,000
                </span>
              </div>
              <textarea
                id={listingId}
                rows={3}
                maxLength={2000}
                placeholder="Paste text from the listing to check for common scam signals..."
                value={state.listingText}
                onChange={(e) => onUpdate((prev) => ({ ...prev, listingText: e.target.value }))}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-0.5">
          <button
            type="submit"
            className="inline-flex min-h-[40px] items-center justify-center rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 whitespace-nowrap"
          >
            Check rent
          </button>
        </div>
      </form>

      {state.errors.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-red-950">
          <ul className="space-y-1 text-sm">
            {state.errors.map((err) => (
              <li key={err} className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border border-red-400 bg-white text-xs font-bold text-red-700"
                >
                  !
                </span>
                <span>{err}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {state.result && (
        <div className="pt-1">
          <RentCheckResultView result={state.result} scamLink={scamLink} compact />
        </div>
      )}
    </div>
  );
}
