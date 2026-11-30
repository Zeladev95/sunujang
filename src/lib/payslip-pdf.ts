import { safeCssColor } from "./safe-output";
// Premium bank-style payslip PDF generator (HTML print → save as PDF).
// Sénégalais format: codes G/R, colonnes Base / Quantité / Gain / Retenue, cumuls annuels.

type PayslipRow = {
  id: string;
  period_year: number;
  period_month: number;
  working_days: number;
  worked_days: number;
  absence_days: number;
  holiday_worked_days: number;
  base_salary: number | string;
  bonuses: number | string;
  overtime: number | string;
  holiday_bonus: number | string;
  gross: number | string;
  ipres_employee: number | string;
  ipm_employee: number | string;
  absence_deduction: number | string;
  total_deductions: number | string;
  net: number | string;
  employer_charges: number | string;
  total_cost: number | string;
  status: string;
  generated_at?: string;
  details?: any;
  teachers?: {
    full_name?: string;
    matricule?: string;
    monthly_salary?: number | string;
    employment_status?: string | null;
    subject?: string | null;
    email?: string | null;
    phone?: string | null;
    marital_status?: string | null;
    irpp_parts?: number | string | null;
    category?: string | null;
    convention?: string | null;
    cni?: string | null;
    id_number?: string | null;
    dependents?: number | null;
    is_cadre?: boolean | null;
  } | null;
};

import { DEFAULT_PAYSLIP_TEMPLATE, type PayslipTemplate } from "./payslip-template";

type Branding = {
  school_name?: string;
  logo_url?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  currency_symbol?: string;
  pdf_primary_color?: string;
};

const MONTHS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

const esc = (s: unknown) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

const num = (v: unknown) => Number(v ?? 0);

