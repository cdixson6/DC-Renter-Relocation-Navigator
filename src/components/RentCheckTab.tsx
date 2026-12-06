import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AlertOctagon, ExternalLink, Info } from "lucide-react";
import {
  checkRent,
  INCOME_RANGES,
  money,
  type BR,
  type IncomeRangeId,
  type RentCheckResult,
} from "../engine";
import type { AppDataset } from "../types";
import { YouDecideBox } from "./YouDecideBox";

export interface RentCheckHandoff {
  seq: number;
  zip: string;
  bedrooms: BR;
  prevBedrooms: BR | null;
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

const VERDICT_STYLES: Record<
  RentCheckResult["verdict"],
  { pill: string; badgeClass: string }
> = {
  "far-below": {
    pill: "Too good to be true?",
    badgeClass: "bg-purple-50 text-purple-900 border-purple-300",
  },
  below: {
    pill: "Below typical range",
    badgeClass: "bg-emerald-50 text-emerald-900 border-emerald-300",
  },
  within: {
    pill: "Within typical range",
    badgeClass: "bg-blue-50 text-blue-900 border-blue-300",
  },
  above: {
    pill: "Above typical range",
    badgeClass: "bg-amber-50 text-amber-900 border-amber-300",
  },
  "well-above": {
    pill: "Well above typical range",
    badgeClass: "bg-red-50 text-red-900 border-red-300",
  },
};

function formatSignedPct(pct: number): string {
  if (pct < 0) return `−${Math.abs(pct)}%`;
  if (pct > 0) return `+${pct}%`;
  return "0%";
}

function BenchmarkRangeBar({ result }: { result: RentCheckResult }) {
  const { low, high, expected } = result.benchmark;
  const { comparedRent } = result;

  const minVal = Math.min(low * 0.72, comparedRent * 0.9);
  const maxVal = Math.max(high * 1.15, comparedRent * 1.1);
  const span = Math.max(maxVal - minVal, 1);

  const toPct = (v: number) => Math.max(0, Math.min(100, ((v - minVal) / span) * 100));

  const lowPct = toPct(low);
  const highPct = toPct(high);
  const midPct = toPct(expected);
  const rentPct = toPct(comparedRent);

  const markerColor =
    result.verdict === "far-below"
      ? "bg-purple-700"
      : result.verdict === "below"
        ? "bg-emerald-700"
        : result.verdict === "within"
          ? "bg-blue-700"
          : result.verdict === "above"
            ? "bg-amber-600"
            : "bg-red-700";

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-semibold text-slate-800">
          Public benchmark range vs. your comparison rent
        </span>
        <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
          Compared: {money(comparedRent)} ({result.comparison})
        </span>
      </div>

      {/* Track */}
      <div className="relative mt-7 mb-7 h-4 w-full rounded-full bg-slate-200">
        {/* Typical range fill */}
        <div
          className="absolute top-0 h-4 rounded-full bg-teal-600/25 border border-teal-700/40"
          style={{
            left: `${lowPct}%`,
            width: `${Math.max(highPct - lowPct, 1.5)}%`,
          }}
          title={`Typical range: ${money(low)}–${money(high)}`}
        />

        {/* Midpoint tick */}
        <div
          className="absolute -top-1 h-6 w-0.5 bg-slate-600"
          style={{ left: `${midPct}%` }}
          title={`Midpoint: ${money(expected)}`}
        />

        {/* Compared rent marker */}
        <div
          className="absolute -top-2 flex -translate-x-1/2 flex-col items-center"
          style={{ left: `${rentPct}%` }}
        >
          <span
            className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-bold text-white tabular-nums -mt-6 ${markerColor}`}
          >
            {money(comparedRent)}
          </span>
          <span className={`mt-0.5 h-6 w-1 rounded-full ${markerColor}`} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
        <span>
          Typical low: <strong className="text-slate-900">{money(low)}</strong>
        </span>
        <span>
          Midpoint: <strong className="text-slate-900">{money(expected)}</strong>
        </span>
        <span>
          Typical high: <strong className="text-slate-900">{money(high)}</strong>
        </span>
      </div>
    </div>
  );
}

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

  // Apply handoff from "Check a rent in this ZIP" without auto-running the check
  useEffect(() => {
    if (!handoff || handoff.seq === lastHandoffSeqRef.current) return;
    lastHandoffSeqRef.current = handoff.seq;

    const zipChanged = handoff.zip !== zip;
    const bedroomsChanged = handoff.bedrooms !== handoff.prevBedrooms;

    setZip(handoff.zip);
    if (zipChanged || bedroomsChanged) {
      setRent("");
      setUtilitiesIncluded(false);
      setUtilitiesEstimate("");
      setListingText("");
      setErrors([]);
      setResult(null);
    }
  }, [handoff, zip]);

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
          <>
            {/* Main comparison card */}
            <div className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    ZIP {visibleResult.input.zip} — {visibleResult.zipLabel}
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {visibleResult.input.bedrooms === 0 ? "Studio" : `${visibleResult.input.bedrooms} BR`} ·{" "}
                    Asking rent {money(visibleResult.input.rent)}/mo
                    {visibleResult.input.utilitiesIncluded
                      ? " (utilities included)"
                      : visibleResult.input.utilitiesEstimate != null
                        ? ` + ${money(visibleResult.input.utilitiesEstimate)} utilities`
                        : " (utilities not included)"}
                  </p>
                </div>

                <span
                  className={`inline-flex items-center rounded-md border px-3 py-1 text-sm font-semibold whitespace-nowrap ${
                    VERDICT_STYLES[visibleResult.verdict].badgeClass
                  }`}
                >
                  {VERDICT_STYLES[visibleResult.verdict].pill}
                </span>
              </div>

              <p className="text-base font-medium text-slate-900">{visibleResult.verdictText}</p>

              {/* Key metrics strip */}
              <div className="grid grid-cols-1 gap-4 border-y border-slate-200 py-4 sm:grid-cols-3 tabular-nums">
                <div>
                  <div className="text-xs font-medium text-slate-500">Compared to midpoint</div>
                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {formatSignedPct(visibleResult.pctVsMidpoint)} vs the midpoint{" "}
                    {money(visibleResult.benchmark.expected)}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500">Comparison basis</div>
                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {visibleResult.comparison} ({money(visibleResult.comparedRent)}/mo)
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500">Income share</div>
                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {visibleResult.affordability
                      ? `${visibleResult.affordability.text} (${visibleResult.affordability.status})`
                      : "Not provided"}
                  </div>
                </div>
              </div>

              {/* Horizontal range bar */}
              <BenchmarkRangeBar result={visibleResult} />

              {/* Census detail & citations */}
              <div className="space-y-2 text-sm text-slate-600">
                {visibleResult.benchmark.acs !== null && (
                  <p className="tabular-nums">
                    Census median gross rent: {money(visibleResult.benchmark.acs)}
                    {visibleResult.benchmark.acsMoe != null
                      ? ` ± ${money(visibleResult.benchmark.acsMoe)}`
                      : ""}{" "}
                    · HUD SAFMR: {money(visibleResult.benchmark.safmr)}
                  </p>
                )}
                {visibleResult.benchmark.notes.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-sm text-slate-600">
                    {visibleResult.benchmark.notes.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-xs font-medium text-slate-500 mr-1">Citations:</span>
                  {visibleResult.citations.map((cit) => (
                    <span
                      key={cit}
                      className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700"
                    >
                      {cit}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Cautions as grey callouts */}
            {visibleResult.cautions.length > 0 && (
              <div className="space-y-2">
                {visibleResult.cautions.map((caution) => (
                  <div
                    key={caution}
                    className="flex items-start gap-2.5 rounded-lg border border-slate-300 bg-slate-100 p-4 text-sm leading-relaxed text-slate-800"
                  >
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
                    <span>{caution}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Red flags as red callouts + FTC scam link */}
            {visibleResult.redFlags.length > 0 && (
              <div
                role="alert"
                className="space-y-3 rounded-lg border border-red-300 bg-red-50 p-4 text-red-950"
              >
                <div className="space-y-2">
                  {visibleResult.redFlags.map((flag) => (
                    <div key={flag} className="flex items-start gap-2.5 text-sm leading-relaxed">
                      <AlertOctagon
                        className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                        aria-hidden="true"
                      />
                      <span>{flag}</span>
                    </div>
                  ))}
                </div>
                {scamLink && (
                  <div className="pt-1">
                    <a
                      href={scamLink.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-900 underline underline-offset-2 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 rounded"
                    >
                      <span>{scamLink.name}</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* Listing text shown in a grey quote box */}
            {visibleResult.listingText && (
              <div className="rounded-lg border border-slate-200 bg-slate-100 p-4">
                <div className="text-xs font-semibold text-slate-700">
                  Listing text (treated as data)
                </div>
                <blockquote className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                  {visibleResult.listingText}
                </blockquote>
              </div>
            )}

            <YouDecideBox />
          </>
        )}
      </section>
    </div>
  );
}
