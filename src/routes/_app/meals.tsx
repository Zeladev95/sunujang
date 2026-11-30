import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Check, RotateCcw, UtensilsCrossed, Wallet, Search, History, Printer } from "lucide-react";
import { useAppSettings, formatMoney } from "@/lib/app-settings";
import { MealHistoryDialog } from "@/components/MealHistoryDialog";
import { printBulletin } from "@/lib/print";

export const Route = createFileRoute("/_app/meals")({
  component: MealsPage,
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

function MealsPage() {
  const { hasRole, loading } = useAuth();
  const settings = useAppSettings();
  const qc = useQueryClient();
  const canEdit = hasRole("admin") || hasRole("accountant");

  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [method, setMethod] = useState("cash");
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [historyStudent, setHistoryStudent] = useState<any | null>(null);

  const { data: students = [] } = useQuery({
    queryKey: ["students-meals"],
    queryFn: async () =>
      (
        await supabase
          .from("students")
          .select("id, full_name, matricule, class_id, meal_plan_enabled, classes(name)")
          .order("full_name")
      ).data ?? [],
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["meal_payments", year, month],
    queryFn: async () =>
      (
        await supabase
          .from("meal_payments")
          .select("*")
          .eq("period_year", year)
          .eq("period_month", month)
      ).data ?? [],
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["meal_payments", year, month] });
    qc.invalidateQueries({ queryKey: ["students-meals"] });
  };

  if (loading) return null;
  if (!hasRole("admin") && !hasRole("accountant")) return <Navigate to="/unauthorized" />;

  const fee = Number(settings.meal_fee_monthly ?? 0);
  const enabled = students.filter((s: any) => s.meal_plan_enabled);
  const classOptions = Array.from(
    new Map(
      students.filter((s: any) => s.classes?.name).map((s: any) => [s.class_id, s.classes.name]),
    ).entries(),
  ).sort((a, b) => String(a[1]).localeCompare(String(b[1])));

  const visible = enabled.filter((s: any) => {
    if (classFilter !== "all" && s.class_id !== classFilter) return false;
    if (search && !s.full_name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const payByStudent = new Map(payments.map((p: any) => [p.student_id, p]));

  const totalPaid = payments
    .filter((p: any) => p.status === "paid")
    .reduce((a: number, p: any) => a + Number(p.amount), 0);
  const totalExpected = enabled.length * fee;

  const toggleEnabled = async (s: any, v: boolean) => {
    const { error } = await supabase
      .from("students")
      .update({ meal_plan_enabled: v })
      .eq("id", s.id);
    if (error) return toast.error(error.message);
    refresh();
  };

  const methodLabel = (m: string) =>
    ({ cash: "Espèces", card: "Carte", transfer: "Virement", check: "Chèque" })[m] || m;

  const printReceipt = (s: any, p: any) => {
    const amount = Number(p?.amount ?? fee);
    printBulletin({
      title: `Reçu de cantine — ${MONTHS[(p?.period_month ?? month) - 1]} ${p?.period_year ?? year}`,
      student: s.full_name,
      classe: s.classes?.name ?? "",
      format: "A5",
      meta: {
        "Période :": `${MONTHS[(p?.period_month ?? month) - 1]} ${p?.period_year ?? year}`,
        "Date de paiement :": p?.payment_date ?? "—",
        "Méthode :": methodLabel(p?.method ?? method),
        "Référence :": p?.id?.slice(0, 8).toUpperCase() ?? "—",
      },
      columns: ["Désignation", "Montant"],
      rows: [
        [
          `Restauration scolaire — ${MONTHS[(p?.period_month ?? month) - 1]}`,
          formatMoney(amount, settings.currency_symbol),
        ],
      ],
      footer: `Total payé : ${formatMoney(amount, settings.currency_symbol)}`,
    });
  };

  const togglePaid = async (s: any) => {
    const existing = payByStudent.get(s.id) as any;
    if (existing && existing.status === "paid") {
      const { error } = await supabase
        .from("meal_payments")
        .update({ status: "pending", payment_date: null })
        .eq("id", existing.id);
      if (error) return toast.error(error.message);
    } else if (existing) {
      const { error } = await supabase
        .from("meal_payments")
        .update({
          status: "paid",
          payment_date: new Date().toISOString().slice(0, 10),
          method,
          amount: existing.amount || fee,
        })
        .eq("id", existing.id);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase.from("meal_payments").insert({
        student_id: s.id,
        period_year: year,
        period_month: month,
        amount: fee,
        status: "paid",
        payment_date: new Date().toISOString().slice(0, 10),
        method,
      });
      if (error) return toast.error(error.message);
    }
    refresh();
  };

  const cashAll = async () => {
    if (!enabled.length) return;
    if (fee <= 0) return toast.error("Définissez le tarif mensuel dans Paramètres");
    const today = new Date().toISOString().slice(0, 10);
    const toUpdate: string[] = [];
    const toInsert: any[] = [];
    for (const s of visible) {
      const ex = payByStudent.get(s.id) as any;
      if (ex) {
        if (ex.status !== "paid") toUpdate.push(ex.id);
      } else {
        toInsert.push({
          student_id: s.id,
          period_year: year,
          period_month: month,
          amount: fee,
          status: "paid",
          payment_date: today,
          method,
        });
      }
    }
    if (toUpdate.length) {
      await supabase
        .from("meal_payments")
        .update({ status: "paid", payment_date: today, method })
        .in("id", toUpdate);
    }
    if (toInsert.length) {
      await supabase.from("meal_payments").insert(toInsert);
    }
    toast.success("Encaissements enregistrés");
    refresh();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Restauration"
        description="Gérez les paiements mensuels de la cantine pour les élèves inscrits."
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
        <div className="rounded-xl border bg-card p-4">
          <div className="text-muted-foreground text-xs">Tarif mensuel</div>
          <div className="font-semibold text-lg">{formatMoney(fee, settings.currency_symbol)}</div>
          {fee <= 0 && <div className="text-xs text-amber-600 mt-1">À définir dans Paramètres</div>}
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="text-muted-foreground text-xs">Inscrits cantine</div>
          <div className="font-semibold text-lg">{enabled.length}</div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="text-muted-foreground text-xs">Attendu</div>
          <div className="font-semibold text-lg">
            {formatMoney(totalExpected, settings.currency_symbol)}
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="text-muted-foreground text-xs">Encaissé</div>
          <div className="font-semibold text-lg text-emerald-600">
            {formatMoney(totalPaid, settings.currency_symbol)}
          </div>
        </div>
      </div>

      <div className="bg-card rounded-2xl border p-4 space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label className="text-xs">Mois</Label>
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
          </div>
          <div>
            <Label className="text-xs">Année</Label>
            <Input
              type="number"
              className="w-28"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
            />
          </div>
          <div>
            <Label className="text-xs">Classe</Label>
            <Select value={classFilter} onValueChange={setClassFilter}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes</SelectItem>
                {classOptions.map(([id, name]) => (
                  <SelectItem key={id as string} value={id as string}>
                    {name as string}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex-1 min-w-[180px]">
            <Label className="text-xs">Recherche</Label>
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nom de l'élève"
                className="pl-8"
              />
            </div>
          </div>
          {canEdit && (
            <div>
              <Label className="text-xs">Méthode</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Espèces</SelectItem>
                  <SelectItem value="card">Carte</SelectItem>
                  <SelectItem value="transfer">Virement</SelectItem>
                  <SelectItem value="check">Chèque</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          {canEdit && (
            <Button onClick={cashAll} className="ml-auto gap-1.5">
              <Wallet className="size-4" /> Tout encaisser
            </Button>
          )}
        </div>

        <div className="space-y-1">
          {visible.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-6">
              Aucun élève inscrit à la cantine. Activez l'option ci-dessous pour les élèves
              concernés.
            </p>
          )}
          {visible.map((s: any) => {
            const p = payByStudent.get(s.id) as any;
            const isPaid = p?.status === "paid";
            return (
              <div key={s.id} className="flex items-center gap-3 rounded-lg border p-2 text-sm">
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">
                    {s.full_name}
                    <span className="ml-2 text-xs text-muted-foreground font-mono">
                      #{s.matricule || String(s.id).slice(0, 8).toUpperCase()}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {s.classes?.name || "—"}
                    {isPaid && p.payment_date && ` · payé le ${p.payment_date}`}
                  </div>
                </div>
                <div className="font-semibold">
                  {formatMoney(p?.amount ?? fee, settings.currency_symbol)}
                </div>
                {isPaid ? (
                  <Badge className="bg-emerald-600">Payé</Badge>
                ) : (
                  <Badge variant="secondary">À payer</Badge>
                )}
                {isPaid && (
                  <Button
                    size="icon"
                    variant="ghost"
                    title="Reçu PDF"
                    onClick={() => printReceipt(s, p)}
                  >
                    <Printer className="size-4" />
                  </Button>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  title="Historique"
                  onClick={() => setHistoryStudent(s)}
                >
                  <History className="size-4" />
                </Button>
                {canEdit && (
                  <Button
                    size="icon"
                    variant="ghost"
                    title={isPaid ? "Annuler" : "Encaisser"}
                    onClick={() => togglePaid(s)}
                  >
                    {isPaid ? <RotateCcw className="size-4" /> : <Check className="size-4" />}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {canEdit && <EnrollmentSection students={students} onToggle={toggleEnabled} />}

      <MealHistoryDialog
        open={!!historyStudent}
        onOpenChange={(o) => !o && setHistoryStudent(null)}
        student={historyStudent}
        currencySymbol={settings.currency_symbol}
      />
    </div>
  );
}

function EnrollmentSection({
  students,
  onToggle,
}: {
  students: any[];
  onToggle: (s: any, v: boolean) => void;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");

  const groups = new Map<string, { name: string; items: any[] }>();
  for (const s of students) {
    const key = s.class_id ?? "none";
    const name = s.classes?.name ?? "Sans classe";
    if (!groups.has(key)) groups.set(key, { name, items: [] });
    groups.get(key)!.items.push(s);
  }
  const sorted = Array.from(groups.entries()).sort((a, b) => a[1].name.localeCompare(b[1].name));

  const toggleAll = (items: any[], v: boolean) => {
    items.forEach((s) => {
      if (!!s.meal_plan_enabled !== v) onToggle(s, v);
    });
  };

  return (
    <div className="bg-card rounded-2xl border p-4 space-y-3">
      <div className="flex items-center gap-2">
        <UtensilsCrossed className="size-4 text-muted-foreground" />
        <h2 className="font-semibold text-sm">Inscriptions cantine</h2>
      </div>
      <p className="text-xs text-muted-foreground">
        Dépliez une classe pour activer la cantine de ses élèves.
      </p>
      <div className="relative">
        <Search className="absolute left-2 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher un élève"
          className="pl-8"
        />
      </div>
      <div className="space-y-2 max-h-[28rem] overflow-y-auto pr-1">
        {sorted.map(([key, { name, items }]) => {
          const filtered = search
            ? items.filter((s) => s.full_name.toLowerCase().includes(search.toLowerCase()))
            : items;
          if (search && filtered.length === 0) return null;
          const isOpen = !!open[key] || !!search;
          const enrolled = items.filter((s) => s.meal_plan_enabled).length;
          const allOn = enrolled === items.length && items.length > 0;
          return (
            <div key={key} className="rounded-lg border overflow-hidden">
              <button
                type="button"
                onClick={() => setOpen((o) => ({ ...o, [key]: !o[key] }))}
                className="w-full flex items-center gap-2 p-2.5 text-sm hover:bg-muted/50 transition"
              >
                <span className={`transition-transform ${isOpen ? "rotate-90" : ""}`}>›</span>
                <span className="font-medium">{name}</span>
                <Badge variant="secondary" className="ml-1">
                  {enrolled}/{items.length}
                </Badge>
                <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                  <span>Tout</span>
                  <Switch
                    checked={allOn}
                    onCheckedChange={(v) => toggleAll(items, v)}
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              </button>
              {isOpen && (
                <div className="grid sm:grid-cols-2 gap-2 p-2 border-t bg-muted/20">
                  {filtered.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-lg border bg-background p-2 text-sm"
                    >
                      <div className="min-w-0 truncate font-medium">
                        {s.full_name}
                        <span className="ml-2 text-xs text-muted-foreground font-mono">
                          #{s.matricule || String(s.id).slice(0, 8).toUpperCase()}
                        </span>
                      </div>
                      <Switch
                        checked={!!s.meal_plan_enabled}
                        onCheckedChange={(v) => onToggle(s, v)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
