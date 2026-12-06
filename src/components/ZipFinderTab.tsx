import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, Info, Loader2 } from "lucide-react";
import {
  DISTANCE_BANDS,
  INCOME_RANGES,
  RULES,
  checkRent,
  factsPacket,
  guardAIResponse,
  money,
  search,
  templateExplain,
  validateFilters,
  type BR,
  type IncomeRangeId,
  type Priority,
  type RankedZip,
  type SearchResult,
  type Validation,
} from "../engine";
import type { AppDataset, ParsedUserRequest } from "../types";
import { AssistantResponsePanel } from "./AssistantResponsePanel";
import {
  createEmptyInlineRentCheckState,
  InlineZipRentCheck,
  type InlineRentCheckState,
  type OpenInRentCheckPayload,
} from "./InlineZipRentCheck";
import { MetroLines } from "./MetroLines";
import { WorkAreaCombobox } from "./WorkAreaCombobox";
import { YouDecideBox } from "./YouDecideBox";

type SummaryState =
  | { status: "idle"; text: string }
  | { status: "loading"; text: string }
  | { status: "ai"; text: string }
  | { status: "fallback"; text: string; notice?: string };

function stripRuleBasedHeader(text: string): string {
  return text.replace(/^Rule-based summary:\s*\r?\n?/, "");
}

interface ZipFinderTabProps {
  data: AppDataset;
  includeSuburbs: boolean;
  onIncludeSuburbsChange: (val: boolean) => void;
  bedrooms: BR | null;
  onBedroomsChange: (val: BR) => void;
  incomeRange: IncomeRangeId | "";
  onIncomeRangeChange: (val: IncomeRangeId | "") => void;
  onOpenInRentCheck: (payload: OpenInRentCheckPayload) => void;
}

const BEDROOM_OPTIONS: { value: BR; label: string }[] = [
  { value: 0, label: "Studio" },
  { value: 1, label: "1 BR" },
  { value: 2, label: "2 BR" },
  { value: 3, label: "3 BR" },
];

const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: "balanced", label: "Balanced" },
  { value: "cost", label: "Lowest cost" },
  { value: "distance", label: "Closest" },
];

function fitBadgeClass(fit: RankedZip["fit"]): string {
  switch (fit) {
    case "fits":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    case "stretch":
      return "bg-amber-50 text-amber-900 border-amber-200";
    case "over":
      return "bg-red-50 text-red-800 border-red-200";
  }
}

function fitLabel(row: RankedZip): string {
  if (row.fit === "stretch") {
    return `stretch: ${money(Math.abs(row.budgetGap))} over`;
  }
  return row.fit;
}

function formatIncomeMaxRent(incomeMaxRent: { low: number | null; high: number | null }): string {
  const { low, high } = incomeMaxRent;
  if (low != null && high != null) {
    return `30% of income: ${money(low)}–${money(high)}/mo`;
  }
  if (low == null && high != null) {
    return `30% of income: up to ${money(high)}/mo`;
  }
  if (low != null && high == null) {
    return `30% of income: ${money(low)}+/mo`;
  }
  return "30% of income: —";
}

