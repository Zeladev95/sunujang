import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { safeSheetRows } from "@/lib/safe-output";
import { PageHeader } from "@/components/FormDialog";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Plus,
  Receipt,
  Pencil,
  Trash2,
  FileText,
  CalendarClock,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
} from "lucide-react";
import * as XLSX from "xlsx";
import { useEffect } from "react";
import { printBulletin } from "@/lib/print";
import { useAppSettings, formatMoney } from "@/lib/app-settings";
import { InstallmentsDialog } from "@/components/InstallmentsDialog";
import { PaymentRemindersDialog } from "@/components/PaymentRemindersDialog";
import { useConfirm } from "@/lib/confirm";

export const Route = createFileRoute("/_app/payments")({
  component: PaymentsPage,
});

function PayDialog({
  students,
  onDone,
  currencyLabel,
  editing,
  open: openProp,
  onOpenChange,
}: any) {
  const [openInner, setOpenInner] = useState(false);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : openInner;
  const setOpen = (o: boolean) => {
    if (!isControlled) setOpenInner(o);
    onOpenChange?.(o);
  };
  const [v, setV] = useState({
    student_id: "",
    amount: 0,
    payment_date: new Date().toISOString().slice(0, 10),
    method: "cash",
    reference: "",
    notes: "",
  });
  const [classFilter, setClassFilter] = useState<string>("all");

  const classOptions = Array.from(
    new Map(
      students.filter((s: any) => s.classes?.name).map((s: any) => [s.class_id, s.classes.name]),
    ).entries(),
  ).sort((a, b) => String(a[1]).localeCompare(String(b[1])));

  const groupedStudents = (() => {
    const filtered =
      classFilter === "all" ? students : students.filter((s: any) => s.class_id === classFilter);
    const groups = new Map<string, any[]>();
    filtered.forEach((s: any) => {
      const key = s.classes?.name || "Sans classe";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(s);
    });
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  })();

  useEffect(() => {
    if (open) {
      setV(
        editing
          ? {
              student_id: editing.student_id,
              amount: Number(editing.amount),
              payment_date: editing.payment_date,
              method: editing.method,
              reference: editing.reference ?? "",
              notes: editing.notes ?? "",
            }
          : {
              student_id: "",
              amount: 0,
              payment_date: new Date().toISOString().slice(0, 10),
              method: "cash",
              reference: "",
              notes: "",
            },
      );
    }
  }, [open, editing]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
          <Button>
            <Plus className="size-4" />
            Encaisser
          </Button>
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Modifier le paiement" : "Nouveau paiement"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!v.student_id) return toast.error("Choisir un élève");
            const { error } = editing
              ? await supabase.from("student_payments").update(v).eq("id", editing.id)
              : await supabase.from("student_payments").insert(v);
            if (error) return toast.error(error.message);
            toast.success(editing ? "Paiement modifié" : "Paiement enregistré");
            setOpen(false);
            onDone();
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Filtrer par classe</Label>
              <Select value={classFilter} onValueChange={setClassFilter}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les classes</SelectItem>
                  {classOptions.map(([id, name]) => (
                    <SelectItem key={id as string} value={id as string}>
                      {name as string}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Élève</Label>
              <Select value={v.student_id} onValueChange={(val) => setV({ ...v, student_id: val })}>
                <SelectTrigger>
                  <SelectValue placeholder="Élève" />
                </SelectTrigger>
                <SelectContent>
                  {groupedStudents.map(([className, list]) => (
                    <div key={className}>
                      <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground bg-muted/50 sticky top-0">
                        {className}
                      </div>
                      {list.map((s: any) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.full_name}
                          {` — #${s.matricule || String(s.id).slice(0, 8).toUpperCase()}`}
                        </SelectItem>
                      ))}
                    </div>
                  ))}
                  {groupedStudents.length === 0 && (
                    <div className="px-2 py-3 text-xs text-muted-foreground text-center">
                      Aucun élève
                    </div>
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Montant ({currencyLabel})</Label>
              <Input
                type="number"
                step="0.01"
                value={v.amount}
                onChange={(e) => setV({ ...v, amount: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>Date</Label>
              <Input
                type="date"
                value={v.payment_date}
                onChange={(e) => setV({ ...v, payment_date: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Méthode</Label>
              <Select value={v.method} onValueChange={(val) => setV({ ...v, method: val })}>
                <SelectTrigger>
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
            <div>
              <Label>Référence</Label>
              <Input
                value={v.reference}
                onChange={(e) => setV({ ...v, reference: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Notes</Label>
            <Input value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
          </div>
          <DialogFooter>
            <Button type="submit">{editing ? "Mettre à jour" : "Enregistrer"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PaymentsPage() {
  const askConfirm = useConfirm();
  const { hasRole } = useAuth();
  const qc = useQueryClient();
  const canEdit = hasRole("admin") || hasRole("accountant");
  const canView = hasRole("admin") || hasRole("accountant") || hasRole("parent");
  const settings = useAppSettings();
  const sym = settings.currency_symbol;
  const currentYear = settings.academic_year;
  const [editing, setEditing] = useState<any>(null);
  const [installmentsFor, setInstallmentsFor] = useState<any>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all"); // all | paid | partial | unpaid
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState("date_desc"); // date_desc | date_asc | amount_desc | amount_asc | name_asc | balance_desc
  const [studentSortBy, setStudentSortBy] = useState("name_asc");
  const [pageSize, setPageSize] = useState(10);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [studentsPage, setStudentsPage] = useState(1);

  useEffect(() => {
    setPaymentsPage(1);
    setStudentsPage(1);
  }, [
    search,
    classFilter,
    methodFilter,
    statusFilter,
    dateFrom,
    dateTo,
    sortBy,
    studentSortBy,
    pageSize,
  ]);

  const { data: allStudents = [] } = useQuery({
    queryKey: ["students"],
    queryFn: async () =>
      (await supabase.from("students").select("*, classes(name, year)").order("full_name")).data ??
      [],
  });
  const yearStudents = allStudents.filter((s: any) => s.classes?.year === currentYear);
  const studentIds = new Set(yearStudents.map((s: any) => s.id));

  const classOptions = Array.from(
    new Map(
      yearStudents
        .filter((s: any) => s.classes?.name)
        .map((s: any) => [s.class_id, s.classes.name]),
    ).entries(),
  ).sort((a, b) => String(a[1]).localeCompare(String(b[1])));

  const { data: allPayments = [] } = useQuery({
    queryKey: ["payments"],
    queryFn: async () =>
      (
        await supabase
          .from("student_payments")
          .select("*, students(full_name, matricule, tuition_fee, class_id, classes(name, year))")
          .order("payment_date", { ascending: false })
      ).data ?? [],
  });
  const allYearPayments = allPayments.filter((p: any) => studentIds.has(p.student_id));

  const matchesFilters = (p: any) => {
    if (search && !p.students?.full_name?.toLowerCase().includes(search.toLowerCase()))
      return false;
    if (classFilter !== "all" && p.students?.class_id !== classFilter) return false;
    if (methodFilter !== "all" && p.method !== methodFilter) return false;
    if (dateFrom && p.payment_date < dateFrom) return false;
    if (dateTo && p.payment_date > dateTo) return false;
    return true;
  };

  const payments = allYearPayments
    .filter(matchesFilters)
    .slice()
    .sort((a: any, b: any) => {
      switch (sortBy) {
        case "date_asc":
          return a.payment_date.localeCompare(b.payment_date);
        case "amount_desc":
          return Number(b.amount) - Number(a.amount);
        case "amount_asc":
          return Number(a.amount) - Number(b.amount);
        case "name_asc":
          return (a.students?.full_name ?? "").localeCompare(b.students?.full_name ?? "");
        default:
          return b.payment_date.localeCompare(a.payment_date);
      }
    });

  const students = yearStudents;

  const printReceipt = (p: any) => {
    printBulletin({
      title: `Reçu de paiement N° ${p.id.slice(0, 8).toUpperCase()}`,
      student: p.students?.full_name,
      classe: p.students?.classes?.name,
      headerRight: `Montant : ${formatMoney(p.amount, sym)}`,
      columns: ["Date", "Méthode", "Référence", "Montant"],
      rows: [[p.payment_date, p.method, p.reference || "—", formatMoney(p.amount, sym)]],
      footer: `Reçu pour la somme de ${formatMoney(p.amount, sym)}`,
    });
  };

  // Bulletin de situation par élève (utilise tous les paiements de l'année, pas filtrés)
  const studentSummary = students
    .filter((s: any) => {
      if (search && !s.full_name?.toLowerCase().includes(search.toLowerCase())) return false;
      if (classFilter !== "all" && s.class_id !== classFilter) return false;
      return true;
    })
    .map((s: any) => {
      const paid = allYearPayments
        .filter((p: any) => p.student_id === s.id)
        .reduce((a: number, p: any) => a + Number(p.amount), 0);
      return { ...s, paid, balance: Number(s.tuition_fee) - paid };
    })
    .filter((s: any) => {
      if (statusFilter === "paid") return s.balance <= 0;
      if (statusFilter === "partial") return s.paid > 0 && s.balance > 0;
      if (statusFilter === "unpaid") return s.paid === 0;
      return true;
    })
    .sort((a: any, b: any) => {
      switch (studentSortBy) {
        case "name_desc":
          return b.full_name.localeCompare(a.full_name);
        case "balance_desc":
          return b.balance - a.balance;
        case "balance_asc":
          return a.balance - b.balance;
        case "paid_desc":
          return b.paid - a.paid;
        case "class_asc":
          return (
            (a.classes?.name ?? "").localeCompare(b.classes?.name ?? "") ||
            a.full_name.localeCompare(b.full_name)
          );
        default:
          return a.full_name.localeCompare(b.full_name);
      }
    });

  const totalCollected = payments.reduce((a: number, p: any) => a + Number(p.amount), 0);

  // Pagination
  const paymentsTotalPages = Math.max(1, Math.ceil(payments.length / pageSize));
  const studentsTotalPages = Math.max(1, Math.ceil(studentSummary.length / pageSize));
  const paginatedPayments = payments.slice((paymentsPage - 1) * pageSize, paymentsPage * pageSize);
  const paginatedStudents = studentSummary.slice(
    (studentsPage - 1) * pageSize,
    studentsPage * pageSize,
  );

  const Pager = ({ page, totalPages, onChange, total }: any) => (
    <div className="flex items-center justify-between gap-2 px-4 py-3 border-t bg-muted/30 text-xs">
      <span className="text-muted-foreground">
        {total === 0 ? "0" : `${(page - 1) * pageSize + 1}-${Math.min(page * pageSize, total)}`} /{" "}
        {total}
      </span>
      <div className="flex items-center gap-1">
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <span className="px-2 font-medium">
          {page} / {totalPages}
        </span>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
  const totalDue = studentSummary.reduce((a: number, s: any) => a + Math.max(0, s.balance), 0);

  const resetFilters = () => {
    setSearch("");
    setClassFilter("all");
    setMethodFilter("all");
    setStatusFilter("all");
    setDateFrom("");
    setDateTo("");
    setSortBy("date_desc");
    setStudentSortBy("name_asc");
  };
  const hasActiveFilters =
    search ||
    classFilter !== "all" ||
    methodFilter !== "all" ||
    statusFilter !== "all" ||
    dateFrom ||
    dateTo;

  const exportPaymentsXLSX = () => {
    if (!payments.length) return toast.error("Aucun paiement à exporter.");
    const methodLabel: Record<string, string> = {
      cash: "Espèces",
      card: "Carte",
      transfer: "Virement",
      check: "Chèque",
    };
    const rows = payments.map((p: any) => ({
      Date: p.payment_date,
      Élève: p.students?.full_name ?? "",
      Matricule: p.students?.matricule ?? "",
      Classe: p.students?.classes?.name ?? "",
      Méthode: methodLabel[p.method] ?? p.method,
      Référence: p.reference ?? "",
      Montant: Number(p.amount),
      Notes: p.notes ?? "",
    }));
    const summary = studentSummary.map((s: any) => ({
      Élève: s.full_name,
      Classe: s.classes?.name ?? "",
      "Frais (scolarité)": Number(s.tuition_fee ?? 0),
      "Total payé": Number(s.paid),
      "Solde restant": Number(s.balance),
    }));
    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(safeSheetRows(rows));
    const ws2 = XLSX.utils.json_to_sheet(safeSheetRows(summary));
    XLSX.utils.book_append_sheet(wb, ws1, "Paiements");
    XLSX.utils.book_append_sheet(wb, ws2, "Situation élèves");
    XLSX.writeFile(wb, `paiements-${currentYear}.xlsx`);
    toast.success("Export Excel généré");
  };

  const printStatement = (s: any) => {
    const ps = payments.filter((p: any) => p.student_id === s.id);
    printBulletin({
      title: "Bulletin de paiement de scolarité",
      student: s.full_name,
      classe: s.classes?.name,
      meta: {
        "Année scolaire :": currentYear,
        "Frais de scolarité :": formatMoney(s.tuition_fee, sym),
        "Total payé :": formatMoney(s.paid, sym),
        "Solde restant :": formatMoney(s.balance, sym),
      },
      columns: ["Date", "Méthode", "Référence", "Montant"],
      rows: ps.map((p: any) => [
        p.payment_date,
        p.method,
        p.reference || "—",
        formatMoney(p.amount, sym),
      ]),
      footer: `Solde : ${formatMoney(s.balance, sym)}`,
    });
  };

  const printInvoice = (s: any) => {
    const ps = payments
      .filter((p: any) => p.student_id === s.id)
      .slice()
      .sort((a: any, b: any) => a.payment_date.localeCompare(b.payment_date));
    if (ps.length === 0) return toast.error("Aucun paiement à facturer pour cet élève.");
    const invoiceNo = `FACT-${currentYear.replace("-", "")}-${s.id.slice(0, 6).toUpperCase()}`;
    const today = new Date().toLocaleDateString("fr-FR");
    const total = ps.reduce((a: number, p: any) => a + Number(p.amount), 0);
    printBulletin({
      title: `Facture N° ${invoiceNo}`,
      student: s.full_name,
      classe: s.classes?.name,
      headerRight: `Date d'émission : ${today}`,
      meta: {
        "Année scolaire :": currentYear,
        "Frais de scolarité :": formatMoney(s.tuition_fee, sym),
        "Total facturé :": formatMoney(total, sym),
        "Solde restant :": formatMoney(Number(s.tuition_fee) - total, sym),
      },
      columns: ["#", "Date", "Désignation", "Méthode", "Référence", "Montant"],
      rows: ps.map((p: any, i: number) => [
        i + 1,
        p.payment_date,
        p.notes || `Paiement de scolarité ${currentYear}`,
        p.method,
        p.reference || "—",
        formatMoney(p.amount, sym),
      ]),
      footer: `Total facturé : ${formatMoney(total, sym)}`,
    });
  };

  if (!canView) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <h2 className="text-lg font-semibold">Accès refusé</h2>
        <p className="text-sm text-muted-foreground mt-2">
          Vous n'avez pas l'autorisation d'accéder à la page Paiements scolarité.
        </p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Paiements de scolarité"
        description={`Année scolaire ${currentYear}`}
        action={
          canEdit && (
            <PayDialog
              students={students}
              currencyLabel={sym}
              onDone={() => qc.invalidateQueries({ queryKey: ["payments"] })}
            />
          )
        }
      />

      <div className="bg-card rounded-2xl border border-border p-4 mb-6 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="relative">
            <Search className="size-4 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Rechercher un élève..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select value={classFilter} onValueChange={setClassFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Classe" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes les classes</SelectItem>
              {classOptions.map(([id, name]) => (
                <SelectItem key={id as string} value={id as string}>
                  {name as string}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={methodFilter} onValueChange={setMethodFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Méthode" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes les méthodes</SelectItem>
              <SelectItem value="cash">Espèces</SelectItem>
              <SelectItem value="card">Carte</SelectItem>
              <SelectItem value="transfer">Virement</SelectItem>
              <SelectItem value="check">Chèque</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Statut" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les statuts</SelectItem>
              <SelectItem value="paid">Soldés</SelectItem>
              <SelectItem value="partial">Partiels</SelectItem>
              <SelectItem value="unpaid">Non payés</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div>
            <Label className="text-xs text-muted-foreground">Du</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Au</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Trier paiements</Label>
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date_desc">Date (récent)</SelectItem>
                <SelectItem value="date_asc">Date (ancien)</SelectItem>
                <SelectItem value="amount_desc">Montant ↓</SelectItem>
                <SelectItem value="amount_asc">Montant ↑</SelectItem>
                <SelectItem value="name_asc">Nom A→Z</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Trier élèves</Label>
            <Select value={studentSortBy} onValueChange={setStudentSortBy}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name_asc">Nom A→Z</SelectItem>
                <SelectItem value="name_desc">Nom Z→A</SelectItem>
                <SelectItem value="class_asc">Par classe</SelectItem>
                <SelectItem value="balance_desc">Solde dû ↓</SelectItem>
                <SelectItem value="balance_asc">Solde dû ↑</SelectItem>
                <SelectItem value="paid_desc">Plus payé</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
          <div className="flex flex-wrap gap-3">
            <span>
              <b className="text-foreground">{payments.length}</b> paiement(s)
            </span>
            <span>
              Encaissé : <b className="text-emerald-600">{formatMoney(totalCollected, sym)}</b>
            </span>
            <span>
              Reste à recouvrer : <b className="text-destructive">{formatMoney(totalDue, sym)}</b>
            </span>
            <span>
              <b className="text-foreground">{studentSummary.length}</b> élève(s)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Label className="text-xs">Par page</Label>
            <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
              <SelectTrigger className="h-7 w-20 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[10, 20, 50, 100].map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" variant="outline" onClick={exportPaymentsXLSX}>
              <FileSpreadsheet className="size-3" /> Excel
            </Button>
            {canEdit && <PaymentRemindersDialog studentSummary={studentSummary} />}
            {hasActiveFilters && (
              <Button size="sm" variant="ghost" onClick={resetFilters}>
                <X className="size-3" /> Réinitialiser
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-card rounded-2xl border border-border overflow-hidden">
          <div className="p-4 border-b font-semibold flex items-center justify-between">
            <span>Paiements</span>
            <span className="text-xs font-normal text-muted-foreground">
              {payments.length} résultat(s)
            </span>
          </div>
          {paginatedPayments.map((p: any) => (
            <div
              key={p.id}
              className="px-4 py-3 border-b last:border-0 flex items-center justify-between text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium truncate">
                  {p.students?.full_name}
                  <span className="ml-2 text-xs text-muted-foreground font-mono">
                    #
                    {p.students?.matricule ||
                      String(p.students?.id || p.student_id || "")
                        .slice(0, 8)
                        .toUpperCase()}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {p.payment_date} · {p.method}
                  {p.students?.classes?.name ? ` · ${p.students.classes.name}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <span className="font-semibold mr-2">{formatMoney(p.amount, sym)}</span>
                <Button size="icon" variant="ghost" onClick={() => printReceipt(p)}>
                  <Receipt className="size-4" />
                </Button>
                {canEdit && (
                  <>
                    <Button size="icon" variant="ghost" onClick={() => setEditing(p)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={async () => {
                        if (
                          !(await askConfirm({
                            description: "Supprimer ce paiement ? Cette action est irréversible.",
                          }))
                        )
                          return;
                        const { error } = await supabase
                          .from("student_payments")
                          .delete()
                          .eq("id", p.id);
                        if (error) return toast.error(error.message);
                        qc.invalidateQueries({ queryKey: ["payments"] });
                      }}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
          {payments.length === 0 && (
            <div className="text-center py-8 text-muted-foreground text-sm">Aucun paiement.</div>
          )}
          {payments.length > 0 && (
            <Pager
              page={paymentsPage}
              totalPages={paymentsTotalPages}
              onChange={setPaymentsPage}
              total={payments.length}
            />
          )}
        </div>

        <div className="bg-card rounded-2xl border border-border overflow-hidden">
          <div className="p-4 border-b font-semibold flex items-center justify-between">
            <span>Situation par élève</span>
            <span className="text-xs font-normal text-muted-foreground">
              {studentSummary.length} résultat(s)
            </span>
          </div>
          {paginatedStudents.map((s: any) => (
            <div
              key={s.id}
              className="px-4 py-3 border-b last:border-0 flex items-center justify-between text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium truncate">
                  {s.full_name}
                  <span className="ml-2 text-xs text-muted-foreground font-mono">
                    #{s.matricule || String(s.id).slice(0, 8).toUpperCase()}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {s.classes?.name ? `${s.classes.name} · ` : ""}Payé {formatMoney(s.paid, sym)} /{" "}
                  {formatMoney(s.tuition_fee, sym)}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <span
                  className={`font-semibold mr-1 ${s.balance > 0 ? "text-destructive" : "text-emerald-600"}`}
                >
                  {s.balance > 0 ? `Reste ${formatMoney(s.balance, sym)}` : "Soldé"}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  title="Échéancier"
                  onClick={() => setInstallmentsFor(s)}
                >
                  <CalendarClock className="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  title="Bulletin de situation"
                  onClick={() => printStatement(s)}
                >
                  <Receipt className="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  title="Facture des paiements"
                  onClick={() => printInvoice(s)}
                >
                  <FileText className="size-4" />
                </Button>
              </div>
            </div>
          ))}
          {studentSummary.length === 0 && (
            <div className="text-center py-8 text-muted-foreground text-sm">Aucun élève.</div>
          )}
          {studentSummary.length > 0 && (
            <Pager
              page={studentsPage}
              totalPages={studentsTotalPages}
              onChange={setStudentsPage}
              total={studentSummary.length}
            />
          )}
        </div>
      </div>

      {editing && (
        <PayDialog
          students={students}
          currencyLabel={sym}
          editing={editing}
          open={!!editing}
          onOpenChange={(o: boolean) => !o && setEditing(null)}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ["payments"] });
            setEditing(null);
          }}
        />
      )}
      {installmentsFor && (
        <InstallmentsDialog
          open={!!installmentsFor}
          onOpenChange={(o) => !o && setInstallmentsFor(null)}
          student={installmentsFor}
          currencySymbol={sym}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}
