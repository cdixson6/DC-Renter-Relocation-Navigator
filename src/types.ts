import type { Dataset } from "./engine";

export interface DataVintage {
  hudSafmr: string;
  acs: string;
  pulled: string;
}

export interface AppDataset extends Dataset {
  meta: Dataset["meta"] & {
    title?: string;
    builtOn?: string;
    schemaVersion?: number;
    inputFile?: string;
    dataVintage: DataVintage;
    policy?: string;
  };
}

export const METRO_LINE_META: Record<string, { color: string; name: string; border?: string }> = {
  RD: { color: "#D11F2F", name: "Red Line" },
  OR: { color: "#F7931E", name: "Orange Line" },
  SV: { color: "#A1A3A1", name: "Silver Line" },
  BL: { color: "#0076C0", name: "Blue Line" },
  YL: { color: "#FFD200", name: "Yellow Line", border: "#B59400" },
  GR: { color: "#00A650", name: "Green Line" },
};

export const YOU_DECIDE_TEXT =
  "Tour units, confirm the owner, check the commute yourself, and read the lease. This tool does not show live listings, give lease or legal advice, contact landlords, calculate commute routes, forecast rents, or rank by demographics.";

export type RequestIntent =
  | "zip_search"
  | "zip_lookup"
  | "affordability"
  | "forecast"
  | "legal"
  | "demographic_or_safety"
  | "other_out_of_scope";

export interface ParsedFiltersDraft {
  budgetMin: number | null;
  budgetMax: number | null;
  bedrooms: number | null;
  workArea: string | null;
  incomeRange: string | null;
  maxDistanceBand: number | null;
  includeSuburbs: boolean | null;
  priority: string | null;
  preferences: string[];
}

export interface ParsedUserRequest {
  intent: RequestIntent;
  filters: ParsedFiltersDraft;
  locationIsLivingPreference: boolean;
  zip: string | null;
  rent: number | null;
  incomeLow: number | null;
  incomeHigh: number | null;
  unsupportedPreferences: string[];
}

