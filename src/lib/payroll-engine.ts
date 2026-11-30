// Moteur de paie configurable.
// Aucun taux n'est codé en dur : toutes les règles proviennent de la base (payroll_rules)
// ou, à défaut, sont dérivées de payroll_settings pour compatibilité.
//
// Chaîne de calcul :
//   Salaire de base + primes + indemnités + heures supp. + avantages = BRUT
//   BRUT − retenue absence = BRUT APRÈS ABSENCE
//   − cotisations salariales − impôts − autres retenues = NET
//   NET − avances − remboursements de prêts = NET À PAYER
//   BRUT + cotisations patronales = COÛT EMPLOYEUR

export type RuleCategory =
  | "employee_contribution"
  | "income_tax"
  | "other_deduction"
  | "employer_contribution";

export type RuleCalc = "percent" | "fixed" | "bracket";

/**
 * Base de calcul d'une retenue :
 * - "gains" / "gross"    : total des gains (après retenue d'absence)
 * - "taxable"            : brut fiscal (gains imposables)
 * - "contribution_base"  : base des cotisations (gains soumis aux cotisations)
 * - "base_salary"        : salaire de base
 * - "fixed_base"         : base fixe saisie sur la règle (fixed_base_amount)
 */
export type RuleBase =
  | "gross"
  | "gains"
  | "taxable"
  | "contribution_base"
  | "base_salary"
  | "fixed_base";

export type Bracket = { from: number; to: number | null; rate: number };

export type PayrollRule = {
  id?: string;
  code: string;
  label: string;
  category: RuleCategory;
  calc_type: RuleCalc;
  base: RuleBase;
  rate: number; // %
  fixed_amount: number;
  brackets: Bracket[] | null;
  ceiling: number | null; // plafond sur la base
  floor: number | null; // seuil de déclenchement sur la base
  exempt_amount: number; // abattement sur la base
  cadre_only: boolean;
  cadre_extra_rate: number; // supplément de taux pour les cadres
  /** Base fixe utilisée lorsque base === "fixed_base" (ex. IPM sur 60 000). */
  fixed_base_amount?: number;
  sort_order: number;
  active?: boolean;
};

export type EarningItem = {
  code: string;
  label: string;
  amount: number;
  /** Entre dans le brut fiscal. */
  taxable: boolean;
  /** Entre dans la base des cotisations sociales (par défaut : comme `taxable`). */
  contributable?: boolean;
  category?: string;
  base?: number | null;
  quantity?: string | null;
};

export type ExtraDeduction = { code: string; label: string; amount: number };

export type PayrollInput = {
  earnings: EarningItem[];
  rules: PayrollRule[];
  isCadre?: boolean;
  absenceDeduction?: number;
  otherDeductions?: ExtraDeduction[];
  /** Éléments versés en supplément du net (non soumis à cotisations ni impôts). */
  netAdditions?: ExtraDeduction[];
  advances?: number;
  loanRepayments?: number;
};

export type PayrollLine = {
  kind: "earning" | "deduction" | "employer" | "net_addition";
  code: string;
  label: string;
  base: number | null;
  quantity: string | null;
  rate: number | null;
  amount: number;
};

export type PayrollResult = {
  base_salary: number;
  /** Total des gains (salaire de base + primes + indemnités + heures supp.). */
  total_gains: number;
  /** Alias historique du total des gains. */
  gross: number;
  gross_after_absence: number;
  /** Part non imposable des gains (après retenue d'absence). */
  non_taxable_gross: number;
  /** Brut fiscal = gains imposables. */
  taxable_gross: number;
  /** Base des cotisations sociales. */
  contribution_base: number;
  employee_contributions: number;
  income_tax: number;
  other_deductions: number;
  absence_deduction: number;
  total_deductions: number;
  net: number;
  net_additions: number;
  advances: number;
  loan_repayments: number;
  net_payable: number;
  employer_charges: number;
  total_cost: number;
  lines: PayrollLine[];
};

