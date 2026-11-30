import { useQuery } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { setPdfBranding } from "@/lib/print";

export type AppSettings = {
  school_name: string;
  currency: string;
  currency_symbol: string;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  academic_year: string;
  pdf_primary_color?: string;
  pdf_header_text?: string | null;
  pdf_footer_text?: string | null;
  pdf_show_logo?: boolean;
  pdf_show_school_info?: boolean;
  meal_fee_monthly?: number;
};

const DEFAULTS: AppSettings = {
  school_name: "Mon École",
  currency: "EUR",
  currency_symbol: "€",
  logo_url: null,
  address: null,
  phone: null,
  email: null,
  academic_year: "2025-2026",
  pdf_primary_color: "#3b5bdb",
  pdf_header_text: null,
  pdf_footer_text: null,
  pdf_show_logo: true,
  pdf_show_school_info: true,
  meal_fee_monthly: 0,
};

// ---- Per-user "active academic year" override ----------------------------
// The admin's `app_settings.academic_year` defines the global default. Each
// user can pin themselves to a specific year (stored locally) so that a
// global change by the admin does not interrupt their in-progress data entry.

const ACTIVE_YEAR_KEY = "active_academic_year";
const listeners = new Set<() => void>();

function readActiveYear(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ACTIVE_YEAR_KEY);
  } catch {
    return null;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === ACTIVE_YEAR_KEY) cb();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

export function setActiveAcademicYear(year: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (year) window.localStorage.setItem(ACTIVE_YEAR_KEY, year);
    else window.localStorage.removeItem(ACTIVE_YEAR_KEY);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

export function useActiveAcademicYearOverride(): string | null {
  return useSyncExternalStore(subscribe, readActiveYear, () => null);
}

export function useAppSettings() {
  const q = useQuery({
    queryKey: ["app_settings"],
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("*").maybeSingle();
      return (data as AppSettings | null) ?? DEFAULTS;
    },
    staleTime: 60_000,
  });
  const base = q.data ?? DEFAULTS;
  const override = useActiveAcademicYearOverride();
  const settings: AppSettings = {
    ...base,
    academic_year: override ?? base.academic_year,
  };
  useEffect(() => {
    setPdfBranding({
      school_name: settings.school_name,
      logo_url: settings.logo_url,
      address: settings.address,
      phone: settings.phone,
      email: settings.email,
      pdf_primary_color: settings.pdf_primary_color,
      pdf_header_text: settings.pdf_header_text,
      pdf_footer_text: settings.pdf_footer_text,
      pdf_show_logo: settings.pdf_show_logo,
      pdf_show_school_info: settings.pdf_show_school_info,
    });
  }, [settings]);
  return settings;
}

/** Global default academic year configured by the admin (ignores local override). */
export function useGlobalAcademicYear(): string {
  const q = useQuery({
    queryKey: ["app_settings"],
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("*").maybeSingle();
      return (data as AppSettings | null) ?? DEFAULTS;
    },
    staleTime: 60_000,
  });
  return (q.data ?? DEFAULTS).academic_year;
}

/** First year of the academic year string "YYYY-YYYY". */
export function academicYearStart(year: string): number {
  const m = year.match(/^(\d{4})/);
  return m ? Number(m[1]) : new Date().getFullYear();
}

export function formatMoney(amount: number, symbol: string) {
  return `${Number(amount || 0).toLocaleString("fr-FR")} ${symbol}`;
}
