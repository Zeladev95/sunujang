import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
} from "recharts";
import {
  Users,
  School,
  Wallet,
  Banknote,
  TrendingUp,
  ClipboardList,
  Download,
  AlertTriangle,
  FileSpreadsheet,
  GraduationCap,
  UserCheck,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toPng } from "html-to-image";
import jsPDF from "jspdf";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import * as XLSX from "xlsx";
import { safeSheetMatrix, safeSheetRows } from "@/lib/safe-output";

export const Route = createFileRoute("/_app/reports")({
  component: ReportsPage,
});

const COLORS = [
  "hsl(221 83% 53%)",
  "hsl(262 83% 58%)",
  "hsl(38 92% 50%)",
  "hsl(142 71% 45%)",
  "hsl(346 87% 53%)",
  "hsl(199 89% 48%)",
  "hsl(280 65% 60%)",
  "hsl(24 95% 53%)",
];

function Stat({ icon: Icon, label, value, color }: any) {
  return (
    <div className="dashboard-card p-5 min-w-0">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground min-w-0 break-words">{label}</p>
        <div className={`size-9 rounded-lg grid place-items-center ${color}`}>
          <Icon className="size-4" />
        </div>
      </div>
      <p className="text-2xl font-bold mt-3 break-words">{value}</p>
    </div>
  );
}