/** Arrondi monétaire F CFA : à l'unité, sans erreur de flottant. */
export const money = (n: number): number => Math.round((n + Number.EPSILON) * 1) / 1;

const roundAmount = (n: number) => Math.round(n + Number.EPSILON);

type RuleCtx = {
  gross: number;
  taxable: number;
  contribution: number;
  base: number;
  isCadre: boolean;
};

/** Montant brut de la base retenue par la règle, avant abattement et plafond. */
function rawRuleBase(rule: PayrollRule, ctx: RuleCtx) {
  switch (rule.base) {
    case "taxable":
      return ctx.taxable;
    case "contribution_base":
      return ctx.contribution;
    case "base_salary":
      return ctx.base;
    case "fixed_base":
      return Number(rule.fixed_base_amount ?? 0);
    default:
      return ctx.gross;
  }
}

function ruleBaseAmount(rule: PayrollRule, ctx: RuleCtx) {
  let b = Math.max(0, rawRuleBase(rule, ctx) - (rule.exempt_amount || 0));
  if (rule.ceiling != null && rule.ceiling > 0) b = Math.min(b, rule.ceiling);
  return b;
}

function applyBrackets(base: number, brackets: Bracket[]) {
  let total = 0;
  for (const br of brackets) {
    const from = br.from ?? 0;
    const to = br.to ?? Infinity;
    if (base <= from) continue;
    const slice = Math.min(base, to) - from;
    if (slice > 0) total += (slice * br.rate) / 100;
  }
  return total;
}

function evalRule(
  rule: PayrollRule,
  ctx: RuleCtx,
): { amount: number; base: number; rate: number | null } | null {
  if (rule.active === false) return null;
  if (rule.cadre_only && !ctx.isCadre) return null;
  const base = ruleBaseAmount(rule, ctx);
  const rawBase = rawRuleBase(rule, ctx);
  if (rule.floor != null && rule.floor > 0 && rawBase < rule.floor) return null;

  if (rule.calc_type === "fixed") {
    return { amount: rule.fixed_amount || 0, base, rate: null };
  }
  if (rule.calc_type === "bracket") {
    const brackets = rule.brackets ?? [];
    return { amount: applyBrackets(base, brackets), base, rate: null };
  }
  const rate = (rule.rate || 0) + (ctx.isCadre ? rule.cadre_extra_rate || 0 : 0);
  return { amount: (base * rate) / 100, base, rate };
}

