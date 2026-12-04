import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { AlertCircle, CheckCircle2, Download, RotateCcw, Upload, X } from "lucide-react";
import type { AppDataset } from "../types";
import { exportDatasetToCsv, parseUploadedDataset } from "../utils/adminData";

interface AdminUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: AppDataset;
  isCustomData: boolean;
  onApplyDataset: (nextData: AppDataset) => void;
  onResetDataset: () => void;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function AdminUploadModal({
  isOpen,
  onClose,
  data,
  isCustomData,
  onApplyDataset,
  onResetDataset,
}: AdminUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [hudVintage, setHudVintage] = useState(data.meta.dataVintage.hudSafmr);
  const [acsVintage, setAcsVintage] = useState(data.meta.dataVintage.acs);
  const [pulledDate, setPulledDate] = useState(data.meta.dataVintage.pulled);
  const [errors, setErrors] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setHudVintage(data.meta.dataVintage.hudSafmr);
      setAcsVintage(data.meta.dataVintage.acs);
      setPulledDate(data.meta.dataVintage.pulled);
      setErrors([]);
      setSuccessMsg(null);
      setTimeout(() => closeButtonRef.current?.focus(), 0);
    }
  }, [isOpen, data]);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function handleFile(file: File) {
    setErrors([]);
    setSuccessMsg(null);

    try {
      const content = await file.text();
      const parsed = parseUploadedDataset(file.name, content, data, {
        hudSafmr: hudVintage,
        acs: acsVintage,
        pulled: pulledDate,
      });

      if (!parsed.ok || !parsed.dataset) {
        setErrors(parsed.errors);
        return;
      }

      onApplyDataset(parsed.dataset);
      setSuccessMsg(parsed.summary ?? "Dataset updated.");
    } catch (err) {
      setErrors([err instanceof Error ? err.message : "Failed to read the selected file."]);
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-upload-title"
        className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white shadow-xl overflow-hidden my-auto"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-[#0F2544] px-5 py-4 text-white">
          <div>
            <h2 id="admin-upload-title" className="text-lg font-bold text-white">
              Admin only — Upload updated data
            </h2>
            <p className="mt-0.5 text-sm text-slate-200">
              Update rent prices, Census medians, and Metro unit metrics across the app.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close admin upload dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-200 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Active dataset status */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
            <div>
              <span className="font-semibold text-slate-900">
                Active source:{" "}
                {isCustomData ? "Uploaded admin dataset" : "Bundled dataset"}
              </span>
              <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                {data.neighborhoods.length} ZIP codes · {data.workAreas.length} work areas · pulled{" "}
                {data.meta.dataVintage.pulled}
              </div>
            </div>
            {isCustomData && (
              <button
                type="button"
                onClick={() => {
                  onResetDataset();
                  setErrors([]);
                  setSuccessMsg("Restored the bundled dataset.");
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset to bundled data</span>
              </button>
            )}
          </div>

          {/* Vintage metadata for CSV updates */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="admin-hud-vintage"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                HUD SAFMR vintage (for CSV)
              </label>
              <input
                id="admin-hud-vintage"
                type="text"
                value={hudVintage}
                onChange={(e) => setHudVintage(e.target.value)}
                className="w-full min-h-[40px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
            <div>
              <label
                htmlFor="admin-acs-vintage"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Census ACS vintage (for CSV)
              </label>
              <input
                id="admin-acs-vintage"
                type="text"
                value={acsVintage}
                onChange={(e) => setAcsVintage(e.target.value)}
                className="w-full min-h-[40px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
            <div>
              <label
                htmlFor="admin-pulled-date"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Pulled date (for CSV)
              </label>
              <input
                id="admin-pulled-date"
                type="text"
                value={pulledDate}
                onChange={(e) => setPulledDate(e.target.value)}
                className="w-full min-h-[40px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          </div>

          {/* File upload dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? "border-teal-600 bg-teal-50/70"
                : "border-slate-300 bg-slate-50/60"
            }`}
          >
            <Upload className="mx-auto h-7 w-7 text-slate-500" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-slate-900">
              Drop a <code className="font-mono text-xs">.csv</code> price/metrics sheet or full{" "}
              <code className="font-mono text-xs">.json</code> dataset here
            </p>
            <p className="mt-1 text-xs text-slate-600">
              CSV updates merge by <code className="font-mono">zip</code> (e.g.{" "}
              <code className="font-mono">safmr_0..3</code>,{" "}
              <code className="font-mono">acs_0..3</code>,{" "}
              <code className="font-mono">moe_0..3</code>,{" "}
              <code className="font-mono">metro_miles</code>). Every upload is checked with{" "}
              <code className="font-mono">validateDataset()</code>.
            </p>

            <div className="mt-4">
              <label
                htmlFor="admin-file-upload"
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 focus-within:ring-2 focus-within:ring-teal-600 focus-within:ring-offset-2"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Choose CSV or JSON file</span>
                <input
                  ref={fileInputRef}
                  id="admin-file-upload"
                  type="file"
                  accept=".csv,.json,application/json,text/csv"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* Feedback messages */}
          {errors.length > 0 && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-950"
            >
              <div className="flex items-center gap-2 font-semibold text-red-900">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                <span>Upload rejected — schema validation found issues:</span>
              </div>
              <ul className="mt-2 list-disc pl-5 space-y-1 text-xs">
                {errors.slice(0, 12).map((err) => (
                  <li key={err}>{err}</li>
                ))}
                {errors.length > 12 && (
                  <li>...and {errors.length - 12} more validation issue(s).</li>
                )}
              </ul>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Export current templates */}
          <div className="border-t border-slate-200 pt-4">
            <div className="text-xs font-semibold text-slate-700 mb-2">
              Export current active data to edit and re-upload
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    "dc_rent_prices_metrics.csv",
                    exportDatasetToCsv(data),
                    "text/csv;charset=utf-8"
                  )
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <Download className="h-4 w-4 text-slate-600" aria-hidden="true" />
                <span>Download prices &amp; metrics (CSV)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    "dc_rent_data.json",
                    JSON.stringify(data, null, 2),
                    "application/json"
                  )
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <Download className="h-4 w-4 text-slate-600" aria-hidden="true" />
                <span>Download full dataset (JSON)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
