import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAppSettings, formatMoney, academicYearStart } from "@/lib/app-settings";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
  Cell,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Download, FileSpreadsheet, FileText, TrendingUp } from "lucide-react";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import { toast } from "sonner";

const tooltipStyle = {
  backgroundColor: "var(--popover)",
  color: "var(--popover-foreground)",
  border: "1px solid var(--border)",
  borderRadius: 8,
};

function prevYearString(year: string): string {
  const m = year.match(/^(\d{4})-(\d{4})$/);
  if (!m) return year;
  return `${Number(m[1]) - 1}-${Number(m[2]) - 1}`;
}

export function AdvancedAnalytics() {
  const settings = useAppSettings();
  const sym = settings.currency_symbol;
  const currentYear = settings.academic_year;
  const previousYear = prevYearString(currentYear);
  const startYear = academicYearStart(currentYear);
  const prevStartYear = startYear - 1;
  const [exporting, setExporting] = useState(false);

  const q = useQuery({
    queryKey: ["advanced-analytics", currentYear],
    queryFn: async () => {
      const [classesRes, studentsRes, paymentsRes, salariesRes, attRes, tAttRes, teachersRes] =
        await Promise.all([
          supabase.from("classes").select("id, name, year"),
          supabase
            .from("students")
            .select("id, full_name, tuition_fee, class_id, classes(year, name)")
            .eq("status", "actif"),
          supabase.from("student_payments").select("amount, payment_date, students(classes(year))"),
          supabase.from("payslips").select("net, period_month, period_year, status"),
          supabase.from("attendance_records").select("status, date, class_id"),
          supabase.from("teacher_attendance").select("status, date, teacher_id, justified"),
          supabase.from("teachers").select("id, full_name, is_active"),
        ]);

      const classesAll = classesRes.data ?? [];
      const yearClasses = classesAll.filter((c: any) => c.year === currentYear);
      const yearStudents = (studentsRes.data ?? []).filter(
        (s: any) => s.classes?.year === currentYear,
      );

      // ---- Year-over-year comparison ----
      const yearOf = (sy: number, m: number, y: number) =>
        (y === sy && m >= 9) || (y === sy + 1 && m <= 9);

      const sumPay = (sy: number) =>
        (paymentsRes.data ?? [])
          .filter((p: any) => {
            const d = new Date(p.payment_date);
            return yearOf(sy, d.getMonth() + 1, d.getFullYear());
          })
          .reduce((a, p: any) => a + Number(p.amount), 0);

      const sumSal = (sy: number) =>
        (salariesRes.data ?? [])
          .filter((s: any) => s.status !== "rejected" && yearOf(sy, s.period_month, s.period_year))
          .reduce((a, s: any) => a + Number(s.net ?? 0), 0);

      const compareData = [
        {
          metric: "Revenus",
          [previousYear]: sumPay(prevStartYear),
          [currentYear]: sumPay(startYear),
        },
        {
          metric: "Salaires",
          [previousYear]: sumSal(prevStartYear),
          [currentYear]: sumSal(startYear),
        },
        {
          metric: "Solde net",
          [previousYear]: sumPay(prevStartYear) - sumSal(prevStartYear),
          [currentYear]: sumPay(startYear) - sumSal(startYear),
        },
      ];

      // ---- Collection rate by class ----
      const paidByStudent = new Map<string, number>();
      const yearPayments = (paymentsRes.data ?? []).filter(
        (p: any) => p.students?.classes?.year === currentYear,
      );
      // amount per student requires student_id, refetch lighter:
      const { data: payByStu } = await supabase
        .from("student_payments")
        .select("student_id, amount, students(classes(year))");
      for (const p of (payByStu ?? []) as any[]) {
        if (p.students?.classes?.year !== currentYear) continue;
        paidByStudent.set(p.student_id, (paidByStudent.get(p.student_id) ?? 0) + Number(p.amount));
      }

      const collectionByClass = yearClasses
        .map((c: any) => {
          const studs = yearStudents.filter((s: any) => s.class_id === c.id);
          const due = studs.reduce((a: number, s: any) => a + Number(s.tuition_fee ?? 0), 0);
          const paid = studs.reduce((a: number, s: any) => a + (paidByStudent.get(s.id) ?? 0), 0);
          const rate = due > 0 ? Math.min(100, (paid / due) * 100) : 0;
          return {
            classe: c.name,
            du: due,
            encaisse: paid,
            taux: Number(rate.toFixed(1)),
          };
        })
        .sort((a, b) => b.taux - a.taux);

      // ---- Absenteeism by class ----
      const studentClassMap = new Map<string, string>();
      for (const s of yearStudents as any[]) studentClassMap.set(s.id, s.class_id);

      const yearStart = new Date(startYear, 8, 1); // Sep 1
      const yearEnd = new Date(startYear + 1, 7, 31);
      const inYear = (d: string) => {
        const dd = new Date(d);
        return dd >= yearStart && dd <= yearEnd;
      };

      const classAbs = new Map<string, { total: number; absent: number }>();
      for (const r of (attRes.data ?? []) as any[]) {
        if (!inYear(r.date)) continue;
        const cur = classAbs.get(r.class_id) ?? { total: 0, absent: 0 };
        cur.total++;
        if (r.status === "absent" || r.status === "late") cur.absent++;
        classAbs.set(r.class_id, cur);
      }
      const absenteeismByClass = yearClasses
        .map((c: any) => {
          const v = classAbs.get(c.id) ?? { total: 0, absent: 0 };
          const rate = v.total > 0 ? (v.absent / v.total) * 100 : 0;
          return {
            classe: c.name,
            absences: v.absent,
            total: v.total,
            taux: Number(rate.toFixed(1)),
          };
        })
        .filter((x) => x.total > 0)
        .sort((a, b) => b.taux - a.taux);

      // ---- Absenteeism by teacher ----
      const teacherMap = new Map<string, string>();
      for (const t of (teachersRes.data ?? []) as any[]) teacherMap.set(t.id, t.full_name);
      const tAbs = new Map<string, { total: number; absent: number; unjust: number }>();
      for (const r of (tAttRes.data ?? []) as any[]) {
        if (!inYear(r.date)) continue;
        const cur = tAbs.get(r.teacher_id) ?? { total: 0, absent: 0, unjust: 0 };
        cur.total++;
        if (r.status === "absent" || r.status === "late") {
          cur.absent++;
          if (!r.justified) cur.unjust++;
        }
        tAbs.set(r.teacher_id, cur);
      }
      const absenteeismByTeacher = Array.from(tAbs.entries())
        .map(([tid, v]) => ({
          enseignant: teacherMap.get(tid) ?? "—",
          absences: v.absent,
          non_justifiees: v.unjust,
          total: v.total,
          taux: v.total > 0 ? Number(((v.absent / v.total) * 100).toFixed(1)) : 0,
        }))
        .filter((x) => x.absences > 0)
        .sort((a, b) => b.taux - a.taux);

      return {
        compareData,
        collectionByClass,
        absenteeismByClass,
        absenteeismByTeacher,
        previousYear,
        currentYear,
      };
    },
  });

  const d = q.data;

  const exportExcel = async () => {
    if (!d) return;
    setExporting(true);
    try {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(d.compareData),
        "Comparatif N vs N-1",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          d.collectionByClass.map((c) => ({
            Classe: c.classe,
            Dû: c.du,
            Encaissé: c.encaisse,
            "Taux (%)": c.taux,
          })),
        ),
        "Encaissement par classe",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          d.absenteeismByClass.map((c) => ({
            Classe: c.classe,
            Absences: c.absences,
            "Total relevés": c.total,
            "Taux (%)": c.taux,
          })),
        ),
        "Absentéisme classes",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          d.absenteeismByTeacher.map((t) => ({
            Enseignant: t.enseignant,
            Absences: t.absences,
            "Non justifiées": t.non_justifiees,
            "Total jours": t.total,
            "Taux (%)": t.taux,
          })),
        ),
        "Absentéisme enseignants",
      );
      XLSX.writeFile(wb, `tableau-de-bord-${currentYear}.xlsx`);
      toast.success("Export Excel généré");
    } catch (e: any) {
      toast.error("Erreur export : " + e.message);
    } finally {
      setExporting(false);
    }
  };

  const exportPdf = async () => {
    if (!d) return;
    setExporting(true);
    try {
      const doc = new jsPDF();
      let y = 16;
      doc.setFontSize(16);
      doc.text(`Tableau de bord — ${currentYear}`, 14, y);
      y += 10;
      doc.setFontSize(12);
      doc.text(`Comparatif ${previousYear} vs ${currentYear}`, 14, y);
      y += 6;
      doc.setFontSize(10);
      for (const r of d.compareData) {
        doc.text(
          `${r.metric} : ${formatMoney(Number(r[previousYear]), sym)} → ${formatMoney(Number(r[currentYear]), sym)}`,
          14,
          y,
        );
        y += 6;
      }
      y += 4;
      doc.setFontSize(12);
      doc.text("Taux d'encaissement par classe", 14, y);
      y += 6;
      doc.setFontSize(10);
      for (const c of d.collectionByClass) {
        if (y > 280) {
          doc.addPage();
          y = 16;
        }
        doc.text(
          `${c.classe} — ${c.taux}% (${formatMoney(c.encaisse, sym)} / ${formatMoney(c.du, sym)})`,
          14,
          y,
        );
        y += 6;
      }
      y += 4;
      if (y > 260) {
        doc.addPage();
        y = 16;
      }
      doc.setFontSize(12);
      doc.text("Absentéisme par classe", 14, y);
      y += 6;
      doc.setFontSize(10);
      for (const c of d.absenteeismByClass) {
        if (y > 280) {
          doc.addPage();
          y = 16;
        }
        doc.text(`${c.classe} — ${c.taux}% (${c.absences}/${c.total})`, 14, y);
        y += 6;
      }
      y += 4;
      if (y > 260) {
        doc.addPage();
        y = 16;
      }
      doc.setFontSize(12);
      doc.text("Absentéisme par enseignant", 14, y);
      y += 6;
      doc.setFontSize(10);
      for (const t of d.absenteeismByTeacher) {
        if (y > 280) {
          doc.addPage();
          y = 16;
        }
        doc.text(
          `${t.enseignant} — ${t.taux}% (${t.absences} abs., ${t.non_justifiees} non just.)`,
          14,
          y,
        );
        y += 6;
      }
      doc.save(`tableau-de-bord-${currentYear}.pdf`);
      toast.success("Export PDF généré");
    } catch (e: any) {
      toast.error("Erreur export : " + e.message);
    } finally {
      setExporting(false);
    }
  };

  const compareChartData = useMemo(() => d?.compareData ?? [], [d]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="font-semibold flex items-center gap-2">
          <TrendingUp className="size-4 text-primary" />
          Analytics avancés
        </h2>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={exportExcel} disabled={!d || exporting}>
            <FileSpreadsheet className="size-4" />
            Excel
          </Button>
          <Button size="sm" variant="outline" onClick={exportPdf} disabled={!d || exporting}>
            <FileText className="size-4" />
            PDF
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="dashboard-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-sm">
              Comparatif {previousYear} vs {currentYear}
            </h3>
            <Download className="size-3 text-muted-foreground" />
          </div>
          <div className="chart-frame">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={compareChartData}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="metric" className="text-xs" />
                <YAxis
                  className="text-xs"
                  tickFormatter={(v) =>
                    new Intl.NumberFormat("fr-FR", { notation: "compact" }).format(v)
                  }
                />
                <Tooltip
                  formatter={(v: any) => formatMoney(Number(v), sym)}
                  contentStyle={tooltipStyle}
                />
                <Legend />
                <Bar dataKey={previousYear} fill="#94a3b8" radius={[6, 6, 0, 0]} />
                <Bar dataKey={currentYear} fill="#3b82f6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="dashboard-card p-5">
          <h3 className="font-semibold text-sm mb-3">Taux d'encaissement par classe</h3>
          <div className="chart-frame">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d?.collectionByClass ?? []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  className="text-xs"
                  tickFormatter={(v) => `${v}%`}
                />
                <YAxis type="category" dataKey="classe" className="text-xs" width={70} />
                <Tooltip
                  formatter={(v: any, k: any, p: any) =>
                    k === "taux"
                      ? `${v}% (${formatMoney(p.payload.encaisse, sym)} / ${formatMoney(p.payload.du, sym)})`
                      : v
                  }
                  contentStyle={tooltipStyle}
                />
                <Bar dataKey="taux" radius={[0, 6, 6, 0]}>
                  {(d?.collectionByClass ?? []).map((c, i) => (
                    <Cell
                      key={i}
                      fill={c.taux >= 80 ? "#10b981" : c.taux >= 50 ? "#f59e0b" : "#ef4444"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="dashboard-card p-5">
          <h3 className="font-semibold text-sm mb-3">Absentéisme par classe</h3>
          {d && d.absenteeismByClass.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune absence enregistrée.</p>
          ) : (
            <div className="chart-frame">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d?.absenteeismByClass ?? []}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="classe" className="text-xs" />
                  <YAxis className="text-xs" tickFormatter={(v) => `${v}%`} />
                  <Tooltip
                    formatter={(v: any, _k: any, p: any) =>
                      `${v}% (${p.payload.absences}/${p.payload.total})`
                    }
                    contentStyle={tooltipStyle}
                  />
                  <Bar dataKey="taux" fill="#ef4444" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="dashboard-card p-5">
          <h3 className="font-semibold text-sm mb-3">Absentéisme par enseignant</h3>
          {d && d.absenteeismByTeacher.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune absence enregistrée.</p>
          ) : (
            <div className="overflow-y-auto" style={{ maxHeight: 280 }}>
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground sticky top-0 bg-card">
                  <tr>
                    <th className="py-2">Enseignant</th>
                    <th className="py-2 text-right">Abs.</th>
                    <th className="py-2 text-right">Non just.</th>
                    <th className="py-2 text-right">Taux</th>
                  </tr>
                </thead>
                <tbody>
                  {(d?.absenteeismByTeacher ?? []).map((t) => (
                    <tr key={t.enseignant} className="border-t border-border">
                      <td className="py-2 font-medium">{t.enseignant}</td>
                      <td className="py-2 text-right">{t.absences}</td>
                      <td className="py-2 text-right text-amber-600">{t.non_justifiees}</td>
                      <td
                        className={`py-2 text-right font-semibold ${
                          t.taux >= 20
                            ? "text-rose-600"
                            : t.taux >= 10
                              ? "text-amber-600"
                              : "text-emerald-600"
                        }`}
                      >
                        {t.taux}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
