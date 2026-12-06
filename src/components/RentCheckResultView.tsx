import { AlertOctagon, ExternalLink, Info } from "lucide-react";
import { money, type RentCheckResult } from "../engine";
import { YouDecideBox } from "./YouDecideBox";

export const VERDICT_STYLES: Record<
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

export function formatSignedPct(pct: number): string {
  if (pct < 0) return `−${Math.abs(pct)}%`;
  if (pct > 0) return `+${pct}%`;
  return "0%";
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function BenchmarkRangeBar({ result }: { result: RentCheckResult }) {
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
      <div className="space-y-1 text-sm">
        <div className="font-semibold text-slate-800">
          Public benchmark range vs. your comparison rent
        </div>
        <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
          Compared: {money(comparedRent)} ({result.comparison})
        </div>
      </div>

      {/* Dedicated bubble lane in normal flow above the track */}
      <div className="mt-4">
        <div className="relative h-7 w-full">
          <span
            className={`absolute bottom-0 -translate-x-1/2 whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-bold text-white tabular-nums ${markerColor}`}
            style={{ left: `clamp(2rem, ${rentPct}%, calc(100% - 2rem))` }}
          >
            {money(comparedRent)}
          </span>
        </div>

        {/* Track */}
        <div className="relative mt-2 mb-5 h-4 w-full rounded-full bg-slate-200">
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

          {/* Compared rent marker tick */}
          <div
            className={`absolute -top-1 h-6 w-1 -translate-x-1/2 rounded-full ${markerColor}`}
            style={{ left: `${rentPct}%` }}
          />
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

interface RentCheckResultViewProps {
  result: RentCheckResult;
  scamLink?: { name: string; url: string };
  showYouDecide?: boolean;
  compact?: boolean;
}

export function RentCheckResultView({
  result,
  scamLink,
  showYouDecide = false,
  compact = false,
}: RentCheckResultViewProps) {
  const safeScamLink = scamLink && isSafeHttpUrl(scamLink.url) ? scamLink : undefined;

  return (
    <div className={compact ? "space-y-4" : "space-y-5"}>
      {/* Main comparison card */}
      <div
        className={`rounded-lg border border-slate-200 bg-white ${
          compact ? "p-4 space-y-4" : "p-5 sm:p-6 space-y-5"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            {compact ? (
              <h4 className="text-base font-bold text-slate-900">
                ZIP {result.input.zip} — {result.zipLabel}
              </h4>
            ) : (
              <h2 className="text-lg font-bold text-slate-900">
                ZIP {result.input.zip} — {result.zipLabel}
              </h2>
            )}
            <p className="mt-0.5 text-sm text-slate-600">
              {result.input.bedrooms === 0 ? "Studio" : `${result.input.bedrooms} BR`} · Asking rent{" "}
              {money(result.input.rent)}/mo
              {result.input.utilitiesIncluded
                ? " (utilities included)"
                : result.input.utilitiesEstimate != null
                  ? ` + ${money(result.input.utilitiesEstimate)} utilities`
                  : " (utilities not included)"}
            </p>
          </div>

          <span
            className={`inline-flex items-center rounded-md border px-3 py-1 text-sm font-semibold whitespace-nowrap ${
              VERDICT_STYLES[result.verdict].badgeClass
            }`}
          >
            {VERDICT_STYLES[result.verdict].pill}
          </span>
        </div>

        <p className="text-base font-medium text-slate-900">{result.verdictText}</p>

        {/* Key metrics strip */}
        <div className="grid grid-cols-1 gap-4 border-y border-slate-200 py-4 sm:grid-cols-3 tabular-nums">
          <div>
            <div className="text-xs font-medium text-slate-500">Compared to midpoint</div>
            <div className={`mt-1 font-bold text-slate-900 ${compact ? "text-base" : "text-lg"}`}>
              {formatSignedPct(result.pctVsMidpoint)} vs the midpoint{" "}
              {money(result.benchmark.expected)}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Comparison basis</div>
            <div className={`mt-1 font-bold text-slate-900 ${compact ? "text-base" : "text-lg"}`}>
              {result.comparison} ({money(result.comparedRent)}/mo)
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Income share</div>
            <div className={`mt-1 font-bold text-slate-900 ${compact ? "text-base" : "text-lg"}`}>
              {result.affordability
                ? `${result.affordability.text} (${result.affordability.status})`
                : "Not provided"}
            </div>
          </div>
        </div>

        {/* Horizontal range bar */}
        <BenchmarkRangeBar result={result} />

        {/* Census detail & citations */}
        <div className="space-y-2 text-sm text-slate-600">
          {result.benchmark.acs !== null && (
            <p className="tabular-nums">
              Census median gross rent: {money(result.benchmark.acs)}
              {result.benchmark.acsMoe != null ? ` ± ${money(result.benchmark.acsMoe)}` : ""} · HUD
              SAFMR: {money(result.benchmark.safmr)}
            </p>
          )}
          {result.benchmark.notes.length > 0 && (
            <ul className="list-disc pl-5 space-y-1 text-sm text-slate-600">
              {result.benchmark.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-xs font-medium text-slate-500 mr-1">Citations:</span>
            {result.citations.map((cit) => (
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
      {result.cautions.length > 0 && (
        <div className="space-y-2">
          {result.cautions.map((caution) => (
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
      {result.redFlags.length > 0 && (
        <div
          role="alert"
          className="space-y-3 rounded-lg border border-red-300 bg-red-50 p-4 text-red-950"
        >
          <div className="space-y-2">
            {result.redFlags.map((flag) => (
              <div key={flag} className="flex items-start gap-2.5 text-sm leading-relaxed">
                <AlertOctagon
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                  aria-hidden="true"
                />
                <span>{flag}</span>
              </div>
            ))}
          </div>
          {safeScamLink && (
            <div className="pt-1">
              <a
                href={safeScamLink.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-900 underline underline-offset-2 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 rounded"
              >
                <span>{safeScamLink.name}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      )}

      {/* Listing text shown in a grey quote box */}
      {result.listingText && (
        <div className="rounded-lg border border-slate-200 bg-slate-100 p-4">
          <div className="text-xs font-semibold text-slate-700">
            Listing text (treated as data)
          </div>
          <blockquote className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
            {result.listingText}
          </blockquote>
        </div>
      )}

      {showYouDecide && <YouDecideBox />}
    </div>
  );
}
