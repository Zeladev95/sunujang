import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useAppSettings, formatMoney, academicYearStart } from "@/lib/app-settings";
import {
  AlertTriangle,
  CircleDollarSign,
  UserX,
  CalendarX,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";

type Alert = {
  id: string;
  level: "high" | "medium" | "low";
  icon: any;
  title: string;
  detail: string;
  href?: string;
  cta?: string;
};

export function SmartAlerts() {
  const settings = useAppSettings();
  const sym = settings.currency_symbol;
  const currentYear = settings.academic_year;
  const startYear = academicYearStart(currentYear);

  const q = useQuery({
    queryKey: ["smart-alerts", currentYear, sym],
    queryFn: async (): Promise<Alert[]> => {
      const alerts: Alert[] = [];

      // 1) Élèves avec gros solde dû
      const [studentsRes, paymentsRes, salariesRes, teachersRes, tAttRes] = await Promise.all([
        supabase
          .from("students")
          .select("id, full_name, tuition_fee, class_id, classes(year, name)")
          .eq("status", "actif"),
        supabase.from("student_payments").select("student_id, amount, students(classes(year))"),
        supabase.from("payslips").select("teacher_id, period_month, period_year, net, status"),
        supabase.from("teachers").select("id, full_name, is_active"),
        supabase.from("teacher_attendance").select("teacher_id, status, date, justified"),
      ]);

      const yearStudents = (studentsRes.data ?? []).filter(
        (s: any) => s.classes?.year === currentYear,
      );
      const yearPayments = (paymentsRes.data ?? []).filter(
        (p: any) => p.students?.classes?.year === currentYear,
      );
      const paidByStudent = new Map<string, number>();
      for (const p of yearPayments as any[]) {
        paidByStudent.set(p.student_id, (paidByStudent.get(p.student_id) ?? 0) + Number(p.amount));
      }
      let unpaidCount = 0;
      let totalDue = 0;
      for (const s of yearStudents as any[]) {
        const fee = Number(s.tuition_fee ?? 0);
        const paid = paidByStudent.get(s.id) ?? 0;
        const due = fee - paid;
        if (fee > 0 && paid === 0) unpaidCount++;
        if (due > 0) totalDue += due;
      }
      if (unpaidCount > 0) {
        alerts.push({
          id: "unpaid",
          level: unpaidCount > 10 ? "high" : "medium",
          icon: UserX,
          title: `${unpaidCount} élève(s) sans aucun paiement`,
          detail: `Total à recouvrer : ${formatMoney(totalDue, sym)}`,
          href: "/payments",
          cta: "Voir les paiements",
        });
      } else if (yearStudents.length > 0) {
        alerts.push({
          id: "unpaid-ok",
          level: "low",
          icon: CheckCircle2,
          title: "Tous les élèves ont au moins un paiement",
          detail: "Aucun élève sans versement enregistré.",
        });
      }

      // 1b) Élèves en retard de paiement (>30% restant après mi-année)
      const monthsElapsed = (() => {
        const now = new Date();
        const m = now.getMonth() + 1;
        const y = now.getFullYear();
        if (y === startYear && m >= 9) return m - 8;
        if (y === startYear + 1 && m <= 8) return 4 + m;
        return 0;
      })();
      if (monthsElapsed >= 4) {
        const expectedRatio = Math.min(1, monthsElapsed / 10);
        const overdue: { name: string; due: number }[] = [];
        for (const s of yearStudents as any[]) {
          const fee = Number(s.tuition_fee ?? 0);
          if (fee <= 0) continue;
          const paid = paidByStudent.get(s.id) ?? 0;
          const expected = fee * expectedRatio;
          if (paid < expected * 0.7) {
            overdue.push({ name: s.full_name, due: fee - paid });
          }
        }
        if (overdue.length > 0) {
          alerts.push({
            id: "overdue",
            level: overdue.length > 5 ? "high" : "medium",
            icon: CircleDollarSign,
            title: `${overdue.length} élève(s) en retard de paiement`,
            detail:
              overdue
                .slice(0, 3)
                .map((o) => o.name)
                .join(", ") + (overdue.length > 3 ? "…" : ""),
            href: "/payments",
            cta: "Relancer",
          });
        }
      }

      // 2) Salaires du mois en cours non versés
      const now = new Date();
      const m = now.getMonth() + 1;
      const y = now.getFullYear();
      const activeTeachers = (teachersRes.data ?? []).filter((t: any) => t.is_active !== false);
      const paidThisMonth = new Set(
        (salariesRes.data ?? [])
          .filter(
            (s: any) => s.period_month === m && s.period_year === y && s.status !== "rejected",
          )
          .map((s: any) => s.teacher_id),
      );
      const unpaidTeachers = activeTeachers.filter((t: any) => !paidThisMonth.has(t.id));
      if (unpaidTeachers.length > 0 && activeTeachers.length > 0) {
        alerts.push({
          id: "salaries",
          level: now.getDate() > 5 ? "high" : "medium",
          icon: CircleDollarSign,
          title: `${unpaidTeachers.length}/${activeTeachers.length} salaire(s) non versés ce mois`,
          detail: `Période ${String(m).padStart(2, "0")}/${y}`,
          href: "/hr/payslips",
          cta: "Gérer la paie",
        });
      }

      // 3) Trésorerie négative cumulée sur l'année
      const totalPaid = yearPayments.reduce((a, p: any) => a + Number(p.amount), 0);
      const inSchoolYear = (s: any) =>
        (s.period_year === startYear && s.period_month >= 9) ||
        (s.period_year === startYear + 1 && s.period_month <= 9);
      const yearNet = (salariesRes.data ?? [])
        .filter((s: any) => s.status !== "rejected" && inSchoolYear(s))
        .reduce((a, s: any) => a + Number(s.net ?? 0), 0);
      const solde = totalPaid - yearNet;
      if (solde < 0) {
        alerts.push({
          id: "treasury",
          level: "high",
          icon: AlertTriangle,
          title: "Trésorerie annuelle négative",
          detail: `Solde : ${formatMoney(solde, sym)}`,
          href: "/reports",
          cta: "Voir les rapports",
        });
      }

      // 4) Classes sans élève
      const { data: classesRes } = await supabase
        .from("classes")
        .select("id, name, year")
        .eq("year", currentYear);
      const studentByClass = new Map<string, number>();
      for (const s of yearStudents as any[]) {
        studentByClass.set(s.class_id ?? "", (studentByClass.get(s.class_id ?? "") ?? 0) + 1);
      }
      const emptyClasses = (classesRes ?? []).filter((c: any) => !studentByClass.get(c.id));
      if (emptyClasses.length > 0) {
        alerts.push({
          id: "empty-classes",
          level: "low",
          icon: CalendarX,
          title: `${emptyClasses.length} classe(s) sans élève`,
          detail: emptyClasses
            .slice(0, 3)
            .map((c: any) => c.name)
            .join(", "),
          href: "/classes",
          cta: "Gérer les classes",
        });
      }

      // 5) Enseignants avec trop d'absences sur l'année
      const yStart = new Date(startYear, 8, 1);
      const yEnd = new Date(startYear + 1, 7, 31);
      const absMap = new Map<string, number>();
      for (const r of (tAttRes.data ?? []) as any[]) {
        const d = new Date(r.date);
        if (d < yStart || d > yEnd) continue;
        if (r.status === "absent" && !r.justified) {
          absMap.set(r.teacher_id, (absMap.get(r.teacher_id) ?? 0) + 1);
        }
      }
      const teacherById = new Map((teachersRes.data ?? []).map((t: any) => [t.id, t.full_name]));
      const heavy = Array.from(absMap.entries())
        .filter(([, n]) => n >= 5)
        .map(([tid, n]) => ({ name: teacherById.get(tid) ?? "—", n }))
        .sort((a, b) => b.n - a.n);
      if (heavy.length > 0) {
        alerts.push({
          id: "teacher-absences",
          level: heavy[0].n >= 10 ? "high" : "medium",
          icon: CalendarX,
          title: `${heavy.length} enseignant(s) avec absences excessives`,
          detail: heavy
            .slice(0, 3)
            .map((h) => `${h.name} (${h.n})`)
            .join(", "),
          href: "/teacher-attendance",
          cta: "Voir le suivi",
        });
      }

      return alerts;
    },
  });

  if (q.isLoading) {
    return (
      <div className="dashboard-card p-5">
        <h2 className="font-semibold mb-3">Alertes intelligentes</h2>
        <p className="text-sm text-muted-foreground">Analyse en cours…</p>
      </div>
    );
  }

  const alerts = q.data ?? [];
  if (alerts.length === 0) {
    return (
      <div className="dashboard-card p-5">
        <div className="flex items-center gap-2 mb-3">
          <CheckCircle2 className="size-5 text-emerald-600" />
          <h2 className="font-semibold">Tout est en ordre</h2>
        </div>
        <p className="text-sm text-muted-foreground">
          Aucune alerte détectée sur l'année {currentYear}.
        </p>
      </div>
    );
  }

  const levelStyles: Record<Alert["level"], string> = {
    high: "border-l-4 border-l-destructive bg-destructive/5",
    medium: "border-l-4 border-l-amber-500 bg-amber-500/5",
    low: "border-l-4 border-l-emerald-500 bg-emerald-500/5",
  };
  const iconStyles: Record<Alert["level"], string> = {
    high: "text-destructive bg-destructive/10",
    medium: "text-amber-600 bg-amber-500/10",
    low: "text-emerald-600 bg-emerald-500/10",
  };

  return (
    <div className="dashboard-card p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold flex items-center gap-2">
          <AlertTriangle className="size-4 text-amber-500" />
          Alertes intelligentes
        </h2>
        <span className="text-xs text-muted-foreground">{alerts.length} signal(s)</span>
      </div>
      <div className="space-y-2">
        {alerts.map((a) => (
          <div
            key={a.id}
            className={`rounded-xl p-3 flex items-start gap-3 transition-all ${levelStyles[a.level]}`}
          >
            <div
              className={`size-9 rounded-lg grid place-items-center shrink-0 ${iconStyles[a.level]}`}
            >
              <a.icon className="size-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm">{a.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{a.detail}</p>
            </div>
            {a.href && a.cta && (
              <Link
                to={a.href}
                className="text-xs font-medium text-primary hover:underline flex items-center gap-1 shrink-0 self-center"
              >
                {a.cta} <ArrowRight className="size-3" />
              </Link>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
