import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  computePayroll,
  solveBaseForNet,
  rulesFromLegacySettings,
  money,
  earningsFromItems,
  type PayrollRule,
  type EarningItem,
  type EarningItemRow,
} from "@/lib/payroll-engine";

type Settings = {
  ipres_employee_pct: number;
  ipres_cadre_extra_pct: number;
  ipres_ceiling: number;
  ipm_employee_pct: number;
  ipres_employer_pct: number;
  ipres_cadre_employer_extra_pct: number;
  css_employer_pct: number;
  accident_employer_pct: number;
  ipm_employer_pct: number;
  cfce_employer_pct: number;
  formation_employer_pct: number;
  holiday_bonus_pct: number;
};

async function checkPayrollRole(supabase: any, userId: string) {
  const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  const allowed = (roles ?? []).some(
    (r: { role: string }) => r.role === "admin" || r.role === "accountant",
  );
  if (!allowed) throw new Response("Forbidden", { status: 403 });
}

async function currentSchoolId(supabase: any, userId: string): Promise<string | undefined> {
  const { data } = await supabase
    .from("profiles")
    .select("school_id")
    .eq("id", userId)
    .maybeSingle();
  return data?.school_id ?? undefined;
}

function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

function eachDay(year: number, month: number): Date[] {
  const days: Date[] = [];
  const last = new Date(year, month, 0).getDate();
  for (let i = 1; i <= last; i++) days.push(new Date(year, month - 1, i));
  return days;
}

function isWeekend(d: Date) {
  const w = d.getDay();
  return w === 0 || w === 6;
}

function dateInRange(d: string, start: string, end: string) {
  return d >= start && d <= end;
}

function buildHolidaySet(
  holidays: { date: string; is_paid: boolean; is_recurring: boolean }[],
  year: number,
): { paid: Set<string>; all: Set<string> } {
  const paid = new Set<string>();
  const all = new Set<string>();
  for (const h of holidays) {
    if (h.is_recurring) {
      const md = h.date.slice(5);
      const d = `${year}-${md}`;
      all.add(d);
      if (h.is_paid) paid.add(d);
    } else {
      all.add(h.date);
      if (h.is_paid) paid.add(h.date);
    }
  }
  return { paid, all };
}

function computeMonthDays(
  year: number,
  month: number,
  paidHolidays: Set<string>,
  vacances: { start_date: string; end_date: string }[],
) {
  const days = eachDay(year, month);
  const inVacances = (d: string) => vacances.some((v) => dateInRange(d, v.start_date, v.end_date));
  let working = 0;
  const workingDates: string[] = [];
  for (const d of days) {
    const s = ymd(d);
    if (isWeekend(d)) continue;
    if (paidHolidays.has(s)) continue;
    if (inVacances(s)) continue;
    working++;
    workingDates.push(s);
  }
  return { working, workingDates };
}

export async function loadContext(supabase: any, year: number, month: number, schoolId?: string) {
  const scope = (q: any) => (schoolId ? q.eq("school_id", schoolId) : q);
  const periodStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const periodEnd = ymd(new Date(year, month, 0));
  const [{ data: settings }, { data: holidays }, { data: calendar }, { data: ruleRows }] =
    await Promise.all([
      scope(supabase.from("payroll_settings").select("*")).maybeSingle(),
      scope(supabase.from("holidays").select("date,is_paid,is_recurring")),
      scope(
        supabase.from("school_calendar").select("start_date,end_date,type").eq("type", "vacances"),
      ),
      scope(
        supabase
          .from("payroll_rules")
          .select("*")
          .eq("active", true)
          .lte("effective_from", periodEnd)
          .or(`effective_to.is.null,effective_to.gte.${periodStart}`),
      ),
    ]);
  if (!settings) throw new Error("Paramètres de paie introuvables");
  const { paid, all } = buildHolidaySet(holidays ?? [], year);
  const { working, workingDates } = computeMonthDays(year, month, paid, calendar ?? []);
  // Règles configurées pour la période ; à défaut, dérivées des anciens paramètres.
  // Filtre défensif : on ne garde que les règles de l'établissement et un seul
  // enregistrement par code (le plus récemment applicable).
  const own = (ruleRows ?? []).filter((r: any) => !schoolId || r.school_id === schoolId);
  const byCode = new Map<string, any>();
  for (const r of own as any[]) {
    const prev = byCode.get(r.code);
    if (!prev || String(r.effective_from ?? "") > String(prev.effective_from ?? "")) {
      byCode.set(r.code, r);
    }
  }
  const uniqueRules = [...byCode.values()];
  const rules: PayrollRule[] =
    uniqueRules.length > 0
      ? uniqueRules.map((r) => ({
          ...r,
          rate: Number(r.rate ?? 0),
          fixed_amount: Number(r.fixed_amount ?? 0),
          ceiling: r.ceiling == null ? null : Number(r.ceiling),
          floor: r.floor == null ? null : Number(r.floor),
          exempt_amount: Number(r.exempt_amount ?? 0),
          cadre_extra_rate: Number(r.cadre_extra_rate ?? 0),
          fixed_base_amount: Number(r.fixed_base_amount ?? 0),
        }))
      : rulesFromLegacySettings(settings as Settings);
  return {
    settings: settings as Settings,
    rules,
    paidHolidays: paid,
    allHolidays: all,
    workingDays: working,
    workingDates,
  };
}

