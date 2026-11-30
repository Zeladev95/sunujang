import { describe, it, expect } from "vitest";
import {
  computePayroll,
  solveBaseForNet,
  type PayrollRule,
  type EarningItem,
} from "./payroll-engine";

// Règles purement illustratives pour les tests (10 % de retenues salariales).
const rule = (r: Partial<PayrollRule> & Pick<PayrollRule, "code" | "label" | "category">) =>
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

const RULES: PayrollRule[] = [
  rule({ code: "C1", label: "Cotisation 1", category: "employee_contribution", rate: 6 }),
  rule({ code: "C2", label: "Cotisation 2", category: "employee_contribution", rate: 4 }),
  rule({ code: "P1", label: "Patronale", category: "employer_contribution", rate: 15 }),
];

const base = (amount: number): EarningItem[] => [
  { code: "BASE", label: "Salaire de base", amount, taxable: true },
];

describe("moteur de paie", () => {
  it("Test 1 — brut : retenues et net calculés", () => {
    const r = computePayroll({ earnings: base(150_000), rules: RULES });
    expect(r.gross).toBe(150_000);
    expect(r.employee_contributions).toBe(15_000);
    expect(r.net).toBe(135_000);
    expect(r.net).not.toBe(r.gross);
  });

  it("Test 2 — net négocié : calcul inverse exact", () => {
    const { base_salary, result } = solveBaseForNet(150_000, { rules: RULES });
    expect(result.net).toBe(150_000);
    expect(base_salary).toBeGreaterThan(150_000);
    expect(base_salary).toBe(166_667);
  });

  it("Test 3 — primes incluses dans le brut", () => {
    const r = computePayroll({
      earnings: [
        ...base(150_000),
        { code: "PRIME", label: "Prime", amount: 20_000, taxable: true },
      ],
      rules: RULES,
    });
    expect(r.gross).toBe(170_000);
    expect(r.net).toBe(153_000);
  });

  it("Test 4 — absence : retenue distincte, base inchangée", () => {
    const r = computePayroll({
      earnings: base(180_000),
      rules: RULES,
      absenceDeduction: 10_000,
    });
    expect(r.base_salary).toBe(180_000);
    expect(r.gross).toBe(180_000);
    expect(r.gross_after_absence).toBe(170_000);
    expect(r.absence_deduction).toBe(10_000);
    expect(r.employee_contributions).toBe(17_000);
    expect(r.net).toBe(153_000);
  });

  it("Test 5 — avance : réduit uniquement le net à payer", () => {
    const r = computePayroll({
      earnings: base(200_000),
      rules: RULES,
      advances: 20_000,
      loanRepayments: 10_000,
    });
    expect(r.gross).toBe(200_000);
    expect(r.net).toBe(180_000);
    expect(r.net_payable).toBe(150_000);
  });

  it("Test 6 — cotisations patronales : coût employeur sans impact sur le net", () => {
    const withEmployer = computePayroll({ earnings: base(150_000), rules: RULES });
    const withoutEmployer = computePayroll({
      earnings: base(150_000),
      rules: RULES.filter((r) => r.category !== "employer_contribution"),
    });
    expect(withEmployer.net).toBe(withoutEmployer.net);
    expect(withEmployer.employer_charges).toBe(22_500);
    expect(withEmployer.total_cost).toBe(172_500);
  });

  it("Test 7 — changement de taux : recalcul isolé (les bulletins archivés gardent leur snapshot)", () => {
    const old = computePayroll({ earnings: base(150_000), rules: RULES });
    const newRules = RULES.map((r) => (r.code === "C1" ? { ...r, rate: 10 } : r));
    const updated = computePayroll({ earnings: base(150_000), rules: newRules });
    expect(old.net).toBe(135_000);
    expect(updated.net).toBe(129_000);
    // le résultat précédent (snapshot conservé en base) reste inchangé
    expect(old.lines.find((l) => l.code === "C1")?.amount).toBe(9_000);
  });

  it("gère plafonds, montants fixes et tranches dans le calcul inverse", () => {
    const complex: PayrollRule[] = [
      rule({
        code: "PLAF",
        label: "Cotisation plafonnée",
        category: "employee_contribution",
        rate: 6,
        ceiling: 120_000,
      }),
      rule({
        code: "FIXE",
        label: "Retenue fixe",
        category: "other_deduction",
        calc_type: "fixed",
        fixed_amount: 2_500,
      }),
      rule({
        code: "IR",
        label: "Impôt par tranches",
        category: "income_tax",
        calc_type: "bracket",
        base: "taxable",
        brackets: [
          { from: 0, to: 100_000, rate: 0 },
          { from: 100_000, to: 200_000, rate: 10 },
          { from: 200_000, to: null, rate: 20 },
        ],
      }),
    ];
    const { result } = solveBaseForNet(150_000, { rules: complex });
    expect(result.net).toBe(150_000);
    expect(result.income_tax).toBeGreaterThan(0);
    expect(result.other_deductions).toBe(2_500);
  });
});

