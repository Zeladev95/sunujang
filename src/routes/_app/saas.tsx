import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Building2,
  Users,
  Pause,
  Play,
  Clock,
  Settings2,
  Banknote,
  Plus,
  Trash2,
  Phone,
  Mail,
} from "lucide-react";
import { useConfirm } from "@/lib/confirm";
import { contactPhoneLink, schoolFounders, type SchoolContactProfile } from "@/lib/school-contacts";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";

export const Route = createFileRoute("/_app/saas")({
  component: SaasPage,
  head: () => ({
    meta: [
      { title: "Établissements & abonnements — Administration SaaS" },
      {
        name: "description",
        content:
          "Console propriétaire : valider, mettre en essai ou suspendre les abonnements des établissements inscrits.",
      },
      { property: "og:title", content: "Établissements & abonnements — Administration SaaS" },
      {
        property: "og:description",
        content: "Pilotez les abonnements des établissements inscrits sur la plateforme.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const MONTH_SHORT = [
  "Jan",
  "Fév",
  "Mar",
  "Avr",
  "Mai",
  "Juin",
  "Juil",
  "Août",
  "Sep",
  "Oct",
  "Nov",
  "Déc",
];

type SubscriptionPayment = {
  id: string;
  school_id: string;
  amount: number;
  period_year: number;
  period_month: number;
  paid_on: string;
  status: string;
  method: string;
  notes: string | null;
  created_at: string;
};

type Overview = {
  id: string;
  name: string;
  code: string;
  email: string | null;
  phone: string | null;
  subscription_status: string;
  plan: string | null;
  trial_ends_at: string | null;
  subscription_ends_at: string | null;
  internal_notes: string | null;
  created_at: string;
  students_count: number;
  teachers_count: number;
  users_count: number;
};

const STATUS_LABEL: Record<string, string> = {
  pending: "En attente",
  trial: "Essai",
  active: "Actif",
  suspended: "Suspendu",
};

function StatusBadge({ status }: { status: string }) {
  const variant =
    status === "active"
      ? "default"
      : status === "suspended"
        ? "destructive"
        : status === "trial"
          ? "secondary"
          : "outline";
  return <Badge variant={variant}>{STATUS_LABEL[status] ?? status}</Badge>;
}

function fmtDate(v: string | null) {
  return v ? new Date(v).toLocaleDateString("fr-FR") : "—";
}

function fmtMoney(n: number) {
  return new Intl.NumberFormat("fr-FR").format(Math.round(n)) + " F";
}

function SaasPage() {
  const { hasRole, loading, rolesLoading } = useAuth();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [edit, setEdit] = useState<Overview | null>(null);

  const isSuper = hasRole("superadmin");

  const { data: contacts = new Map<string, SchoolContactProfile>(), isError: contactsError } =
    useQuery({
      queryKey: ["sa-school-contacts"],
      enabled: isSuper,
      queryFn: async () => {
        const profiles: SchoolContactProfile[] = [];
        for (let offset = 0; ; offset += 1000) {
          const { data, error } = await supabase
            .from("profiles")
            .select("id, school_id, full_name, email, phone, created_at")
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .range(offset, offset + 999);
          if (error) throw error;
          profiles.push(...(data ?? []));
          if ((data ?? []).length < 1000) break;
        }
        return schoolFounders(profiles);
      },
    });

  const { data: schools = [], isLoading } = useQuery({
    queryKey: ["sa-schools"],
    enabled: isSuper,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("sa_schools_overview");
      if (error) throw error;
      return (data ?? []) as unknown as Overview[];
    },
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["sa-subscription-payments"],
    enabled: isSuper,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subscription_payments")
        .select("*")
        .order("paid_on", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as SubscriptionPayment[];
    },
  });

  const revenue = useMemo(() => {
    const paid = payments.filter((p) => p.status === "paid");
    // 12 derniers mois
    const now = new Date();
    const buckets: { key: string; label: string; total: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({
        key: `${d.getFullYear()}-${d.getMonth() + 1}`,
        label: `${MONTH_SHORT[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
        total: 0,
      });
    }
    for (const p of paid) {
      const b = buckets.find((x) => x.key === `${p.period_year}-${p.period_month}`);
      if (b) b.total += Number(p.amount);
    }
    let cumul = paid
      .filter(
        (p) =>
          !buckets.some((b) => b.key === `${p.period_year}-${p.period_month}`) &&
          new Date(p.period_year, p.period_month - 1) <
            new Date(now.getFullYear(), now.getMonth() - 11, 1),
      )
      .reduce((a, p) => a + Number(p.amount), 0);
    const chart = buckets.map((b) => {
      cumul += b.total;
      return { label: b.label, total: b.total, cumul };
    });
    const thisMonthKey = `${now.getFullYear()}-${now.getMonth() + 1}`;
    const mrr = paid
      .filter((p) => `${p.period_year}-${p.period_month}` === thisMonthKey)
      .reduce((a, p) => a + Number(p.amount), 0);
    const totalAll = paid.reduce((a, p) => a + Number(p.amount), 0);
    const bySchool = schools
      .map((s) => ({
        name: s.name,
        total: paid.filter((p) => p.school_id === s.id).reduce((a, p) => a + Number(p.amount), 0),
      }))
      .filter((x) => x.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
    return { chart, mrr, totalAll, bySchool };
  }, [payments, schools]);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return schools.filter(
      (x) =>
        (statusFilter === "all" || x.subscription_status === statusFilter) &&
        (!s ||
          x.name.toLowerCase().includes(s) ||
          x.code.toLowerCase().includes(s) ||
          (x.email ?? "").toLowerCase().includes(s) ||
          (contacts.get(x.id)?.full_name ?? "").toLowerCase().includes(s) ||
          (contacts.get(x.id)?.email ?? "").toLowerCase().includes(s) ||
          (contacts.get(x.id)?.phone ?? x.phone ?? "").includes(s)),
    );
  }, [schools, contacts, search, statusFilter]);

  const totals = useMemo(
    () => ({
      schools: schools.length,
      active: schools.filter((s) => s.subscription_status === "active").length,
      trial: schools.filter((s) => s.subscription_status === "trial").length,
      suspended: schools.filter((s) => s.subscription_status === "suspended").length,
      students: schools.reduce((a, s) => a + s.students_count, 0),
      users: schools.reduce((a, s) => a + s.users_count, 0),
    }),
    [schools],
  );

  const [payDialog, setPayDialog] = useState(false);

  const recordPayment = async (p: {
    school_id: string;
    amount: number;
    period_year: number;
    period_month: number;
    paid_on: string;
    method: string;
    notes?: string;
  }) => {
    const { error } = await supabase.from("subscription_payments").insert(p);
    if (error) return toast.error(error.message);
    toast.success("Paiement enregistré");
    setPayDialog(false);
    qc.invalidateQueries({ queryKey: ["sa-subscription-payments"] });
  };

  const apply = async (args: {
    _school_id: string;
    _status: string;
    _trial_days?: number;
    _ends_at?: string;
    _plan?: string;
    _notes?: string;
  }) => {
    const { error } = await supabase.rpc("sa_set_subscription", args);
    if (error) return toast.error(error.message);
    toast.success("Abonnement mis à jour");
    setEdit(null);
    qc.invalidateQueries({ queryKey: ["sa-schools"] });
  };

  const removeSchool = async (s: { id: string; name: string }) => {
    const ok = await confirm({
      title: "Supprimer l'établissement",
      description: `« ${s.name} » et toutes ses données (élèves, enseignants, notes, paiements, paie…) seront supprimés définitivement. Cette action est irréversible.`,
      confirmLabel: "Supprimer définitivement",
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.rpc("sa_delete_school" as any, { _school_id: s.id });
    if (error) return toast.error(error.message);
    toast.success("Établissement supprimé");
    qc.invalidateQueries({ queryKey: ["sa-schools"] });
  };

  if (loading || rolesLoading) return <div className="text-muted-foreground">Chargement…</div>;
  if (!isSuper) return <Navigate to="/unauthorized" />;

  return (
    <div>
      <PageHeader
        title="Administration SaaS"
        description="Établissements inscrits : validation, période d'essai et suspension des abonnements."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Stat icon={Building2} label="Établissements" value={totals.schools} />
        <Stat icon={Play} label="Actifs / Essai" value={`${totals.active} / ${totals.trial}`} />
        <Stat icon={Pause} label="Suspendus" value={totals.suspended} />
        <Stat icon={Users} label="Utilisateurs" value={totals.users} />
      </div>

      {/* Revenus des abonnements */}
      <div className="bg-card rounded-2xl border border-border p-4 mb-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-sm">Revenus des abonnements</h3>
          <Button size="sm" onClick={() => setPayDialog(true)}>
            <Plus className="size-4 mr-1" /> Enregistrer un paiement
          </Button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          <Stat icon={Banknote} label="Revenu du mois en cours" value={fmtMoney(revenue.mrr)} />
          <Stat icon={Banknote} label="Revenu total encaissé" value={fmtMoney(revenue.totalAll)} />
          <Stat
            icon={Banknote}
            label="Paiements enregistrés"
            value={payments.filter((p) => p.status === "paid").length}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <div className="text-xs text-muted-foreground mb-2">
              Revenus mensuels (12 derniers mois)
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenue.chart}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="label" className="text-xs" />
                  <YAxis
                    className="text-xs"
                    tickFormatter={(v) =>
                      new Intl.NumberFormat("fr-FR", { notation: "compact" }).format(v)
                    }
                  />
                  <Tooltip
                    formatter={(v: number) => fmtMoney(v)}
                    contentStyle={{
                      background: "var(--popover)",
                      color: "var(--popover-foreground)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                    }}
                  />
                  <Bar dataKey="total" name="Revenu" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-2">Revenu cumulé</div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={revenue.chart}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="label" className="text-xs" />
                  <YAxis
                    className="text-xs"
                    tickFormatter={(v) =>
                      new Intl.NumberFormat("fr-FR", { notation: "compact" }).format(v)
                    }
                  />
                  <Tooltip
                    formatter={(v: number) => fmtMoney(v)}
                    contentStyle={{
                      background: "var(--popover)",
                      color: "var(--popover-foreground)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                    }}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="cumul"
                    name="Cumul"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {revenue.bySchool.length > 0 && (
          <div>
            <div className="text-xs text-muted-foreground mb-2">Revenus par établissement</div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenue.bySchool} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis
                    type="number"
                    className="text-xs"
                    tickFormatter={(v) =>
                      new Intl.NumberFormat("fr-FR", { notation: "compact" }).format(v)
                    }
                  />
                  <YAxis type="category" dataKey="name" width={140} className="text-xs" />
                  <Tooltip
                    formatter={(v: number) => fmtMoney(v)}
                    contentStyle={{
                      background: "var(--popover)",
                      color: "var(--popover-foreground)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                    }}
                  />
                  <Bar dataKey="total" name="Revenu" fill="#10b981" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      <div className="bg-card rounded-2xl border border-border p-4 mb-4 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <div className="text-xs text-muted-foreground mb-1">Rechercher</div>
          <Input
            placeholder="Établissement, propriétaire, email ou téléphone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div>
          <div className="text-xs text-muted-foreground mb-1">Statut</div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous</SelectItem>
              <SelectItem value="pending">En attente</SelectItem>
              <SelectItem value="trial">Essai</SelectItem>
              <SelectItem value="active">Actif</SelectItem>
              <SelectItem value="suspended">Suspendu</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {contactsError && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          Les coordonnées des propriétaires n’ont pas pu être chargées.
        </p>
      )}
      <div className="bg-card rounded-2xl border border-border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Établissement</TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Propriétaire / Contact</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead>Fin essai</TableHead>
              <TableHead>Fin abonnement</TableHead>
              <TableHead className="text-right">Élèves</TableHead>
              <TableHead className="text-right">Enseignants</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <div className="font-medium">{s.name}</div>
                  <div className="text-xs text-muted-foreground">{s.email ?? "—"}</div>
                </TableCell>
                <TableCell className="font-mono text-xs">{s.code}</TableCell>
                <TableCell className="min-w-56 max-w-80 whitespace-normal">
                  <div className="font-medium break-words">
                    {contacts.get(s.id)?.full_name.trim() ||
                      contacts.get(s.id)?.email ||
                      "Non renseigné"}
                  </div>
                  <div className="mt-1 flex flex-col items-start gap-1">
                    {(contacts.get(s.id)?.email || s.email) && (
                      <Button
                        asChild
                        variant="link"
                        size="sm"
                        className="h-auto max-w-full justify-start p-0 text-xs"
                      >
                        <a href={`mailto:${contacts.get(s.id)?.email || s.email}`}>
                          <Mail className="size-3.5 shrink-0" />
                          <span className="break-all whitespace-normal">
                            {contacts.get(s.id)?.email || s.email}
                          </span>
                        </a>
                      </Button>
                    )}
                    {contactPhoneLink(contacts.get(s.id)?.phone || s.phone) ? (
                      <Button asChild variant="link" size="sm" className="h-auto p-0 text-xs">
                        <a
                          href={contactPhoneLink(contacts.get(s.id)?.phone || s.phone) ?? undefined}
                        >
                          <Phone className="size-3.5 shrink-0" />
                          {contacts.get(s.id)?.phone || s.phone}
                        </a>
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {contacts.get(s.id)?.phone || s.phone || "Téléphone non renseigné"}
                      </span>
                    )}
                    {!contacts.get(s.id)?.phone && s.phone && (
                      <span className="text-xs text-muted-foreground">
                        Téléphone de l’établissement
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <StatusBadge status={s.subscription_status} />
                </TableCell>
                <TableCell className="text-xs">{fmtDate(s.trial_ends_at)}</TableCell>
                <TableCell className="text-xs">{fmtDate(s.subscription_ends_at)}</TableCell>
                <TableCell className="text-right">{s.students_count}</TableCell>
                <TableCell className="text-right">{s.teachers_count}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Essai 14 jours"
                      onClick={() => apply({ _school_id: s.id, _status: "trial", _trial_days: 14 })}
                    >
                      <Clock className="size-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Valider l'abonnement"
                      onClick={() => apply({ _school_id: s.id, _status: "active" })}
                    >
                      <Play className="size-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Suspendre"
                      onClick={() => apply({ _school_id: s.id, _status: "suspended" })}
                    >
                      <Pause className="size-4 text-destructive" />
                    </Button>
                    <Button size="sm" variant="ghost" title="Gérer" onClick={() => setEdit(s)}>
                      <Settings2 className="size-4" />
                    </Button>
                    {s.subscription_status === "suspended" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Supprimer l'établissement"
                        aria-label="Supprimer l'établissement"
                        onClick={() => removeSchool(s)}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {!isLoading && filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                  Aucun établissement.
                </TableCell>
              </TableRow>
            )}
            {isLoading && (
              <TableRow>
                <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                  Chargement…
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {edit && (
        <EditDialog key={edit.id} school={edit} onClose={() => setEdit(null)} onSubmit={apply} />
      )}
      {payDialog && (
        <PaymentDialog
          schools={schools}
          onClose={() => setPayDialog(false)}
          onSubmit={recordPayment}
        />
      )}
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Building2;
  label: string;
  value: string | number;
}) {
  return (
    <div className="bg-card rounded-2xl border border-border p-4">
      <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
        <Icon className="size-4" />
        {label}
      </div>
      <div className="text-2xl font-semibold">{value}</div>
    </div>
  );
}

function EditDialog({
  school,
  onClose,
  onSubmit,
}: {
  school: Overview;
  onClose: () => void;
  onSubmit: (args: {
    _school_id: string;
    _status: string;
    _trial_days?: number;
    _ends_at?: string;
    _plan?: string;
    _notes?: string;
  }) => void;
}) {
  const [status, setStatus] = useState(school.subscription_status);
  const [trialDays, setTrialDays] = useState("14");
  const [endsAt, setEndsAt] = useState(school.subscription_ends_at?.slice(0, 10) ?? "");
  const [plan, setPlan] = useState(school.plan ?? "");
  const [notes, setNotes] = useState(school.internal_notes ?? "");

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{school.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Statut</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">En attente de validation</SelectItem>
                <SelectItem value="trial">Période d'essai</SelectItem>
                <SelectItem value="active">Abonnement actif</SelectItem>
                <SelectItem value="suspended">Suspendu</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {status === "trial" && (
            <div>
              <Label>Durée d'essai (jours)</Label>
              <Input
                type="number"
                min={1}
                value={trialDays}
                onChange={(e) => setTrialDays(e.target.value)}
              />
            </div>
          )}
          {status === "active" && (
            <div>
              <Label>Fin d'abonnement</Label>
              <Input type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            </div>
          )}
          <div>
            <Label>Formule</Label>
            <Input
              placeholder="Standard, Premium…"
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
            />
          </div>
          <div>
            <Label>Notes internes</Label>
            <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button
              onClick={() =>
                onSubmit({
                  _school_id: school.id,
                  _status: status,
                  ...(status === "trial" ? { _trial_days: Number(trialDays) || 14 } : {}),
                  ...(status === "active" && endsAt
                    ? { _ends_at: new Date(endsAt).toISOString() }
                    : {}),
                  ...(plan.trim() ? { _plan: plan.trim() } : {}),
                  ...(notes.trim() ? { _notes: notes.trim() } : {}),
                })
              }
            >
              Enregistrer
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PaymentDialog({
  schools,
  onClose,
  onSubmit,
}: {
  schools: Overview[];
  onClose: () => void;
  onSubmit: (p: {
    school_id: string;
    amount: number;
    period_year: number;
    period_month: number;
    paid_on: string;
    method: string;
    notes?: string;
  }) => void;
}) {
  const now = new Date();
  const [schoolId, setSchoolId] = useState("");
  const [amount, setAmount] = useState("");
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [paidOn, setPaidOn] = useState(now.toISOString().slice(0, 10));
  const [method, setMethod] = useState("transfer");
  const [notes, setNotes] = useState("");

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

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Enregistrer un paiement d'abonnement</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Établissement</Label>
            <Select value={schoolId} onValueChange={setSchoolId}>
              <SelectTrigger>
                <SelectValue placeholder="Choisir…" />
              </SelectTrigger>
              <SelectContent>
                {schools.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Montant</Label>
            <Input
              type="number"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Ex : 25000"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Mois concerné</Label>
              <Select value={month} onValueChange={setMonth}>
                <SelectTrigger>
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
            </div>
            <div>
              <Label>Année</Label>
              <Input type="number" value={year} onChange={(e) => setYear(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Date de paiement</Label>
              <Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
            </div>
            <div>
              <Label>Méthode</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="transfer">Virement</SelectItem>
                  <SelectItem value="cash">Espèces</SelectItem>
                  <SelectItem value="mobile_money">Mobile Money</SelectItem>
                  <SelectItem value="check">Chèque</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button
              disabled={!schoolId || !amount || Number(amount) <= 0}
              onClick={() =>
                onSubmit({
                  school_id: schoolId,
                  amount: Number(amount),
                  period_year: Number(year),
                  period_month: Number(month),
                  paid_on: paidOn,
                  method,
                  ...(notes.trim() ? { notes: notes.trim() } : {}),
                })
              }
            >
              Enregistrer
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