export async function computeOne(
  supabase: any,
  teacher: {
    id: string;
    monthly_salary: number | null;
    full_name: string;
    school_id?: string;
  },
  year: number,
  month: number,
  ctx: Awaited<ReturnType<typeof loadContext>>,
) {
  const { settings, rules: allRules, paidHolidays, workingDays, workingDates } = ctx;

  const [
    { data: profile },
    { data: attendance },
    { data: advanceRows },
    { data: itemRows },
    { data: exclusionRows },
  ] = await Promise.all([
    supabase
      .from("teacher_payroll_profile")
      .select(
        "is_cadre,bonus_default,remuneration_type,contract_amount,allowances_default,overtime_default",
      )
      .eq("teacher_id", teacher.id)
      .maybeSingle(),
    supabase
      .from("teacher_attendance")
      .select("date,status,justified")
      .eq("teacher_id", teacher.id)
      .gte("date", `${year}-${String(month).padStart(2, "0")}-01`)
      .lte("date", ymd(new Date(year, month, 0))),
    supabase
      .from("payroll_advances")
      .select("kind,monthly_installment,remaining,status")
      .eq("teacher_id", teacher.id)
      .eq("status", "active"),
    supabase
      .from("payroll_earning_items")
      .select(
        "code,label,category,amount,base_amount,quantity,taxable,contributable,active,sort_order",
      )
      .eq("teacher_id", teacher.id)
      .eq("active", true)
      .order("sort_order"),
    supabase
      .from("teacher_payroll_rule_exclusions")
      .select("rule_code")
      .eq("teacher_id", teacher.id),
  ]);

  // Règles de paie désactivées pour cet enseignant (retenues non applicables).
  const excludedCodes = new Set(
    ((exclusionRows ?? []) as { rule_code: string }[]).map((e) => e.rule_code),
  );
  const rules = allRules.filter((r) => !excludedCodes.has(r.code));

  const isCadre = !!profile?.is_cadre;
  const remunerationType = (profile?.remuneration_type ?? "base") as "gross" | "net" | "base";
  const contractAmount =
    Number(profile?.contract_amount ?? 0) || Number(teacher.monthly_salary ?? 0);

  // Rubriques de gains configurées pour l'enseignant. À défaut (contrats non encore
  // migrés), on reconstitue les rubriques depuis les anciennes colonnes du contrat.
  const rawItems = ((itemRows ?? []) as EarningItemRow[]).filter((i) => i.code !== "BASE");
  const items: EarningItemRow[] =
    rawItems.length > 0
      ? rawItems
      : (
          [
            {
              code: "PRIME",
              label: "Primes",
              category: "bonus",
              amount: Number(profile?.bonus_default ?? 0),
              taxable: false,
              contributable: false,
              active: true,
              sort_order: 30,
            },
            {
              code: "INDEM",
              label: "Indemnités",
              category: "allowance",
              amount: Number(profile?.allowances_default ?? 0),
              taxable: false,
              contributable: false,
              active: true,
              sort_order: 40,
            },
            {
              code: "HS",
              label: "Heures supplémentaires",
              category: "overtime",
              amount: Number(profile?.overtime_default ?? 0),
              taxable: true,
              contributable: true,
              active: true,
              sort_order: 20,
            },
          ] as EarningItemRow[]
        ).filter((i) => Number(i.amount) > 0);

  const sumByCategory = (...cats: string[]) =>
    items
      .filter((i) => cats.includes(i.category) && Number(i.amount) > 0)
      .reduce((s, i) => s + Number(i.amount), 0);
  const allowances = sumByCategory("allowance");
  const overtime = sumByCategory("overtime");
  const bonuses = sumByCategory(
    "bonus",
    "transport",
    "meal",
    "performance",
    "exceptional",
    "responsibility",
    "sursalaire",
    "other",
  );

  const workingSet = new Set(workingDates);
  let absenceUnjustified = 0;
  let absenceJustified = 0;
  let presentDays = 0;
  let lateDays = 0;
  let holidayWorkedDays = 0;
  const seen = new Set<string>();
  for (const rec of (attendance ?? []) as {
    date: string;
    status: string;
    justified: boolean;
  }[]) {
    const d = String(rec.date).slice(0, 10);
    const status = String(rec.status ?? "").toLowerCase();
    if (status === "present" && paidHolidays.has(d)) holidayWorkedDays++;
    if (!workingSet.has(d) || seen.has(d)) continue;
    seen.add(d);
    if (status === "absent") {
      if (rec.justified) absenceJustified++;
      else absenceUnjustified++;
    } else if (status === "late" || status === "retard") {
      lateDays++;
      presentDays++;
    } else if (status === "present") {
      presentDays++;
    }
  }
  // Les absences (justifiées ou non) réduisent les jours travaillés ;
  // seules les absences non justifiées sont retenues sur le salaire.
  const absenceDays = absenceUnjustified + absenceJustified;
  const workedDays = Math.max(0, workingDays - absenceDays);

  // Éléments variables (hors salaire de base)
  const provisionalDaily = workingDays > 0 ? contractAmount / workingDays : 0;
  const holidayBonus =
    provisionalDaily * holidayWorkedDays * (Number(settings.holiday_bonus_pct ?? 0) / 100);

  // Toutes les rubriques (primes, indemnités, heures supp., sursalaire, bonus férié)
  // entrent dans le TOTAL DES GAINS : elles augmentent donc réellement le net à payer,
  // en ne subissant que les cotisations auxquelles elles sont explicitement soumises.
  const otherEarnings: EarningItem[] = earningsFromItems(items);
  if (holidayBonus > 0) {
    otherEarnings.push({
      code: "FERIE",
      label: "Bonus jours fériés travaillés",
      category: "bonus",
      amount: holidayBonus,
      taxable: false,
      contributable: false,
      quantity: `${holidayWorkedDays} j`,
    });
  }

  // Détermination du salaire de base selon le type de rémunération
  let baseSalary: number;
  let contractNet: number | null = null;
  if (remunerationType === "net") {
    contractNet = contractAmount;
    baseSalary = solveBaseForNet(contractAmount, {
      rules,
      isCadre,
      otherEarnings,
    }).base_salary;
  } else if (remunerationType === "gross") {
    baseSalary = Math.max(0, contractAmount - otherEarnings.reduce((s, e) => s + e.amount, 0));
  } else {
    baseSalary = contractAmount;
  }

  const dailyRate = workingDays > 0 ? baseSalary / workingDays : 0;
  const absenceDeduction = dailyRate * absenceUnjustified;

  let advances = 0;
  let loanRepayments = 0;
  for (const a of (advanceRows ?? []) as {
    kind: string;
    monthly_installment: number | null;
    remaining: number | null;
  }[]) {
    const due = Math.min(
      Number(a.monthly_installment ?? 0),
      Number(a.remaining ?? 0) || Number(a.monthly_installment ?? 0),
    );
    if (due <= 0) continue;
    if (a.kind === "loan") loanRepayments += due;
    else advances += due;
  }

  const result = computePayroll({
    earnings: [
      {
        code: "BASE",
        label: "Salaire de base",
        amount: baseSalary,
        category: "base_salary",
        taxable: true,
        contributable: true,
        quantity: `${workingDays} j`,
      },
      ...otherEarnings,
    ],
    rules,
    isCadre,
    absenceDeduction,
    advances,
    loanRepayments,
  });

  const ded = (code: string) =>
    result.lines
      .filter((l) => l.kind === "deduction" && l.code.startsWith(code))
      .reduce((s, l) => s + l.amount, 0);

  return {
    teacher_id: teacher.id,
    ...(teacher.school_id ? { school_id: teacher.school_id } : {}),
    period_year: year,
    period_month: month,
    working_days: workingDays,
    worked_days: workedDays,
    absence_days: absenceDays,
    holiday_worked_days: holidayWorkedDays,
    remuneration_type: remunerationType,
    contract_net_salary: contractNet,
    base_salary: result.base_salary,
    bonuses: money(bonuses),
    allowances: money(allowances),
    overtime: money(overtime),
    holiday_bonus: money(holidayBonus),
    gross: result.gross,
    total_gains: result.total_gains,
    non_taxable_gross: result.non_taxable_gross,
    taxable_gross: result.taxable_gross,
    // colonnes historiques conservées pour compatibilité
    ipres_employee: ded("IPRES_SAL"),
    ipm_employee: ded("IPM_SAL"),
    employee_contributions: result.employee_contributions,
    income_tax: result.income_tax,
    other_deductions: result.other_deductions,
    absence_deduction: result.absence_deduction,
    total_deductions: result.total_deductions,
    net: result.net,
    advances_deduction: result.advances,
    loan_repayment: result.loan_repayments,
    net_payable: result.net_payable,
    employer_charges: result.employer_charges,
    total_cost: result.total_cost,
    status: "draft" as const,
    details: {
      teacher_name: teacher.full_name,
      is_cadre: isCadre,
      daily_rate: money(dailyRate),
      present_days: presentDays,
      late_days: lateDays,
      absence_unjustified_days: absenceUnjustified,
      absence_justified_days: absenceJustified,
      attendance_records: (attendance ?? []).length,

      remuneration_type: remunerationType,
      contract_amount: money(contractAmount),
      contract_net_salary: contractNet,
      gross_after_absence: result.gross_after_absence,
      total_gains: result.total_gains,
      non_taxable_gross: result.non_taxable_gross,
      contribution_base: result.contribution_base,
      lines: result.lines,
      // Snapshot des règles et rubriques appliquées : garantit qu'un bulletin ancien
      // reste inchangé même si le contrat ou les paramètres de paie évoluent plus tard.
      rules_snapshot: rules,
      earning_items_snapshot: items,
    },
  };
}

const GenSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
  teacher_ids: z.array(z.string().uuid()).optional(),
});

export const generatePayroll = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => GenSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await checkPayrollRole(supabase, userId);

    const schoolId = await currentSchoolId(supabase, userId);

    let q = supabase
      .from("teachers")
      .select("id, full_name, monthly_salary, school_id")
      .eq("is_active", true);
    if (schoolId) q = q.eq("school_id", schoolId);
    if (data.teacher_ids && data.teacher_ids.length > 0) {
      q = q.in("id", data.teacher_ids);
    }
    const { data: teachers, error } = await q;
    if (error) throw new Error(error.message);

    const ctx = await loadContext(supabase, data.year, data.month, schoolId);
    const results = [];
    for (const t of (teachers ?? []) as {
      id: string;
      full_name: string;
      monthly_salary: number | null;
    }[]) {
      const payslip = await computeOne(supabase, t, data.year, data.month, ctx);
      const { error: upErr } = await supabase
        .from("payslips")
        .upsert(
          { ...payslip, generated_by: userId, generated_at: new Date().toISOString() },
          { onConflict: "teacher_id,period_year,period_month" },
        );
      if (upErr) throw new Error(upErr.message);
      results.push(payslip);
    }
    return {
      count: results.length,
      working_days: ctx.workingDays,
      total_gross: results.reduce((s, r) => s + r.gross, 0),
      total_net: results.reduce((s, r) => s + r.net, 0),
      total_cost: results.reduce((s, r) => s + r.total_cost, 0),
    };
  });

const DashSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
});

const TrendSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
});

export const getPayrollTrend = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => TrendSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await checkPayrollRole(supabase, userId);
    const months: { year: number; month: number; label: string }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(data.year, data.month - 1 - i, 1);
      months.push({
        year: d.getFullYear(),
        month: d.getMonth() + 1,
        label: d.toLocaleDateString("fr-FR", { month: "short", year: "2-digit" }),
      });
    }
    const results = [];
    for (const m of months) {
      const { data: rows } = await supabase
        .from("payslips")
        .select("gross,net,total_cost,absence_days")
        .eq("period_year", m.year)
        .eq("period_month", m.month);
      results.push({
        label: m.label,
        gross: Math.round((rows ?? []).reduce((s: number, r: any) => s + Number(r.gross), 0)),
        net: Math.round((rows ?? []).reduce((s: number, r: any) => s + Number(r.net), 0)),
        cost: Math.round((rows ?? []).reduce((s: number, r: any) => s + Number(r.total_cost), 0)),
        absences: (rows ?? []).reduce((s: number, r: any) => s + Number(r.absence_days), 0),
      });
    }
    return results;
  });

const AttCalSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
});

export const getAttendanceCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => AttCalSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await checkPayrollRole(supabase, userId);
    const monthStart = `${data.year}-${String(data.month).padStart(2, "0")}-01`;
    const monthEnd = ymd(new Date(data.year, data.month, 0));
    const [{ data: holidays }, { data: attendance }] = await Promise.all([
      supabase.from("holidays").select("date,name,is_paid,is_recurring"),
      supabase
        .from("teacher_attendance")
        .select("date,status,teacher_id")
        .gte("date", monthStart)
        .lte("date", monthEnd),
    ]);
    const { paid: holidaySet } = buildHolidaySet(holidays ?? [], data.year);
    const days = eachDay(data.year, data.month);
    return days.map((d) => {
      const ymdStr = ymd(d);
      const dayAtt = (attendance ?? []).filter((a: any) => a.date === ymdStr);
      const present = dayAtt.filter((a: any) => a.status === "present").length;
      const absent = dayAtt.filter((a: any) => a.status === "absent").length;
      const late = dayAtt.filter((a: any) => a.status === "late").length;
      const isHoliday = holidaySet.has(ymdStr);
      const isWknd = isWeekend(d);
      let kind: "holiday" | "weekend" | "absent" | "late" | "present" | "empty" = "empty";
      if (isHoliday) kind = "holiday";
      else if (isWknd) kind = "weekend";
      else if (absent > 0) kind = "absent";
      else if (late > 0) kind = "late";
      else if (present > 0) kind = "present";
      return { date: ymdStr, day: d.getDate(), kind, present, absent, late };
    });
  });