export function computePayroll(input: PayrollInput): PayrollResult {
  const earnings = input.earnings.filter((e) => e.amount !== 0);
  const isCadre = !!input.isCadre;
  // TOTAL DES GAINS = salaire de base + primes + indemnités + heures supp. + …
  const gross = earnings.reduce((s, e) => s + e.amount, 0);
  const absenceDeduction = Math.max(0, input.absenceDeduction ?? 0);
  const grossAfterAbsence = Math.max(0, gross - absenceDeduction);
  const baseSalary = earnings.find((e) => e.code === "BASE")?.amount ?? 0;
  // La retenue d'absence réduit proportionnellement les bases fiscales et sociales.
  const prorate = (raw: number) =>
    gross > 0 ? Math.max(0, raw - absenceDeduction * (raw / gross)) : raw;
  const taxableRaw = earnings.filter((e) => e.taxable).reduce((s, e) => s + e.amount, 0);
  const taxable = prorate(taxableRaw);
  const contributionRaw = earnings
    .filter((e) => e.contributable ?? e.taxable)
    .reduce((s, e) => s + e.amount, 0);
  const contributionBase = prorate(contributionRaw);
  const nonTaxable = Math.max(0, grossAfterAbsence - taxable);

  const ctx: RuleCtx = {
    gross: grossAfterAbsence,
    taxable,
    contribution: contributionBase,
    base: baseSalary,
    isCadre,
  };
  const sorted = [...input.rules].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  const lines: PayrollLine[] = earnings.map((e) => ({
    kind: "earning" as const,
    code: e.code,
    label: e.label,
    base: e.base ?? null,
    quantity: e.quantity ?? null,
    rate: null,
    amount: roundAmount(e.amount),
  }));

  let employeeContributions = 0;
  let incomeTax = 0;
  let otherRuleDeductions = 0;
  let employerCharges = 0;

  for (const rule of sorted) {
    const res = evalRule(rule, ctx);
    if (!res || res.amount <= 0) continue;
    const amount = roundAmount(res.amount);
    // Quantité affichée sur le bulletin : taux appliqué, barème ou montant fixe.
    const quantity =
      res.rate != null && res.rate > 0
        ? `${res.rate} %`
        : rule.calc_type === "bracket"
          ? "Barème"
          : rule.calc_type === "fixed"
            ? "Forfait"
            : null;
    if (rule.category === "employer_contribution") {
      employerCharges += amount;
      lines.push({
        kind: "employer",
        code: rule.code,
        label: rule.label,
        base: roundAmount(res.base),
        quantity,
        rate: res.rate,
        amount,
      });
      continue;
    }
    if (rule.category === "income_tax") incomeTax += amount;
    else if (rule.category === "other_deduction") otherRuleDeductions += amount;
    else employeeContributions += amount;
    lines.push({
      kind: "deduction",
      code: rule.code,
      label: rule.label,
      base: roundAmount(res.base),
      quantity,
      rate: res.rate,
      amount,
    });
  }

  if (absenceDeduction > 0) {
    lines.push({
      kind: "deduction",
      code: "ABSENCE",
      label: "Retenue pour absences",
      base: null,
      quantity: null,
      rate: null,
      amount: roundAmount(absenceDeduction),
    });
  }

  let manualOther = 0;
  for (const d of input.otherDeductions ?? []) {
    if (!d.amount) continue;
    manualOther += d.amount;
    lines.push({
      kind: "deduction",
      code: d.code,
      label: d.label,
      base: null,
      quantity: null,
      rate: null,
      amount: roundAmount(d.amount),
    });
  }

  const otherDeductions = roundAmount(otherRuleDeductions + manualOther);
  const totalDeductions = roundAmount(
    employeeContributions + incomeTax + otherDeductions + absenceDeduction,
  );
  const net = roundAmount(gross - totalDeductions);

  // Primes / éléments versés en supplément : viennent s'ajouter au net à payer
  // sans entrer dans le brut ni subir de cotisations.
  let netAdditions = 0;
  for (const a of input.netAdditions ?? []) {
    if (!a.amount) continue;
    netAdditions += a.amount;
    lines.push({
      kind: "net_addition",
      code: a.code,
      label: a.label,
      base: null,
      quantity: null,
      rate: null,
      amount: roundAmount(a.amount),
    });
  }
  netAdditions = roundAmount(netAdditions);

  const advances = roundAmount(Math.max(0, input.advances ?? 0));
  const loanRepayments = roundAmount(Math.max(0, input.loanRepayments ?? 0));
  const netPayable = roundAmount(net + netAdditions - advances - loanRepayments);

  return {
    base_salary: roundAmount(baseSalary),
    total_gains: roundAmount(gross),
    gross: roundAmount(gross),
    gross_after_absence: roundAmount(grossAfterAbsence),
    non_taxable_gross: roundAmount(nonTaxable),
    taxable_gross: roundAmount(taxable),
    contribution_base: roundAmount(contributionBase),
    employee_contributions: roundAmount(employeeContributions),
    income_tax: roundAmount(incomeTax),
    other_deductions: otherDeductions,
    absence_deduction: roundAmount(absenceDeduction),
    total_deductions: totalDeductions,
    net,
    net_additions: netAdditions,
    advances,
    loan_repayments: loanRepayments,
    net_payable: netPayable,
    employer_charges: roundAmount(employerCharges),
    total_cost: roundAmount(gross + employerCharges + netAdditions),
    lines,
  };
}