export function ZipFinderTab({
  data,
  includeSuburbs,
  onIncludeSuburbsChange,
  bedrooms,
  onBedroomsChange,
  incomeRange,
  onIncomeRangeChange,
  onOpenInRentCheck,
}: ZipFinderTabProps) {
  const [promptText, setPromptText] = useState<string>("");
  const [isParsing, setIsParsing] = useState<boolean>(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedRequest, setParsedRequest] = useState<ParsedUserRequest | null>(null);
  const [parsedValidation, setParsedValidation] = useState<Validation | null>(null);
  const [lastParsedPrompt, setLastParsedPrompt] = useState<string>("");
  const [answerSeq, setAnswerSeq] = useState<number>(0);
  const [criteriaCollapsed, setCriteriaCollapsed] = useState<boolean>(false);

  const [budgetMax, setBudgetMax] = useState<string>("");
  const [workArea, setWorkArea] = useState<string>("");
  const [maxDistanceBand, setMaxDistanceBand] = useState<string>("");
  const [priority, setPriority] = useState<Priority>("balanced");

  const [validation, setValidation] = useState<Validation | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [summaryState, setSummaryState] = useState<SummaryState>({ status: "idle", text: "" });
  const [showAllMatches, setShowAllMatches] = useState(false);
  const [expandedZips, setExpandedZips] = useState<Record<string, boolean>>({});
  const [inlineChecks, setInlineChecks] = useState<Record<string, InlineRentCheckState>>({});
  const [excludedOpen, setExcludedOpen] = useState(false);

  const explainReqIdRef = useRef<number>(0);
  const explainAbortRef = useRef<AbortController | null>(null);
  const answerAreaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      explainAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (answerSeq > 0 && parsedRequest) {
      answerAreaRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [answerSeq, parsedRequest]);

  useEffect(() => {
    setResult((prev) => {
      if (!prev) return null;
      const check = validateFilters(data, prev.filters);
      if (!check.ok || !check.filters) {
        setSummaryState({ status: "idle", text: "" });
        return null;
      }
      const nextRes = search(data, check.filters);
      explainAbortRef.current?.abort();
      setSummaryState({ status: "fallback", text: stripRuleBasedHeader(templateExplain(nextRes)) });
      return nextRes;
    });

    setInlineChecks((prev) => {
      const entries = Object.entries(prev);
      if (entries.length === 0) return prev;
      const next: Record<string, InlineRentCheckState> = {};
      for (const [zipKey, st] of entries) {
        if (!st.result) {
          next[zipKey] = st;
          continue;
        }
        try {
          next[zipKey] = { ...st, result: checkRent(data, st.result.input) };
        } catch {
          next[zipKey] = { ...st, result: null };
        }
      }
      return next;
    });
  }, [data]);

  const selectableDistanceBands = DISTANCE_BANDS.filter((b) => Number.isFinite(b.maxMiles));

  async function requestExplanation(searchRes: SearchResult, question: string) {
    explainAbortRef.current?.abort();
    const controller = new AbortController();
    explainAbortRef.current = controller;
    const reqId = ++explainReqIdRef.current;

    const fallbackText = stripRuleBasedHeader(templateExplain(searchRes));
    const top5Result: SearchResult = {
      ...searchRes,
      ranked: searchRes.ranked.slice(0, RULES.topN),
    };
    const packet = factsPacket(data, question, top5Result);

    setSummaryState({ status: "loading", text: fallbackText });

    try {
      const res = await fetch("/api/explain-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packet }),
        signal: controller.signal,
      });

      if (reqId !== explainReqIdRef.current) return;

      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        text?: string | null;
        guardPass?: boolean;
        reason?: "daily_quota" | "busy" | "error";
        error?: string;
      };

      if (reqId !== explainReqIdRef.current) return;

      if (!res.ok) {
        const notice =
          body.reason === "daily_quota"
            ? "The AI's daily free limit has been reached, so this is a rule-based summary. The form and all calculations still work."
            : body.reason === "busy" || res.status === 429 || res.status === 503
              ? "The AI is busy, showing a rule-based summary instead."
              : undefined;
        setSummaryState({ status: "fallback", text: fallbackText, notice });
        return;
      }

      if (body.ok && body.guardPass && typeof body.text === "string" && body.text.trim()) {
        const clientGuard = guardAIResponse(body.text.trim(), packet, { requireCitations: true });
        if (clientGuard.pass) {
          setSummaryState({ status: "ai", text: body.text.trim() });
          return;
        }
      }

      setSummaryState({ status: "fallback", text: fallbackText });
    } catch (err) {
      if (controller.signal.aborted || reqId !== explainReqIdRef.current) return;
      void err;
      setSummaryState({ status: "fallback", text: fallbackText });
    }
  }

  async function handleParseRequest(e: FormEvent) {
    e.preventDefault();
    const trimmed = promptText.trim();
    if (!trimmed) {
      setParseError("Enter a short description of what you're looking for.");
      return;
    }

    setIsParsing(true);
    setParseError(null);

    try {
      const res = await fetch("/api/parse-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          workAreas: data.workAreas.map((w) => ({
            id: w.id,
            name: w.name,
            kind: w.kind,
          })),
        }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        parsed?: ParsedUserRequest;
        error?: string;
      };

      if (!res.ok || !body.parsed) {
        setParseError(
          res.status === 400 && body.error
            ? body.error
            : "The AI is unavailable right now. Please use the form below."
        );
        return;
      }

      const parsed = body.parsed;
      setParsedRequest(parsed);
      setLastParsedPrompt(trimmed);
      setAnswerSeq((n) => n + 1);

      if (parsed.intent === "zip_search") {
        const f = parsed.filters;
        let filledAny = false;
        if (f.budgetMax != null) {
          setBudgetMax(String(f.budgetMax));
          filledAny = true;
        }
        if (f.bedrooms != null && [0, 1, 2, 3].includes(f.bedrooms)) {
          onBedroomsChange(f.bedrooms as BR);
          filledAny = true;
        }
        if (f.workArea && data.workAreas.some((w) => w.id === f.workArea)) {
          setWorkArea(f.workArea);
          filledAny = true;
        }
        if (f.incomeRange && f.incomeRange in INCOME_RANGES) {
          onIncomeRangeChange(f.incomeRange as IncomeRangeId);
          filledAny = true;
        }
        if (f.maxDistanceBand != null && [1, 2, 3].includes(f.maxDistanceBand)) {
          setMaxDistanceBand(String(f.maxDistanceBand));
          filledAny = true;
        } else if (f.maxDistanceBand === 4) {
          setMaxDistanceBand("");
          filledAny = true;
        }
        if (f.priority === "balanced" || f.priority === "cost" || f.priority === "distance") {
          setPriority(f.priority);
          filledAny = true;
        }
        if (f.includeSuburbs !== null) {
          onIncludeSuburbsChange(f.includeSuburbs);
          filledAny = true;
        }

        const check = validateFilters(data, f);
        setParsedValidation(check);
        setValidation(null);
        if (filledAny) {
          setCriteriaCollapsed(true);
        }
      } else {
        setParsedValidation(null);
      }
    } catch {
      setParseError("The AI is unavailable right now. Please use the form below.");
    } finally {
      setIsParsing(false);
    }
  }

  function handleClearRequest() {
    setPromptText("");
    setParseError(null);
    setParsedRequest(null);
    setParsedValidation(null);
    setLastParsedPrompt("");
  }

  function runSearch() {
    const raw = {
      budgetMax: budgetMax.trim() === "" ? null : Number(budgetMax),
      bedrooms: bedrooms,
      workArea: workArea || null,
      incomeRange: incomeRange || null,
      maxDistanceBand: maxDistanceBand === "" ? null : Number(maxDistanceBand),
      priority,
      includeSuburbs,
    };

    const check = validateFilters(data, raw);
    setValidation(check);

    if (!check.ok || !check.filters) {
      setCriteriaCollapsed(false);
      explainAbortRef.current?.abort();
      setResult(null);
      setSummaryState({ status: "idle", text: "" });
      setShowAllMatches(false);
      setInlineChecks({});
      return;
    }

    const searchRes = search(data, check.filters);
    setResult(searchRes);
    setShowAllMatches(false);
    setExpandedZips({});
    setInlineChecks({});
    setExcludedOpen(false);

    const brText = check.filters.bedrooms === 0 ? "studio" : `${check.filters.bedrooms}BR`;
    const question =
      lastParsedPrompt ||
      `Find ${brText} ZIP codes near ${searchRes.workArea.name} up to ${money(check.filters.budgetMax)}/mo.`;
    void requestExplanation(searchRes, question);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    runSearch();
  }

  function toggleRow(zip: string) {
    setExpandedZips((prev) => ({ ...prev, [zip]: !prev[zip] }));
  }

  function toggleInlineCheck(zip: string) {
    setInlineChecks((prev) => {
      const current = prev[zip] ?? createEmptyInlineRentCheckState(false);
      return {
        ...prev,
        [zip]: { ...current, open: !current.open },
      };
    });
  }

  function updateInlineCheck(
    zip: string,
    updater: (prev: InlineRentCheckState) => InlineRentCheckState
  ) {
    setInlineChecks((prev) => {
      const current = prev[zip] ?? createEmptyInlineRentCheckState(true);
      return {
        ...prev,
        [zip]: updater(current),
      };
    });
  }

  const totalMatches = result?.ranked.length ?? 0;
  const displayedRanked = result
    ? showAllMatches
      ? result.ranked
      : result.ranked.slice(0, RULES.topN)
    : [];
  const hasMoreMatches = totalMatches > RULES.topN;

  const parsedBudgetNum = budgetMax.trim() === "" ? null : Number(budgetMax);
  const budgetSummary =
    parsedBudgetNum != null && Number.isFinite(parsedBudgetNum) && parsedBudgetNum > 0
      ? `${money(parsedBudgetNum)}/mo max`
      : "No budget set";
  const bedroomsSummary =
    bedrooms === 0 ? "Studio" : bedrooms != null ? `${bedrooms} BR` : "Bedrooms not set";
  const workAreaSummary =
    data.workAreas.find((w) => w.id === workArea)?.name ?? "Work area not set";

  return (
    <div className="space-y-6 min-w-0">
      {/* 1. Request bar & 2. Answer area (always full width) */}
      <div className="min-w-0">
        <section
          aria-label="Describe your housing request"
          className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 min-w-0"
        >
          <form onSubmit={handleParseRequest} noValidate className="space-y-3">
            <label htmlFor="nl-request" className="block text-sm font-semibold text-slate-800">
              Describe what you&apos;re looking for
            </label>
            <textarea
              id="nl-request"
              rows={2}
              maxLength={1000}
              value={promptText}
              onChange={(e) => {
                setPromptText(e.target.value);
                if (parseError) setParseError(null);
              }}
              placeholder="e.g., 1BR under $2,400 near Dupont Circle, or ask about a DC ZIP or rent affordability"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            {parseError && (
              <p role="alert" className="text-xs font-medium text-red-700 break-words">
                {parseError}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={isParsing}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md border border-teal-700 bg-white px-4 py-2 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 whitespace-nowrap"
              >
                {isParsing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{isParsing ? "Reading your request..." : "Fill from description"}</span>
              </button>
              <button
                type="button"
                onClick={handleClearRequest}
                disabled={isParsing}
                className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 whitespace-nowrap"
              >
                Clear
              </button>
            </div>
          </form>
        </section>

        {/* 2. Latest answer area (persistent aria-live region, full width) */}
        <div
          ref={answerAreaRef}
          aria-live="polite"
          aria-atomic="true"
          className={parsedRequest ? "mt-6 min-w-0 scroll-mt-4" : ""}
        >
          {parsedRequest && (
            <AssistantResponsePanel
              data={data}
              parsed={parsedRequest}
              userQuery={lastParsedPrompt}
              searchValidation={parsedValidation}
              onDismiss={() => {
                setParsedRequest(null);
                setParsedValidation(null);
              }}
            />
          )}
        </div>
      </div>

      {/* 3. Criteria + 4. Results */}
      <div
        className={
          criteriaCollapsed
            ? "space-y-6 min-w-0"
            : "grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start min-w-0"
        }
      >
        {criteriaCollapsed ? (
          <section
            aria-label="Search criteria"
            className="rounded-lg border border-slate-200 bg-white px-5 py-4 min-w-0"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-700">
                <span className="font-semibold text-slate-900">Criteria:</span>
                <span className="tabular-nums">{budgetSummary}</span>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <span>{bedroomsSummary}</span>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <span className="break-words">{workAreaSummary}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCriteriaCollapsed(false)}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 whitespace-nowrap"
                >
                  Edit criteria
                </button>
                <button
                  type="button"
                  onClick={runSearch}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 whitespace-nowrap"
                >
                  Find ZIP codes
                </button>
              </div>
            </div>
          </section>
        ) : (
          <section
            aria-label="Search criteria"
            className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-5 sm:p-6 min-w-0"
          >
            <h2 className="text-lg font-bold text-slate-900">Your housing criteria</h2>
            <p className="mt-1 text-sm text-slate-600">
              Compare DC ZIP codes against public HUD and Census benchmarks.
            </p>

            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
          {/* Monthly budget max */}
          <div>
            <label htmlFor="budget-max" className="block text-sm font-semibold text-slate-800 mb-1.5">
              Monthly budget max ($/mo)
            </label>
            <input
              id="budget-max"
              type="number"
              inputMode="numeric"
              min={500}
              max={10000}
              step="any"
              placeholder="e.g. 2400"
              value={budgetMax}
              onChange={(e) => setBudgetMax(e.target.value)}
              className="w-full min-h-[44px] rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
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
                      name="finder-bedrooms"
                      value={opt.value}
                      checked={selected}
                      onChange={() => onBedroomsChange(opt.value)}
                      className="sr-only"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Work area */}
          <WorkAreaCombobox
            id="work-area-combobox"
            label="Work area"
            workAreas={data.workAreas}
            value={workArea}
            onChange={setWorkArea}
          />

          {/* Income range */}
          <div>
            <label htmlFor="finder-income" className="block text-sm font-semibold text-slate-800 mb-1.5">
              Household income range <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <select
              id="finder-income"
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

          {/* Max distance */}
          <div>
            <label htmlFor="finder-distance" className="block text-sm font-semibold text-slate-800 mb-1.5">
              Max straight-line distance
            </label>
            <select
              id="finder-distance"
              value={maxDistanceBand}
              onChange={(e) => setMaxDistanceBand(e.target.value)}
              className="w-full min-h-[44px] rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            >
              <option value="">Any distance</option>
              {selectableDistanceBands.map((band) => (
                <option key={band.band} value={String(band.band)}>
                  {band.label}
                </option>
              ))}
            </select>
          </div>

          {/* Priority */}
          <fieldset>
            <legend className="block text-sm font-semibold text-slate-800 mb-1.5">Priority</legend>
            <div className="grid grid-cols-3 gap-1.5 rounded-md bg-slate-100 p-1">
              {PRIORITY_OPTIONS.map((opt) => {
                const selected = priority === opt.value;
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
                      name="finder-priority"
                      value={opt.value}
                      checked={selected}
                      onChange={() => setPriority(opt.value)}
                      className="sr-only"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Include suburbs toggle */}
          <div className="pt-1">
            <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-md border border-slate-200 bg-slate-50/70 p-3 hover:bg-slate-50">
              <input
                id="include-suburbs"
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

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-md bg-teal-700 px-4 py-2.5 text-base font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 whitespace-nowrap"
          >
            Find ZIP codes
          </button>
        </form>
      </section>
        )}

      {/* Results */}
      <section
        aria-label="Search results"
        className={criteriaCollapsed ? "space-y-5 min-w-0" : "lg:col-span-8 space-y-5 min-w-0"}
      >

        {/* Validation issues checklist */}
        {validation && !validation.ok && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-5 text-red-950"
          >
            <h3 className="text-base font-semibold text-red-900">
              Please complete the items below to run a search:
            </h3>
            <ul className="mt-2.5 space-y-1.5 text-sm">
              {validation.issues.map((issue) => (
                <li key={issue} className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border border-red-400 bg-white text-xs font-bold text-red-700"
                  >
                    !
                  </span>
                  <span>{issue}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Validation notes as grey info lines */}
        {validation && validation.notes.length > 0 && (
          <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-100/80 px-4 py-3 text-sm text-slate-700">
            {validation.notes.map((note) => (
              <div key={note} className="flex items-start gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <span>{note}</span>
              </div>
            ))}
          </div>
        )}

        {/* Empty state before valid search */}
        {!result && !parsedRequest && (!validation || validation.ok) && (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center sm:p-10">
            <h3 className="text-lg font-bold text-slate-900">No search run yet</h3>
            <p className="mx-auto mt-2 max-w-lg text-base leading-relaxed text-slate-600">
              Enter your maximum monthly budget, select a bedroom size, and choose a work area on the
              left, then select <span className="font-semibold text-slate-900">Find ZIP codes</span>.
            </p>
          </div>
        )}

        {/* Results view */}
        {result && (
          <>
            {/* Warnings in yellow */}
            {result.warnings.length > 0 && (
              <div
                role="status"
                className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950"
              >
                {result.warnings.map((warning) => (
                  <div key={warning} className="flex items-start gap-2.5 text-sm leading-relaxed">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                      aria-hidden="true"
                    />
                    <span>{warning}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Header strip + 30% of income chip */}
            <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Top matching ZIP codes
                  </h2>
                  <p className="text-sm text-slate-600">
                    Ranked for {result.workArea.name} ·{" "}
                    {result.filters.bedrooms === 0 ? "Studio" : `${result.filters.bedrooms} BR`} ·
                    Max {money(result.filters.budgetMax)}/mo
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-600 tabular-nums">
                    Showing {displayedRanked.length} of {totalMatches} matching ZIP codes
                  </p>
                </div>
                {result.incomeMaxRent && (
                  <div className="rounded-md border border-teal-200 bg-teal-50 px-3 py-1.5 text-sm font-medium text-teal-900 tabular-nums">
                    {formatIncomeMaxRent(result.incomeMaxRent)}
                  </div>
                )}
              </div>

              {/* Desktop table (md and up) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th scope="col" className="py-3 pl-5 pr-3 w-14">Rank</th>
                      <th scope="col" className="py-3 px-3">ZIP &amp; area</th>
                      <th scope="col" className="py-3 px-3">Typical rent</th>
                      <th scope="col" className="py-3 px-3">Fit</th>
                      <th scope="col" className="py-3 px-3">Distance</th>
                      <th scope="col" className="py-3 px-3">Nearest Metro</th>
                      <th scope="col" className="py-3 pl-3 pr-5 text-right">Income share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {displayedRanked.map((row) => {
                      const isExpanded = !!expandedZips[row.zip];
                      return (
                        <Fragment key={row.zip}>
                          <tr
                            onClick={() => toggleRow(row.zip)}
                            className="cursor-pointer transition-colors hover:bg-slate-50/90"
                          >
                            <td className="py-4 pl-5 pr-3 align-top font-mono text-sm font-semibold text-slate-900 tabular-nums">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleRow(row.zip);
                                }}
                                aria-expanded={isExpanded}
                                aria-label={`Row ${row.rank}, ZIP ${row.zip}, ${isExpanded ? "collapse details" : "expand details"}`}
                                className="inline-flex items-center gap-1 rounded py-0.5 text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
                                ) : (
                                  <ChevronRight className="h-4 w-4 text-slate-500" aria-hidden="true" />
                                )}
                                <span>{row.rank}</span>
                              </button>
                            </td>

                            <td className="py-4 px-3 align-top">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-slate-900 tabular-nums">
                                  ZIP {row.zip}
                                </span>
                                {row.suburb && (
                                  <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                                    suburb
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-sm text-slate-600 leading-snug max-w-[230px]">
                                {row.label}
                              </div>
                            </td>

                            <td className="py-4 px-3 align-top tabular-nums">
                              <div className="text-slate-900">
                                {money(row.benchmark.low)}–{money(row.benchmark.high)}
                              </div>
                              <div className="text-sm font-bold text-slate-900">
                                Midpoint {money(row.benchmark.expected)}
                              </div>
                              {row.benchmark.acs !== null && (
                                <div className="mt-0.5 text-xs text-slate-500">
                                  Census {money(row.benchmark.acs)}
                                  {row.benchmark.acsMoe != null ? ` ± ${money(row.benchmark.acsMoe)}` : ""}
                                </div>
                              )}
                            </td>

                            <td className="py-4 px-3 align-top">
                              <span
                                className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums ${fitBadgeClass(row.fit)}`}
                              >
                                {fitLabel(row)}
                              </span>
                            </td>

                            <td className="py-4 px-3 align-top tabular-nums">
                              <div className="font-medium text-slate-900">{row.distance.miles} mi</div>
                              <div className="text-xs text-slate-600">{row.distance.bandLabel}</div>
                            </td>

                            <td className="py-4 px-3 align-top">
                              <MetroLines metro={row.distance.nearestMetro} />
                            </td>

                            <td className="py-4 pl-3 pr-5 align-top text-right tabular-nums">
                              {row.affordability ? (
                                <div>
                                  <div className="font-medium text-slate-900">
                                    {row.affordability.text}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {row.affordability.status}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={7} className="px-5 py-4 border-t border-slate-100">
                                <div className="space-y-3">
                                  <div>
                                    <h4 className="text-xs font-semibold text-slate-700">
                                      Why ZIP {row.zip} ranked #{row.rank}
                                    </h4>
                                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700">
                                      {row.reasons.map((reason) => (
                                        <li key={reason}>{reason}</li>
                                      ))}
                                    </ul>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-medium text-slate-500 mr-1">
                                      Citations:
                                    </span>
                                    {row.benchmark.citations.map((cit) => (
                                      <span
                                        key={cit}
                                        className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700"
                                      >
                                        {cit}
                                      </span>
                                    ))}
                                  </div>
                                  <div className="pt-1">
                                    <button
                                      type="button"
                                      onClick={() => toggleInlineCheck(row.zip)}
                                      aria-expanded={!!inlineChecks[row.zip]?.open}
                                      className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-teal-700 bg-white px-3.5 py-2 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 whitespace-nowrap"
                                    >
                                      Check a rent in this ZIP
                                    </button>
                                    {inlineChecks[row.zip]?.open && (
                                      <InlineZipRentCheck
                                        data={data}
                                        zip={row.zip}
                                        isSuburb={row.suburb}
                                        bedrooms={result.filters.bedrooms}
                                        incomeRange={result.filters.incomeRange}
                                        idPrefix="desktop"
                                        state={inlineChecks[row.zip]}
                                        onUpdate={(updater) => updateInlineCheck(row.zip, updater)}
                                        onOpenInRentCheck={onOpenInRentCheck}
                                      />
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile card-list (<md, 375px-friendly) */}
              <div className="divide-y divide-slate-200 md:hidden">
                {displayedRanked.map((row) => {
                  const isExpanded = !!expandedZips[row.zip];
                  return (
                    <div key={row.zip} className="p-4">
                      <button
                        type="button"
                        onClick={() => toggleRow(row.zip)}
                        aria-expanded={isExpanded}
                        className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                #{row.rank}
                              </span>
                              <span className="font-semibold text-slate-900 tabular-nums">
                                ZIP {row.zip}
                              </span>
                              {row.suburb && (
                                <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                                  suburb
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-sm text-slate-600">{row.label}</p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums ${fitBadgeClass(row.fit)}`}
                            >
                              {fitLabel(row)}
                            </span>
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-slate-500" aria-hidden="true" />
                            )}
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-3 text-sm tabular-nums">
                          <div>
                            <div className="text-xs text-slate-500">Typical rent</div>
                            <div className="text-slate-900">
                              {money(row.benchmark.low)}–{money(row.benchmark.high)}
                            </div>
                            <div className="font-bold text-slate-900">
                              Midpoint {money(row.benchmark.expected)}
                            </div>
                            {row.benchmark.acs !== null && (
                              <div className="text-xs text-slate-500">
                                Census {money(row.benchmark.acs)}
                                {row.benchmark.acsMoe != null ? ` ± ${money(row.benchmark.acsMoe)}` : ""}
                              </div>
                            )}
                          </div>
                          <div>
                            <div className="text-xs text-slate-500">Distance</div>
                            <div className="font-medium text-slate-900">
                              {row.distance.miles} mi · {row.distance.bandLabel}
                            </div>
                            {row.affordability && (
                              <div className="mt-1">
                                <span className="text-xs text-slate-500">Income share: </span>
                                <span className="font-medium text-slate-900">
                                  {row.affordability.text}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-slate-100">
                          <div className="text-xs text-slate-500 mb-0.5">Nearest Metro</div>
                          <MetroLines metro={row.distance.nearestMetro} />
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="mt-3 rounded-md bg-slate-50 p-3 space-y-2.5 border border-slate-200">
                          <ul className="list-disc space-y-1 pl-4 text-sm text-slate-700">
                            {row.reasons.map((reason) => (
                              <li key={reason}>{reason}</li>
                            ))}
                          </ul>
                          <div className="flex flex-wrap gap-1.5">
                            {row.benchmark.citations.map((cit) => (
                              <span
                                key={cit}
                                className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs text-slate-700"
                              >
                                {cit}
                              </span>
                            ))}
                          </div>
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => toggleInlineCheck(row.zip)}
                              aria-expanded={!!inlineChecks[row.zip]?.open}
                              className="inline-flex w-full sm:w-auto min-h-[40px] items-center justify-center rounded-md border border-teal-700 bg-white px-3.5 py-2 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 whitespace-nowrap"
                            >
                              Check a rent in this ZIP
                            </button>
                            {inlineChecks[row.zip]?.open && (
                              <InlineZipRentCheck
                                data={data}
                                zip={row.zip}
                                isSuburb={row.suburb}
                                bedrooms={result.filters.bedrooms}
                                incomeRange={result.filters.incomeRange}
                                idPrefix="mobile"
                                state={inlineChecks[row.zip]}
                                onUpdate={(updater) => updateInlineCheck(row.zip, updater)}
                                onOpenInRentCheck={onOpenInRentCheck}
                              />
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {hasMoreMatches && (
                <div className="border-t border-slate-200 px-5 py-3 flex justify-center sm:justify-start">
                  <button
                    type="button"
                    onClick={() => setShowAllMatches((v) => !v)}
                    aria-expanded={showAllMatches}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-teal-700 bg-white px-4 py-2 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 whitespace-nowrap"
                  >
                    {showAllMatches
                      ? `Show top ${RULES.topN}`
                      : `Show all ${totalMatches} matches`}
                  </button>
                </div>
              )}

              <div className="border-t border-slate-200 bg-slate-50/60 px-5 py-2.5 text-xs text-slate-600">
                Select any row to view ranking reasons and source citations.
              </div>
            </div>

            {/* Summary card */}
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  {summaryState.status === "fallback" ? "Rule-based summary" : "Summary"}
                </h3>
                {summaryState.status === "ai" && (
                  <span className="text-xs text-slate-500">
                    Plain-language explanation · verified against computed figures
                  </span>
                )}
              </div>

              {summaryState.status === "loading" ? (
                <div className="mt-2.5 flex items-center gap-2 text-sm text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-teal-700" aria-hidden="true" />
                  <span>Writing plain-language explanation...</span>
                </div>
              ) : (
                <>
                  {summaryState.status === "fallback" && summaryState.notice && (
                    <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                      {summaryState.notice}
                    </p>
                  )}
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700 tabular-nums">
                    {summaryState.text || stripRuleBasedHeader(templateExplain(result))}
                  </p>
                </>
              )}
            </div>

            {/* Collapsible Excluded (n) list */}
            <div className="rounded-lg border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => setExcludedOpen((v) => !v)}
                aria-expanded={excludedOpen}
                className="flex w-full min-h-[44px] items-center justify-between px-5 py-3 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <span>Excluded ({result.excluded.length})</span>
                {excludedOpen ? (
                  <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-slate-500" aria-hidden="true" />
                )}
              </button>
              {excludedOpen && (
                <div className="border-t border-slate-200 px-5 py-4">
                  {result.excluded.length === 0 ? (
                    <p className="text-sm text-slate-600">
                      No ZIP codes were excluded under these filters.
                    </p>
                  ) : (
                    <ul className="space-y-2 text-sm text-slate-700">
                      {result.excluded.map((ex) => (
                        <li key={ex.zip} className="leading-snug">
                          <span className="font-semibold text-slate-900 tabular-nums">
                            ZIP {ex.zip}
                          </span>{" "}
                          <span className="text-slate-600">({ex.label})</span> — {ex.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* You decide box */}
            <YouDecideBox />
          </>
        )}
      </section>
      </div>
    </div>
  );
}