export function buildPayslipHtml(
  p: PayslipRow,
  b: Branding,
  tpl: PayslipTemplate = DEFAULT_PAYSLIP_TEMPLATE,
): string {
  const symbol = b.currency_symbol || "FCFA";
  const fmt = (n: number) =>
    new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.round(n));
  const fmtCur = (n: number) => fmt(n) + " " + symbol;

  const primary = safeCssColor(tpl.primary_color, safeCssColor(b.pdf_primary_color, "#0f2c5c"));
  const periodLabel = `${MONTHS[p.period_month - 1]} ${p.period_year}`;
  const teacher = p.teachers ?? {};
  const d = p.details ?? {};
  // Repli des informations d'identité : on utilise les données réelles de l'enseignant
  // (pièce d'identité, personnes à charge, cadre/non cadre) afin que les vrais bulletins
  // rendent le même modèle que l'aperçu du modèle configuré par l'admin.
  const identCni = teacher.cni ?? teacher.id_number ?? d.cni ?? "—";
  const identParts =
    teacher.irpp_parts ??
    d.irpp_parts ??
    (typeof teacher.dependents === "number" ? 1 + teacher.dependents * 0.5 : "1");
  const identCategory =
    teacher.category ??
    d.category ??
    (teacher.is_cadre == null ? null : teacher.is_cadre ? "Cadre" : "Non cadre") ??
    "—";
  const identMarital = teacher.marital_status ?? d.marital_status ?? "—";
  const bulletinNo = `PAY-${p.period_year}${String(p.period_month).padStart(2, "0")}-${p.id.slice(0, 8).toUpperCase()}`;
  const genDate = p.generated_at
    ? new Date(p.generated_at).toLocaleDateString("fr-FR")
    : new Date().toLocaleDateString("fr-FR");

  const schoolName = b.school_name || "Établissement";
  const infoLines = [b.address, b.phone, b.email].filter(Boolean).join(" • ");

  // Données calculées — chaque notion possède son propre champ
  const baseSalary = num(p.base_salary);
  const bonuses = num(p.bonuses);
  const allowances = num((p as any).allowances);
  const overtime = num(p.overtime);
  const holidayBonus = num(p.holiday_bonus);
  const gross = num(p.gross);
  const ipres = num(p.ipres_employee);
  const ipm = num(p.ipm_employee);
  const absenceDed = num(p.absence_deduction);
  const totalDed = num(p.total_deductions);
  const net = num(p.net);
  const dailyRate = num(p.details?.daily_rate);
  const advances = num((p as any).advances_deduction);
  const loanRepayment = num((p as any).loan_repayment);
  const netPayable =
    num((p as any).net_payable) || net + bonuses + holidayBonus - advances - loanRepayment;
  const contractNet = (p as any).contract_net_salary
    ? num((p as any).contract_net_salary)
    : p.details?.contract_net_salary
      ? num(p.details.contract_net_salary)
      : null;

  // Total des gains / brut non imposable / brut fiscal / base des cotisations
  const brutFiscal = num((p as any).taxable_gross) || baseSalary + overtime;
  const totalGains = num((p as any).total_gains) || num(p.details?.total_gains) || gross;
  const brutNonImposable =
    num((p as any).non_taxable_gross) ||
    num(p.details?.non_taxable_gross) ||
    Math.max(0, totalGains - brutFiscal);
  const contributionBase = num(p.details?.contribution_base) || brutFiscal;
  const netArrondi = tpl.round_net ? Math.floor(netPayable / 100) * 100 : netPayable;

  // Jours de présence / absence (issus du pointage enseignant)
  const absJustified = num(p.details?.absence_justified_days);
  const presenceDays =
    p.details?.present_days != null
      ? num(p.details.present_days)
      : Math.max(0, num(p.working_days) - num(p.absence_days));

  // Lignes Gains (codes G)
  type Ligne = { code: string; lib: string; base: string; qte: string; gain: number; ret: number };
  const lignes: Ligne[] = [];
  if (baseSalary > 0)
    lignes.push({
      code: "G001",
      lib: "Salaire de base",
      base: fmt(baseSalary),
      qte: `${p.working_days} j`,
      gain: baseSalary,
      ret: 0,
    });
  if (overtime > 0)
    lignes.push({
      code: "G010",
      lib: "Heures supplémentaires",
      base: "",
      qte: "",
      gain: overtime,
      ret: 0,
    });
  // Les primes et le bonus des jours fériés travaillés ne figurent pas dans
  // les gains soumis à cotisations : ils sont ajoutés en supplément du net
  // à payer (bloc Récap ci-dessous).

  // Lignes Retenues (codes R)
  if (ipres > 0)
    lignes.push({
      code: "R001",
      lib: `IPRES salariale (${p.details?.ipres_pct ?? ""}%)`,
      base: fmt(num(p.details?.ipres_base) || gross),
      qte: p.details?.ipres_pct ? `${p.details.ipres_pct}%` : "",
      gain: 0,
      ret: ipres,
    });
  if (ipm > 0)
    lignes.push({
      code: "R002",
      lib: "IPM salariale",
      base: fmt(gross),
      qte: "",
      gain: 0,
      ret: ipm,
    });
  if (absenceDed > 0)
    lignes.push({
      code: "R010",
      lib: "Retenue absences non justifiées",
      base: dailyRate ? fmt(dailyRate) : "",
      qte: `${num(p.details?.absence_unjustified_days) || p.absence_days} j`,
      gain: 0,
      ret: absenceDed,
    });

  // Suppléments nets (primes, bonus fériés) : affichés aussi dans les Gains,
  // en dehors du brut soumis à cotisations.
  const netLignes: Ligne[] = [];

  // Bulletins générés par le moteur de paie : détail ligne par ligne (règles configurées).
  const engineLines = Array.isArray(p.details?.lines) ? (p.details.lines as any[]) : null;
  if (engineLines && engineLines.length > 0) {
    lignes.length = 0;
    for (const l of engineLines) {
      if (l.kind === "employer") continue;
      if (l.kind === "net_addition") {
        netLignes.push({
          code: l.code,
          lib: `${l.label} (supplément net)`,
          base: l.base ? fmt(num(l.base)) : "",
          qte: l.quantity ?? "",
          gain: num(l.amount),
          ret: 0,
        });
        continue;
      }

      lignes.push({
        code: l.code,
        lib: l.label + (l.rate ? ` (${l.rate}%)` : ""),
        base: l.base ? fmt(num(l.base)) : "",
        qte: l.quantity ?? "",
        gain: l.kind === "earning" ? num(l.amount) : 0,
        ret: l.kind === "deduction" ? num(l.amount) : 0,
      });
    }
  } else if (allowances > 0) {
    lignes.push({
      code: "G040",
      lib: "Indemnités",
      base: "",
      qte: "",
      gain: allowances,
      ret: 0,
    });
  }

  // Repli pour les bulletins sans détail moteur : primes et bonus fériés stockés en colonnes.
  if (netLignes.length === 0) {
    if (bonuses > 0)
      netLignes.push({
        code: "G030",
        lib: "Primes (supplément net)",
        base: "",
        qte: "",
        gain: bonuses,
        ret: 0,
      });
    if (holidayBonus > 0)
      netLignes.push({
        code: "G020",
        lib: "Bonus jours fériés travaillés (supplément net)",
        base: dailyRate ? fmt(dailyRate) : "",
        qte: `${p.holiday_worked_days ?? 0} j`,
        gain: holidayBonus,
        ret: 0,
      });
  }
  const totalNetAdditions = netLignes.reduce((s, l) => s + l.gain, 0);

  // Cumuls annuels (estimation : valeurs courantes × mois écoulés dans l'année)
  // Ces cumuls sont indicatifs; à terme on les calculera via une requête sur l'année.
  const monthsElapsed = p.period_month;
  const cumulFiscal = brutFiscal * monthsElapsed;
  const cumulIpres = ipres * monthsElapsed;
  const cumulIpm = ipm * monthsElapsed;
  const cumulConge = Math.round((brutFiscal * monthsElapsed) / 12);

  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>
