import { ExternalLink, Info, ShieldAlert, X } from "lucide-react";
import {
  benchmark,
  brLabel,
  DISTANCE_BANDS,
  INCOME_RANGES,
  money,
  RULES,
  type BR,
  type IncomeRangeId,
  type Validation,
} from "../engine";
import type { AppDataset, ParsedUserRequest } from "../types";

interface AssistantResponsePanelProps {
  data: AppDataset;
  parsed: ParsedUserRequest;
  userQuery: string;
  searchValidation: Validation | null;
  onDismiss: () => void;
}

const ALL_BEDROOMS: BR[] = [0, 1, 2, 3];

function formatBedroomsLabel(br: number): string {
  if (br === 0) return "Studio";
  return `${br} BR`;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function ResourceLinks({
  links,
}: {
  links: { name: string; url: string }[];
}) {
  const safeLinks = links.filter((item) => isSafeHttpUrl(item.url));
  if (safeLinks.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
      {safeLinks.map((item) => (
        <a
          key={item.url}
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded"
        >
          <span>{item.name}</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </a>
      ))}
    </div>
  );
}

function ZipSearchUnderstood({
  data,
  parsed,
  validation,
}: {
  data: AppDataset;
  parsed: ParsedUserRequest;
  validation: Validation | null;
}) {
  const f = parsed.filters;
  const matchedWorkArea = f.workArea
    ? data.workAreas.find((w) => w.id === f.workArea)
    : null;
  const matchedIncome =
    f.incomeRange && f.incomeRange in INCOME_RANGES
      ? INCOME_RANGES[f.incomeRange as IncomeRangeId].label
      : null;
  const matchedBand =
    f.maxDistanceBand != null
      ? DISTANCE_BANDS.find((b) => b.band === f.maxDistanceBand)?.label ?? null
      : null;

  const understoodItems: string[] = [];
  if (f.budgetMax != null) {
    understoodItems.push(`Monthly budget max: ${money(f.budgetMax)}/mo`);
  }
  if (f.bedrooms != null) {
    understoodItems.push(`Bedrooms: ${formatBedroomsLabel(f.bedrooms)}`);
  }
  if (matchedWorkArea) {
    understoodItems.push(
      parsed.locationIsLivingPreference
        ? `Distance reference (live near): ${matchedWorkArea.name}`
        : `Work area: ${matchedWorkArea.name}`
    );
  }
  if (matchedIncome) {
    understoodItems.push(`Household income range: ${matchedIncome}`);
  }
  if (matchedBand) {
    understoodItems.push(`Max straight-line distance: ${matchedBand}`);
  }
  if (f.priority) {
    const priorityLabel =
      f.priority === "cost"
        ? "Lowest cost"
        : f.priority === "distance"
          ? "Closest"
          : "Balanced";
    understoodItems.push(`Priority: ${priorityLabel}`);
  }
  if (f.includeSuburbs !== null) {
    understoodItems.push(
      `Include close-in suburbs: ${f.includeSuburbs ? "Yes" : "No (DC only)"}`
    );
  }

  return (
    <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
      {understoodItems.length > 0 ? (
        <ul className="list-disc pl-5 space-y-1 text-slate-800">
          {understoodItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : (
        <p>
          I did not find specific search criteria to fill into the form yet. You can fill in your
          budget, bedrooms, and work area below.
        </p>
      )}

      {parsed.locationIsLivingPreference && matchedWorkArea && (
        <div className="flex items-start gap-2 rounded-md border border-teal-200 bg-teal-50/80 px-3 py-2 text-teal-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
          <span>
            You named <strong className="font-semibold">{matchedWorkArea.name}</strong> as a place
            to live near, so I set it as the straight-line distance reference in the Work area
            field.
          </span>
        </div>
      )}

      {parsed.unsupportedPreferences.length > 0 && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-950">
          <span className="font-semibold">Not used to filter or rank results:</span>{" "}
          {parsed.unsupportedPreferences.join(", ")}. Distance to the place you named and the
          nearest Metro station are shown in the results.
        </div>
      )}

      {validation && !validation.ok && validation.issues.length > 0 && (
        <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-slate-800">
          <div className="font-semibold text-slate-900">Still needed before searching:</div>
          <ul className="mt-1 list-disc pl-5 space-y-0.5">
            {validation.issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {validation &&
        validation.notes.filter((note) => !note.startsWith("Preferences (")).length > 0 && (
          <ul className="space-y-1 text-xs text-slate-600">
            {validation.notes
              .filter((note) => !note.startsWith("Preferences ("))
              .map((note) => (
                <li key={note}>{note}</li>
              ))}
          </ul>
        )}

      <p className="text-sm text-slate-700">
        Review or edit the criteria below, then select{" "}
        <span className="font-semibold text-slate-900">Find ZIP codes</span>.
      </p>
    </div>
  );
}

function ZipLookupCard({
  data,
  parsed,
}: {
  data: AppDataset;
  parsed: ParsedUserRequest;
}) {
  const targetZip = parsed.zip;
  const neighborhood = targetZip
    ? data.neighborhoods.find((n) => n.zip === targetZip)
    : undefined;

  if (!targetZip || !neighborhood) {
    return (
      <div className="space-y-2 text-sm text-slate-700 leading-relaxed">
        <p>
          {targetZip
            ? `ZIP ${targetZip} is not in this dataset.`
            : "Please include a 5-digit ZIP code to look up its HUD and Census benchmarks."}
        </p>
        <p className="text-slate-600">
          This tool covers Washington, DC ZIP codes and close-in suburban ZIP codes in Arlington,
          Alexandria, and Montgomery County.
        </p>
      </div>
    );
  }

  const requestedBr = parsed.filters.bedrooms;
  const bedroomsToShow: BR[] =
    requestedBr != null && [0, 1, 2, 3].includes(requestedBr)
      ? [requestedBr as BR]
      : ALL_BEDROOMS;

  const hudSource = data.meta.sources["HUD-SAFMR"];
  const acsSource = data.meta.sources["ACS-B25031"];

  return (
    <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
      <div>
        <div className="font-semibold text-slate-900 tabular-nums">
          ZIP {neighborhood.zip} — {neighborhood.label}
          {neighborhood.suburb ? " (close-in suburb)" : " (DC)"}
        </div>
        <p className="mt-1 text-slate-600">
          Published area benchmarks for{" "}
          {bedroomsToShow.length === 1
            ? formatBedroomsLabel(bedroomsToShow[0])
            : "Studio through 3 BR"}{" "}
          (calculated directly from the dataset).
        </p>
      </div>

      <div className="space-y-3">
        {bedroomsToShow.map((b) => {
          const k = String(b);
          const bm = benchmark(neighborhood, b);
          const acsRaw = neighborhood.acsMedianGrossRent[k];
          const moe = neighborhood.acsMoe[k];
          const topCoded = !!neighborhood.acsTopCoded[k];

          let comparisonText = "";
          if (acsRaw != null) {
            const diff = bm.safmr - acsRaw;
            const absDiff = Math.abs(diff);
            const higherPart =
              diff > 0
                ? `HUD SAFMR is higher by ${money(absDiff)}/mo.`
                : diff < 0
                  ? `Census median is higher by ${money(absDiff)}/mo.`
                  : "HUD SAFMR and Census median are equal.";

            const moePart =
              moe != null
                ? absDiff > moe
                  ? ` This ${money(absDiff)} gap exceeds the Census 90% margin of error (± ${money(moe)}).`
                  : ` This ${money(absDiff)} gap does not exceed the Census 90% margin of error (± ${money(moe)}).`
                : " No Census margin of error is published for this estimate.";

            comparisonText = higherPart + moePart;
          } else if (topCoded) {
            comparisonText =
              bm.safmr < 3500
                ? `Census median is top-coded at $3,500+, which is higher than HUD SAFMR (${money(bm.safmr)}); no exact margin of error is available for top-coded values.`
                : `HUD SAFMR is ${money(bm.safmr)} and Census median is top-coded at $3,500+, so an exact gap and margin comparison cannot be determined.`;
          } else {
            comparisonText =
              "No Census median gross rent is published for this bedroom size, so only the HUD SAFMR benchmark is available.";
          }

          return (
            <div
              key={b}
              className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 tabular-nums"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  {formatBedroomsLabel(b)} ({brLabel(b)})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {bm.citations.map((cit) => (
                    <span
                      key={cit}
                      className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs text-slate-700"
                    >
                      {cit}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <span className="text-xs font-medium text-slate-500 block">
                    HUD SAFMR benchmark
                  </span>
                  <span className="font-semibold text-slate-900">{money(bm.safmr)}/mo</span>
                </div>
                <div>
                  <span className="text-xs font-medium text-slate-500 block">
                    Census ACS median gross rent (90% MOE)
                  </span>
                  <span className="font-semibold text-slate-900">
                    {acsRaw != null
                      ? `${money(acsRaw)}/mo${moe != null ? ` ± ${money(moe)}` : ""}`
                      : topCoded
                        ? "$3,500+/mo (top-coded)"
                        : "Not published"}
                  </span>
                </div>
              </div>

              <p className="text-slate-800">{comparisonText}</p>

              {bm.acsUnreliable && acsRaw != null && moe != null && (
                <p className="text-xs text-slate-600">
                  Note: Because the 90% margin of error exceeds{" "}
                  {Math.round(RULES.acsUnreliableMoeShare * 100)}% of the Census estimate, ranking
                  uses the HUD benchmark only.
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-md border border-slate-200 bg-slate-100/80 px-3.5 py-2.5 text-xs text-slate-700 space-y-1">
        <p className="font-semibold text-slate-900">
          Neither HUD SAFMR nor Census median gross rent is an asking price.
        </p>
        <p>
          Both are published area benchmarks that include essential utilities. Sources:{" "}
          {hudSource?.name ?? "HUD SAFMR"}; {acsSource?.name ?? "Census ACS Table B25031"}.
        </p>
      </div>
    </div>
  );
}

function AffordabilityCard({ parsed }: { parsed: ParsedUserRequest }) {
  const monthlyRent = parsed.rent ?? parsed.filters.budgetMax;

  let incomeLow = parsed.incomeLow;
  let incomeHigh = parsed.incomeHigh;
  let rangeLabel: string | null = null;

  if (
    incomeLow == null &&
    incomeHigh == null &&
    parsed.filters.incomeRange &&
    parsed.filters.incomeRange in INCOME_RANGES
  ) {
    const band = INCOME_RANGES[parsed.filters.incomeRange as IncomeRangeId];
    incomeLow = band.low;
    incomeHigh = band.high;
    rangeLabel = band.label;
  }

  if (monthlyRent == null || (incomeLow == null && incomeHigh == null)) {
    return (
      <div className="space-y-2 text-sm text-slate-700 leading-relaxed">
        <p>
          To calculate rent as a share of income, please include both a{" "}
          <strong className="text-slate-900">monthly rent</strong> and an{" "}
          <strong className="text-slate-900">annual gross income or income range</strong> (for
          example, &ldquo;Is $2,200/month affordable on $75,000 to $95,000?&rdquo;).
        </p>
      </div>
    );
  }

  const annualRent = Math.round(monthlyRent * 12);
  const pctOf = (income: number) => Math.round((annualRent / income) * 1000) / 10;
  const thirtyPctMonthly = (income: number) => Math.round((income * (RULES.affordablePct / 100)) / 12);

  const rows: { label: string; income: number; share: number; at30: number }[] = [];
  if (incomeLow != null && incomeHigh != null && incomeLow !== incomeHigh) {
    rows.push({
      label: "Low end of stated income",
      income: incomeLow,
      share: pctOf(incomeLow),
      at30: thirtyPctMonthly(incomeLow),
    });
    rows.push({
      label: "High end of stated income",
      income: incomeHigh,
      share: pctOf(incomeHigh),
      at30: thirtyPctMonthly(incomeHigh),
    });
  } else {
    const singleIncome = incomeLow ?? incomeHigh!;
    const label =
      incomeLow == null && incomeHigh != null
        ? "Upper end of stated income"
        : incomeLow != null && incomeHigh == null && rangeLabel
          ? "Lower end of stated income"
          : "Stated annual income";
    rows.push({
      label,
      income: singleIncome,
      share: pctOf(singleIncome),
      at30: thirtyPctMonthly(singleIncome),
    });
  }

  return (
    <div className="space-y-3 text-sm text-slate-700 leading-relaxed tabular-nums">
      <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2">
          <span className="text-slate-600">Annual rent ({money(monthlyRent)}/mo × 12)</span>
          <span className="text-base font-bold text-slate-900">{money(annualRent)}/year</span>
        </div>

        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.label} className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <span className="font-medium text-slate-900">{r.label}</span>{" "}
                <span className="text-slate-600">({money(r.income)}/yr)</span>
              </div>
              <div className="text-right">
                <span className="font-bold text-slate-900">{r.share}%</span>
                <span className="text-xs text-slate-600">
                  {" "}
                  of gross income (30% = {money(r.at30)}/mo)
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <p className="text-slate-700">
        Under HUD&apos;s widely used <strong className="text-slate-900">30% convention</strong>,
        spending more than 30% of gross income on housing and utilities is considered cost-burdened
        (and above 40% is severely burdened).
      </p>

      <p className="text-xs text-slate-600">
        This is a deterministic benchmark calculation only, not financial advice. Your personal
        budget depends on taxes, debt, savings, utilities, and other expenses.
      </p>
    </div>
  );
}

function OutOfScopeCard({
  data,
  intent,
}: {
  data: AppDataset;
  intent: "forecast" | "legal" | "demographic_or_safety" | "other_out_of_scope";
}) {
  const resources = data.meta.resources;
  const fairHousing = resources.fairHousing ?? [];
  const tenantRights = resources.tenantRights ?? [];
  const vouchers = resources.vouchers ?? [];
  const scams = resources.scams ?? [];

  if (intent === "demographic_or_safety") {
    return (
      <div className="space-y-2.5 text-sm text-slate-800 leading-relaxed">
        <p>
          This tool cannot answer questions about neighborhood demographics, crime, or
          &ldquo;safety,&rdquo; and it never ranks areas using demographic or crime data. In line
          with Fair Housing principles upheld by <strong className="text-slate-900">HUD</strong> and
          the <strong className="text-slate-900">DC Office of Human Rights</strong>, we rank ZIP
          codes strictly by public rent benchmarks, income share, and straight-line distance.
        </p>
        <p className="text-slate-700">
          What this app can do: compare DC and close-in suburban ZIP codes using HUD SAFMR and
          Census ACS rent benchmarks, check whether a listed rent aligns with those benchmarks, and
          calculate rent as a share of income.
        </p>
        <ResourceLinks links={fairHousing} />
      </div>
    );
  }

  if (intent === "legal") {
    return (
      <div className="space-y-2.5 text-sm text-slate-800 leading-relaxed">
        <p>
          This tool cannot provide legal, lease, eviction, or rent-control advice.{" "}
          <strong className="text-slate-900">HUD benchmarks are not legal rent limits</strong>—they
          are published reference figures, not caps on what a landlord may charge.
        </p>
        <p className="text-slate-700">
          What this app can do: compare DC and close-in suburban ZIP codes against HUD SAFMR and
          Census ACS benchmarks, compare an asking rent against those benchmarks, and calculate rent
          as a share of income.
        </p>
        <ResourceLinks links={[...tenantRights, ...vouchers]} />
      </div>
    );
  }

  if (intent === "forecast") {
    return (
      <div className="space-y-2.5 text-sm text-slate-800 leading-relaxed">
        <p>
          This tool does not forecast future rents, market trends, or price changes. All figures are
          published historical Census ACS estimates and current HUD SAFMR benchmarks.
        </p>
        <p className="text-slate-700">
          What this app can do: compare DC and close-in suburban ZIP codes using current public rent
          benchmarks, check how a listed rent compares to those benchmarks, and calculate rent as a
          share of income.
        </p>
        <ResourceLinks links={[...tenantRights, ...vouchers]} />
      </div>
    );
  }

  return (
    <div className="space-y-2.5 text-sm text-slate-800 leading-relaxed">
      <p>
        That request is outside what this tool covers. It does not search live apartment listings,
        contact landlords, calculate commute routes, or answer general questions.
      </p>
      <p className="text-slate-700">
        What this app can do: help you find DC and close-in suburban ZIP codes that fit a monthly
        budget and distance, look up HUD and Census rent benchmarks for a ZIP code, check whether a
        listed rent is in line with public benchmarks, and calculate rent as a share of income.
      </p>
      <ResourceLinks links={[...fairHousing, ...tenantRights, ...vouchers, ...scams]} />
    </div>
  );
}

export function AssistantResponsePanel({
  data,
  parsed,
  userQuery,
  searchValidation,
  onDismiss,
}: AssistantResponsePanelProps) {
  const isOutOfScope =
    parsed.intent === "forecast" ||
    parsed.intent === "legal" ||
    parsed.intent === "demographic_or_safety" ||
    parsed.intent === "other_out_of_scope";

  const title =
    parsed.intent === "zip_search"
      ? "Here's what I understood"
      : parsed.intent === "zip_lookup"
        ? "ZIP benchmark lookup"
        : parsed.intent === "affordability"
          ? "Rent affordability calculation"
          : parsed.intent === "demographic_or_safety"
            ? "Fair-housing & scope notice"
            : parsed.intent === "legal"
              ? "Legal & lease notice"
              : parsed.intent === "forecast"
                ? "Rent forecasts aren't supported"
                : "Outside this tool's scope";

  return (
    <div
      role="region"
      aria-label={title}
      className={`rounded-lg border p-5 min-w-0 ${
        isOutOfScope
          ? "border-slate-300 bg-slate-100/90"
          : "border-teal-200 bg-white"
      }`}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0 space-y-1">
          {userQuery && (
            <p className="text-xs text-slate-600 break-words">
              <span className="font-semibold text-slate-700">You asked:</span> {userQuery}
            </p>
          )}
          <div className="flex items-center gap-2">
            {isOutOfScope && (
              <ShieldAlert className="h-4 w-4 shrink-0 text-slate-700" aria-hidden="true" />
            )}
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss panel"
          className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {parsed.intent === "zip_search" && (
        <ZipSearchUnderstood data={data} parsed={parsed} validation={searchValidation} />
      )}
      {parsed.intent === "zip_lookup" && <ZipLookupCard data={data} parsed={parsed} />}
      {parsed.intent === "affordability" && <AffordabilityCard parsed={parsed} />}
      {isOutOfScope && (
        <OutOfScopeCard
          data={data}
          intent={
            parsed.intent as
              | "forecast"
              | "legal"
              | "demographic_or_safety"
              | "other_out_of_scope"
          }
        />
      )}
    </div>
  );
}
