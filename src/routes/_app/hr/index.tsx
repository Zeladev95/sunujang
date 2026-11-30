import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getHrDashboard, getPayrollTrend, getAttendanceCalendar } from "@/lib/payroll.functions";
import { PageHeader } from "@/components/FormDialog";
import { useAppSettings } from "@/lib/app-settings";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Users, Banknote, Percent, TrendingUp, CalendarDays } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";

export const Route = createFileRoute("/_app/hr/")({
  component: HrDashboard,
});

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

const KIND_COLOR: Record<string, string> = {
  present: "bg-green-500/80 text-white",
  absent: "bg-red-500/80 text-white",
  late: "bg-amber-500/80 text-white",
  holiday: "bg-blue-500/80 text-white",
  weekend: "bg-muted text-muted-foreground",
  empty: "bg-card text-muted-foreground",
};

function HrDashboard() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const settings = useAppSettings();
  const dashFn = useServerFn(getHrDashboard);
  const trendFn = useServerFn(getPayrollTrend);
  const calFn = useServerFn(getAttendanceCalendar);

  const { data, isLoading } = useQuery({
    queryKey: ["hr-dashboard", year, month],
    queryFn: () => dashFn({ data: { year, month } }),
  });
  const { data: trendData } = useQuery({
    queryKey: ["hr-trend", year, month],
    queryFn: () => trendFn({ data: { year, month } }),
  });
  const { data: calendarData } = useQuery({
    queryKey: ["hr-att-cal", year, month],
    queryFn: () => calFn({ data: { year, month } }),
  });
  const trend = Array.isArray(trendData) ? trendData : [];
  const calendar = Array.isArray(calendarData) ? calendarData : [];

  const fmt = (n: number) =>
    new Intl.NumberFormat("fr-FR").format(n) + " " + (settings.currency_symbol || "€");

  const firstWeekday = new Date(year, month - 1, 1).getDay(); // 0=Sun
  const leadingBlanks = (firstWeekday + 6) % 7; // shift to Mon=0

  return (
    <div className="space-y-6">
      <PageHeader title="Tableau de bord RH" description="Vue d'ensemble paie & présences." />

      <div className="flex gap-2">
        <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MONTHS.map((m, i) => (
              <SelectItem key={i} value={String(i + 1)}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[year - 1, year, year + 1].map((y) => (
              <SelectItem key={y} value={String(y)}>
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="text-muted-foreground text-sm">Chargement…</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Card label="Enseignants actifs" icon={Users} value={String(data?.teacher_count ?? 0)} />
          <Card
            label="Jours ouvrables"
            icon={CalendarDays}
            value={String(data?.working_days ?? 0)}
          />
          <Card
            label="Taux d'absence"
            icon={Percent}
            value={`${data?.absence_rate ?? 0} %`}
            sub={`${data?.absence_count ?? 0} absences`}
          />
          <Card
            label="Masse salariale (brut)"
            icon={Banknote}
            value={fmt(data?.payroll_gross ?? 0)}
          />
          <Card label="Net total versé" icon={Banknote} value={fmt(data?.payroll_net ?? 0)} />
          <Card
            label="Coût employeur total"
            icon={TrendingUp}
            value={fmt(data?.employer_total_cost ?? 0)}
            accent
          />
        </div>
      )}

      <div className="bg-card rounded-2xl border border-border p-4">
        <h3 className="font-semibold mb-3 text-sm">Absentéisme par enseignant</h3>
        <p className="text-xs text-muted-foreground mb-3">
          Absences non justifiées / {data?.working_days ?? 0} jours ouvrables du mois
        </p>
        {!data?.per_teacher?.length ? (
          <p className="text-sm text-muted-foreground">Aucun enseignant actif.</p>
        ) : (
          <div className="space-y-2">
            {data.per_teacher.map((t: any) => (
              <div key={t.teacher_id} className="flex items-center gap-3 text-sm">
                <span className="w-44 truncate font-medium">{t.full_name}</span>
                <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      t.rate >= 20 ? "bg-red-500" : t.rate >= 10 ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${Math.min(100, t.rate)}%` }}
                  />
                </div>
                <span className="w-28 text-right text-xs text-muted-foreground shrink-0">
                  {t.absences} abs. • {t.rate} %
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-card rounded-2xl border border-border p-4">
        <h3 className="font-semibold mb-3 text-sm">Évolution masse salariale (6 derniers mois)</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trend}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="label" className="text-xs" />
              <YAxis
                className="text-xs"
                tickFormatter={(v) =>
                  new Intl.NumberFormat("fr-FR", { notation: "compact" }).format(v)
                }
              />
              <Tooltip
                formatter={(v: number) => fmt(v)}
                contentStyle={{
                  backgroundColor: "hsl(var(--popover, 0 0% 100%))",
                  background: "var(--popover)",
                  color: "var(--popover-foreground)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                }}
                labelStyle={{ color: "var(--popover-foreground)" }}
                itemStyle={{ color: "var(--popover-foreground)" }}
                cursor={{ fill: "color-mix(in oklab, var(--foreground) 8%, transparent)" }}
              />
              <Legend />
              <Bar dataKey="gross" name="Brut" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              <Bar dataKey="net" name="Net" fill="#10b981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="cost" name="Coût emp." fill="#f59e0b" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-card rounded-2xl border border-border p-4">
        <h3 className="font-semibold mb-3 text-sm">
          Calendrier des présences — {MONTHS[month - 1]} {year}
        </h3>
        <div className="flex flex-wrap gap-3 text-xs mb-3">
          <Legend2 color="bg-green-500/80" label="Présent" />
          <Legend2 color="bg-red-500/80" label="Absent" />
          <Legend2 color="bg-amber-500/80" label="Retard" />
          <Legend2 color="bg-blue-500/80" label="Férié" />
          <Legend2 color="bg-muted" label="Week-end" />
        </div>
        <div className="grid grid-cols-7 gap-1 text-xs">
          {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
            <div key={i} className="text-center text-muted-foreground py-1 font-medium">
              {d}
            </div>
          ))}
          {Array.from({ length: leadingBlanks }).map((_, i) => (
            <div key={`b${i}`} />
          ))}
          {calendar.map((d: any) => (
            <div
              key={d.date}
              className={`aspect-square rounded-lg flex flex-col items-center justify-center text-xs ${KIND_COLOR[d.kind]}`}
              title={`${d.date} • ${d.present} P / ${d.absent} A / ${d.late} R`}
            >
              <span className="font-semibold">{d.day}</span>
              {(d.absent > 0 || d.late > 0) && (
                <span className="text-[10px] opacity-90">{d.absent + d.late}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Legend2({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className={`size-3 rounded ${color}`} />
      <span className="text-muted-foreground">{label}</span>
    </div>
  );
}

function Card({
  label,
  value,
  icon: Icon,
  sub,
  accent,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`bg-card rounded-2xl border border-border p-4 ${accent ? "ring-1 ring-primary/40" : ""}`}
    >
      <div className="flex items-center gap-2 text-muted-foreground text-xs">
        <Icon className="size-4" /> {label}
      </div>
      <div className="text-2xl font-semibold mt-2">{value}</div>
      {sub && <div className="text-xs text-muted-foreground mt-1">{sub}</div>}
    </div>
  );
}