<title>${esc(tpl.title)} ${esc(teacher.full_name)} — ${esc(periodLabel)}</title>
<style>
  @page { size: A4; margin: 7mm 8mm; }
  *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  html,body{margin:0;padding:0;font-family:-apple-system,"Segoe UI",Inter,Roboto,Arial,sans-serif;color:#1a2540;background:#f4f6fa;font-size:9.5px;line-height:1.3}
  .toolbar{position:fixed;top:12px;right:12px;display:flex;gap:8px;z-index:9999}
  .toolbar button{background:${primary};color:#fff;border:0;padding:8px 14px;border-radius:6px;cursor:pointer;font-weight:600;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.15)}
  .toolbar button.secondary{background:#fff;color:${primary};border:1px solid ${primary}}
  .page{max-width:790px;margin:14px auto;background:#fff;padding:14px 18px;border:1px solid #e2e6ee;box-shadow:0 4px 24px rgba(15,44,92,.06);min-height:283mm;display:flex;flex-direction:column}
  .page > .spacer{flex:1}

  /* HEADER */
  .header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid ${primary};padding-bottom:8px;margin-bottom:8px;gap:14px}
  .brand{display:flex;gap:10px;align-items:center}
  .brand img{max-height:44px;max-width:90px;object-fit:contain}
  .brand-text .name{font-size:14px;font-weight:800;color:${primary};letter-spacing:.3px;text-transform:uppercase}
  .brand-text .info{font-size:8.5px;color:#6b7385;margin-top:2px;line-height:1.3}
  .doc-title{text-align:right}
  .doc-title h1{margin:0;font-size:13px;letter-spacing:1.2px;color:${primary};font-weight:800;text-transform:uppercase}
  .doc-title .period{margin-top:3px;display:inline-block;background:${primary};color:#fff;padding:2px 9px;border-radius:4px;font-size:10px;font-weight:600;letter-spacing:.3px}
  .doc-title .no{font-size:8.5px;color:#6b7385;margin-top:3px;font-family:ui-monospace,Menlo,monospace}

  /* IDENTITÉ */
  .ident{display:grid;grid-template-columns:repeat(4,1fr);gap:2px 14px;background:#f7f9fc;border:1px solid #e2e6ee;border-left:3px solid ${primary};padding:7px 10px;border-radius:4px;margin-bottom:8px;font-size:9.5px}
  .ident .r{display:flex;gap:5px;min-width:0}
  .ident .l{color:#6b7385;font-weight:600;font-size:8.5px;text-transform:uppercase;letter-spacing:.3px;white-space:nowrap}
  .ident .v{color:#1a2540;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

  /* TABLE PRINCIPALE */
  table.main{width:100%;max-width:100%;table-layout:fixed;border-collapse:collapse;font-size:9px;margin-bottom:6px}
  table.main col.code-col{width:12%}
  table.main col.label-col{width:30%}
  table.main col.base-col{width:15%}
  table.main col.quantity-col{width:17%}
  table.main col.amount-col{width:13%}
  table.main thead th{background:${primary};color:#fff;padding:5px 4px;font-weight:700;font-size:8.5px;text-align:left;letter-spacing:0;text-transform:uppercase;border:1px solid ${primary};overflow-wrap:anywhere}
  table.main thead th.r{text-align:right}
  table.main thead th.c{text-align:center}
  table.main td{min-width:0;padding:4px;border-bottom:1px solid #eef1f6;border-left:1px solid #eef1f6;border-right:1px solid #eef1f6;vertical-align:middle;overflow-wrap:anywhere;word-break:normal}
  table.main td.code{font-family:ui-monospace,Menlo,monospace;color:${primary};font-weight:700;font-size:8.5px;word-break:break-word}
  table.main td.r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
  table.main td.c{text-align:center;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
  table.main td.gain{color:#0a6435;font-weight:600}
  table.main td.ret{color:#b42318;font-weight:600}
  table.main .sep td{background:#eef1f6;color:${primary};font-weight:700;font-size:8.5px;text-transform:uppercase;letter-spacing:.5px;padding:3px 6px}
  table.main tfoot td{background:#f7f9fc;font-weight:700;padding:5px 4px;border-top:2px solid ${primary}}
  table.main tfoot td.r{font-variant-numeric:tabular-nums}

  /* TOTAUX */
  .totaux{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:6px}
  .totaux .box{border:1px solid #e2e6ee;border-radius:4px;padding:6px 9px;font-size:9.5px}
  .totaux .box .ttl{font-size:8.5px;text-transform:uppercase;color:#6b7385;font-weight:700;letter-spacing:.5px;margin-bottom:3px}
  .totaux .box .row{display:flex;justify-content:space-between;padding:1.5px 0}
  .totaux .box .row .v{font-variant-numeric:tabular-nums;font-weight:600}

  /* NET */
  .net-box{margin-top:8px;background:linear-gradient(135deg,${primary},${primary}cc);color:#fff;padding:10px 16px;border-radius:6px;display:flex;justify-content:space-between;align-items:center;box-shadow:0 3px 10px ${primary}33}
  .net-box .lbl{font-size:11px;letter-spacing:1.5px;text-transform:uppercase;font-weight:700}
  .net-box .sub{font-size:8.5px;opacity:.85;margin-top:1px}
  .net-box .amt{font-size:22px;font-weight:800;letter-spacing:.5px;font-variant-numeric:tabular-nums}

  /* CUMULS */
  .cumuls{margin-top:8px;border:1px solid #e2e6ee;border-radius:4px;overflow:hidden}
  .cumuls .head{background:${primary};color:#fff;padding:4px 9px;font-size:8.5px;text-transform:uppercase;letter-spacing:.5px;font-weight:700}
  .cumuls table{width:100%;border-collapse:collapse;font-size:9px}
  .cumuls td{padding:3px 9px;border-bottom:1px solid #eef1f6}
  .cumuls td.l{color:#6b7385;font-weight:600;font-size:8.5px;text-transform:uppercase}
  .cumuls td.v{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
  .cumuls tr:last-child td{border-bottom:0}
  .cumuls .grid{display:grid;grid-template-columns:1fr 1fr}
  .cumuls .grid > div{border-right:1px solid #eef1f6}
  .cumuls .grid > div:last-child{border-right:0}

  .note-block{margin:6px 0;padding:5px 9px;border-left:3px solid ${primary};background:#f7f9fc;border-radius:3px;font-size:8.5px;color:#4a5468;white-space:pre-line}

  /* FOOTER */
  .signatures{margin-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:60px;font-size:9px;color:#6b7385}
  .signatures .sig{border-top:1px solid #c9d1e0;padding-top:3px;text-align:center;font-weight:600}
  .footer{margin-top:6px;padding-top:5px;border-top:1px solid #eef1f6;display:flex;justify-content:space-between;font-size:8px;color:#94a0b5}

  @media print{
    body{background:#fff;font-size:9px}
    .page{box-shadow:none;border:0;margin:0;max-width:100%;padding:0;min-height:calc(297mm - 14mm)}
    .toolbar{display:none}
  }
</style></head><body>
<div class="toolbar">
  <button class="secondary" onclick="window.close()">Fermer</button>
  <button onclick="window.print()">⤓ Télécharger / Imprimer</button>
</div>
<div class="page">
  <div class="header">
    <div class="brand">
      ${tpl.show_logo && b.logo_url ? `<img src="${esc(b.logo_url)}" alt="logo"/>` : ""}
      <div class="brand-text">
        <div class="name">${esc(schoolName)}</div>
        ${tpl.show_school_info && infoLines ? `<div class="info">${esc(infoLines)}</div>` : ""}
      </div>
    </div>
    <div class="doc-title">
      <h1>${esc(tpl.title)}</h1>
      <div class="period">${esc(periodLabel)}</div>
      <div class="no">N° ${esc(bulletinNo)}</div>
    </div>
  </div>

  ${tpl.header_note ? `<div class="note-block">${esc(tpl.header_note)}</div>` : ""}

  ${
    tpl.show_ident
      ? `<div class="ident">
    <div class="r"><span class="l">Matricule</span><span class="v">${esc(teacher.matricule ?? "—")}</span></div>
    <div class="r"><span class="l">Nom</span><span class="v">${esc(teacher.full_name ?? "—")}</span></div>
    <div class="r"><span class="l">Sit. fam.</span><span class="v">${esc(identMarital)}</span></div>
    <div class="r"><span class="l">Parts IRPP</span><span class="v">${esc(identParts)}</span></div>
    <div class="r"><span class="l">Catégorie</span><span class="v">${esc(identCategory)}</span></div>
    <div class="r"><span class="l">Poste</span><span class="v">${esc(teacher.subject ?? "Enseignant")}</span></div>
    <div class="r"><span class="l">Contrat</span><span class="v">${esc(teacher.employment_status ?? "—")}</span></div>
    <div class="r"><span class="l">Convention</span><span class="v">${esc(teacher.convention ?? tpl.convention_label)}</span></div>
    <div class="r"><span class="l">CNI</span><span class="v">${esc(identCni)}</span></div>
    <div class="r"><span class="l">IPRES / CSS</span><span class="v">1 / 1</span></div>
    <div class="r"><span class="l">J. ouvrables</span><span class="v">${p.working_days} j</span></div>
    <div class="r"><span class="l">J. travaillés</span><span class="v">${p.worked_days} j</span></div>
    <div class="r"><span class="l">J. de présence</span><span class="v">${presenceDays} j</span></div>
    <div class="r"><span class="l">J. d'absence</span><span class="v">${p.absence_days} j</span></div>
    <div class="r"><span class="l">dont justifiées</span><span class="v">${absJustified} j</span></div>
  </div>`
      : `<div class="ident">
    <div class="r"><span class="l">J. ouvrables</span><span class="v">${p.working_days} j</span></div>
    <div class="r"><span class="l">J. travaillés</span><span class="v">${p.worked_days} j</span></div>
    <div class="r"><span class="l">J. de présence</span><span class="v">${presenceDays} j</span></div>
    <div class="r"><span class="l">J. d'absence</span><span class="v">${p.absence_days} j</span></div>
    <div class="r"><span class="l">dont justifiées</span><span class="v">${absJustified} j</span></div>
  </div>`
  }

  <table class="main">
    <colgroup>
      <col class="code-col" />
      <col class="label-col" />
      <col class="base-col" />
      <col class="quantity-col" />
      <col class="amount-col" />
      <col class="amount-col" />
    </colgroup>
    <thead>
      <tr>
        <th>Code</th>
        <th>Désignation</th>
        <th class="r">Base</th>
        <th class="c">Quantité / Taux</th>
        <th class="r">Gain</th>
        <th class="r">Retenue</th>
      </tr>
    </thead>
    <tbody>
      <tr class="sep"><td colspan="6">Gains</td></tr>
      ${lignes
        .filter((l) => l.gain > 0)
        .map(
          (l) => `<tr>
        <td class="code">${esc(l.code)}</td>
        <td>${esc(l.lib)}</td>
        <td class="r">${esc(l.base)}</td>
        <td class="c">${esc(l.qte)}</td>
        <td class="r gain">${fmt(l.gain)}</td>
        <td class="r">—</td>
      </tr>`,
        )
        .join("")}
      ${
        netLignes.length > 0
          ? `<tr class="sep"><td colspan="6">Suppléments nets (non soumis à cotisations)</td></tr>
      ${netLignes
        .map(
          (l) => `<tr>
        <td class="code">${esc(l.code)}</td>
        <td>${esc(l.lib)}</td>
        <td class="r">${esc(l.base)}</td>
        <td class="c">${esc(l.qte)}</td>
        <td class="r gain">${fmt(l.gain)}</td>
        <td class="r">—</td>
      </tr>`,
        )
        .join("")}`
          : ""
      }
      <tr class="sep"><td colspan="6">Retenues</td></tr>
      ${lignes
        .filter((l) => l.ret > 0)
        .map(
          (l) => `<tr>
        <td class="code">${esc(l.code)}</td>
        <td>${esc(l.lib)}</td>
        <td class="r">${esc(l.base)}</td>
        <td class="c">${esc(l.qte)}</td>
        <td class="r">—</td>
        <td class="r ret">${fmt(l.ret)}</td>
      </tr>`,
        )
        .join("")}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="4">TOTAUX</td>
        <td class="r gain">${fmt(totalGains)}</td>
        <td class="r ret">${fmt(totalDed)}</td>
      </tr>
      ${
        totalNetAdditions > 0
          ? `<tr>
        <td colspan="4">Suppléments nets</td>
        <td class="r gain">${fmt(totalNetAdditions)}</td>
        <td class="r">—</td>
      </tr>`
          : ""
      }
    </tfoot>
  </table>

  ${
    tpl.show_bases
      ? `<div class="totaux">
    <div class="box">
      <div class="ttl">Bases</div>
      <div class="row"><span>Salaire de base</span><span class="v">${fmtCur(baseSalary)}</span></div>
      <div class="row"><span>Brut imposable</span><span class="v">${fmtCur(brutFiscal)}</span></div>
      <div class="row"><span>Brut non imposable</span><span class="v">${fmtCur(brutNonImposable)}</span></div>
      <div class="row"><span>Base des cotisations</span><span class="v">${fmtCur(contributionBase)}</span></div>
      <div class="row"><span>Total des gains</span><span class="v">${fmtCur(totalGains)}</span></div>
      ${contractNet != null ? `<div class="row"><span>Salaire net contractuel garanti</span><span class="v">${fmtCur(contractNet)}</span></div>` : ""}
    </div>
    <div class="box">
      <div class="ttl">Récap</div>
      <div class="row"><span>Total gains</span><span class="v" style="color:#0a6435">${fmtCur(totalGains)}</span></div>
      <div class="row"><span>Total retenues salariales</span><span class="v" style="color:#b42318">− ${fmtCur(totalDed)}</span></div>
      <div class="row"><span>Net avant autres retenues</span><span class="v">${fmtCur(net)}</span></div>
      ${netLignes.length > 0 && holidayBonus > 0 ? `<div class="row"><span>Bonus jours fériés travaillés</span><span class="v" style="color:#0a6435">+ ${fmtCur(holidayBonus)}</span></div>` : ""}

      ${advances > 0 ? `<div class="row"><span>Avance sur salaire</span><span class="v" style="color:#b42318">− ${fmtCur(advances)}</span></div>` : ""}
      ${loanRepayment > 0 ? `<div class="row"><span>Remboursement de prêt</span><span class="v" style="color:#b42318">− ${fmtCur(loanRepayment)}</span></div>` : ""}
      <div class="row"><span>Coût total employeur</span><span class="v">${fmtCur(num(p.total_cost))}</span></div>
    </div>
  </div>`
      : ""
  }

  <div class="net-box">
    <div>
      <div class="lbl">${esc(tpl.net_label)}</div>
      ${contractNet != null ? `<div class="sub">Net contractuel garanti : ${fmtCur(contractNet)}</div>` : ""}
      ${tpl.net_sub_note ? `<div class="sub">${esc(tpl.net_sub_note)}</div>` : ""}
    </div>
    <div class="amt">${fmtCur(netArrondi)}</div>
  </div>


  ${
    tpl.show_cumuls
      ? `<div class="cumuls">
    <div class="head">Cumuls annuels au ${esc(periodLabel)}</div>
    <div class="grid">
      <div>
        <table>
          <tr><td class="l">Brut fiscal cumulé</td><td class="v">${fmtCur(cumulFiscal)}</td></tr>
          <tr><td class="l">IPRES cumulée</td><td class="v">${fmtCur(cumulIpres)}</td></tr>
        </table>
      </div>
      <div>
        <table>
          <tr><td class="l">IPM cumulée</td><td class="v">${fmtCur(cumulIpm)}</td></tr>
          <tr><td class="l">Indemnité congé (prov.)</td><td class="v">${fmtCur(cumulConge)}</td></tr>
        </table>
      </div>
    </div>
  </div>`
      : ""
  }

  <div class="spacer"></div>

  ${tpl.footer_note ? `<div class="note-block">${esc(tpl.footer_note)}</div>` : ""}

  ${
    tpl.show_signatures
      ? `<div class="signatures">
    <div class="sig">${esc(tpl.signature_left_label)}</div>
    <div class="sig">${esc(tpl.signature_right_label)}</div>
  </div>`
      : ""
  }

  <div class="footer">
    <div>Document généré automatiquement le ${esc(genDate)}${tpl.legal_note ? ` • ${esc(tpl.legal_note)}` : ""}</div>
    <div>N° ${esc(bulletinNo)} • ${esc(p.status)}</div>
  </div>
</div>
</body></html>`;
}

export function printPayslip(
  p: PayslipRow,
  b: Branding,
  tpl: PayslipTemplate = DEFAULT_PAYSLIP_TEMPLATE,
) {
  const html = buildPayslipHtml(p, b, tpl);
  // On ouvre un vrai document (Blob URL) plutôt qu'une fenêtre "about:blank" remplie
  // par document.write : la fermeture de l'onglet revient instantanément à l'application
  // au lieu d'afficher une page blanche le temps d'un rechargement.
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const w = window.open(url, "_blank");
  if (!w) {
    URL.revokeObjectURL(url);
    return;
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Imprime plusieurs bulletins dans un seul document (une page par bulletin).
 * On réutilise l'en-tête et les styles du premier bulletin, puis on injecte
 * le contenu `.page` de chaque bulletin avec un saut de page entre chacun.
 */
export function printPayslips(
  list: PayslipRow[],
  b: Branding,
  tpl: PayslipTemplate = DEFAULT_PAYSLIP_TEMPLATE,
) {
  if (!list.length) return;
  const docs = list.map((p) => buildPayslipHtml(p, b, tpl));
  const first = docs[0];
  const bodyStart = first.indexOf("<body>");
  const head = first.slice(0, bodyStart + "<body>".length);
  const pages = docs
    .map((html, i) => {
      const pageStart = html.indexOf('<div class="page">');
      const pageEnd = html.lastIndexOf("</body>");
      const content = html.slice(pageStart, pageEnd);
      return i < docs.length - 1
        ? `<div style="page-break-after:always">${content}</div>`
        : content;
    })
    .join("\n");
  const toolbar = `<div class="toolbar">
  <button class="secondary" onclick="window.close()">Fermer</button>
  <button onclick="window.print()">⤓ Télécharger / Imprimer (${list.length})</button>
</div>`;
  const html = `${head}\n${toolbar}\n${pages}\n</body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const w = window.open(url, "_blank");
  if (!w) {
    URL.revokeObjectURL(url);
    return;
  }
  setTimeout(() => URL.revokeObjectURL(url), 120_000);
}

export function emailPayslip(
  p: PayslipRow,
  b: Branding,
  tpl: PayslipTemplate = DEFAULT_PAYSLIP_TEMPLATE,
) {
  const teacher = p.teachers ?? {};
  const d = p.details ?? {};
  // Repli des informations d'identité : on utilise les données réelles de l'enseignant
  // (pièce d'identité, personnes à charge, cadre/non cadre) afin que les vrais bulletins
  // rendent le même modèle que l'aperçu du modèle configuré par l'admin.
  const identCni = teacher.cni ?? teacher.id_number ?? d.cni ?? "—";
  const identParts =
    teacher.irpp_parts ??
    d.irpp_parts ??
    (typeof teacher.dependents === "number" ? 1 + teacher.dependents * 0.5 : "1");
  const identCategory =
    teacher.category ??
    d.category ??
    (teacher.is_cadre == null ? null : teacher.is_cadre ? "Cadre" : "Non cadre") ??
    "—";
  const identMarital = teacher.marital_status ?? d.marital_status ?? "—";
  const to = teacher.email ?? "";
  const periodLabel = `${MONTHS[p.period_month - 1]} ${p.period_year}`;
  const symbol = b.currency_symbol || "FCFA";
  const fmt = (n: number) =>
    new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.round(n)) +
    " " +
    symbol;
  const subject = `${tpl.title} — ${periodLabel}`;
  const body = `Bonjour ${teacher.full_name ?? ""},

Veuillez trouver ci-dessous le récapitulatif de votre bulletin de paie pour ${periodLabel}.

Salaire brut : ${fmt(num(p.gross))}
Total retenues : ${fmt(num(p.total_deductions))}
${tpl.net_label} : ${fmt(num((p as any).net_payable) || num(p.net))}

Le bulletin détaillé est disponible dans votre espace.

Cordialement,
${b.school_name ?? ""}`;
  window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
