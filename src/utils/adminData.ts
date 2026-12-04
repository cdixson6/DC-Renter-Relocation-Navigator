import { validateDataset } from "../engine";
import type { AppDataset } from "../types";

export const ADMIN_STORAGE_KEY = "dc_renter_admin_dataset_v1";

export interface ParseResult {
  ok: boolean;
  dataset: AppDataset | null;
  errors: string[];
  summary: string | null;
}

function parseCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        cells.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
  }
  cells.push(current.trim());
  return cells;
}

function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportDatasetToCsv(data: AppDataset): string {
  const headers = [
    "zip",
    "label",
    "jurisdiction",
    "suburb",
    "safmr_0",
    "safmr_1",
    "safmr_2",
    "safmr_3",
    "acs_all",
    "acs_0",
    "acs_1",
    "acs_2",
    "acs_3",
    "moe_0",
    "moe_1",
    "moe_2",
    "moe_3",
    "topcoded_0",
    "topcoded_1",
    "topcoded_2",
    "topcoded_3",
    "metro_name",
    "metro_miles",
    "metro_lines",
    "metro_within_1mi",
  ];

  const rows = data.neighborhoods.map((n) => [
    n.zip,
    n.label,
    n.jurisdiction,
    n.suburb,
    n.safmr["0"],
    n.safmr["1"],
    n.safmr["2"],
    n.safmr["3"],
    n.acsMedianGrossRent.all ?? "",
    n.acsMedianGrossRent["0"] ?? "",
    n.acsMedianGrossRent["1"] ?? "",
    n.acsMedianGrossRent["2"] ?? "",
    n.acsMedianGrossRent["3"] ?? "",
    n.acsMoe["0"] ?? "",
    n.acsMoe["1"] ?? "",
    n.acsMoe["2"] ?? "",
    n.acsMoe["3"] ?? "",
    n.acsTopCoded["0"],
    n.acsTopCoded["1"],
    n.acsTopCoded["2"],
    n.acsTopCoded["3"],
    n.nearestMetro.name,
    n.nearestMetro.miles,
    n.nearestMetro.lines.join(";"),
    n.metroStationsWithin1mi ?? "",
  ]);

  return [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\n");
}

function parseOptionalNumber(raw: string | undefined): number | null | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed.toLowerCase() === "null") return null;
  const cleaned = trimmed.replace(/[$,]/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

function parseOptionalBoolean(raw: string | undefined): boolean | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  const v = raw.trim().toLowerCase();
  if (v === "true" || v === "1" || v === "yes") return true;
  if (v === "false" || v === "0" || v === "no") return false;
  return undefined;
}

