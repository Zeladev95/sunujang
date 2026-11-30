import { supabase } from "@/integrations/supabase/client";

export type PayrollDays = {
  working_days: number;
  worked_days: number;
  absence_days: number;
  holiday_worked_days: number;
};

function ymd(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isWeekend(d: Date) {
  const w = d.getDay();
  return w === 0 || w === 6;
}

function inRange(d: string, start: string, end: string) {
  return d >= start && d <= end;
}

/**
 * Résout les jours ouvrables / travaillés / absences d'un enseignant pour une période.
 * Utilise d'abord le bulletin de paie officiel (module RH & Paie) s'il existe,
 * sinon recalcule à partir du calendrier scolaire, des jours fériés et des présences.
 */
export async function resolvePayrollDays(
  teacherId: string,
  year: number,
  month: number,
): Promise<PayrollDays> {
  const mm = String(month).padStart(2, "0");
  const from = `${year}-${mm}-01`;
  const to = ymd(new Date(year, month, 0));

  const { data: existing } = await supabase
    .from("payslips")
    .select("working_days,worked_days,absence_days,holiday_worked_days")
    .eq("teacher_id", teacherId)
    .eq("period_year", year)
    .eq("period_month", month)
    .order("generated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing && Number(existing.working_days) > 0) {
    return {
      working_days: Number(existing.working_days) || 0,
      worked_days: Number(existing.worked_days) || 0,
      absence_days: Number(existing.absence_days) || 0,
      holiday_worked_days: Number(existing.holiday_worked_days) || 0,
    };
  }

  const [{ data: holidays }, { data: calendar }, { data: attendance }] = await Promise.all([
    supabase.from("holidays").select("date,is_paid,is_recurring"),
    supabase.from("school_calendar").select("start_date,end_date,type").eq("type", "vacances"),
    supabase
      .from("teacher_attendance")
      .select("date,status,justified")
      .eq("teacher_id", teacherId)
      .gte("date", from)
      .lte("date", to),
  ]);

  const paidHolidays = new Set<string>();
  for (const h of holidays ?? []) {
    const raw = String((h as { date: string }).date);
    const d = (h as { is_recurring?: boolean }).is_recurring
      ? `${year}-${raw.slice(5, 10)}`
      : raw.slice(0, 10);
    if ((h as { is_paid?: boolean }).is_paid) paidHolidays.add(d);
  }

  const vacances = (calendar ?? []) as { start_date: string; end_date: string }[];
  const lastDay = new Date(year, month, 0).getDate();
  const workingSet = new Set<string>();
  for (let i = 1; i <= lastDay; i++) {
    const d = new Date(year, month - 1, i);
    const s = ymd(d);
    if (isWeekend(d)) continue;
    if (paidHolidays.has(s)) continue;
    if (vacances.some((v) => inRange(s, v.start_date, v.end_date))) continue;
    workingSet.add(s);
  }

  let absenceDays = 0;
  let holidayWorkedDays = 0;
  for (const rec of (attendance ?? []) as {
    date: string;
    status: string;
    justified: boolean;
  }[]) {
    const d = String(rec.date).slice(0, 10);
    if (rec.status === "absent" && !rec.justified && workingSet.has(d)) absenceDays++;
    if (rec.status === "present" && paidHolidays.has(d)) holidayWorkedDays++;
  }

  const workingDays = workingSet.size;
  return {
    working_days: workingDays,
    worked_days: Math.max(0, workingDays - absenceDays),
    absence_days: absenceDays,
    holiday_worked_days: holidayWorkedDays,
  };
}