/**
 * Calcul inverse : détermine le salaire de base nécessaire pour obtenir un NET cible
 * (avant avances/prêts et hors retenues exceptionnelles).
 * Fonctionne avec des taux proportionnels, montants fixes, plafonds, seuils et tranches
 * grâce à une recherche par dichotomie monotone.
 */
export function solveBaseForNet(
  targetNet: number,
  opts: {
    rules: PayrollRule[];
    otherEarnings?: EarningItem[];
    isCadre?: boolean;
    baseLabel?: string;
    baseTaxable?: boolean;
  },
): { base_salary: number; result: PayrollResult } {
  const others = opts.otherEarnings ?? [];
  const build = (base: number) =>
    computePayroll({
      rules: opts.rules,
      isCadre: opts.isCadre,
      earnings: [
        {
          code: "BASE",
          label: opts.baseLabel ?? "Salaire de base",
          amount: base,
          taxable: opts.baseTaxable !== false,
        },
        ...others,
      ],
    });

  if (targetNet <= 0) return { base_salary: 0, result: build(0) };

  let lo = 0;
  let hi = Math.max(targetNet, 1) * 4;
  // Étend la borne haute si nécessaire (retenues très élevées).
  for (let i = 0; i < 40 && build(hi).net < targetNet; i++) hi *= 2;

  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (build(mid).net < targetNet) lo = mid;
    else hi = mid;
  }

  // Ajustement final à l'unité F CFA pour atteindre exactement le net cible.
  let base = Math.round(hi);
  let result = build(base);
  let guard = 0;
  while (result.net < targetNet && guard++ < 1000) {
    base += 1;
    result = build(base);
  }
  guard = 0;
  while (result.net > targetNet && build(base - 1).net >= targetNet && guard++ < 1000) {
    base -= 1;
    result = build(base);
  }
  return { base_salary: base, result };
}

