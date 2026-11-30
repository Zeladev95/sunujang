import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FormDialog, PageHeader } from "@/components/FormDialog";
import { SignedImg } from "@/components/SignedImg";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import {
  Trash2,
  Pencil,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Printer,
  FileSpreadsheet,
  FileDown,
  Search,
  X,
} from "lucide-react";
import { printBulletin } from "@/lib/print";
import * as XLSX from "xlsx";
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppSettings, formatMoney } from "@/lib/app-settings";
import { Pager } from "@/components/Pager";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PhotoUploader } from "@/components/PhotoUploader";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_app/students")({
  component: StudentsPage,
});

const EMPTY_STUDENT = {
  full_name: "",
  matricule: "",
  birth_date: "",
  birth_place: "",
  nationality: "",
  gender: "",
  photo_url: "",
  class_id: "",
  status: "actif",
  is_repeater: false,
  regime: "",
  scholarship_pct: 0,
  previous_school: "",
  tuition_fee: 0,
  father_name: "",
  mother_name: "",
  father_profession: "",
  mother_profession: "",
  phone_primary: "",
  phone_secondary: "",
  parent_email: "",
  parent_user_id: "",
  emergency_contact_name: "",
  emergency_contact_phone: "",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{children}</div>
    </div>
  );
}

