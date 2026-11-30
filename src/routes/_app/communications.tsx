import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  getCommunicationRecipients,
  getCommunicationHistory,
  deleteCommunicationHistory,
} from "@/lib/communications.functions";
import { sendParentNotifications } from "@/lib/notifications.functions";
import { notificationFeedback } from "@/lib/notification-outcome";
import { useConfirm } from "@/lib/confirm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Megaphone,
  Send,
  History,
  Users,
  UserCog,
  User,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAppSettings } from "@/lib/app-settings";

export const Route = createFileRoute("/_app/communications")({
  component: Communications,
});

type Audience = "parents_all" | "parents_class" | "parents_individual" | "teachers";

const TEMPLATES: { key: string; label: string; subject: string; body: string }[] = [
  { key: "blank", label: "Message libre", subject: "", body: "" },
  {
    key: "annonce",
    label: "Annonce générale",
    subject: "Annonce de l'établissement",
    body: "Chers parents,\n\nNous tenons à vous informer de …\n\nCordialement,\nLa direction.",
  },
  {
    key: "reunion",
    label: "Convocation à une réunion",
    subject: "Convocation : réunion parents-enseignants",
    body: "Chers parents,\n\nNous avons l'honneur de vous convier à une réunion qui se tiendra le [DATE] à [HEURE], dans nos locaux.\n\nVotre présence est vivement souhaitée.\n\nCordialement,\nLa direction.",
  },
  {
    key: "vacances",
    label: "Avis de vacances / fermeture",
    subject: "Avis de fermeture / vacances scolaires",
    body: "Chers parents,\n\nNous vous informons que l'établissement sera fermé du [DATE] au [DATE] à l'occasion des vacances scolaires.\n\nLa reprise des cours est prévue le [DATE].\n\nCordialement,\nLa direction.",
  },
  {
    key: "rappel_paiement",
    label: "Rappel de paiement",
    subject: "Rappel : paiement de la scolarité",
    body: "Chers parents,\n\nNous vous rappelons que des frais de scolarité restent dus pour votre enfant. Merci de bien vouloir régulariser la situation dans les meilleurs délais.\n\nPour toute question, n'hésitez pas à contacter le secrétariat.\n\nCordialement,\nLa direction.",
  },
  {
    key: "urgence",
    label: "Communication d'urgence",
    subject: "Information importante",
    body: "Chers parents,\n\nNous vous informons d'une situation importante : …\n\nMerci de votre compréhension.\nLa direction.",
  },
];