/** Dérive des règles à partir de l'ancienne table payroll_settings (compatibilité). */
export type LegacySettings = {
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

const mk = (r: Partial<PayrollRule> & Pick<PayrollRule, "code" | "label" | "category">) =>
  ({
    calc_type: "percent",
    base: "gross",
    rate: 0,
    fixed_amount: 0,
    brackets: null,
    ceiling: null,
    floor: null,
    exempt_amount: 0,
    cadre_only: false,
    cadre_extra_rate: 0,
    sort_order: 0,
    active: true,
    ...r,
  }) as PayrollRule;

export function rulesFromLegacySettings(s: LegacySettings): PayrollRule[] {
  return [
    mk({
      code: "IPRES_SAL",
      label: "IPRES salariale",
      category: "employee_contribution",
      rate: s.ipres_employee_pct,
      cadre_extra_rate: s.ipres_cadre_extra_pct,
      ceiling: Number(s.ipres_ceiling) || null,
      sort_order: 10,
    }),
    mk({
      code: "IPM_SAL",
      label: "IPM salariale",
      category: "employee_contribution",
      rate: s.ipm_employee_pct,
      sort_order: 20,
    }),
    mk({
      code: "IPRES_PAT",
      label: "IPRES employeur",
      category: "employer_contribution",
      rate: s.ipres_employer_pct,
      cadre_extra_rate: s.ipres_cadre_employer_extra_pct,
      ceiling: Number(s.ipres_ceiling) || null,
      sort_order: 100,
    }),
    mk({
      code: "CSS_PAT",
      label: "CSS (prestations familiales)",
      category: "employer_contribution",
      rate: s.css_employer_pct,
      sort_order: 110,
    }),
    mk({
      code: "AT_PAT",
      label: "Accident du travail",
      category: "employer_contribution",
      rate: s.accident_employer_pct,
      sort_order: 120,
    }),
    mk({
      code: "IPM_PAT",
      label: "IPM employeur",
      category: "employer_contribution",
      rate: s.ipm_employer_pct,
      sort_order: 130,
    }),
    mk({
      code: "CFCE_PAT",
      label: "CFCE",
      category: "employer_contribution",
      rate: s.cfce_employer_pct,
      sort_order: 140,
    }),
    mk({
      code: "FPC_PAT",
      label: "Contribution formation professionnelle",
      category: "employer_contribution",
      rate: s.formation_employer_pct,
      sort_order: 150,
    }),
  ].filter((r) => r.rate > 0 || r.fixed_amount > 0);
}

export const RULE_CATEGORY_LABELS: Record<RuleCategory, string> = {
  employee_contribution: "Cotisation salariale",
  income_tax: "Impôt / retenue fiscale",
  other_deduction: "Autre retenue",
  employer_contribution: "Cotisation patronale",
};

export const REMUNERATION_TYPE_LABELS: Record<string, string> = {
  gross: "Salaire brut",
  net: "Salaire net",
  base: "Salaire de base",
};

/** Catégories de rubriques de gains disponibles. */
export const EARNING_CATEGORY_LABELS: Record<string, string> = {
  base_salary: "Salaire de base",
  sursalaire: "Sursalaire",
  overtime: "Heures supplémentaires",
  transport: "Prime de transport",
  meal: "Prime de nourriture",
  performance: "Prime de rendement",
  exceptional: "Prime exceptionnelle",
  responsibility: "Prime de responsabilité",
  allowance: "Indemnité",
  bonus: "Prime",
  other: "Autre gain",
};

/** Modèles de rubriques proposés à l'administrateur (personnalisables). */
export const EARNING_PRESETS: {
  code: string;
  label: string;
  category: string;
  taxable: boolean;
  contributable: boolean;
  sort_order: number;
}[] = [
  {
    code: "SURSAL",
    label: "Sursalaire",
    category: "sursalaire",
    taxable: true,
    contributable: true,
    sort_order: 10,
  },
  {
    code: "HS",
    label: "Heures supplémentaires",
    category: "overtime",
    taxable: true,
    contributable: true,
    sort_order: 20,
  },
  {
    code: "TRANSPORT",
    label: "Prime de transport",
    category: "transport",
    taxable: false,
    contributable: false,
    sort_order: 30,
  },
  {
    code: "NOURRITURE",
    label: "Prime de nourriture",
    category: "meal",
    taxable: false,
    contributable: false,
    sort_order: 40,
  },
  {
    code: "RENDEMENT",
    label: "Prime de rendement",
    category: "performance",
    taxable: true,
    contributable: true,
    sort_order: 50,
  },
  {
    code: "EXCEPT",
    label: "Prime exceptionnelle",
    category: "exceptional",
    taxable: true,
    contributable: true,
    sort_order: 60,
  },
  {
    code: "RESPONS",
    label: "Prime de responsabilité",
    category: "responsibility",
    taxable: true,
    contributable: true,
    sort_order: 70,
  },
  {
    code: "INDEM",
    label: "Indemnités",
    category: "allowance",
    taxable: false,
    contributable: false,
    sort_order: 80,
  },
];

export const RULE_BASE_LABELS: Record<RuleBase, string> = {
  gains: "Total des gains",
  gross: "Total des gains",
  taxable: "Brut fiscal (imposable)",
  contribution_base: "Base des cotisations",
  base_salary: "Salaire de base",
  fixed_base: "Base fixe",
};

/** Rubrique de rémunération telle que stockée en base. */
export type EarningItemRow = {
  id?: string;
  code: string;
  label: string;
  category: string;
  amount: number;
  base_amount?: number | null;
  quantity?: string | null;
  taxable: boolean;
  contributable: boolean;
  active: boolean;
  sort_order: number;
};

/** Convertit les rubriques stockées en éléments de gains pour le moteur. */
export function earningsFromItems(items: EarningItemRow[]): EarningItem[] {
  return items
    .filter((i) => i.active !== false && Number(i.amount) !== 0)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((i) => ({
      code: i.code,
      label: i.label,
      category: i.category,
      amount: Number(i.amount),
      taxable: !!i.taxable,
      contributable: !!i.contributable,
      base: i.base_amount ?? null,
      quantity: i.quantity ?? null,
    }));
}
