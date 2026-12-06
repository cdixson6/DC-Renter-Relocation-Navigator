import { useMemo, useState } from "react";
import { Lock } from "lucide-react";
import rawData from "../data/dc_rent_data.json";
import { validateDataset, type BR, type IncomeRangeId } from "./engine";
import type { AppDataset } from "./types";
import { ADMIN_STORAGE_KEY } from "./utils/adminData";
import { ZipFinderTab } from "./components/ZipFinderTab";
import { type OpenInRentCheckPayload } from "./components/InlineZipRentCheck";
import { RentCheckTab, type RentCheckHandoff } from "./components/RentCheckTab";
import { AboutSourcesTab } from "./components/AboutSourcesTab";
import { AdminUploadModal } from "./components/AdminUploadModal";

type TabId = "finder" | "rent-check" | "about";

const TABS: { id: TabId; label: string }[] = [
  { id: "finder", label: "Find DC ZIP codes" },
  { id: "rent-check", label: "Is this rent fair?" },
  { id: "about", label: "About & sources" },
];

function loadInitialAdminOverride(): AppDataset | null {
  try {
    const saved = window.localStorage.getItem(ADMIN_STORAGE_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    const problems = validateDataset(parsed);
    if (problems.length > 0) {
      window.localStorage.removeItem(ADMIN_STORAGE_KEY);
      return null;
    }
    return parsed as AppDataset;
  } catch {
    return null;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>("finder");
  const [includeSuburbs, setIncludeSuburbs] = useState<boolean>(false);
  const [bedrooms, setBedrooms] = useState<BR | null>(null);
  const [incomeRange, setIncomeRange] = useState<IncomeRangeId | "">("");
  const [rentHandoff, setRentHandoff] = useState<RentCheckHandoff | null>(null);
  const [adminOpen, setAdminOpen] = useState<boolean>(false);
  const [uploadedData, setUploadedData] = useState<AppDataset | null>(() =>
    loadInitialAdminOverride()
  );

  const datasetProblems = useMemo(() => {
    const problems = validateDataset(rawData);
    if (problems.length > 0) {
      console.error("Dataset validation problems:", problems);
    }
    return problems;
  }, []);

  if (datasetProblems.length > 0) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center">
          <h1 className="text-xl font-bold text-slate-900">Data update in progress</h1>
          <p className="mt-2 text-base text-slate-600">
            The public rent benchmark dataset is temporarily unavailable. Please check back shortly.
          </p>
        </div>
      </main>
    );
  }

  const bundledData = rawData as unknown as AppDataset;
  const data = uploadedData ?? bundledData;
  const { hudSafmr, acs, pulled } = data.meta.dataVintage;

  function handleOpenInRentCheck(payload: OpenInRentCheckPayload) {
    const prevBedrooms = bedrooms;
    if (payload.isSuburb && !includeSuburbs) {
      setIncludeSuburbs(true);
    }
    setBedrooms(payload.bedrooms);
    if (payload.incomeRange !== null) {
      setIncomeRange(payload.incomeRange);
    }
    setRentHandoff((prev) => ({
      seq: (prev?.seq ?? 0) + 1,
      zip: payload.zip,
      bedrooms: payload.bedrooms,
      prevBedrooms,
      rent: payload.rent,
      utilitiesIncluded: payload.utilitiesIncluded,
      utilitiesEstimate: payload.utilitiesEstimate,
      listingText: payload.listingText,
      carriedResult: payload.carriedResult,
    }));
    setActiveTab("rent-check");
  }

  function handleApplyDataset(nextData: AppDataset) {
    setUploadedData(nextData);
    try {
      window.localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(nextData));
    } catch {
      // Ignore storage quota errors; dataset still applies in memory
    }
  }

  function handleResetDataset() {
    setUploadedData(null);
    try {
      window.localStorage.removeItem(ADMIN_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Navy header */}
      <header className="bg-[#0F2544] text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-6 pb-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-[1.75rem] font-bold tracking-tight text-white">
              DC Renter &amp; Relocation Navigator
            </h1>
            <p className="mt-1 text-sm sm:text-base text-slate-200">
              HUD and Census benchmarks · you decide
            </p>
          </div>

          {/* Small top-right Admin only area */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              aria-haspopup="dialog"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0"
            >
              <Lock className="h-3.5 w-3.5 shrink-0 text-teal-300" aria-hidden="true" />
              <span>Admin only</span>
            </button>
          </div>
        </div>

        {/* Navigation tabs */}
        <div className="bg-white border-b border-slate-200">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <nav
              role="tablist"
              aria-label="Primary sections"
              className="flex items-center gap-6 overflow-x-auto"
            >
              {TABS.map((tab, index) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`tab-${tab.id}`}
                    aria-selected={isActive}
                    aria-controls={`panel-${tab.id}`}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowRight") {
                        e.preventDefault();
                        const next = TABS[(index + 1) % TABS.length];
                        setActiveTab(next.id);
                        document.getElementById(`tab-${next.id}`)?.focus();
                      } else if (e.key === "ArrowLeft") {
                        e.preventDefault();
                        const prev = TABS[(index - 1 + TABS.length) % TABS.length];
                        setActiveTab(prev.id);
                        document.getElementById(`tab-${prev.id}`)?.focus();
                      } else if (e.key === "Home") {
                        e.preventDefault();
                        setActiveTab(TABS[0].id);
                        document.getElementById(`tab-${TABS[0].id}`)?.focus();
                      } else if (e.key === "End") {
                        e.preventDefault();
                        const last = TABS[TABS.length - 1];
                        setActiveTab(last.id);
                        document.getElementById(`tab-${last.id}`)?.focus();
                      }
                    }}
                    className={`relative py-3.5 text-sm sm:text-base font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-inset ${
                      isActive
                        ? "border-teal-700 text-teal-800"
                        : "border-transparent text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 sm:py-8">
        <div
          role="tabpanel"
          id="panel-finder"
          aria-labelledby="tab-finder"
          hidden={activeTab !== "finder"}
        >
          <ZipFinderTab
            data={data}
            includeSuburbs={includeSuburbs}
            onIncludeSuburbsChange={setIncludeSuburbs}
            bedrooms={bedrooms}
            onBedroomsChange={setBedrooms}
            incomeRange={incomeRange}
            onIncomeRangeChange={setIncomeRange}
            onOpenInRentCheck={handleOpenInRentCheck}
          />
        </div>
        <div
          role="tabpanel"
          id="panel-rent-check"
          aria-labelledby="tab-rent-check"
          hidden={activeTab !== "rent-check"}
        >
          <RentCheckTab
            data={data}
            includeSuburbs={includeSuburbs}
            onIncludeSuburbsChange={setIncludeSuburbs}
            bedrooms={bedrooms}
            onBedroomsChange={setBedrooms}
            incomeRange={incomeRange}
            onIncomeRangeChange={setIncomeRange}
            handoff={rentHandoff}
          />
        </div>
        <div
          role="tabpanel"
          id="panel-about"
          aria-labelledby="tab-about"
          hidden={activeTab !== "about"}
        >
          <AboutSourcesTab data={data} />
        </div>
      </main>

      {/* Footer on every page */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-4 text-sm text-slate-600">
          Data as of: HUD {hudSafmr} · Census ACS {acs} · pulled {pulled}
        </div>
      </footer>

      <AdminUploadModal
        isOpen={adminOpen}
        onClose={() => setAdminOpen(false)}
        data={data}
        isCustomData={uploadedData !== null}
        onApplyDataset={handleApplyDataset}
        onResetDataset={handleResetDataset}
      />
    </div>
  );
}
