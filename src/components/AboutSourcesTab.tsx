import { ExternalLink } from "lucide-react";
import {
  DISTANCE_BANDS,
  INCOME_RANGES,
  RULES,
  money,
  type IncomeRangeId,
} from "../engine";
import type { AppDataset } from "../types";

interface AboutSourcesTabProps {
  data: AppDataset;
}

const RESOURCE_GROUP_LABELS: Record<string, string> = {
  fairHousing: "Fair Housing",
  tenantRights: "Tenant Rights",
  vouchers: "Vouchers & Housing Assistance",
  scams: "Scam Prevention",
};

export function AboutSourcesTab({ data }: AboutSourcesTabProps) {
  const sourceEntries = Object.entries(data.meta.sources);
  const resourceEntries = Object.entries(data.meta.resources);
  const fairHousingLinks = data.meta.resources.fairHousing ?? [];

  const [balCost, balDist] = RULES.weights.balanced;
  const [costCost, costDist] = RULES.weights.cost;
  const [distCost, distDist] = RULES.weights.distance;

  return (
    <div className="space-y-6">
      {/* Fair-housing statement */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-slate-900">Fair-housing commitment</h2>
        <p className="mt-2 text-base leading-relaxed text-slate-800">
          We rank only by rent, affordability and distance. We don&apos;t use or provide demographic,
          crime or &lsquo;safety&rsquo; data.
        </p>
        {fairHousingLinks.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-4">
            {fairHousingLinks.map((item) => (
              <a
                key={item.url}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded"
              >
                <span>{item.name}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ))}
          </div>
        )}
      </section>

      {/* How the ranking works */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-slate-900">How the ranking works</h2>
        <p className="mt-1 text-sm text-slate-600">
          All calculations are deterministic and follow documented rules in the engine.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="space-y-3 text-sm leading-relaxed text-slate-700">
            <div>
              <h3 className="font-semibold text-slate-900">Typical rent range &amp; midpoint</h3>
              <p className="mt-1">
                For each ZIP code and bedroom count (studio to 3 bedrooms), the typical range spans
                from the Census ACS median gross rent to the HUD Small Area Fair Market Rent
                (SAFMR), with the midpoint rounded to the nearest $10. Both benchmarks include
                essential utilities.
              </p>
            </div>

            <div>
              <h3 className="font-semibold text-slate-900">Census margin of error rule</h3>
              <p className="mt-1">
                Census estimates are set aside when the 90% margin of error exceeds{" "}
                <strong className="text-slate-900 tabular-nums">
                  {Math.round(RULES.acsUnreliableMoeShare * 100)}%
                </strong>{" "}
                of the estimate; in those cases, only the HUD benchmark is used. Top-coded Census
                values ($3,500+) act as a floor.
              </p>
            </div>

            <div>
              <h3 className="font-semibold text-slate-900">Fits, stretch, and excluded</h3>
              <p className="mt-1">
                Supported budgets range from {money(RULES.budget.min)} to {money(RULES.budget.max)}
                /month. A ZIP <strong className="text-slate-900">fits</strong> when the midpoint is
                at or below your budget, is marked <strong className="text-slate-900">stretch</strong>{" "}
                when up to{" "}
                <strong className="text-slate-900 tabular-nums">
                  {Math.round(RULES.stretchPct * 100)}%
                </strong>{" "}
                over budget, and is <strong className="text-slate-900">excluded</strong> above{" "}
                {Math.round(RULES.stretchPct * 100)}% over budget (or outside your selected distance
                limit). Every ZIP that fits ranks above every stretch ZIP; within each group, ZIPs
                are ordered by score (then lower midpoint rent), showing the top {RULES.topN} by
                default with an option to view all matches.
              </p>
            </div>
          </div>

          <div className="space-y-3 text-sm leading-relaxed text-slate-700">
            <div>
              <h3 className="font-semibold text-slate-900">
                {RULES.affordablePct}%-of-income affordability standard
              </h3>
              <p className="mt-1">
                Using HUD&apos;s {RULES.affordablePct}% cost-burden threshold (and{" "}
                {RULES.burdenedPct}% severe burden), rent share is evaluated across your chosen
                income band without storing an exact income:
              </p>
              <ul className="mt-1.5 list-disc pl-5 space-y-0.5 text-slate-700 tabular-nums">
                {(Object.keys(INCOME_RANGES) as IncomeRangeId[]).map((id) => (
                  <li key={id}>{INCOME_RANGES[id].label}</li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-semibold text-slate-900">Straight-line distance bands</h3>
              <p className="mt-1">
                Distances are straight-line miles from your selected work area to each ZIP&apos;s
                population-weighted centroid, grouped into:{" "}
                <span className="font-medium text-slate-900">
                  {DISTANCE_BANDS.map((b) => b.label).join(" · ")}
                </span>
                .
              </p>
            </div>

            <div>
              <h3 className="font-semibold text-slate-900">Priority weights</h3>
              <p className="mt-1 tabular-nums">
                Scores blend cost fit (savings beyond{" "}
                {Math.round(RULES.costSaturationPct * 100)}% under budget add no extra points) and
                distance:{" "}
                <strong className="text-slate-900">
                  Balanced ({Math.round(balCost * 100)}/{Math.round(balDist * 100)})
                </strong>
                ,{" "}
                <strong className="text-slate-900">
                  Lowest cost ({Math.round(costCost * 100)}/{Math.round(costDist * 100)})
                </strong>
                , and{" "}
                <strong className="text-slate-900">
                  Closest ({Math.round(distCost * 100)}/{Math.round(distDist * 100)})
                </strong>
                .
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Public Data Sources */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-slate-900">Public data sources</h2>
        <p className="mt-1 text-sm text-slate-600">
          {data.meta.policy ?? "Every benchmark figure comes directly from a published source below."}
        </p>

        <div className="mt-4 divide-y divide-slate-200">
          {sourceEntries.map(([id, src]) => (
            <div key={id} className="py-3.5 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{src.name}</h3>
                <span className="font-mono text-xs text-slate-500">{id}</span>
              </div>
              <p className="mt-1 text-sm text-slate-700 leading-relaxed">{src.what}</p>
              {src.url && (
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-sm font-medium text-teal-800 underline underline-offset-2 hover:text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded"
                >
                  <span>View source</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Resources */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-slate-900">Renter &amp; housing resources</h2>
        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
          {resourceEntries.map(([groupKey, items]) => (
            <div key={groupKey}>
              <h3 className="text-sm font-semibold text-slate-900">
                {RESOURCE_GROUP_LABELS[groupKey] ?? groupKey}
              </h3>
              <ul className="mt-1.5 space-y-1.5">
                {items.map((item) => (
                  <li key={item.url}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm text-teal-800 underline underline-offset-2 hover:text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded"
                    >
                      <span>{item.name}</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-500">
          DC Renter &amp; Relocation Navigator · Georgetown BADM 6121, Group 3
        </p>
      </section>
    </div>
  );
}
