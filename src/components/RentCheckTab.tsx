import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  checkRent,
  INCOME_RANGES,
  type BR,
  type IncomeRangeId,
  type RentCheckResult,
} from "../engine";
import type { AppDataset } from "../types";
import { RentCheckResultView } from "./RentCheckResultView";

export interface RentCheckHandoff {
  seq: number;
  zip: string;
  bedrooms: BR;
  prevBedrooms: BR | null;
  rent: string;
  utilitiesIncluded: boolean;
  utilitiesEstimate: string;
  listingText: string;
  carriedResult: RentCheckResult | null;
}

interface RentCheckTabProps {
  data: AppDataset;
  includeSuburbs: boolean;
  onIncludeSuburbsChange: (val: boolean) => void;
  bedrooms: BR | null;
  onBedroomsChange: (val: BR) => void;
  incomeRange: IncomeRangeId | "";
  onIncomeRangeChange: (val: IncomeRangeId | "") => void;
  handoff: RentCheckHandoff | null;
}

const BEDROOM_OPTIONS: { value: BR; label: string }[] = [
  { value: 0, label: "Studio" },
  { value: 1, label: "1 BR" },
  { value: 2, label: "2 BR" },
  { value: 3, label: "3 BR" },
];

export function RentCheckTab({
  data,
  includeSuburbs,
  onIncludeSuburbsChange,
  bedrooms,
  onBedroomsChange,
  incomeRange,
  onIncomeRangeChange,
  handoff,
}: RentCheckTabProps) {
  const [zip, setZip] = useState<string>("");
  const [rent, setRent] = useState<string>("");
  const [utilitiesIncluded, setUtilitiesIncluded] = useState<boolean>(false);
  const [utilitiesEstimate, setUtilitiesEstimate] = useState<string>("");
  const [listingText, setListingText] = useState<string>("");

  const [errors, setErrors] = useState<string[]>([]);
  const [result, setResult] = useState<RentCheckResult | null>(null);
  const lastHandoffSeqRef = useRef<number>(0);

  // DC ZIPs first, suburban ZIPs only when suburbs toggle is on
  const availableZips = useMemo(() => {
    const dc = data.neighborhoods.filter((n) => !n.suburb);
    if (!includeSuburbs) return dc;
    const subs = data.neighborhoods.filter((n) => n.suburb);
    return [...dc, ...subs];
  }, [data.neighborhoods, includeSuburbs]);

  // Apply handoff from "Open in Is this rent fair?"
  useEffect(() => {
    if (!handoff || handoff.seq === lastHandoffSeqRef.current) return;
    lastHandoffSeqRef.current = handoff.seq;

    setZip(handoff.zip);
    setRent(handoff.rent);
    setUtilitiesIncluded(handoff.utilitiesIncluded);
    setUtilitiesEstimate(handoff.utilitiesEstimate);
    setListingText(handoff.listingText);
    setErrors([]);
    setResult(handoff.carriedResult);
  }, [handoff]);

  // Clear selected ZIP if suburbs are turned off and a suburban ZIP was selected
  useEffect(() => {
    if (!includeSuburbs && zip) {
      const found = data.neighborhoods.find((n) => n.zip === zip);
      if (found?.suburb) {
        setZip("");
        setResult(null);
      }
    }
  }, [includeSuburbs, zip, data.neighborhoods]);

  // Never show an old rent check result next to different ZIP or bedroom selections
  useEffect(() => {
    setResult((prev) => {
      if (!prev) return null;
      if (prev.input.zip !== zip || prev.input.bedrooms !== bedrooms) {
        return null;
      }
      return prev;
    });
  }, [zip, bedrooms]);

  // Re-evaluate displayed rent check if admin uploads updated data
  useEffect(() => {
    setResult((prev) => {
      if (!prev) return null;
      try {
        return checkRent(data, prev.input);
      } catch {
        return null;
      }
    });
  }, [data]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors: string[] = [];

    if (!zip) {
      nextErrors.push("Choose a ZIP code from the list.");
    }
    if (bedrooms === null) {
      nextErrors.push("Select how many bedrooms (Studio, 1, 2, or 3).");
    }
    const rentNum = rent.trim() === "" ? NaN : Number(rent);
    if (!Number.isFinite(rentNum) || rentNum <= 0) {
      nextErrors.push("Enter a valid monthly rent greater than $0.");
    }
    const utilNum =
      !utilitiesIncluded && utilitiesEstimate.trim() !== ""
        ? Number(utilitiesEstimate)
        : null;
    if (utilNum !== null && (!Number.isFinite(utilNum) || utilNum < 0)) {
      nextErrors.push("Utilities estimate must be $0 or more.");
    }

    if (nextErrors.length > 0) {
      setErrors(nextErrors);
      setResult(null);
      return;
    }

    try {
      const checked = checkRent(data, {
        zip,
        bedrooms: bedrooms!,
        rent: rentNum,
        utilitiesIncluded,
        utilitiesEstimate: utilNum,
        incomeRange: incomeRange || null,
        listingText,
      });
      setErrors([]);
      setResult(checked);
    } catch (err) {
      setErrors([err instanceof Error ? err.message : "Unable to check this rent."]);
      setResult(null);
    }
  }

  const scamLink = data.meta.resources.scams?.[0];
  const visibleResult =
    result && result.input.zip === zip && result.input.bedrooms === bedrooms
      ? result
      : null;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Left column: Form */}
      <section
        aria-label="Rent check inputs"
        className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-5 sm:p-6"
      >
        <h2 className="text-lg font-bold text-slate-900">Check a listed rent</h2>
        <p className="mt-1 text-sm text-slate-600">
          See how a monthly asking rent compares with HUD and Census benchmarks.
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
          {/* Suburbs toggle */}
          <div>
            <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-md border border-slate-200 bg-slate-50/70 p-3 hover:bg-slate-50">
              <input
                id="rent-include-suburbs"
                type="checkbox"
                checked={includeSuburbs}
                onChange={(e) => onIncludeSuburbsChange(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span className="text-sm leading-snug text-slate-800">
                Include close-in suburbs (Arlington, Alexandria, Montgomery County)
              </span>
            </label>
          </div>

          {/* ZIP dropdown */}
          <div>
            <label htmlFor="rent-zip" className="block text-sm font-semibold text-slate-800 mb-1.5">
              ZIP code
            </label>
            <select
              id="rent-zip"
              value={zip}
              onChange={(e) => {
                setZip(e.target.value);
                setResult(null);
              }}
              className="w-full min-h-[44px] rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            >
              <option value="">Select a ZIP code...</option>
              {availableZips.map((n) => (
                <option key={n.zip} value={n.zip}>
                  {n.zip} — {n.label}
                </option>
              ))}
            </select>
          </div>

          {/* Bedrooms */}
          <fieldset>
            <legend className="block text-sm font-semibold text-slate-800 mb-1.5">Bedrooms</legend>
            <div className="grid grid-cols-4 gap-1.5 rounded-md bg-slate-100 p-1">
              {BEDROOM_OPTIONS.map((opt) => {
                const selected = bedrooms === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex min-h-[40px] cursor-pointer items-center justify-center rounded px-2 py-1.5 text-sm font-medium whitespace-nowrap transition-colors focus-within:ring-2 focus-within:ring-teal-600 ${
                      selected
                        ? "bg-white text-teal-800 shadow-xs font-semibold"
                        : "text-slate-700 hover:text-slate-900"
                    }`}
                  >
                    <input
                      type="radio"
                      name="rent-bedrooms"
                      value={opt.value}
                      checked={selected}
                      onChange={() => {
                        onBedroomsChange(opt.value);
                        setResult(null);
                      }}
                      className="sr-only"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Monthly rent */}
          <div>
            <label htmlFor="rent-amount" className="block text-sm font-semibold text-slate-800 mb-1.5">
              Monthly rent ($/mo)
            </label>
            <input
              id="rent-amount"
              type="number"
              inputMode="numeric"
              min={1}
              step="any"
              placeholder="e.g. 2100"
              value={rent}
              onChange={(e) => setRent(e.target.value)}
              className="w-full min-h-[44px] rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          {/* Utilities included checkbox */}
          <div>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2 hover:bg-slate-50">
              <input
                id="utilities-included"
                type="checkbox"
                checked={utilitiesIncluded}
                onChange={(e) => setUtilitiesIncluded(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span className="text-sm font-medium text-slate-800">Utilities included?</span>
            </label>
          </div>

          {/* Utilities estimate shown only when utilities are not included */}
          {!utilitiesIncluded && (
            <div>
              <label
                htmlFor="utilities-estimate"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Your utilities estimate ($/mo){" "}
                <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <input
                id="utilities-estimate"
                type="number"
                inputMode="numeric"
                min={0}
                step="any"
                placeholder="Leave blank if unknown"
                value={utilitiesEstimate}
                onChange={(e) => setUtilitiesEstimate(e.target.value)}
                className="w-full min-h-[44px] rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          )}

          {/* Income range (optional) */}
          <div>
            <label htmlFor="rent-income" className="block text-sm font-semibold text-slate-800 mb-1.5">
              Household income range <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <select
              id="rent-income"
              value={incomeRange}
              onChange={(e) => onIncomeRangeChange(e.target.value as IncomeRangeId | "")}
              className="w-full min-h-[44px] rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            >
              <option value="">Blank (skip affordability check)</option>
              {(Object.keys(INCOME_RANGES) as IncomeRangeId[]).map((key) => (
                <option key={key} value={key}>
                  {INCOME_RANGES[key].label}
                </option>
              ))}
            </select>
          </div>

          {/* Listing text */}
          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="listing-text" className="block text-sm font-semibold text-slate-800">
                Paste the listing text (treated as data){" "}
                <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <span className="text-xs text-slate-500 tabular-nums">
                {listingText.length.toLocaleString("en-US")} / 2,000
              </span>
            </div>
            <textarea
              id="listing-text"
              rows={4}
              maxLength={2000}
              placeholder="Paste text from the listing to check for common scam signals..."
              value={listingText}
              onChange={(e) => setListingText(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-md bg-teal-700 px-4 py-2.5 text-base font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 whitespace-nowrap"
          >
            Check this rent
          </button>
        </form>
      </section>

      {/* Right column: Results */}
      <section aria-label="Rent check results" className="lg:col-span-8 space-y-5">
        {errors.length > 0 && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-5 text-red-950">
            <h3 className="text-base font-semibold text-red-900">
              Please complete the items below to check this rent:
            </h3>
            <ul className="mt-2.5 space-y-1.5 text-sm">
              {errors.map((err) => (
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

        {!visibleResult && errors.length === 0 && (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center sm:p-10">
            <h3 className="text-lg font-bold text-slate-900">No rent checked yet</h3>
            <p className="mx-auto mt-2 max-w-lg text-base leading-relaxed text-slate-600">
              Select a ZIP code, bedroom count, and monthly rent on the left, then select{" "}
              <span className="font-semibold text-slate-900">Check this rent</span>.
            </p>
          </div>
        )}

        {visibleResult && (
          <RentCheckResultView result={visibleResult} scamLink={scamLink} showYouDecide />
        )}
      </section>
    </div>
  );
}