// ---------------------------------------------------------------------------
// Cas de référence : reproduction du bulletin de paie fourni par le client.
// ---------------------------------------------------------------------------
describe("bulletin de référence (paie par rubriques)", () => {
  const earnings: EarningItem[] = [
    { code: "BASE", label: "Salaire de base", amount: 101_204, taxable: true, contributable: true },
    { code: "SURSAL", label: "Sursalaire", amount: 40_000, taxable: true, contributable: true },
    {
      code: "HS",
      label: "Heures supplémentaires",
      amount: 28_026,
      taxable: true,
      contributable: true,
    },
    {
      code: "TRANSPORT",
      label: "Prime de transport",
      amount: 26_000,
      taxable: false,
      contributable: false,
    },
    {
      code: "REGUL",
      label: "Régularisation non imposable",
      amount: 15_040,
      taxable: false,
      contributable: false,
    },
    {
      code: "NOURRITURE",
      label: "Prime nourriture",
      amount: 14_071,
      taxable: false,
      contributable: false,
    },
  ];

  const rules: PayrollRule[] = [
    rule({
      code: "ISR",
      label: "ISR",
      category: "income_tax",
      calc_type: "fixed",
      fixed_amount: 13_200,
      sort_order: 10,
    }),
    rule({
      code: "TRIMF",
      label: "TRIMF",
      category: "income_tax",
      calc_type: "fixed",
      fixed_amount: 500,
      sort_order: 20,
    }),
    rule({
      code: "IPRES",
      label: "IPRES",
      category: "employee_contribution",
      base: "taxable",
      rate: 5.6,
      sort_order: 30,
    }),
    rule({
      code: "IPM",
      label: "IPM",
      category: "employee_contribution",
      base: "fixed_base",
      fixed_base_amount: 60_000,
      rate: 8.4,
      sort_order: 40,
    }),
    rule({
      code: "TROP",
      label: "Trop-perçu",
      category: "other_deduction",
      calc_type: "fixed",
      fixed_amount: 124,
      sort_order: 50,
    }),
  ];

  const r = computePayroll({ earnings, rules });
  const amount = (code: string) => r.lines.find((l) => l.code === code)?.amount ?? 0;

  it("totalise les gains et sépare brut non imposable et brut fiscal", () => {
    expect(r.total_gains).toBe(224_341);
    expect(r.non_taxable_gross).toBe(55_111);
    expect(r.taxable_gross).toBe(169_230);
  });

  it("calcule chaque retenue sur sa propre base", () => {
    expect(amount("ISR")).toBe(13_200);
    expect(amount("TRIMF")).toBe(500);
    expect(amount("IPRES")).toBe(9_477); // 169 230 × 5,60 % = 9 476,88
    expect(amount("IPM")).toBe(5_040); // 60 000 × 8,40 %
    expect(amount("TROP")).toBe(124);
    expect(r.total_deductions).toBe(28_341);
  });

  it("net à payer = total des gains − total des retenues", () => {
    expect(r.net).toBe(196_000);
    expect(r.net_payable).toBe(196_000);
  });

  it("une prime augmente réellement le net à payer", () => {
    const withBonus = computePayroll({
      earnings: [
        ...earnings,
        {
          code: "EXCEPT",
          label: "Prime exceptionnelle",
          amount: 5_000,
          taxable: false,
          contributable: false,
        },
      ],
      rules,
    });
    expect(withBonus.total_gains).toBe(229_341);
    expect(withBonus.net).toBe(201_000);
  });
});