function textToHtml(text: string, school: string): string {
  const safe = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const paragraphs = safe
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, "<br />")}</p>`)
    .join("");
  return `<h2>${school}</h2>${paragraphs}<hr /><p><em>Message envoyé via la plateforme ${school}.</em></p>`;
}

const TYPE_LABELS: Record<string, string> = {
  "comm-parents_all": "Parents (tous)",
  "comm-parents_class": "Parents d'une classe",
  "comm-parents_individual": "Parents sélectionnés",
  "comm-teachers": "Enseignants",
  "payment-reminder": "Rappel de paiement",
  attendance_alert: "Alerte d'absence",
  lesson_notification: "Notification de cours",
  signup: "Inscription",
  magiclink: "Lien magique",
  recovery: "Réinitialisation mot de passe",
  invite: "Invitation",
  email_change: "Changement d'e-mail",
  reauthentication: "Ré-authentification",
};
function friendlyType(name: string | null | undefined): string {
  if (!name) return "—";
  return TYPE_LABELS[name] ?? name;
}

function Communications() {
  const { roles, rolesLoading } = useAuth();
  const settings = useAppSettings();
  const isAdmin = roles.includes("admin");
  const isTeacher = roles.includes("teacher");

  const fetchRecipients = useServerFn(getCommunicationRecipients);
  const fetchHistory = useServerFn(getCommunicationHistory);
  const sendFn = useServerFn(sendParentNotifications);
  const deleteHistoryFn = useServerFn(deleteCommunicationHistory);
  const askConfirm = useConfirm();

  const rq = useQuery({
    queryKey: ["comm-recipients"],
    queryFn: () => fetchRecipients(),
    enabled: isAdmin || isTeacher,
  });

  const hq = useQuery({
    queryKey: ["comm-history"],
    queryFn: () => fetchHistory(),
    enabled: isAdmin,
  });

  const [audience, setAudience] = useState<Audience>("parents_all");
  const [classId, setClassId] = useState<string>("");
  const [selectedStudents, setSelectedStudents] = useState<Set<string>>(new Set());
  const [studentSearch, setStudentSearch] = useState("");
  const [templateKey, setTemplateKey] = useState("blank");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchHistory, setSearchHistory] = useState("");
  const [selectedHistory, setSelectedHistory] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);

  const onTemplateChange = (k: string) => {
    setTemplateKey(k);
    const t = TEMPLATES.find((x) => x.key === k);
    if (t && k !== "blank") {
      setSubject(t.subject);
      setBody(t.body);
    }
  };

  const filteredStudents = useMemo(() => {
    const students = (rq.data?.students ?? []) as Array<{
      id: string;
      full_name: string;
      parent_email: string | null;
      classes?: { name?: string } | null;
    }>;
    const q = studentSearch.trim().toLowerCase();
    return students
      .filter((s) => s.parent_email && /@/.test(s.parent_email))
      .filter((s) => !q || s.full_name.toLowerCase().includes(q));
  }, [rq.data, studentSearch]);

  const recipients = useMemo<string[]>(() => {
    if (!rq.data) return [];
    if (audience === "teachers") {
      return (rq.data.teachers as Array<{ email: string | null }>)
        .map((t) => t.email)
        .filter((e): e is string => !!e && /@/.test(e));
    }
    if (audience === "parents_individual") {
      const set = new Set<string>();
      for (const s of filteredStudents) {
        if (selectedStudents.has(s.id) && s.parent_email) set.add(s.parent_email);
      }
      return Array.from(set);
    }
    const students = rq.data.students as Array<{
      class_id: string;
      parent_email: string | null;
    }>;
    const filtered =
      audience === "parents_class" && classId
        ? students.filter((s) => s.class_id === classId)
        : students;
    const set = new Set<string>();
    for (const s of filtered) {
      const e = s.parent_email;
      if (e && /@/.test(e)) set.add(e);
    }
    return Array.from(set);
  }, [rq.data, audience, classId, selectedStudents, filteredStudents]);

  const stats = useMemo(() => {
    const rows = (hq.data?.rows ?? []) as Array<{ status: string }>;
    const out = { total: rows.length, sent: 0, pending: 0, failed: 0 };
    for (const r of rows) {
      if (r.status === "sent") out.sent++;
      else if (r.status === "pending") out.pending++;
      else out.failed++;
    }
    return out;
  }, [hq.data]);

  const filteredHistory = useMemo(() => {
    const rows = (hq.data?.rows ?? []) as Array<{
      id: string;
      created_at: string;
      recipient_email: string;
      template_name: string | null;
      status: string;
      error_message: string | null;
      metadata: { subject?: string | null } | null;
    }>;
    const q = searchHistory.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (q && !r.recipient_email.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [hq.data, statusFilter, searchHistory]);

  if (rolesLoading) {
    return <div className="p-6 text-muted-foreground">Chargement…</div>;
  }
  if (!isAdmin && !isTeacher) return <Navigate to="/unauthorized" />;

  const toggleStudent = (id: string) => {
    setSelectedStudents((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllFiltered = () => {
    setSelectedStudents((prev) => {
      const next = new Set(prev);
      const allSelected = filteredStudents.every((s) => next.has(s.id));
      if (allSelected) {
        for (const s of filteredStudents) next.delete(s.id);
      } else {
        for (const s of filteredStudents) next.add(s.id);
      }
      return next;
    });
  };

  const send = async () => {
    if (!subject.trim() || !body.trim()) {
      toast.error("Sujet et message requis");
      return;
    }
    if (recipients.length === 0) {
      toast.error("Aucun destinataire avec adresse e-mail");
      return;
    }
    setSending(true);
    try {
      const html = textToHtml(body, settings.school_name);
      const res = await sendFn({
        data: {
          recipients,
          subject: subject.trim(),
          html,
          label: `comm-${audience}`,
        },
      });
      const feedback = notificationFeedback(res);
      toast[feedback.level](feedback.message);
      hq.refetch();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Erreur inconnue";
      toast.error("Erreur : " + msg);
    } finally {
      setSending(false);
    }
  };

  const toggleHistoryRow = (id: string) => {
    setSelectedHistory((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllHistory = () => {
    setSelectedHistory((prev) => {
      const allSelected =
        filteredHistory.length > 0 && filteredHistory.every((r) => prev.has(r.id));
      if (allSelected) return new Set();
      return new Set(filteredHistory.map((r) => r.id));
    });
  };

  const deleteSelected = async (ids: string[]) => {
    if (ids.length === 0) return;
    const ok = await askConfirm({
      title: ids.length === 1 ? "Supprimer cet envoi ?" : `Supprimer ${ids.length} envois ?`,
      description: "Cette action est irréversible. L'historique sera définitivement supprimé.",
      confirmLabel: "Supprimer",
    });
    if (!ok) return;
    setDeleting(true);
    try {
      const res = await deleteHistoryFn({ data: { ids } });
      toast.success(`${res.deleted} envoi(s) supprimé(s)`);
      setSelectedHistory((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
      hq.refetch();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Erreur inconnue";
      toast.error("Erreur : " + msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="size-10 rounded-xl bg-primary/10 text-primary grid place-items-center">
          <Megaphone className="size-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Communication</h1>
          <p className="text-sm text-muted-foreground">
            Envoyez des annonces aux parents et enseignants par e-mail
          </p>
        </div>
      </div>

      <Tabs defaultValue="send">
        <TabsList>
          <TabsTrigger value="send">
            <Send className="size-4" /> Nouveau message
          </TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="history">
              <History className="size-4" /> Historique
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="send" className="space-y-4">
          <div className="dashboard-card p-5 grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Destinataires</Label>
              <Select value={audience} onValueChange={(v) => setAudience(v as Audience)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="parents_all">
                    <span className="flex items-center gap-2">
                      <Users className="size-4" /> Tous les parents
                    </span>
                  </SelectItem>
                  <SelectItem value="parents_class">
                    <span className="flex items-center gap-2">
                      <Users className="size-4" /> Parents d'une classe
                    </span>
                  </SelectItem>
                  <SelectItem value="parents_individual">
                    <span className="flex items-center gap-2">
                      <User className="size-4" /> Parents individuels
                    </span>
                  </SelectItem>
                  <SelectItem value="teachers">
                    <span className="flex items-center gap-2">
                      <UserCog className="size-4" /> Tous les enseignants
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {audience === "parents_class" && (
              <div className="space-y-2">
                <Label>Classe</Label>
                <Select value={classId} onValueChange={setClassId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner une classe…" />
                  </SelectTrigger>
                  <SelectContent>
                    {(
                      (rq.data?.classes ?? []) as Array<{
                        id: string;
                        name: string;
                        year?: string | null;
                      }>
                    ).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} {c.year ? `— ${c.year}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {audience === "parents_individual" && (
              <div className="space-y-2 md:col-span-2">
                <Label>Sélection des élèves</Label>
                <div className="relative">
                  <Search className="size-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Rechercher un élève…"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    className="pl-8"
                  />
                </div>
                <div className="border border-border rounded-md max-h-64 overflow-auto">
                  <div className="flex items-center justify-between p-2 border-b border-border bg-muted/30">
                    <span className="text-xs text-muted-foreground">
                      {selectedStudents.size} sélectionné(s) sur {filteredStudents.length}
                    </span>
                    <Button variant="ghost" size="sm" onClick={toggleAllFiltered}>
                      Tout sélectionner / désélectionner
                    </Button>
                  </div>
                  {filteredStudents.length === 0 && (
                    <p className="text-center text-sm text-muted-foreground p-4">
                      Aucun élève avec e-mail parent.
                    </p>
                  )}
                  {filteredStudents.map((s) => (
                    <label
                      key={s.id}
                      className="flex items-center gap-3 p-2 hover:bg-muted/40 cursor-pointer border-b border-border last:border-b-0"
                    >
                      <input
                        type="checkbox"
                        checked={selectedStudents.has(s.id)}
                        onChange={() => toggleStudent(s.id)}
                        className="size-4"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{s.full_name}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {s.classes?.name ?? "—"} · {s.parent_email}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2 md:col-span-2">
              <div className="flex items-center justify-between">
                <Label>Destinataires sélectionnés</Label>
                <Badge variant="secondary">{recipients.length} e-mail(s)</Badge>
              </div>
              <div className="border border-border rounded-md max-h-48 overflow-auto bg-muted/20">
                {recipients.length === 0 ? (
                  <p className="text-center text-sm text-muted-foreground p-4">
                    Aucun destinataire avec adresse e-mail pour cette sélection.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {recipients.map((email) => (
                      <li key={email} className="px-3 py-1.5 text-sm font-mono break-all">
                        {email}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label>Modèle</Label>
              <Select value={templateKey} onValueChange={onTemplateChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TEMPLATES.map((t) => (
                    <SelectItem key={t.key} value={t.key}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label>Sujet</Label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label>Message</Label>
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={10}
                maxLength={10000}
                placeholder="Rédigez votre message…"
              />
              <p className="text-xs text-muted-foreground">
                Les sauts de ligne sont conservés. Aucun HTML personnalisé n'est accepté.
              </p>
            </div>

            <div className="md:col-span-2 flex items-center justify-between gap-2 pt-2 border-t border-border">
              <p className="text-sm">
                <Badge variant="secondary">{recipients.length}</Badge>{" "}
                <span className="text-muted-foreground">destinataire(s) avec e-mail</span>
              </p>
              <Button onClick={send} disabled={sending || recipients.length === 0}>
                <Send className="size-4" />
                {sending ? "Envoi…" : "Envoyer"}
              </Button>
            </div>
          </div>
        </TabsContent>

        {isAdmin && (
          <TabsContent value="history" className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="dashboard-card p-4">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Megaphone className="size-4" /> Total
                </div>
                <p className="text-2xl font-bold mt-1">{stats.total}</p>
              </div>
              <div className="dashboard-card p-4">
                <div className="flex items-center gap-2 text-xs text-emerald-600">
                  <CheckCircle2 className="size-4" /> Envoyés
                </div>
                <p className="text-2xl font-bold mt-1">{stats.sent}</p>
              </div>
              <div className="dashboard-card p-4">
                <div className="flex items-center gap-2 text-xs text-amber-600">
                  <Clock className="size-4" /> En attente
                </div>
                <p className="text-2xl font-bold mt-1">{stats.pending}</p>
              </div>
              <div className="dashboard-card p-4">
                <div className="flex items-center gap-2 text-xs text-rose-600">
                  <AlertTriangle className="size-4" /> Échecs
                </div>
                <p className="text-2xl font-bold mt-1">{stats.failed}</p>
              </div>
            </div>

            <div className="dashboard-card p-3 space-y-3">
              <div className="flex flex-col md:flex-row gap-2 md:items-center">
                <div className="relative flex-1">
                  <Search className="size-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Rechercher par e-mail…"
                    value={searchHistory}
                    onChange={(e) => setSearchHistory(e.target.value)}
                    className="pl-8"
                  />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="md:w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous les statuts</SelectItem>
                    <SelectItem value="sent">Envoyés</SelectItem>
                    <SelectItem value="pending">En attente</SelectItem>
                    <SelectItem value="failed">Échecs</SelectItem>
                    <SelectItem value="dlq">Anciens échecs (DLQ)</SelectItem>
                    <SelectItem value="suppressed">Supprimés</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {selectedHistory.size > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2">
                  <span className="text-sm text-muted-foreground">
                    {selectedHistory.size} sélectionné(s)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedHistory(new Set())}
                      disabled={deleting}
                    >
                      Annuler
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => deleteSelected(Array.from(selectedHistory))}
                      disabled={deleting}
                    >
                      <Trash2 className="size-4" />
                      Supprimer la sélection
                    </Button>
                  </div>
                </div>
              )}

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8">
                      <input
                        type="checkbox"
                        aria-label="Tout sélectionner"
                        className="size-4"
                        checked={
                          filteredHistory.length > 0 &&
                          filteredHistory.every((r) => selectedHistory.has(r.id))
                        }
                        onChange={toggleAllHistory}
                      />
                    </TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Destinataire</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Sujet</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Erreur</TableHead>
                    <TableHead className="w-12 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredHistory.map((r) => (
                    <TableRow
                      key={r.id}
                      data-state={selectedHistory.has(r.id) ? "selected" : undefined}
                    >
                      <TableCell>
                        <input
                          type="checkbox"
                          aria-label="Sélectionner la ligne"
                          className="size-4"
                          checked={selectedHistory.has(r.id)}
                          onChange={() => toggleHistoryRow(r.id)}
                        />
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        {new Date(r.created_at).toLocaleString("fr-FR")}
                      </TableCell>
                      <TableCell className="text-sm">{r.recipient_email}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {friendlyType(r.template_name)}
                      </TableCell>
                      <TableCell className="text-sm max-w-[260px] truncate">
                        {r.metadata?.subject ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            r.status === "sent"
                              ? "default"
                              : r.status === "pending"
                                ? "secondary"
                                : "destructive"
                          }
                        >
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-rose-600 max-w-[300px] truncate">
                        {r.error_message ?? ""}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => deleteSelected([r.id])}
                          disabled={deleting}
                          aria-label="Supprimer"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredHistory.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground py-6">
                        Aucun envoi.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
