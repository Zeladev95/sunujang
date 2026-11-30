import { supabase } from "@/integrations/supabase/client";

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Returns the color only when it is a plain hex color, otherwise the fallback. */
export function safeCssColor(value: unknown, fallback: string): string {
  const v = typeof value === "string" ? value.trim() : "";
  return HEX_COLOR.test(v) ? v : fallback;
}

/** Prevents spreadsheet apps from interpreting stored text as a formula. */
export function neutralizeSpreadsheetValue<T>(value: T): T | string {
  if (typeof value !== "string") return value;
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export function safeSheetRows<T extends Record<string, unknown>>(rows: T[]): T[] {
  return rows.map(
    (row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [k, neutralizeSpreadsheetValue(v)]),
      ) as T,
  );
}

export function safeSheetMatrix(rows: unknown[][]): unknown[][] {
  return rows.map((r) => r.map((v) => neutralizeSpreadsheetValue(v)));
}

/**
 * Opens an attendance justification. New records store the private file path,
 * which is turned into a short-lived link only when the user opens it.
 */
export async function openAttendanceDocument(stored: string) {
  const win = window.open("", "_blank");
  let url = stored;
  if (!/^https?:\/\//i.test(stored)) {
    const { data, error } = await supabase.storage
      .from("attendance-docs")
      .createSignedUrl(stored, 60 * 5);
    if (error || !data?.signedUrl) {
      win?.close();
      throw new Error("Impossible d'ouvrir la pièce justificative.");
    }
    url = data.signedUrl;
  }
  if (win) win.location.href = url;
  else window.open(url, "_blank", "noopener");
}