function Field({
  label,
  children,
  full,
}: {
  label: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

function StudentDialog({ classes, parents, onDone, editing, open: openProp, onOpenChange }: any) {
  const [openInner, setOpenInner] = useState(false);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : openInner;
  const setOpen = (o: boolean) => {
    if (!isControlled) setOpenInner(o);
    onOpenChange?.(o);
  };
  const [v, setV] = useState<any>(EMPTY_STUDENT);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      const e = editing ?? {};
      setV({
        ...EMPTY_STUDENT,
        ...Object.fromEntries(
          Object.keys(EMPTY_STUDENT).map((k) => [k, e[k] ?? (EMPTY_STUDENT as any)[k]]),
        ),
      });
    }
  }, [open, editing]);

  const set = (patch: any) => setV((prev: any) => ({ ...prev, ...patch }));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
          <Button>
            <Plus className="size-4" />
            Nouvel élève
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Modifier l'élève" : "Nouvel élève"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const payload: any = { ...v };
            // Nettoyage : champs vides → null/suppression
            ["class_id", "birth_date", "gender", "regime", "contract_end_date"].forEach((k) => {
              if (!payload[k]) delete payload[k];
            });
            [
              "matricule",
              "birth_place",
              "nationality",
              "photo_url",
              "father_name",
              "mother_name",
              "father_profession",
              "mother_profession",
              "phone_primary",
              "phone_secondary",
              "parent_email",
              "emergency_contact_name",
              "emergency_contact_phone",
              "previous_school",
            ].forEach((k) => {
              if (payload[k] === "") payload[k] = null;
            });
            payload.parent_user_id = payload.parent_user_id || null;
            payload.tuition_fee = Number(payload.tuition_fee || 0);
            payload.scholarship_pct = Number(payload.scholarship_pct || 0);
            const { error } = editing
              ? await supabase.from("students").update(payload).eq("id", editing.id)
              : await supabase.from("students").insert(payload);
            setBusy(false);
            if (error) return toast.error(error.message);
            toast.success(editing ? "Élève modifié" : "Élève ajouté");
            setOpen(false);
            onDone();
          }}
        >
          <Section title="Identité">
            <Field label="Photo" full>
              <PhotoUploader
                value={v.photo_url}
                onChange={(url) => set({ photo_url: url ?? "" })}
                folder="students"
                fallback={v.full_name || "EL"}
              />
            </Field>
            <Field label="Nom complet *">
              <Input
                required
                value={v.full_name}
                onChange={(e) => set({ full_name: e.target.value })}
              />
            </Field>
            <Field label="Matricule">
              <Input
                value={v.matricule}
                onChange={(e) => set({ matricule: e.target.value })}
                placeholder="ex. 2025-0042"
              />
            </Field>
            <Field label="Sexe">
              <Select
                value={v.gender || "__none__"}
                onValueChange={(val) => set({ gender: val === "__none__" ? "" : val })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Non précisé —</SelectItem>
                  <SelectItem value="M">Masculin</SelectItem>
                  <SelectItem value="F">Féminin</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Date de naissance">
              <Input
                type="date"
                value={v.birth_date}
                onChange={(e) => set({ birth_date: e.target.value })}
              />
            </Field>
            <Field label="Lieu de naissance">
              <Input value={v.birth_place} onChange={(e) => set({ birth_place: e.target.value })} />
            </Field>
            <Field label="Nationalité">
              <Input value={v.nationality} onChange={(e) => set({ nationality: e.target.value })} />
            </Field>
          </Section>

          <Section title="Scolarité">
            <Field label="Classe">
              <Select value={v.class_id} onValueChange={(val) => set({ class_id: val })}>
                <SelectTrigger>
                  <SelectValue placeholder="Choisir une classe" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Statut">
              <Select value={v.status} onValueChange={(val) => set({ status: val })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="actif">Actif</SelectItem>
                  <SelectItem value="transfere">Transféré</SelectItem>
                  <SelectItem value="diplome">Diplômé</SelectItem>
                  <SelectItem value="abandonne">Abandonné</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Régime">
              <Select
                value={v.regime || "__none__"}
                onValueChange={(val) => set({ regime: val === "__none__" ? "" : val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Non précisé —</SelectItem>
                  <SelectItem value="externe">Externe</SelectItem>
                  <SelectItem value="demi-pensionnaire">Demi-pensionnaire</SelectItem>
                  <SelectItem value="interne">Interne</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Redoublant">
              <Select
                value={v.is_repeater ? "yes" : "no"}
                onValueChange={(val) => set({ is_repeater: val === "yes" })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="no">Non</SelectItem>
                  <SelectItem value="yes">Oui</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Bourse (%)">
              <Input
                type="number"
                min="0"
                max="100"
                step="1"
                value={v.scholarship_pct}
                onChange={(e) => set({ scholarship_pct: Number(e.target.value) })}
              />
            </Field>
            <Field label="Frais de scolarité">
              <Input
                type="number"
                step="0.01"
                value={v.tuition_fee}
                onChange={(e) => set({ tuition_fee: Number(e.target.value) })}
              />
            </Field>
            <Field label="École précédente" full>
              <Input
                value={v.previous_school}
                onChange={(e) => set({ previous_school: e.target.value })}
              />
            </Field>
          </Section>

          <Section title="Parents & contacts">
            <Field label="Nom du père">
              <Input value={v.father_name} onChange={(e) => set({ father_name: e.target.value })} />
            </Field>
            <Field label="Profession du père">
              <Input
                value={v.father_profession}
                onChange={(e) => set({ father_profession: e.target.value })}
              />
            </Field>
            <Field label="Nom de la mère">
              <Input value={v.mother_name} onChange={(e) => set({ mother_name: e.target.value })} />
            </Field>
            <Field label="Profession de la mère">
              <Input
                value={v.mother_profession}
                onChange={(e) => set({ mother_profession: e.target.value })}
              />
            </Field>
            <Field label="Téléphone principal">
              <Input
                type="tel"
                value={v.phone_primary}
                onChange={(e) => set({ phone_primary: e.target.value })}
              />
            </Field>
            <Field label="Téléphone secondaire">
              <Input
                type="tel"
                value={v.phone_secondary}
                onChange={(e) => set({ phone_secondary: e.target.value })}
              />
            </Field>
            <Field label="Email du tuteur" full>
              <Input
                type="email"
                value={v.parent_email}
                onChange={(e) => set({ parent_email: e.target.value })}
              />
            </Field>
            <Field label="Compte parent lié (accès aux notes)" full>
              <Select
                value={v.parent_user_id || "__none__"}
                onValueChange={(val) => set({ parent_user_id: val === "__none__" ? "" : val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Aucun" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Aucun —</SelectItem>
                  {parents.map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.full_name || p.email || p.id.slice(0, 8)}
                      {p.email ? ` (${p.email})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </Section>

          <Section title="Contact d'urgence">
            <Field label="Nom">
              <Input
                value={v.emergency_contact_name}
                onChange={(e) => set({ emergency_contact_name: e.target.value })}
              />
            </Field>
            <Field label="Téléphone">
              <Input
                type="tel"
                value={v.emergency_contact_phone}
                onChange={(e) => set({ emergency_contact_phone: e.target.value })}
              />
            </Field>
          </Section>

          <DialogFooter>
            <Button type="submit" disabled={busy}>
              {busy ? "..." : editing ? "Mettre à jour" : "Enregistrer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function StudentsPage() {
  const { hasRole, roles } = useAuth();
  const qc = useQueryClient();
  const isAdmin = hasRole("admin");
  const isParentOnly =
    roles.includes("parent") &&
    !roles.includes("admin") &&
    !roles.includes("teacher") &&
    !roles.includes("accountant");
  const settings = useAppSettings();
  const currentYear = settings.academic_year;
  const [editing, setEditing] = useState<any>(null);
  const [toDelete, setToDelete] = useState<any>(null);
  const [deleting, setDeleting] = useState(false);

  const { data: classes = [] } = useQuery({
    queryKey: ["classes"],
    queryFn: async () => (await supabase.from("classes").select("*").order("name")).data ?? [],
  });
  const [selectedYear, setSelectedYear] = useState<string>("");
  const viewYear = selectedYear || currentYear;
  const years = [...new Set(classes.map((c: any) => c.year).filter(Boolean))].sort() as string[];
  const yearClasses = classes.filter((c: any) => c.year === viewYear);
  const yearClassIds = new Set(yearClasses.map((c: any) => c.id));
  const classById = new Map(classes.map((c: any) => [c.id, c]));

  const { data: promoMoves = [] } = useQuery({
    queryKey: ["promotion-moves"],
    queryFn: async () =>
      (
        await supabase
          .from("promotion_moves")
          .select(
            "student_id, from_class_id, to_class_id, promotion_batches!inner(from_year, to_year)",
          )
      ).data ?? [],
  });
  const movesByStudent = new Map<string, any[]>();
  for (const m of promoMoves as any[]) {
    const list = movesByStudent.get(m.student_id) ?? [];
    list.push(m);
    movesByStudent.set(m.student_id, list);
  }
  for (const list of movesByStudent.values())
    list.sort((a, b) =>
      String(a.promotion_batches?.from_year ?? "").localeCompare(
        String(b.promotion_batches?.from_year ?? ""),
      ),
    );
  // Classe effective de l'élève pour l'année affichée (figée par l'historique des passages)
  const effectiveClassId = (s: any): string | null => {
    const moves = movesByStudent.get(s.id);
    if (!moves?.length) return s.class_id ?? null;
    const fromYear = moves.find((m) => m.promotion_batches?.from_year === viewYear);
    if (fromYear) return fromYear.from_class_id;
    const toYears = moves.filter((m) => m.promotion_batches?.to_year === viewYear);
    if (toYears.length) return toYears[toYears.length - 1].to_class_id;
    const first = moves[0];
    if (first.promotion_batches?.from_year && String(first.promotion_batches.from_year) > viewYear)
      return first.from_class_id;
    return s.class_id ?? null;
  };
  const classNameOf = (s: any): string => {
    const cid = effectiveClassId(s);
    return (cid ? classById.get(cid)?.name : null) ?? s.classes?.name ?? "—";
  };

  const { data: allStudents = [], isPending: studentsPending } = useQuery({
    queryKey: ["students"],
    queryFn: async () =>
      (await supabase.from("students").select("*, classes(name, year)").order("full_name")).data ??
      [],
  });
  const students = allStudents.filter((s: any) => {
    const cid = effectiveClassId(s);
    return cid && yearClassIds.has(cid);
  });

  const { data: parents = [] } = useQuery({
    queryKey: ["profiles"],
    queryFn: async () =>
      (await supabase.from("profiles").select("id, full_name, email").order("full_name")).data ??
      [],
  });

  type SortKey = "full_name" | "class" | "birth_date" | "tuition_fee";
  const [sortKey, setSortKey] = useState<SortKey>("full_name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else {
      setSortKey(k);
      setSortDir("asc");
    }
  };
  const SortIcon = ({ k }: { k: SortKey }) =>
    sortKey !== k ? (
      <ArrowUpDown className="size-3 inline opacity-40" />
    ) : sortDir === "asc" ? (
      <ArrowUp className="size-3 inline" />
    ) : (
      <ArrowDown className="size-3 inline" />
    );

  const sorted = [...students].sort((a: any, b: any) => {
    const dir = sortDir === "asc" ? 1 : -1;
    const get = (x: any) => {
      switch (sortKey) {
        case "class":
          return classNameOf(x);
        case "birth_date":
          return x.birth_date ?? "";
        case "tuition_fee":
          return Number(x.tuition_fee ?? 0);
        default:
          return x.full_name ?? "";
      }
    };
    const va = get(a),
      vb = get(b);
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
    return String(va).localeCompare(String(vb), "fr") * dir;
  });

  const SortHead = ({ k, label }: { k: SortKey; label: string }) => (
    <TableHead>
      <button
        className="flex items-center gap-1 hover:text-foreground"
        onClick={() => toggleSort(k)}
      >
        {label} <SortIcon k={k} />
      </button>
    </TableHead>
  );

  const [printClassId, setPrintClassId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  useEffect(() => {
    setPage(1);
  }, [sortKey, sortDir, printClassId, pageSize, searchQuery, students.length]);

  const q = searchQuery.trim().toLowerCase();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const matches = (s: any) => {
    if (!q) return true;
    const haystack = [
      s.full_name,
      classNameOf(s),
      s.matricule,
      s.id,
      s.id?.slice(0, 8),
      s.birth_date,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return q.split(/\s+/).every((token) => haystack.includes(token));
  };

  const visible = sorted.filter(
    (s: any) =>
      (printClassId === "all" || effectiveClassId(s) === printClassId) &&
      (statusFilter === "all" || (s.status || "actif") === statusFilter) &&
      matches(s),
  );
  const paginated = visible.slice((page - 1) * pageSize, page * pageSize);

  const statusLbl: Record<string, string> = {
    actif: "Actif",
    transfere: "Transféré",
    diplome: "Diplômé",
    abandonne: "Abandonné",
  };
  const sexLbl = (g?: string) => (g === "M" ? "M" : g === "F" ? "F" : "—");

  const printList = () => {
    const cls = printClassId === "all" ? null : yearClasses.find((c: any) => c.id === printClassId);
    const list = visible;
    printBulletin({
      title: cls ? `Liste des élèves — ${cls.name}` : "Liste des élèves",
      headerRight: `Année ${viewYear}`,
      classe: cls?.name,
      columns: [
        "#",
        "Matricule",
        "Nom",
        "Sexe",
        "Classe",
        "Naissance",
        "Statut",
        "Parent",
        "Téléphone",
        "Frais",
      ],
      rows: list.map((s: any, i: number) => [
        i + 1,
        s.matricule ?? "—",
        s.full_name,
        sexLbl(s.gender),
        classNameOf(s),
        s.birth_date ?? "—",
        statusLbl[s.status ?? "actif"] ?? s.status ?? "—",
        s.father_name || s.mother_name || "—",
        s.phone_primary ?? s.phone_secondary ?? "—",
        formatMoney(s.tuition_fee, settings.currency_symbol),
      ]),
      footer: `Total : ${list.length} élève(s)`,
      format: "A4",
      orientation: "landscape",
    });
  };

  const filteredForExport = () => {
    const cls = printClassId === "all" ? null : yearClasses.find((c: any) => c.id === printClassId);
    const list = visible;
    const fileBase = `eleves_${cls ? cls.name.replace(/\s+/g, "-") : "tous"}_${viewYear}`;
    const rows = list.map((s: any, i: number) => ({
      "#": i + 1,
      Matricule: s.matricule ?? "",
      Nom: s.full_name,
      Sexe: sexLbl(s.gender),
      Classe: classNameOf(s),
      Naissance: s.birth_date ?? "",
      "Lieu naissance": s.birth_place ?? "",
      Nationalité: s.nationality ?? "",
      Statut: statusLbl[s.status ?? "actif"] ?? s.status ?? "",
      Redoublant: s.is_repeater ? "Oui" : "Non",
      Régime: s.regime ?? "",
      "Bourse %": Number(s.scholarship_pct ?? 0),
      "École précédente": s.previous_school ?? "",
      Père: s.father_name ?? "",
      "Profession père": s.father_profession ?? "",
      Mère: s.mother_name ?? "",
      "Profession mère": s.mother_profession ?? "",
      "Téléphone 1": s.phone_primary ?? "",
      "Téléphone 2": s.phone_secondary ?? "",
      "Email parent": s.parent_email ?? "",
      "Contact urgence": s.emergency_contact_name ?? "",
      "Tél. urgence": s.emergency_contact_phone ?? "",
      Frais: Number(s.tuition_fee ?? 0),
    }));
    return { rows, fileBase, cls };
  };

  const exportCSV = () => {
    const { rows, fileBase } = filteredForExport();
    if (!rows.length) return toast.error("Aucun élève à exporter.");
    const ws = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(ws, { FS: ";" });
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileBase}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Export CSV généré");
  };

  const exportXLSX = () => {
    const { rows, fileBase, cls } = filteredForExport();
    if (!rows.length) return toast.error("Aucun élève à exporter.");
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, (cls?.name || "Élèves").slice(0, 31));
    XLSX.writeFile(wb, `${fileBase}.xlsx`);
    toast.success("Export Excel généré");
  };

  if (isParentOnly) {
    return (
      <div className="p-6 text-muted-foreground">
        Accès refusé. Cette page n'est pas disponible pour votre rôle.
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Élèves"
        description={`Année scolaire ${viewYear}`}
        action={
          isAdmin && (
            <StudentDialog
              classes={yearClasses}
              parents={parents}
              onDone={() => qc.invalidateQueries({ queryKey: ["students"] })}
            />
          )
        }
      />
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="size-4 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="Rechercher (nom, classe, ID...)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 pr-8 h-9"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Effacer"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <Label className="text-sm">Année :</Label>
        <Select
          value={viewYear}
          onValueChange={(v) => {
            setSelectedYear(v);
            setPrintClassId("all");
          }}
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {years.map((y) => (
              <SelectItem key={y} value={y}>
                {y}
                {y === currentYear ? " (en cours)" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Label className="text-sm">Classe :</Label>
        <Select value={printClassId} onValueChange={setPrintClassId}>
          <SelectTrigger className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les classes</SelectItem>
            {yearClasses.map((c: any) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous statuts</SelectItem>
            <SelectItem value="actif">Actif</SelectItem>
            <SelectItem value="transfere">Transféré</SelectItem>
            <SelectItem value="diplome">Diplômé</SelectItem>
            <SelectItem value="abandonne">Abandonné</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={printList}>
          <Printer className="size-4" /> Imprimer
        </Button>
        <Button variant="outline" onClick={exportCSV}>
          <FileDown className="size-4" /> CSV
        </Button>
        <Button variant="outline" onClick={exportXLSX}>
          <FileSpreadsheet className="size-4" /> Excel
        </Button>
      </div>
      <div className="bg-card rounded-2xl border border-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead></TableHead>
              <SortHead k="full_name" label="Nom" />
              <TableHead>Matricule</TableHead>
              <SortHead k="class" label="Classe" />
              <TableHead>Statut</TableHead>
              <SortHead k="birth_date" label="Naissance" />
              <SortHead k="tuition_fee" label="Frais" />
              {isAdmin && <TableHead></TableHead>}
            </TableRow>
          </TableHeader>
          {studentsPending ? (
            <TableSkeleton columns={isAdmin ? 8 : 7} rows={6} />
          ) : (
            <TableBody>
              {paginated.map((s: any) => {
                const initials = (s.full_name || "?")
                  .split(" ")
                  .map((p: string) => p[0])
                  .filter(Boolean)
                  .slice(0, 2)
                  .join("")
                  .toUpperCase();
                const statusVariant: Record<
                  string,
                  "default" | "secondary" | "outline" | "destructive"
                > = {
                  actif: "default",
                  transfere: "secondary",
                  diplome: "outline",
                  abandonne: "destructive",
                };
                const statusLabel: Record<string, string> = {
                  actif: "Actif",
                  transfere: "Transféré",
                  diplome: "Diplômé",
                  abandonne: "Abandonné",
                };
                const st = s.status || "actif";
                return (
                  <TableRow key={s.id}>
                    <TableCell>
                      <div className="size-9 rounded-full overflow-hidden bg-muted flex items-center justify-center text-xs font-semibold text-muted-foreground border border-border">
                        {s.photo_url ? (
                          <SignedImg
                            src={s.photo_url}
                            alt={s.full_name}
                            className="size-full object-cover"
                          />
                        ) : (
                          initials
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">{s.full_name}</TableCell>
                    <TableCell className="font-mono text-xs">{s.matricule ?? "—"}</TableCell>
                    <TableCell>{classNameOf(s)}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[st] ?? "default"}>
                        {statusLabel[st] ?? st}
                      </Badge>
                    </TableCell>
                    <TableCell>{s.birth_date ?? "—"}</TableCell>
                    <TableCell>{formatMoney(s.tuition_fee, settings.currency_symbol)}</TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" onClick={() => setEditing(s)}>
                          <Pencil className="size-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => setToDelete(s)}>
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
              {visible.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                    Aucun élève.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          )}
        </Table>
        {visible.length > 0 && (
          <Pager
            page={page}
            pageSize={pageSize}
            total={visible.length}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        )}
      </div>

      {editing && (
        <StudentDialog
          classes={yearClasses}
          parents={parents}
          editing={editing}
          open={!!editing}
          onOpenChange={(o: boolean) => !o && setEditing(null)}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ["students"] });
            setEditing(null);
          }}
        />
      )}

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && !deleting && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-destructive/10 ring-8 ring-destructive/5">
              <Trash2 className="size-6 text-destructive" />
            </div>
            <AlertDialogTitle className="text-center">Supprimer cet élève ?</AlertDialogTitle>
            <AlertDialogDescription className="text-center">
              Vous êtes sur le point de supprimer{" "}
              <span className="font-semibold text-foreground">{toDelete?.full_name}</span>. Cette
              action est <span className="font-semibold text-destructive">irréversible</span> et
              toutes les données associées seront définitivement perdues.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center">
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async (e) => {
                e.preventDefault();
                if (!toDelete) return;
                setDeleting(true);
                const { error } = await supabase.from("students").delete().eq("id", toDelete.id);
                setDeleting(false);
                if (error) return toast.error(error.message);
                toast.success("Élève supprimé");
                qc.invalidateQueries({ queryKey: ["students"] });
                setToDelete(null);
              }}
            >
              {deleting ? "Suppression..." : "Supprimer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
