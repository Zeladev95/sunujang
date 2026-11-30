import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Trash2, Pencil, Search, X, Users, BookOpen, Plus, Printer, Download } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Pager } from "@/components/Pager";
import { TeacherClassesDialog } from "@/components/TeacherClassesDialog";
import { TeacherSubjectsDialog } from "@/components/TeacherSubjectsDialog";
import { useAppSettings, formatMoney } from "@/lib/app-settings";
import { PhotoUploader } from "@/components/PhotoUploader";
import { printBulletin } from "@/lib/print";
import * as XLSX from "xlsx";
import { useConfirm } from "@/lib/confirm";

export const Route = createFileRoute("/_app/teachers")({
  component: TeachersPage,
});

const EMPTY_TEACHER = {
  full_name: "",
  matricule: "",
  gender: "",
  birth_date: "",
  birth_place: "",
  nationality: "",
  id_number: "",
  photo_url: "",
  email: "",
  phone: "",
  address: "",
  emergency_contact_name: "",
  emergency_contact_phone: "",
  subject: "",
  user_id: "",
  employment_status: "",
  category: "",
  highest_degree: "",
  specialty: "",
  years_experience: 0,
  hire_date: "",
  contract_end_date: "",
  monthly_salary: 0,
  payment_account: "",
  marital_status: "",
  dependents: 0,
  is_active: true,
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

function TeacherDialog({
  subjects,
  profiles,
  editing,
  onDone,
  open: openProp,
  onOpenChange,
  currencySym,
}: any) {
  const [openInner, setOpenInner] = useState(false);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : openInner;
  const setOpen = (o: boolean) => {
    if (!isControlled) setOpenInner(o);
    onOpenChange?.(o);
  };
  const [v, setV] = useState<any>(EMPTY_TEACHER);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      const e = editing ?? {};
      setV({
        ...EMPTY_TEACHER,
        ...Object.fromEntries(
          Object.keys(EMPTY_TEACHER).map((k) => [k, e[k] ?? (EMPTY_TEACHER as any)[k]]),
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
            Nouvel enseignant
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Modifier l'enseignant" : "Nouvel enseignant"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const payload: any = { ...v };
            [
              "birth_date",
              "hire_date",
              "contract_end_date",
              "gender",
              "subject",
              "employment_status",
              "marital_status",
            ].forEach((k) => {
              if (!payload[k]) delete payload[k];
            });
            [
              "matricule",
              "birth_place",
              "nationality",
              "id_number",
              "photo_url",
              "phone",
              "address",
              "email",
              "emergency_contact_name",
              "emergency_contact_phone",
              "highest_degree",
              "specialty",
              "category",
              "payment_account",
            ].forEach((k) => {
              if (payload[k] === "") payload[k] = null;
            });
            payload.user_id = payload.user_id || null;
            payload.monthly_salary = Number(payload.monthly_salary || 0);
            payload.years_experience =
              payload.years_experience === "" || payload.years_experience == null
                ? null
                : Number(payload.years_experience);
            payload.dependents = Number(payload.dependents || 0);
            const { error } = editing
              ? await supabase.from("teachers").update(payload).eq("id", editing.id)
              : await supabase.from("teachers").insert(payload);
            setBusy(false);
            if (error) return toast.error(error.message);
            toast.success(editing ? "Enseignant modifié" : "Enseignant ajouté");
            setOpen(false);
            onDone();
          }}
        >
          <Section title="Identité">
            <Field label="Photo" full>
              <PhotoUploader
                value={v.photo_url}
                onChange={(url) => set({ photo_url: url ?? "" })}
                folder="teachers"
                fallback={v.full_name || "EN"}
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
                placeholder="ex. ENS-001"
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
            <Field label="N° CNI / Passeport">
              <Input value={v.id_number} onChange={(e) => set({ id_number: e.target.value })} />
            </Field>
          </Section>

          <Section title="Contact">
            <Field label="Email">
              <Input
                type="email"
                value={v.email}
                onChange={(e) => set({ email: e.target.value })}
              />
            </Field>
            <Field label="Téléphone">
              <Input type="tel" value={v.phone} onChange={(e) => set({ phone: e.target.value })} />
            </Field>
            <Field label="Adresse" full>
              <Input value={v.address} onChange={(e) => set({ address: e.target.value })} />
            </Field>
            <Field label="Contact d'urgence — nom">
              <Input
                value={v.emergency_contact_name}
                onChange={(e) => set({ emergency_contact_name: e.target.value })}
              />
            </Field>
            <Field label="Contact d'urgence — téléphone">
              <Input
                type="tel"
                value={v.emergency_contact_phone}
                onChange={(e) => set({ emergency_contact_phone: e.target.value })}
              />
            </Field>
          </Section>

          <Section title="Vie professionnelle">
            <Field label="Statut">
              <Select
                value={v.employment_status || "__none__"}
                onValueChange={(val) => set({ employment_status: val === "__none__" ? "" : val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Non précisé —</SelectItem>
                  <SelectItem value="titulaire">Titulaire</SelectItem>
                  <SelectItem value="vacataire">Vacataire</SelectItem>
                  <SelectItem value="stagiaire">Stagiaire</SelectItem>
                  <SelectItem value="contractuel">Contractuel</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Catégorie">
              <Input
                value={v.category}
                onChange={(e) => set({ category: e.target.value })}
                placeholder="ex. Cadre, Agent de maîtrise, Employé, C3"
              />
            </Field>
            <Field label="Matière principale">
              <Select
                value={v.subject || "__none__"}
                onValueChange={(val) => set({ subject: val === "__none__" ? "" : val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Non précisé —</SelectItem>
                  {subjects.map((s: any) => (
                    <SelectItem key={s.id} value={s.name}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Diplôme le plus élevé">
              <Input
                value={v.highest_degree}
                onChange={(e) => set({ highest_degree: e.target.value })}
                placeholder="ex. Master en Mathématiques"
              />
            </Field>
            <Field label="Spécialité">
              <Input value={v.specialty} onChange={(e) => set({ specialty: e.target.value })} />
            </Field>
            <Field label="Années d'expérience">
              <Input
                type="number"
                min="0"
                value={v.years_experience}
                onChange={(e) =>
                  set({ years_experience: e.target.value === "" ? "" : Number(e.target.value) })
                }
              />
            </Field>
            <Field label="Date d'embauche">
              <Input
                type="date"
                value={v.hire_date}
                onChange={(e) => set({ hire_date: e.target.value })}
              />
            </Field>
            <Field label="Fin de contrat (si CDD)">
              <Input
                type="date"
                value={v.contract_end_date}
                onChange={(e) => set({ contract_end_date: e.target.value })}
              />
            </Field>
            <Field label="Compte utilisateur lié (accès à son salaire)" full>
              <Select
                value={v.user_id || "__none__"}
                onValueChange={(val) => set({ user_id: val === "__none__" ? "" : val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Aucun" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Aucun —</SelectItem>
                  {profiles.map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.full_name || p.email || p.id.slice(0, 8)}
                      {p.email ? ` (${p.email})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </Section>

          <Section title="Paiement & RH">
            <Field label="Compte de paiement (IBAN / mobile money)" full>
              <Input
                value={v.payment_account}
                onChange={(e) => set({ payment_account: e.target.value })}
                placeholder="ex. SN123... ou +221 77 ..."
              />
            </Field>
            <Field label="Situation matrimoniale">
              <Select
                value={v.marital_status || "__none__"}
                onValueChange={(val) => set({ marital_status: val === "__none__" ? "" : val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Non précisé —</SelectItem>
                  <SelectItem value="celibataire">Célibataire</SelectItem>
                  <SelectItem value="marie">Marié(e)</SelectItem>
                  <SelectItem value="divorce">Divorcé(e)</SelectItem>
                  <SelectItem value="veuf">Veuf / Veuve</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Enfants à charge">
              <Input
                type="number"
                min="0"
                value={v.dependents}
                onChange={(e) => set({ dependents: Number(e.target.value) })}
              />
            </Field>
            <Field label="Actif" full>
              <Select
                value={v.is_active ? "yes" : "no"}
                onValueChange={(val) => set({ is_active: val === "yes" })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">Actif (en service)</SelectItem>
                  <SelectItem value="no">Inactif (archivé)</SelectItem>
                </SelectContent>
              </Select>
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

function TeachersPage() {
  const askConfirm = useConfirm();
  const { hasRole } = useAuth();
  const qc = useQueryClient();
  const isAdmin = hasRole("admin");
  const sym = useAppSettings().currency_symbol;
  const [editing, setEditing] = useState<any>(null);
  const [classesFor, setClassesFor] = useState<any>(null);
  const [subjectsFor, setSubjectsFor] = useState<any>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data = [], isPending: teachersPending } = useQuery({
    queryKey: ["teachers"],
    queryFn: async () =>
      (await supabase.from("teachers").select("*").order("full_name")).data ?? [],
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects"],
    queryFn: async () =>
      (await supabase.from("subjects").select("id,name").order("name")).data ?? [],
  });

  const { data: profiles = [] } = useQuery({
    queryKey: ["profiles"],
    queryFn: async () =>
      (await supabase.from("profiles").select("id, full_name, email").order("full_name")).data ??
      [],
  });

  const { data: tcAll = [] } = useQuery({
    queryKey: ["teacher_classes_all"],
    queryFn: async () =>
      (await supabase.from("teacher_classes").select("teacher_id, classes(name)")).data ?? [],
  });
  const tcByTeacher = useMemo(() => {
    const m = new Map<string, string[]>();
    tcAll.forEach((r: any) => {
      const arr = m.get(r.teacher_id) ?? [];
      if (r.classes?.name) arr.push(r.classes.name);
      m.set(r.teacher_id, arr);
    });
    return m;
  }, [tcAll]);

  const { data: tsAll = [] } = useQuery({
    queryKey: ["teacher_subjects_all"],
    queryFn: async () =>
      (await supabase.from("teacher_subjects").select("teacher_id, subjects(name)")).data ?? [],
  });
  const tsByTeacher = useMemo(() => {
    const m = new Map<string, string[]>();
    tsAll.forEach((r: any) => {
      const arr = m.get(r.teacher_id) ?? [];
      if (r.subjects?.name) arr.push(r.subjects.name);
      m.set(r.teacher_id, arr);
    });
    return m;
  }, [tsAll]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((t: any) => {
      if (subjectFilter !== "all" && t.subject !== subjectFilter) return false;
      if (statusFilter === "active" && !t.is_active) return false;
      if (statusFilter === "inactive" && t.is_active) return false;
      if (!q) return true;
      return (
        (t.full_name ?? "").toLowerCase().includes(q) ||
        (t.email ?? "").toLowerCase().includes(q) ||
        (t.matricule ?? "").toLowerCase().includes(q) ||
        (t.subject ?? "").toLowerCase().includes(q) ||
        (t.phone ?? "").toLowerCase().includes(q)
      );
    });
  }, [data, search, subjectFilter, statusFilter]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const statusLabel: Record<string, string> = {
    titulaire: "Titulaire",
    vacataire: "Vacataire",
    stagiaire: "Stagiaire",
    contractuel: "Contractuel",
  };
  const sexLbl = (g?: string) => (g === "M" ? "M" : g === "F" ? "F" : "—");

  const buildExportRows = () =>
    filtered.map((t: any, i: number) => ({
      "#": i + 1,
      Matricule: t.matricule ?? "",
      Nom: t.full_name,
      Sexe: sexLbl(t.gender),
      Naissance: t.birth_date ?? "",
      "Lieu naissance": t.birth_place ?? "",
      Nationalité: t.nationality ?? "",
      CNI: t.id_number ?? "",
      Statut: statusLabel[t.employment_status] ?? t.employment_status ?? "",
      Catégorie: t.category ?? "",
      Actif: t.is_active === false ? "Non" : "Oui",
      Diplôme: t.highest_degree ?? "",
      Spécialité: t.specialty ?? "",
      Expérience: Number(t.years_experience ?? 0),
      Matières: (tsByTeacher.get(t.id) ?? (t.subject ? [t.subject] : [])).join(", "),
      Classes: (tcByTeacher.get(t.id) ?? []).join(", "),
      Email: t.email ?? "",
      Téléphone: t.phone ?? "",
      Adresse: t.address ?? "",
      "Contact urgence": t.emergency_contact_name ?? "",
      "Tél. urgence": t.emergency_contact_phone ?? "",
      Embauche: t.hire_date ?? "",
      "Fin contrat": t.contract_end_date ?? "",
      "Situation matrimoniale": t.marital_status ?? "",
      "Personnes à charge": Number(t.dependents ?? 0),
      "Compte paiement": t.payment_account ?? "",
    }));

  const printList = () => {
    if (!filtered.length) return toast.error("Aucun enseignant à imprimer.");
    printBulletin({
      title: "Liste des enseignants",
      headerRight: `${filtered.length} enseignant(s)`,
      columns: ["#", "Matricule", "Nom", "Sexe", "Statut", "Matières", "Classes", "Téléphone"],
      rows: filtered.map((t: any, i: number) => [
        i + 1,
        t.matricule ?? "—",
        t.full_name + (t.is_active === false ? " (inactif)" : ""),
        sexLbl(t.gender),
        statusLabel[t.employment_status] ?? t.employment_status ?? "—",
        (tsByTeacher.get(t.id) ?? (t.subject ? [t.subject] : [])).join(", ") || "—",
        (tcByTeacher.get(t.id) ?? []).join(", ") || "—",
        t.phone ?? "—",
      ]),
      footer: `Total : ${filtered.length} enseignant(s)`,
      format: "A4",
      orientation: "landscape",
    });
  };

  const exportCSV = () => {
    const rows = buildExportRows();
    if (!rows.length) return toast.error("Aucun enseignant à exporter.");
    const ws = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(ws, { FS: ";" });
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `enseignants.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Export CSV généré");
  };

  const exportXLSX = () => {
    const rows = buildExportRows();
    if (!rows.length) return toast.error("Aucun enseignant à exporter.");
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Enseignants");
    XLSX.writeFile(wb, `enseignants.xlsx`);
    toast.success("Export Excel généré");
  };

  return (
    <div>
      <PageHeader
        title="Enseignants"
        description="Gérez l'équipe pédagogique et les salaires de référence."
        action={
          isAdmin && (
            <TeacherDialog
              subjects={subjects}
              profiles={profiles}
              currencySym={sym}
              onDone={() => qc.invalidateQueries({ queryKey: ["teachers"] })}
            />
          )
        }
      />

      <div className="flex flex-wrap gap-2 mb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher nom, matricule, email, matière..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9 pr-9"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2"
            >
              <X className="size-4 text-muted-foreground" />
            </button>
          )}
        </div>
        <Select
          value={subjectFilter}
          onValueChange={(v) => {
            setSubjectFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[200px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les matières</SelectItem>
            {subjects.map((s: any) => (
              <SelectItem key={s.id} value={s.name}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous</SelectItem>
            <SelectItem value="active">Actifs</SelectItem>
            <SelectItem value="inactive">Inactifs</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={printList}>
          <Printer className="size-4" /> Imprimer
        </Button>
        <Button variant="outline" onClick={exportCSV}>
          <Download className="size-4" /> CSV
        </Button>
        <Button variant="outline" onClick={exportXLSX}>
          <Download className="size-4" /> Excel
        </Button>
      </div>

      <div className="bg-card rounded-2xl border border-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead></TableHead>
              <TableHead>Nom</TableHead>
              <TableHead>Matricule</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead>Matières</TableHead>
              <TableHead>Classes</TableHead>
              <TableHead>Téléphone</TableHead>

              {isAdmin && <TableHead></TableHead>}
            </TableRow>
          </TableHeader>
          {teachersPending ? (
            <TableSkeleton columns={isAdmin ? 9 : 8} rows={6} />
          ) : (
            <TableBody>
              {paginated.map((t: any) => {
                const cls = tcByTeacher.get(t.id) ?? [];
                const subs = tsByTeacher.get(t.id) ?? (t.subject ? [t.subject] : []);
                const initials = (t.full_name || "?")
                  .split(" ")
                  .map((p: string) => p[0])
                  .filter(Boolean)
                  .slice(0, 2)
                  .join("")
                  .toUpperCase();
                return (
                  <TableRow key={t.id} className={t.is_active === false ? "opacity-60" : ""}>
                    <TableCell>
                      <div className="size-9 rounded-full overflow-hidden bg-muted flex items-center justify-center text-xs font-semibold text-muted-foreground border border-border">
                        {t.photo_url ? (
                          <SignedImg
                            src={t.photo_url}
                            alt={t.full_name}
                            className="size-full object-cover"
                          />
                        ) : (
                          initials
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <span>{t.full_name}</span>
                        {t.is_active === false && (
                          <Badge variant="outline" className="text-xs">
                            Inactif
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{t.matricule ?? "—"}</TableCell>
                    <TableCell>
                      {t.employment_status ? (
                        <Badge variant="secondary">
                          {statusLabel[t.employment_status] ?? t.employment_status}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {subs.length === 0 ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          subs.map((n: string, i: number) => (
                            <Badge key={i} variant="outline">
                              {n}
                            </Badge>
                          ))
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {cls.length === 0 ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          cls.map((n: string, i: number) => (
                            <Badge key={i} variant="secondary">
                              {n}
                            </Badge>
                          ))
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{t.phone ?? "—"}</TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setSubjectsFor(t)}
                          title="Assigner des matières"
                        >
                          <BookOpen className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setClassesFor(t)}
                          title="Assigner des classes"
                        >
                          <Users className="size-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => setEditing(t)}>
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={async () => {
                            if (!(await askConfirm({ description: "Supprimer cet enseignant ?" })))
                              return;
                            const { error } = await supabase
                              .from("teachers")
                              .delete()
                              .eq("id", t.id);
                            if (error) return toast.error(error.message);
                            qc.invalidateQueries({ queryKey: ["teachers"] });
                          }}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                    Aucun enseignant.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          )}
        </Table>
        {filtered.length > 0 && (
          <Pager
            page={page}
            pageSize={pageSize}
            total={filtered.length}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        )}
      </div>

      {editing && (
        <TeacherDialog
          subjects={subjects}
          profiles={profiles}
          currencySym={sym}
          editing={editing}
          open={!!editing}
          onOpenChange={(o: boolean) => !o && setEditing(null)}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ["teachers"] });
            setEditing(null);
          }}
        />
      )}

      {classesFor && (
        <TeacherClassesDialog
          teacher={classesFor}
          open={!!classesFor}
          onOpenChange={(o) => !o && setClassesFor(null)}
          canEdit={isAdmin}
        />
      )}

      {subjectsFor && (
        <TeacherSubjectsDialog
          teacher={subjectsFor}
          open={!!subjectsFor}
          onOpenChange={(o) => !o && setSubjectsFor(null)}
          canEdit={isAdmin}
        />
      )}
    </div>
  );
}