export function parseUploadedDataset(
  fileName: string,
  content: string,
  currentData: AppDataset,
  vintageOverrides?: { hudSafmr?: string; acs?: string; pulled?: string }
): ParseResult {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".json")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch (err) {
      return {
        ok: false,
        dataset: null,
        errors: [
          `Invalid JSON syntax: ${err instanceof Error ? err.message : "Could not parse file."}`,
        ],
        summary: null,
      };
    }

    const problems = validateDataset(parsed);
    if (problems.length > 0) {
      return {
        ok: false,
        dataset: null,
        errors: problems,
        summary: null,
      };
    }

    const validData = parsed as AppDataset;
    return {
      ok: true,
      dataset: validData,
      errors: [],
      summary: `Loaded full dataset JSON with ${validData.neighborhoods.length} ZIP codes and ${validData.workAreas.length} work areas.`,
    };
  }

  if (lower.endsWith(".csv")) {
    const lines = content
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);

    if (lines.length < 2) {
      return {
        ok: false,
        dataset: null,
        errors: ["CSV must include a header row and at least one data row."],
        summary: null,
      };
    }

    const headers = parseCsvRow(lines[0]).map((h) => h.toLowerCase().trim());
    const zipIdx = headers.indexOf("zip");
    if (zipIdx === -1) {
      return {
        ok: false,
        dataset: null,
        errors: ['CSV must include a "zip" column.'],
        summary: null,
      };
    }

    const col = (name: string) => headers.indexOf(name);
    const cloned: AppDataset = JSON.parse(JSON.stringify(currentData));
    const byZip = new Map(cloned.neighborhoods.map((n) => [n.zip, n]));

    const rowErrors: string[] = [];
    let updatedCount = 0;

    for (let i = 1; i < lines.length; i++) {
      const cells = parseCsvRow(lines[i]);
      const rawZip = (cells[zipIdx] ?? "").trim().padStart(5, "0");
      const target = byZip.get(rawZip);
      if (!target) {
        rowErrors.push(`Row ${i + 1}: ZIP "${cells[zipIdx] ?? ""}" is not in the active dataset.`);
        continue;
      }

      const get = (name: string) => {
        const idx = col(name);
        return idx >= 0 ? cells[idx] : undefined;
      };

      const labelVal = get("label");
      if (labelVal !== undefined && labelVal.trim() !== "") {
        target.label = labelVal.trim();
      }

      for (const k of ["0", "1", "2", "3"]) {
        const safmrVal = parseOptionalNumber(get(`safmr_${k}`));
        if (safmrVal !== undefined) {
          if (safmrVal === null || Number.isNaN(safmrVal)) {
            rowErrors.push(`Row ${i + 1} (${rawZip}): safmr_${k} must be a valid dollar amount.`);
          } else {
            target.safmr[k] = safmrVal;
          }
        }

        const acsVal = parseOptionalNumber(get(`acs_${k}`));
        if (acsVal !== undefined) {
          if (Number.isNaN(acsVal)) {
            rowErrors.push(`Row ${i + 1} (${rawZip}): acs_${k} must be a number or blank.`);
          } else {
            target.acsMedianGrossRent[k] = acsVal;
          }
        }

        const moeVal = parseOptionalNumber(get(`moe_${k}`));
        if (moeVal !== undefined) {
          if (Number.isNaN(moeVal)) {
            rowErrors.push(`Row ${i + 1} (${rawZip}): moe_${k} must be a number or blank.`);
          } else {
            target.acsMoe[k] = moeVal;
          }
        }

        const tcVal = parseOptionalBoolean(get(`topcoded_${k}`));
        if (tcVal !== undefined) {
          target.acsTopCoded[k] = tcVal;
        }
      }

      const acsAll = parseOptionalNumber(get("acs_all"));
      if (acsAll !== undefined) {
        if (Number.isNaN(acsAll)) {
          rowErrors.push(`Row ${i + 1} (${rawZip}): acs_all must be a number or blank.`);
        } else {
          target.acsMedianGrossRent.all = acsAll;
        }
      }

      const metroName = get("metro_name");
      if (metroName !== undefined && metroName.trim() !== "") {
        target.nearestMetro.name = metroName.trim();
      }

      const metroMiles = parseOptionalNumber(get("metro_miles"));
      if (metroMiles !== undefined) {
        if (metroMiles === null || Number.isNaN(metroMiles)) {
          rowErrors.push(`Row ${i + 1} (${rawZip}): metro_miles must be a valid number.`);
        } else {
          target.nearestMetro.miles = metroMiles;
        }
      }

      const metroLines = get("metro_lines");
      if (metroLines !== undefined && metroLines.trim() !== "") {
        target.nearestMetro.lines = metroLines
          .split(/[;|,\s]+/)
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
      }

      const metroWithin = parseOptionalNumber(get("metro_within_1mi"));
      if (metroWithin !== undefined) {
        if (Number.isNaN(metroWithin)) {
          rowErrors.push(`Row ${i + 1} (${rawZip}): metro_within_1mi must be a number or blank.`);
        } else if (metroWithin !== null) {
          target.metroStationsWithin1mi = metroWithin;
        }
      }

      updatedCount++;
    }

    if (rowErrors.length > 0) {
      return {
        ok: false,
        dataset: null,
        errors: rowErrors,
        summary: null,
      };
    }

    if (updatedCount === 0) {
      return {
        ok: false,
        dataset: null,
        errors: ["No matching ZIP rows were found to update."],
        summary: null,
      };
    }

    if (vintageOverrides?.hudSafmr?.trim()) {
      cloned.meta.dataVintage.hudSafmr = vintageOverrides.hudSafmr.trim();
    }
    if (vintageOverrides?.acs?.trim()) {
      cloned.meta.dataVintage.acs = vintageOverrides.acs.trim();
    }
    if (vintageOverrides?.pulled?.trim()) {
      cloned.meta.dataVintage.pulled = vintageOverrides.pulled.trim();
    }

    const problems = validateDataset(cloned);
    if (problems.length > 0) {
      return {
        ok: false,
        dataset: null,
        errors: problems,
        summary: null,
      };
    }

    return {
      ok: true,
      dataset: cloned,
      errors: [],
      summary: `Updated prices and unit metrics for ${updatedCount} ZIP code${updatedCount === 1 ? "" : "s"}.`,
    };
  }

  return {
    ok: false,
    dataset: null,
    errors: ["Unsupported file type. Please upload a .json dataset or .csv price/metrics update."],
    summary: null,
  };
}