export const getHrDashboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => DashSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await checkPayrollRole(supabase, userId);

    const schoolId = await currentSchoolId(supabase, userId);
    const ctx = await loadContext(supabase, data.year, data.month, schoolId);
    let tq = supabase.from("teachers").select("id,full_name").eq("is_active", true);
    if (schoolId) tq = tq.eq("school_id", schoolId);
    const { data: teachers } = await tq;
    const teacherCount = teachers?.length ?? 0;

    const monthStart = `${data.year}-${String(data.month).padStart(2, "0")}-01`;
    const monthEnd = ymd(new Date(data.year, data.month, 0));
    const { data: attendance } = await supabase
      .from("teacher_attendance")
      .select("status,justified,date,teacher_id")
      .gte("date", monthStart)
      .lte("date", monthEnd);
    const workingSet = new Set(ctx.workingDates);
    const absences = (attendance ?? []).filter(
      (a: any) => a.status === "absent" && !a.justified && workingSet.has(a.date),
    ).length;
    const totalSlots = teacherCount * ctx.workingDays;
    const absenceRate = totalSlots > 0 ? (absences / totalSlots) * 100 : 0;

    // Taux par enseignant : absences non justifiées / jours ouvrables du mois
    const absByTeacher = new Map<string, number>();
    for (const a of (attendance ?? []) as any[]) {
      if (a.status === "absent" && !a.justified && workingSet.has(a.date)) {
        absByTeacher.set(a.teacher_id, (absByTeacher.get(a.teacher_id) ?? 0) + 1);
      }
    }
    const perTeacher = (teachers ?? [])
      .map((t: any) => {
        const abs = absByTeacher.get(t.id) ?? 0;
        const rate = ctx.workingDays > 0 ? (abs / ctx.workingDays) * 100 : 0;
        return {
          teacher_id: t.id as string,
          full_name: t.full_name as string,
          absences: abs,
          rate: Math.round(rate * 10) / 10,
        };
      })
      .sort((a, b) => b.absences - a.absences || b.rate - a.rate);

    const { data: payslips } = await supabase
      .from("payslips")
      .select("gross,net,total_cost")
      .eq("period_year", data.year)
      .eq("period_month", data.month);
    const grossSum = (payslips ?? []).reduce((s: number, p: any) => s + Number(p.gross), 0);
    const netSum = (payslips ?? []).reduce((s: number, p: any) => s + Number(p.net), 0);
    const costSum = (payslips ?? []).reduce((s: number, p: any) => s + Number(p.total_cost), 0);

    return {
      teacher_count: teacherCount,
      working_days: ctx.workingDays,
      absence_count: absences,
      absence_rate: Math.round(absenceRate * 10) / 10,
      per_teacher: perTeacher,
      payroll_gross: Math.round(grossSum),
      payroll_net: Math.round(netSum),
      employer_total_cost: Math.round(costSum),
    };
  });
