import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import {
  Users,
  School,
  UserCog,
  ClipboardList,
  Wallet,
  Banknote,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import { SmartAlerts } from "@/components/SmartAlerts";
import { AdvancedAnalytics } from "@/components/AdvancedAnalytics";
import { useAppSettings, formatMoney, academicYearStart } from "@/lib/app-settings";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  LineChart,
  Line,
  Legend,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const CHART_COLORS = {
  revenue: "#10b981",
  salary: "#f59e0b",
  profit: "#3b82f6",
  students: "#8b5cf6",
};

const PIE_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
  "#f97316",
  "#6366f1",
];

const tooltipStyle = {
  backgroundColor: "var(--popover)",
  color: "var(--popover-foreground)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  boxShadow: "0 10px 30px -10px rgba(0,0,0,0.2)",
};

export const Route = createFileRoute("/_app/dashboard")({
  component: Dashboard,
});

function Stat({ icon: Icon, label, value, color, trend }: any) {
  return (
    <div className="dashboard-card p-5 min-w-0 relative overflow-hidden group hover:shadow-lg transition-all duration-300">
      <div
        className={`absolute -right-6 -top-6 size-24 rounded-full opacity-10 blur-2xl ${color}`}
      />
      <div className="flex items-center justify-between relative">
        <p className="text-sm font-medium text-muted-foreground min-w-0 break-words">{label}</p>
        <div
          className={`size-10 rounded-xl grid place-items-center ${color} shadow-sm group-hover:scale-110 transition-transform`}
        >
          <Icon className="size-5" />
        </div>
      </div>
      <p className="text-3xl font-bold mt-3 break-words relative">{value}</p>
      {trend !== undefined && (
        <div
          className={`flex items-center gap-1 text-xs mt-2 font-medium ${trend >= 0 ? "text-emerald-600" : "text-rose-600"}`}
        >
          {trend >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
          {Math.abs(trend).toFixed(1)}% vs mois précédent
        </div>
      )}
    </div>
  );
}

function Dashboard() {
  const { user, roles } = useAuth();
  const settings = useAppSettings();
  const sym = settings.currency_symbol;
  const currentYear = settings.academic_year;
  const startYear = academicYearStart(currentYear);
  const isParentOnly =
    roles.includes("parent") &&
    !roles.includes("admin") &&
    !roles.includes("teacher") &&
    !roles.includes("accountant");

  const stats = useQuery({
    queryKey: ["dashboard-stats", currentYear],
    queryFn: async () => {
      const yearStart = `${startYear}-09-01`;
      // L'année scolaire court jusqu'à fin septembre de l'année suivante :
      // septembre 2026 appartient à l'année 2025-2026.
      const yearEnd = `${startYear + 1}-09-30`;
      const [classesRes, studentsRes, teachersRes, paymentsRes, salariesRes] = await Promise.all([
        supabase.from("classes").select("id, name, year"),
        supabase.from("students").select("id, class_id, gender, classes(year)"),
        supabase.from("teachers").select("id", { count: "exact", head: true }),
        supabase
          .from("student_payments")
          .select("amount, payment_date")
          .gte("payment_date", yearStart)
          .lte("payment_date", yearEnd),
        supabase
          .from("payslips")
          .select("net, period_month, period_year, status")
          .neq("status", "rejected"),
      ]);
      const yearClasses = (classesRes.data ?? []).filter((c: any) => c.year === currentYear);
      const yearStudents = (studentsRes.data ?? []).filter(
        (s: any) => s.classes?.year === currentYear,
      );
      const yearPayments = paymentsRes.data ?? [];
      const paid = yearPayments.reduce((a, x: any) => a + Number(x.amount), 0);
      const yearSalaries = (salariesRes.data ?? []).filter(
        (s: any) =>
          (s.period_year === startYear && s.period_month >= 9) ||
          (s.period_year === startYear + 1 && s.period_month <= 9),
      );
      const sals = yearSalaries.reduce((a, x: any) => a + Number(x.net), 0);

      const studentsByClass = yearClasses.map((c: any) => ({
        name: c.name,
        eleves: yearStudents.filter((s: any) => s.class_id === c.id).length,
      }));

      // Gender distribution
      const boys = yearStudents.filter((s: any) =>
        ["M", "m", "male", "garçon", "garcon", "H"].includes(s.gender),
      ).length;
      const girls = yearStudents.filter((s: any) =>
        ["F", "f", "female", "fille"].includes(s.gender),
      ).length;
      const other = yearStudents.length - boys - girls;
      const genderData = [
        { name: "Garçons", value: boys },
        { name: "Filles", value: girls },
        ...(other > 0 ? [{ name: "Non précisé", value: other }] : []),
      ].filter((d) => d.value > 0);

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
        const revenus = yearPayments
          .filter((p: any) => {
            const d = new Date(p.payment_date);
            return d.getMonth() + 1 === mo.m && d.getFullYear() === mo.y;
          })
          .reduce((a, p: any) => a + Number(p.amount), 0);
        const salaires = yearSalaries
          .filter((s: any) => s.period_month === mo.m && s.period_year === mo.y)
          .reduce((a, s: any) => a + Number(s.net), 0);
        return { mois: mo.label, revenus, salaires, solde: revenus - salaires };
      });

      // Trend calculations (last two months with activity)
      const active = monthly.filter((m) => m.revenus > 0 || m.salaires > 0);
      const prev = active.length >= 2 ? active[active.length - 2] : null;
      const curr = active.length >= 1 ? active[active.length - 1] : null;
      const revenueTrend =
        prev && curr && prev.revenus > 0 ? ((curr.revenus - prev.revenus) / prev.revenus) * 100 : 0;
      const salaryTrend =
        prev && curr && prev.salaires > 0
          ? ((curr.salaires - prev.salaires) / prev.salaires) * 100
          : 0;

      return {
        students: yearStudents.length,
        classes: yearClasses.length,
        teachers: teachersRes.count ?? 0,
        paid,
        sals,
        studentsByClass,
        monthly,
        genderData,
        revenueTrend,
        salaryTrend,
        solde: paid - sals,
      };
    },
  });

  const d = stats.data;

  if (isParentOnly) {
    return <Navigate to="/grades" />;
  }

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/15 via-primary/5 to-transparent border border-border p-6">
        <div className="absolute -right-10 -top-10 size-48 rounded-full bg-primary/10 blur-3xl" />
        <div className="flex items-center gap-4 relative">
          {settings.logo_url && (
            <img
              src={settings.logo_url}
              alt="logo"
              className="size-16 rounded-2xl object-contain bg-background border border-border shadow-sm"
            />
          )}
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{settings.school_name}</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Année scolaire <span className="font-semibold text-foreground">{currentYear}</span> —{" "}
              {user?.email} <span className="text-xs">({roles.join(", ") || "aucun rôle"})</span>
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-3 items-stretch">
        <Stat
          icon={Users}
          label="Élèves"
          value={d?.students ?? "…"}
          color="bg-blue-100 text-blue-700"
        />
        <Stat
          icon={School}
          label="Classes"
          value={d?.classes ?? "…"}
          color="bg-purple-100 text-purple-700"
        />
        <Stat
          icon={UserCog}
          label="Enseignants"
          value={d?.teachers ?? "…"}
          color="bg-amber-100 text-amber-700"
        />
        <Stat
          icon={Wallet}
          label="Total encaissé"
          value={d ? formatMoney(d.paid, sym) : "…"}
          color="bg-emerald-100 text-emerald-700"
          trend={d?.revenueTrend}
        />
        <Stat
          icon={Banknote}
          label="Salaires versés"
          value={d ? formatMoney(d.sals, sym) : "…"}
          color="bg-rose-100 text-rose-700"
          trend={d?.salaryTrend}
        />
        <Stat
          icon={ClipboardList}
          label="Solde net"
          value={d ? formatMoney(d.solde, sym) : "…"}
          color={d && d.solde >= 0 ? "bg-cyan-100 text-cyan-700" : "bg-orange-100 text-orange-700"}
        />
      </div>

      <SmartAlerts />

      <AdvancedAnalytics />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="dashboard-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">Revenus & salaires par mois</h2>
            <span className="text-xs text-muted-foreground">{currentYear}</span>
          </div>
          <div className="chart-frame">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={d?.monthly ?? []}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="mois" className="text-xs" />
                <YAxis
                  className="text-xs"
                  tickFormatter={(v) =>
                    new Intl.NumberFormat("fr-FR", { notation: "compact" }).format(v)
                  }
                />
                <Tooltip
                  formatter={(v: any) => formatMoney(Number(v), sym)}
                  contentStyle={tooltipStyle}
                  cursor={{ stroke: "color-mix(in oklab, var(--foreground) 20%, transparent)" }}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="revenus"
                  stroke={CHART_COLORS.revenue}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="salaires"
                  stroke={CHART_COLORS.salary}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="dashboard-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">Élèves par classe</h2>
            <span className="text-xs text-muted-foreground">{d?.students ?? 0} élèves</span>
          </div>
          <div className="chart-frame">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d?.studentsByClass ?? []}>
                <defs>
                  <linearGradient id="studentsGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={CHART_COLORS.students} stopOpacity={0.95} />
                    <stop offset="100%" stopColor={CHART_COLORS.students} stopOpacity={0.55} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="name" className="text-xs" />
                <YAxis allowDecimals={false} className="text-xs" />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: "color-mix(in oklab, var(--foreground) 8%, transparent)" }}
                />
                <Bar dataKey="eleves" fill="url(#studentsGradient)" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="dashboard-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">Solde mensuel (revenus − salaires)</h2>
            <span className="text-xs text-muted-foreground">Trésorerie</span>
          </div>
          <div className="chart-frame">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={d?.monthly ?? []}>
                <defs>
                  <linearGradient id="soldeGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={CHART_COLORS.profit} stopOpacity={0.5} />
                    <stop offset="100%" stopColor={CHART_COLORS.profit} stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="mois" className="text-xs" />
                <YAxis
                  className="text-xs"
                  tickFormatter={(v) =>
                    new Intl.NumberFormat("fr-FR", { notation: "compact" }).format(v)
                  }
                />
                <Tooltip
                  formatter={(v: any) => formatMoney(Number(v), sym)}
                  contentStyle={tooltipStyle}
                  cursor={{ stroke: "color-mix(in oklab, var(--foreground) 20%, transparent)" }}
                />
                <Area
                  type="monotone"
                  dataKey="solde"
                  stroke={CHART_COLORS.profit}
                  strokeWidth={2.5}
                  fill="url(#soldeGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="dashboard-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">Répartition par genre</h2>
            <span className="text-xs text-muted-foreground">Effectifs</span>
          </div>
          <div className="chart-frame">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend />
                <Pie
                  data={d?.genderData ?? []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={90}
                  paddingAngle={3}
                  label={(e: any) => `${e.name}: ${e.value}`}
                >
                  {(d?.genderData ?? []).map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