function ReportsPage() {
  const settings = useAppSettings();
  const sym = settings.currency_symbol;
  const year = settings.academic_year;
  const startYear = academicYearStart(year);
  const { user } = useAuth();
  const qc = useQueryClient();
  const [threshold, setThreshold] = useState(10);

  const q = useQuery({
    queryKey: ["reports", year],
    queryFn: async () => {
      const [
        classesRes,
        studentsRes,
        paymentsRes,
        salariesRes,
        gradesRes,
        subjectsRes,
        teachersRes,
        attendanceRes,
        lessonsRes,
        timetableRes,
      ] = await Promise.all([
        supabase.from("classes").select("id, name, year"),
        supabase
          .from("students")
          .select("id, full_name, tuition_fee, class_id, classes(year, name)"),
        supabase
          .from("student_payments")
          .select("amount, payment_date, student_id, students(class_id, classes(year, name))"),
        supabase.from("payslips").select("net, period_month, period_year, teacher_id, status"),
        supabase
          .from("grades")
          .select(
            "score, max_score, term, subject_id, student_id, created_at, students(full_name, class_id, classes(year, name))",
          ),
        supabase.from("subjects").select("id, name, coefficient"),
        supabase.from("teachers").select("id, full_name, is_active, monthly_salary"),
        supabase.from("attendance_records").select("status, date, student_id, recorded_by"),
        supabase.from("lesson_entries").select("id, teacher_id, lesson_date, class_id"),
        supabase.from("timetable_slots").select("id, class_id, teacher_id"),
      ]);

      const classes = (classesRes.data ?? []).filter((c: any) => c.year === year);
      const students = (studentsRes.data ?? []).filter((s: any) => s.classes?.year === year);
      // Année scolaire : 1er septembre startYear → 30 septembre startYear + 1
      const yearStartDate = new Date(startYear, 8, 1);
      const yearEndDate = new Date(startYear + 1, 8, 30, 23, 59, 59);
      const payments = (paymentsRes.data ?? []).filter((p: any) => {
        if (!p.payment_date) return false;
        const d = new Date(p.payment_date);
        return d >= yearStartDate && d <= yearEndDate;
      });
      const salaries = (salariesRes.data ?? []).filter(
        (s: any) =>
          s.status !== "rejected" &&
          ((s.period_year === startYear && s.period_month >= 9) ||
            (s.period_year === startYear + 1 && s.period_month <= 9)),
      );
      const grades = (gradesRes.data ?? []).filter((g: any) => g.students?.classes?.year === year);
      const subjects = subjectsRes.data ?? [];
      const teachers = teachersRes.data ?? [];
      const attendance = attendanceRes.data ?? [];
      const lessons = lessonsRes.data ?? [];
      const timetable = timetableRes.data ?? [];

      const studentsByClass = classes.map((c: any) => ({
        name: c.name,
        eleves: students.filter((s: any) => s.class_id === c.id).length,
      }));
      const revenueByClass = classes.map((c: any) => ({
        name: c.name,
        encaisse: payments
          .filter((p: any) => p.students?.class_id === c.id)
          .reduce((a, x: any) => a + Number(x.amount), 0),
      }));

      const expectedTotal = students.reduce((a, s: any) => a + Number(s.tuition_fee || 0), 0);
      const collectedTotal = payments.reduce((a, p: any) => a + Number(p.amount), 0);
      const salaryTotal = salaries.reduce((a, s: any) => a + Number(s.net ?? 0), 0);

      const months = [
        { m: 9, y: startYear, label: "Sep" },
        { m: 10, y: startYear, label: "Oct" },
        { m: 11, y: startYear, label: "Nov" },
        { m: 12, y: startYear, label: "Déc" },
        { m: 1, y: startYear + 1, label: "Jan" },
        { m: 2, y: startYear + 1, label: "Fév" },
        { m: 3, y: startYear + 1, label: "Mar" },
        { m: 4, y: startYear + 1, label: "Avr" },
        { m: 5, y: startYear + 1, label: "Mai" },
        { m: 6, y: startYear + 1, label: "Juin" },
        { m: 7, y: startYear + 1, label: "Juil" },
        { m: 8, y: startYear + 1, label: "Août" },
        { m: 9, y: startYear + 1, label: `Sep ${startYear + 1}` },
      ];
      const monthly = months.map((mo) => {
        const rev = payments
          .filter((p: any) => {
            const d = new Date(p.payment_date);
            return d.getMonth() + 1 === mo.m && d.getFullYear() === mo.y;
          })
          .reduce((a, p: any) => a + Number(p.amount), 0);
        const sal = salaries
          .filter((s: any) => s.period_month === mo.m && s.period_year === mo.y)
          .reduce((a, s: any) => a + Number(s.net ?? 0), 0);
        return { mois: mo.label, revenus: rev, salaires: sal };
      });

      const subjectAvg = subjects
        .map((sub: any) => {
          const sg = grades.filter((g: any) => g.subject_id === sub.id);
          if (!sg.length) return null;
          const avg =
            sg.reduce((a, g: any) => a + (Number(g.score) / Number(g.max_score)) * 20, 0) /
            sg.length;
          return { name: sub.name, moyenne: Number(avg.toFixed(2)) };
        })
        .filter(Boolean) as { name: string; moyenne: number }[];

      // Pédagogique : évolution par trimestre
      const terms = ["T1", "T2", "T3"] as const;
      const termEvolution = terms.map((t) => {
        const tg = grades.filter((g: any) => g.term === t);
        const avg = tg.length
          ? tg.reduce((a, g: any) => a + (Number(g.score) / Number(g.max_score)) * 20, 0) /
            tg.length
          : 0;
        return { trimestre: t, moyenne: Number(avg.toFixed(2)) };
      });

      // Taux de réussite (>=10/20) par matière
      const subjectSuccess = subjects
        .map((sub: any) => {
          // moyenne par élève sur cette matière
          const byStudent = new Map<string, { sum: number; n: number }>();
          for (const g of grades.filter((x: any) => x.subject_id === sub.id)) {
            const v = (Number(g.score) / Number(g.max_score)) * 20;
            const cur = byStudent.get(g.student_id) ?? { sum: 0, n: 0 };
            cur.sum += v;
            cur.n += 1;
            byStudent.set(g.student_id, cur);
          }
          if (byStudent.size === 0) return null;
          const avgs = Array.from(byStudent.values()).map((x) => x.sum / x.n);
          const success = avgs.filter((a) => a >= 10).length;
          return {
            name: sub.name,
            taux: Number(((success / avgs.length) * 100).toFixed(1)),
          };
        })
        .filter(Boolean) as { name: string; taux: number }[];

      // Taux réussite par classe (moyenne générale élève >= 10)
      const classSuccess = classes.map((c: any) => {
        const cs = students.filter((s: any) => s.class_id === c.id);
        const avgs: number[] = [];
        for (const st of cs) {
          const sg = grades.filter((g: any) => g.student_id === st.id);
          if (!sg.length) continue;
          const avg =
            sg.reduce((a, g: any) => a + (Number(g.score) / Number(g.max_score)) * 20, 0) /
            sg.length;
          avgs.push(avg);
        }
        const success = avgs.filter((a) => a >= 10).length;
        return {
          name: c.name,
          taux: avgs.length ? Number(((success / avgs.length) * 100).toFixed(1)) : 0,
          eleves: avgs.length,
        };
      });

      // Élèves en difficulté (moyenne globale < threshold)
      const studentAverages = students
        .map((st: any) => {
          const sg = grades.filter((g: any) => g.student_id === st.id);
          if (!sg.length) return null;
          const avg =
            sg.reduce((a, g: any) => a + (Number(g.score) / Number(g.max_score)) * 20, 0) /
            sg.length;
          return {
            id: st.id,
            full_name: st.full_name,
            classe: st.classes?.name ?? "",
            moyenne: Number(avg.toFixed(2)),
            notes: sg.length,
          };
        })
        .filter(Boolean) as {
        id: string;
        full_name: string;
        classe: string;
        moyenne: number;
        notes: number;
      }[];

      // RH : présence enseignants — proxy = leçons saisies / nb créneaux x semaines écoulées
      const weeksElapsed = Math.max(
        1,
        Math.min(
          36,
          Math.floor(
            (Date.now() - new Date(`${startYear}-09-01`).getTime()) / (1000 * 60 * 60 * 24 * 7),
          ),
        ),
      );
      const teacherStats = teachers
        .filter((t: any) => t.is_active)
        .map((t: any) => {
          const planned = timetable.filter((s: any) => s.teacher_id === t.id).length * weeksElapsed;
          const done = lessons.filter((l: any) => l.teacher_id === t.id).length;
          const tSal = salaries
            .filter((s: any) => s.teacher_id === t.id)
            .reduce((a, s: any) => a + Number(s.net ?? 0), 0);
          return {
            id: t.id,
            full_name: t.full_name,
            planned,
            done,
            taux: planned > 0 ? Number(((done / planned) * 100).toFixed(1)) : 0,
            salaire_verse: tSal,
            salaire_mensuel: Number(t.monthly_salary || 0),
          };
        });

      // Masse salariale mensuelle prévue vs versée
      const payrollMonthly = months.map((mo) => {
        const sal = salaries
          .filter((s: any) => s.period_month === mo.m && s.period_year === mo.y)
          .reduce((a, s: any) => a + Number(s.net ?? 0), 0);
        const planned = teachers
          .filter((t: any) => t.is_active)
          .reduce((a, t: any) => a + Number(t.monthly_salary || 0), 0);
        return { mois: mo.label, prevu: planned, verse: sal };
      });

      // Absences enseignants — créneaux planifiés sans cours saisi (par mois)
      const attendanceByMonth = months.map((mo) => {
        const abs = attendance.filter((a: any) => {
          const d = new Date(a.date);
          return d.getMonth() + 1 === mo.m && d.getFullYear() === mo.y && a.status === "absent";
        }).length;
        return { mois: mo.label, absences_eleves: abs };
      });

      return {
        classes,
        students,
        teachers,
        studentsByClass,
        revenueByClass,
        expectedTotal,
        collectedTotal,
        salaryTotal,
        monthly,
        subjectAvg,
        termEvolution,
        subjectSuccess,
        classSuccess,
        studentAverages,
        teacherStats,
        payrollMonthly,
        attendanceByMonth,
      };
    },
  });

  const d = q.data;
  const exportRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);

  const strugglingStudents = useMemo(() => {
    if (!d) return [];
    return d.studentAverages
      .filter((s) => s.moyenne < threshold)
      .sort((a, b) => a.moyenne - b.moyenne);
  }, [d, threshold]);

  const handleExportPdf = async () => {
    if (!exportRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(exportRef.current, {
        pixelRatio: 2,
        backgroundColor: "#ffffff",
        cacheBust: true,
      });
      const img = new Image();
      img.src = dataUrl;
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error("Image load failed"));
      });

      const pdf = new jsPDF("p", "mm", "a4");
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 10;
      const imgW = pageW - margin * 2;
      const imgH = (img.height * imgW) / img.width;

      pdf.setFontSize(16);
      pdf.text(`${settings.school_name} — Rapport ${year}`, margin, 12);
      pdf.setFontSize(10);
      pdf.text(`Généré le ${new Date().toLocaleDateString("fr-FR")}`, margin, 18);

      const position = 22;
      const usableH = pageH - position - margin;

      if (imgH <= usableH) {
        pdf.addImage(dataUrl, "PNG", margin, position, imgW, imgH);
      } else {
        const pageHpx = (usableH * img.width) / imgW;
        let sY = 0;
        let first = true;
        while (sY < img.height) {
          const sliceH = Math.min(pageHpx, img.height - sY);
          const tmp = document.createElement("canvas");
          tmp.width = img.width;
          tmp.height = sliceH;
          const ctx = tmp.getContext("2d")!;
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, tmp.width, tmp.height);
          ctx.drawImage(img, 0, sY, img.width, sliceH, 0, 0, img.width, sliceH);
          const slice = tmp.toDataURL("image/png");
          if (!first) pdf.addPage();
          const sH = (sliceH * imgW) / img.width;
          pdf.addImage(slice, "PNG", margin, first ? position : margin, imgW, sH);
          sY += sliceH;
          first = false;
        }
      }

      const fileName = `rapport-${year}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.pdf`;
      const blob = pdf.output("blob");

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);

      if (user) {
        const path = `${user.id}/${fileName}`;
        const up = await supabase.storage.from("exports").upload(path, blob, {
          contentType: "application/pdf",
          upsert: false,
        });
        if (up.error) throw up.error;
        const ins = await supabase.from("pdf_exports").insert({
          user_id: user.id,
          user_email: user.email ?? null,
          academic_year: year,
          file_path: path,
          file_name: fileName,
          file_size: blob.size,
        });
        if (ins.error) throw ins.error;
      }

      toast.success("PDF exporté et archivé");
      qc.invalidateQueries({ queryKey: ["pdf_exports"] });
    } catch (e: any) {
      toast.error("Erreur d'export : " + (e?.message ?? "inconnu"));
    } finally {
      setExporting(false);
    }
  };

  const handleExportExcel = () => {
    if (!d) return;
    try {
      const wb = XLSX.utils.book_new();

      const synthese = [
        ["École", settings.school_name],
        ["Année", year],
        ["Généré le", new Date().toLocaleString("fr-FR")],
        [],
        ["Indicateur", "Valeur"],
        ["Élèves inscrits", d.students.length],
        ["Classes", d.classes.length],
        ["Enseignants actifs", d.teachers.filter((t: any) => t.is_active).length],
        ["Encaissé", d.collectedTotal],
        ["Attendu", d.expectedTotal],
        ["Salaires versés", d.salaryTotal],
        ["Solde net", d.collectedTotal - d.salaryTotal],
      ];
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet(safeSheetMatrix(synthese)),
        "Synthèse",
      );

      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(safeSheetRows(d.monthly)),
        "Revenus mensuels",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(safeSheetRows(d.studentsByClass)),
        "Élèves par classe",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(safeSheetRows(d.revenueByClass)),
        "Recettes par classe",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(safeSheetRows(d.subjectAvg)),
        "Moyennes par matière",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(safeSheetRows(d.subjectSuccess)),
        "Taux réussite matières",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(safeSheetRows(d.classSuccess)),
        "Taux réussite classes",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(safeSheetRows(d.studentAverages)),
        "Moyennes élèves",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(safeSheetRows(strugglingStudents)),
        "Élèves en difficulté",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(safeSheetRows(d.teacherStats)),
        "Présence enseignants",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(safeSheetRows(d.payrollMonthly)),
        "Masse salariale",
      );

      const fileName = `rapport-${year}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success("Excel exporté");
    } catch (e: any) {
      toast.error("Erreur d'export Excel : " + (e?.message ?? "inconnu"));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold">Analytique & Rapports</h1>
          <p className="text-muted-foreground mt-1">
            Tableau de bord avancé pour l'année scolaire {year}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button onClick={handleExportExcel} disabled={!d} variant="outline">
            <FileSpreadsheet className="size-4" />
            Exporter Excel
          </Button>
          <Button onClick={handleExportPdf} disabled={!d || exporting}>
            <Download className="size-4" />
            {exporting ? "Export…" : "Exporter PDF"}
          </Button>
        </div>
      </div>

      {!d ? (
        <p className="text-muted-foreground">Chargement…</p>
      ) : (
        <Tabs defaultValue="finance">
          <TabsList className="grid grid-cols-3 w-full max-w-xl">
            <TabsTrigger value="finance">Finance</TabsTrigger>
            <TabsTrigger value="pedago">Pédagogique</TabsTrigger>
            <TabsTrigger value="rh">RH</TabsTrigger>
          </TabsList>

          <div ref={exportRef} className="space-y-6 bg-background p-2 mt-4">
            <TabsContent value="finance" className="space-y-6 mt-0">
              <div className="grid gap-4 grid-cols-2 lg:grid-cols-3 items-stretch">
                <Stat
                  icon={Users}
                  label="Élèves inscrits"
                  value={d.students.length}
                  color="bg-blue-100 text-blue-700"
                />
                <Stat
                  icon={School}
                  label="Classes"
                  value={d.classes.length}
                  color="bg-purple-100 text-purple-700"
                />
                <Stat
                  icon={Wallet}
                  label="Encaissé"
                  value={formatMoney(d.collectedTotal, sym)}
                  color="bg-emerald-100 text-emerald-700"
                />
                <Stat
                  icon={ClipboardList}
                  label="Attendu"
                  value={formatMoney(d.expectedTotal, sym)}
                  color="bg-amber-100 text-amber-700"
                />
                <Stat
                  icon={Banknote}
                  label="Salaires versés"
                  value={formatMoney(d.salaryTotal, sym)}
                  color="bg-rose-100 text-rose-700"
                />
                <Stat
                  icon={TrendingUp}
                  label="Solde net"
                  value={formatMoney(d.collectedTotal - d.salaryTotal, sym)}
                  color="bg-cyan-100 text-cyan-700"
                />
              </div>

              <div className="dashboard-card p-5">
                <h2 className="font-semibold mb-4">Revenus & salaires par mois</h2>
                <div className="chart-frame">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={d.monthly}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="mois" className="text-xs" />
                      <YAxis className="text-xs" />
                      <Tooltip formatter={(v: any) => formatMoney(Number(v), sym)} />
                      <Legend />
                      <Line type="monotone" dataKey="revenus" stroke={COLORS[0]} strokeWidth={2} />
                      <Line type="monotone" dataKey="salaires" stroke={COLORS[4]} strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2 items-stretch">
                <div className="dashboard-card p-5">
                  <h2 className="font-semibold mb-4">Élèves par classe</h2>
                  <div className="chart-frame">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={d.studentsByClass}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis dataKey="name" className="text-xs" />
                        <YAxis allowDecimals={false} className="text-xs" />
                        <Tooltip />
                        <Bar dataKey="eleves" fill={COLORS[1]} radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="dashboard-card p-5">
                  <h2 className="font-semibold mb-4">Recettes par classe</h2>
                  <div className="chart-frame">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={d.revenueByClass}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis dataKey="name" className="text-xs" />
                        <YAxis className="text-xs" />
                        <Tooltip formatter={(v: any) => formatMoney(Number(v), sym)} />
                        <Bar dataKey="encaisse" fill={COLORS[3]} radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="dashboard-card p-5">
                  <h2 className="font-semibold mb-4">Encaissement vs Reste à percevoir</h2>
                  <div className="chart-frame">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[
                            { name: "Encaissé", value: d.collectedTotal },
                            {
                              name: "Reste",
                              value: Math.max(0, d.expectedTotal - d.collectedTotal),
                            },
                          ]}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={50}
                          outerRadius={90}
                          paddingAngle={2}
                        >
                          <Cell fill={COLORS[3]} />
                          <Cell fill={COLORS[4]} />
                        </Pie>
                        <Tooltip formatter={(v: any) => formatMoney(Number(v), sym)} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="pedago" className="space-y-6 mt-0">
              <div className="grid gap-4 lg:grid-cols-2 items-stretch">
                <div className="dashboard-card p-5">
                  <h2 className="font-semibold mb-4">Évolution moyenne par trimestre</h2>
                  <div className="chart-frame">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={d.termEvolution}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis dataKey="trimestre" className="text-xs" />
                        <YAxis domain={[0, 20]} className="text-xs" />
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="moyenne"
                          stroke={COLORS[0]}
                          strokeWidth={3}
                          dot={{ r: 5 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="dashboard-card p-5">
                  <h2 className="font-semibold mb-4">Moyenne /20 par matière</h2>
                  <div className="chart-frame">
                    {d.subjectAvg.length === 0 ? (
                      <div className="h-full grid place-items-center text-sm text-muted-foreground">
                        Aucune note saisie.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={d.subjectAvg} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                          <XAxis type="number" domain={[0, 20]} className="text-xs" />
                          <YAxis dataKey="name" type="category" width={100} className="text-xs" />
                          <Tooltip />
                          <Bar dataKey="moyenne" fill={COLORS[5]} radius={[0, 6, 6, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div className="dashboard-card p-5">
                  <h2 className="font-semibold mb-4">Taux de réussite par matière (%)</h2>
                  <div className="chart-frame">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={d.subjectSuccess}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis dataKey="name" className="text-xs" />
                        <YAxis domain={[0, 100]} className="text-xs" />
                        <Tooltip formatter={(v: any) => `${v}%`} />
                        <Bar dataKey="taux" fill={COLORS[3]} radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="dashboard-card p-5">
                  <h2 className="font-semibold mb-4">Taux de réussite par classe (%)</h2>
                  <div className="chart-frame">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={d.classSuccess}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis dataKey="name" className="text-xs" />
                        <YAxis domain={[0, 100]} className="text-xs" />
                        <Tooltip formatter={(v: any) => `${v}%`} />
                        <Bar dataKey="taux" fill={COLORS[1]} radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="dashboard-card p-5">
                <div className="flex items-center justify-between gap-4 flex-wrap mb-4">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="size-5 text-amber-600" />
                    <h2 className="font-semibold">
                      Élèves en difficulté ({strugglingStudents.length})
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="thr" className="text-sm">
                      Seuil /20
                    </Label>
                    <Input
                      id="thr"
                      type="number"
                      min={0}
                      max={20}
                      step={0.5}
                      value={threshold}
                      onChange={(e) => setThreshold(Number(e.target.value))}
                      className="w-20 h-8"
                    />
                  </div>
                </div>
                {strugglingStudents.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun élève sous le seuil. 🎉</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left border-b border-border">
                          <th className="py-2 pr-4">Élève</th>
                          <th className="py-2 pr-4">Classe</th>
                          <th className="py-2 pr-4">Moyenne</th>
                          <th className="py-2 pr-4">Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {strugglingStudents.map((s) => (
                          <tr key={s.id} className="border-b border-border/50">
                            <td className="py-2 pr-4 font-medium">{s.full_name}</td>
                            <td className="py-2 pr-4">{s.classe}</td>
                            <td className="py-2 pr-4">
                              <span
                                className={`px-2 py-0.5 rounded text-xs font-semibold ${
                                  s.moyenne < 8
                                    ? "bg-red-100 text-red-700"
                                    : "bg-amber-100 text-amber-700"
                                }`}
                              >
                                {s.moyenne.toFixed(2)}/20
                              </span>
                            </td>
                            <td className="py-2 pr-4 text-muted-foreground">{s.notes}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="rh" className="space-y-6 mt-0">
              <div className="grid gap-4 grid-cols-2 lg:grid-cols-3 items-stretch">
                <Stat
                  icon={GraduationCap}
                  label="Enseignants actifs"
                  value={d.teachers.filter((t: any) => t.is_active).length}
                  color="bg-indigo-100 text-indigo-700"
                />
                <Stat
                  icon={Banknote}
                  label="Masse salariale mensuelle"
                  value={formatMoney(
                    d.teachers
                      .filter((t: any) => t.is_active)
                      .reduce((a: number, t: any) => a + Number(t.monthly_salary || 0), 0),
                    sym,
                  )}
                  color="bg-rose-100 text-rose-700"
                />
                <Stat
                  icon={UserCheck}
                  label="Taux moyen d'activité"
                  value={`${
                    d.teacherStats.length
                      ? (
                          d.teacherStats.reduce((a, t) => a + t.taux, 0) / d.teacherStats.length
                        ).toFixed(1)
                      : 0
                  }%`}
                  color="bg-emerald-100 text-emerald-700"
                />
              </div>

              <div className="dashboard-card p-5">
                <h2 className="font-semibold mb-4">Masse salariale : prévue vs versée</h2>
                <div className="chart-frame">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d.payrollMonthly}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="mois" className="text-xs" />
                      <YAxis className="text-xs" />
                      <Tooltip formatter={(v: any) => formatMoney(Number(v), sym)} />
                      <Legend />
                      <Bar dataKey="prevu" fill={COLORS[6]} radius={[6, 6, 0, 0]} />
                      <Bar dataKey="verse" fill={COLORS[3]} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="dashboard-card p-5">
                <h2 className="font-semibold mb-4">
                  Présence enseignants (cours saisis / planifiés)
                </h2>
                {d.teacherStats.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun enseignant actif.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left border-b border-border">
                          <th className="py-2 pr-4">Enseignant</th>
                          <th className="py-2 pr-4">Cours saisis</th>
                          <th className="py-2 pr-4">Planifiés</th>
                          <th className="py-2 pr-4">Taux</th>
                          <th className="py-2 pr-4">Salaire versé</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.teacherStats
                          .slice()
                          .sort((a, b) => b.taux - a.taux)
                          .map((t) => (
                            <tr key={t.id} className="border-b border-border/50">
                              <td className="py-2 pr-4 font-medium">{t.full_name}</td>
                              <td className="py-2 pr-4">{t.done}</td>
                              <td className="py-2 pr-4 text-muted-foreground">{t.planned}</td>
                              <td className="py-2 pr-4">
                                <span
                                  className={`px-2 py-0.5 rounded text-xs font-semibold ${
                                    t.taux >= 80
                                      ? "bg-emerald-100 text-emerald-700"
                                      : t.taux >= 50
                                        ? "bg-amber-100 text-amber-700"
                                        : "bg-red-100 text-red-700"
                                  }`}
                                >
                                  {t.taux}%
                                </span>
                              </td>
                              <td className="py-2 pr-4">{formatMoney(t.salaire_verse, sym)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </TabsContent>
          </div>
        </Tabs>
      )}
    </div>
  );
}
