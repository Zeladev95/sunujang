type BulletinData = {
  title: string;
  student?: string;
  classe?: string;
  headerRight?: string;
  headerNote?: string | null;
  columns: string[];
  rows: (string | number)[][];
  footer?: string;
  meta?: Record<string, string>;
  format?: "A4" | "A5";
  orientation?: "portrait" | "landscape";
  showSignatures?: boolean;
  signatureLeftLabel?: string;
  signatureRightLabel?: string;
};

type PdfBranding = {
  school_name?: string;
  logo_url?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  pdf_primary_color?: string;
  pdf_header_text?: string | null;
  pdf_footer_text?: string | null;
  pdf_show_logo?: boolean;
  pdf_show_school_info?: boolean;
};

let _branding: PdfBranding = {};
export function setPdfBranding(b: PdfBranding) {
  _branding = b ?? {};
}

import { safeCssColor } from "./safe-output";

function esc(s: string) {
  return String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

function renderBulletinBody(d: BulletinData) {
  const today = new Date().toLocaleDateString("fr-FR");
  const meta = d.meta
    ? Object.entries(d.meta)
        .map(
          ([k, v]) => `<div><span class="lbl">${esc(k)}</span><span>${esc(String(v))}</span></div>`,
        )
        .join("")
    : "";
  const b = _branding;
  const schoolName = b.school_name || "Sunujang";
  const showLogo = b.pdf_show_logo !== false && !!b.logo_url;
  const showInfo = b.pdf_show_school_info !== false;
  const infoLines = [b.address, b.phone, b.email].filter(Boolean).join(" • ");
  return `
  ${b.pdf_header_text ? `<div class="topbar">${esc(b.pdf_header_text)}</div>` : ""}
  <div class="head">
    <div class="brand">
      ${showLogo ? `<img src="${esc(b.logo_url!)}" alt="logo"/>` : ""}
      <div>
        <div class="school">${esc(schoolName)}${showInfo && infoLines ? `<small>${esc(infoLines)}</small>` : `<small>Établissement scolaire</small>`}</div>
        <h1>${esc(d.title)}</h1>
      </div>
    </div>
    <div class="right">
      <div>Date : ${today}</div>
      ${d.headerRight ? `<div style="margin-top:4px;font-weight:600">${esc(d.headerRight)}</div>` : ""}
    </div>
  </div>
  ${
    d.student || d.classe || meta
      ? `<div class="info">
    ${d.student ? `<div><span class="lbl">Nom :</span><span>${esc(d.student)}</span></div>` : ""}
    ${d.classe ? `<div><span class="lbl">Classe :</span><span>${esc(d.classe)}</span></div>` : ""}
    ${meta}
  </div>`
      : ""
  }
  ${d.headerNote ? `<div class="note">${esc(d.headerNote)}</div>` : ""}
  <table>
    <thead><tr>${d.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
    <tbody>${d.rows.map((r) => `<tr>${r.map((c) => `<td>${c === null || c === undefined || c === "" ? "—" : esc(String(c))}</td>`).join("")}</tr>`).join("")}</tbody>
  </table>
  ${d.footer ? `<div class="footer">${d.footer}</div>` : ""}
  ${
    d.showSignatures === false
      ? ""
      : `<div class="sign"><div>${esc(d.signatureLeftLabel || "Signature")}</div><div>${esc(d.signatureRightLabel || "Cachet")}</div></div>`
  }
  ${b.pdf_footer_text ? `<div class="botbar">${esc(b.pdf_footer_text)}</div>` : ""}`;
}

function buildDoc(
  title: string,
  bodies: string[],
  format: "A4" | "A5",
  orientation: "portrait" | "landscape",
) {
  const maxW =
    format === "A5"
      ? orientation === "landscape"
        ? "780px"
        : "520px"
      : orientation === "landscape"
        ? "1100px"
        : "800px";
  const b = _branding;
  const color = safeCssColor(b.pdf_primary_color, "#3b5bdb");
  const pages = bodies
    .map(
      (html, i) =>
        `<section class="page" ${i < bodies.length - 1 ? 'style="page-break-after:always"' : ""}>${html}</section>`,
    )
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"/><title>${esc(title)}</title>
  <style>
    @page{size:${format} ${orientation};margin:12mm}
    *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;color-adjust:exact}
    html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
    body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#1a2540;margin:0}
    .page{padding:40px;max-width:${maxW};margin:0 auto}
    .topbar{text-align:center;font-size:12px;color:#666;padding-bottom:8px;border-bottom:1px dashed #ddd;margin-bottom:12px}
    .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid ${color};padding-bottom:16px;margin-bottom:24px;gap:16px}
    .brand{display:flex;align-items:center;gap:14px}
    .brand img{max-height:64px;max-width:120px;object-fit:contain}
    .school{font-size:22px;font-weight:700;color:${color}}
    .school small{display:block;font-size:11px;font-weight:400;color:#666;margin-top:2px}
    h1{font-size:18px;margin:8px 0 0}
    .right{text-align:right;font-size:13px;color:#444}
    .info{display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;background:#f5f7fb;padding:16px;border-radius:8px;margin-bottom:24px;font-size:13px}
    .note{font-size:12px;color:#555;background:#f9fafc;border-left:3px solid ${color};padding:8px 12px;border-radius:4px;margin-bottom:16px}
    .info .lbl{font-weight:600;color:#666;margin-right:8px}
    table{width:100%;border-collapse:collapse;font-size:13px}
    th{background:${color};color:#fff;text-align:left;padding:10px;font-weight:600}
    td{padding:10px;border-bottom:1px solid #e5e9f2}
    tr:nth-child(even) td{background:#fafbfd}
    .footer{margin-top:24px;padding:14px;background:color-mix(in srgb, ${color} 12%, white);border-radius:8px;font-weight:600;text-align:right;color:${color}}
    .botbar{margin-top:18px;text-align:center;font-size:11px;color:#888;border-top:1px dashed #ddd;padding-top:8px}
    .sign{margin-top:60px;display:flex;justify-content:space-between;font-size:12px;color:#666}
    .sign div{border-top:1px solid #ccc;padding-top:6px;width:200px;text-align:center}
    @media print{.page{padding:20px}.no-print{display:none}}
    .btn{position:fixed;top:20px;right:20px;background:${color};color:#fff;border:0;padding:10px 18px;border-radius:6px;cursor:pointer;font-weight:600;z-index:9999}
  </style></head><body>
  <button class="btn no-print" onclick="window.print()">Imprimer / PDF</button>
  ${pages}
  </body></html>`;
}

export function printBulletin(d: BulletinData) {
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return;
  const format = d.format ?? "A4";
  const orientation = d.orientation ?? "portrait";
  w.document.write(buildDoc(d.title, [renderBulletinBody(d)], format, orientation));
  w.document.close();
}

export function printBulletins(
  title: string,
  list: BulletinData[],
  opts?: { format?: "A4" | "A5"; orientation?: "portrait" | "landscape" },
) {
  if (!list.length) return;
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return;
  const format = opts?.format ?? list[0].format ?? "A4";
  const orientation = opts?.orientation ?? list[0].orientation ?? "portrait";
  const bodies = list.map(renderBulletinBody);
  w.document.write(buildDoc(title, bodies, format, orientation));
  w.document.close();
}
