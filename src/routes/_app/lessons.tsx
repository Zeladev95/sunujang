import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Mail, Trash2, BookOpen, Printer } from "lucide-react";
import { sendParentNotifications } from "@/lib/notifications.functions";
import { notificationFeedback } from "@/lib/notification-outcome";
import { printBulletin } from "@/lib/print";
import { useConfirm } from "@/lib/confirm";

export const Route = createFileRoute("/_app/lessons")({ component: LessonsPage });

function LessonDialog({ classes, subjects, teachers, onDone }: any) {
  const [open, setOpen] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const [v, setV] = useState({
    class_id: "",
    subject_id: "",
    teacher_id: "",
    lesson_date: today,
    title: "",
    content: "",
    homework: "",
    homework_due_date: "",
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" /> Nouvelle séance
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Cahier de textes — séance</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!v.class_id || !v.subject_id || !v.title)
              return toast.error("Champs obligatoires manquants");
            const payload: any = { ...v };
            if (!payload.teacher_id) delete payload.teacher_id;
            if (!payload.homework_due_date) delete payload.homework_due_date;
            const { error } = await supabase.from("lesson_entries").insert(payload);
            if (error) return toast.error(error.message);
            toast.success("Séance enregistrée");
            setOpen(false);
            onDone();
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Classe</Label>
              <Select value={v.class_id} onValueChange={(x) => setV({ ...v, class_id: x })}>
                <SelectTrigger>
                  <SelectValue placeholder="Classe" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Matière</Label>
              <Select value={v.subject_id} onValueChange={(x) => setV({ ...v, subject_id: x })}>
                <SelectTrigger>
                  <SelectValue placeholder="Matière" />
                </SelectTrigger>
                <SelectContent>
                  {subjects.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Date</Label>
              <Input
                type="date"
                value={v.lesson_date}
                onChange={(e) => setV({ ...v, lesson_date: e.target.value })}
              />
            </div>
            <div>
              <Label>Enseignant</Label>
              <Select value={v.teacher_id} onValueChange={(x) => setV({ ...v, teacher_id: x })}>
                <SelectTrigger>
                  <SelectValue placeholder="Enseignant" />
                </SelectTrigger>
                <SelectContent>
                  {teachers.map((t: any) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Titre</Label>
            <Input
              value={v.title}
              onChange={(e) => setV({ ...v, title: e.target.value })}
              required
            />
          </div>
          <div>
            <Label>Contenu de la séance</Label>
            <Textarea
              rows={4}
              value={v.content}
              onChange={(e) => setV({ ...v, content: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2 sm:col-span-1">
              <Label>Devoirs à faire</Label>
              <Textarea
                rows={2}
                value={v.homework}
                onChange={(e) => setV({ ...v, homework: e.target.value })}
              />
            </div>
            <div>
              <Label>À rendre le</Label>
              <Input
                type="date"
                value={v.homework_due_date}
                onChange={(e) => setV({ ...v, homework_due_date: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit">Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LessonsPage() {
  const askConfirm = useConfirm();
  const { hasRole } = useAuth();
  const qc = useQueryClient();
  const isAdmin = hasRole("admin");
  const isTeacher = hasRole("teacher");
  const [classFilter, setClassFilter] = useState<string>("");
  const notifyFn = useServerFn(sendParentNotifications);

  const { data: classes = [] } = useQuery({
    queryKey: ["classes"],
    queryFn: async () => (await supabase.from("classes").select("*").order("name")).data ?? [],
  });
  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects"],
    queryFn: async () => (await supabase.from("subjects").select("*").order("name")).data ?? [],
  });
  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers"],
    queryFn: async () =>
      (await supabase.from("teachers").select("id, full_name").order("full_name")).data ?? [],
  });
  const { data: lessons = [] } = useQuery({
    queryKey: ["lesson_entries", classFilter],
    queryFn: async () => {
      let q = supabase
        .from("lesson_entries")
        .select("*, classes(name), subjects(name), teachers(full_name)")
        .order("lesson_date", { ascending: false })
        .limit(200);
      if (classFilter) q = q.eq("class_id", classFilter);
      return (await q).data ?? [];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["lesson_entries"] });

  const notifyParents = async (lesson: any) => {
    const { data: students } = await supabase
      .from("students")
      .select("parent_email, full_name")
      .eq("class_id", lesson.class_id)
      .eq("status", "actif");
    const emails = Array.from(
      new Set((students ?? []).map((s: any) => s.parent_email).filter(Boolean)),
    );
    if (!emails.length) return toast.error("Aucun email parent disponible pour cette classe");
    const html = `
      <h2>Cahier de textes — ${lesson.classes?.name}</h2>
      <p><strong>${lesson.subjects?.name}</strong> — ${lesson.lesson_date}</p>
      <h3>${lesson.title}</h3>
      ${lesson.content ? `<p>${lesson.content.replace(/\n/g, "<br/>")}</p>` : ""}
      ${lesson.homework ? `<h4>Devoirs ${lesson.homework_due_date ? `(à rendre le ${lesson.homework_due_date})` : ""}</h4><p>${lesson.homework.replace(/\n/g, "<br/>")}</p>` : ""}
      <hr/><p style="font-size:12px;color:#666">Notification automatique de votre établissement.</p>
    `;
    try {
      const res = await notifyFn({
        data: {
          recipients: emails,
          subject: `[École] ${lesson.subjects?.name} — ${lesson.title}`,
          html,
          label: "lesson_notification",
        },
      });
      if (res.queued === res.total && res.total > 0) {
        await supabase
          .from("lesson_entries")
          .update({ notify_sent_at: new Date().toISOString() })
          .eq("id", lesson.id);
      }
      const feedback = notificationFeedback(res);
      toast[feedback.level](feedback.message);
      refresh();
    } catch (e: any) {
      toast.error("Échec de la notification: " + (e?.message ?? "inconnu"));
    }
  };

  const printAll = () => {
    if (!lessons.length) return toast.error("Aucune séance à imprimer");
    const className = classFilter
      ? (classes.find((c: any) => c.id === classFilter)?.name ?? "")
      : "Toutes les classes";
    printBulletin({
      title: "Cahier de textes",
      headerRight: className,
      orientation: "landscape",
      columns: ["Date", "Classe", "Matière", "Enseignant", "Titre / Contenu", "Devoirs"],
      rows: lessons.map((l: any) => [
        l.lesson_date,
        l.classes?.name ?? "—",
        l.subjects?.name ?? "—",
        l.teachers?.full_name ?? "—",
        `<strong>${l.title}</strong>${l.content ? `<br/><span style="font-size:11px;color:#555">${l.content.replace(/\n/g, "<br/>")}</span>` : ""}`,
        l.homework
          ? `${l.homework}${l.homework_due_date ? `<br/><em>(à rendre le ${l.homework_due_date})</em>` : ""}`
          : "—",
      ]),
    });
  };

  return (
    <div>
      <PageHeader
        title="Cahier de textes"
        description="Contenu des séances et devoirs."
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={printAll}>
              <Printer className="size-4" /> Imprimer
            </Button>
            {(isAdmin || isTeacher) && (
              <LessonDialog
                classes={classes}
                subjects={subjects}
                teachers={teachers}
                onDone={refresh}
              />
            )}
          </div>
        }
      />
      <div className="mb-4 max-w-xs">
        <Select
          value={classFilter || "__all__"}
          onValueChange={(v) => setClassFilter(v === "__all__" ? "" : v)}
        >
          <SelectTrigger>
            <SelectValue placeholder="Toutes les classes" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Toutes les classes</SelectItem>
            {classes.map((c: any) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-3">
        {lessons.length === 0 ? (
          <div className="bg-card rounded-2xl border border-border text-center py-10 text-muted-foreground text-sm">
            <BookOpen className="size-8 mx-auto mb-2 opacity-50" /> Aucune séance enregistrée.
          </div>
        ) : (
          lessons.map((l: any) => (
            <div key={l.id} className="bg-card rounded-2xl border border-border p-4">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-xs text-muted-foreground">
                    {l.lesson_date} · {l.classes?.name} · {l.subjects?.name} ·{" "}
                    {l.teachers?.full_name ?? "—"}
                  </div>
                  <div className="font-semibold text-base mt-1">{l.title}</div>
                </div>
                <div className="flex gap-1">
                  {(isAdmin || isTeacher) && (
                    <Button size="sm" variant="outline" onClick={() => notifyParents(l)}>
                      <Mail className="size-4" /> Notifier les parents
                    </Button>
                  )}
                  {isAdmin && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={async () => {
                        if (!(await askConfirm({ description: "Supprimer cette séance ?" })))
                          return;
                        await supabase.from("lesson_entries").delete().eq("id", l.id);
                        refresh();
                      }}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  )}
                </div>
              </div>
              {l.content && <p className="text-sm mt-2 whitespace-pre-wrap">{l.content}</p>}
              {l.homework && (
                <div className="mt-3 bg-secondary/50 rounded-lg p-3 text-sm">
                  <div className="font-medium text-xs uppercase tracking-wide text-muted-foreground mb-1">
                    Devoirs {l.homework_due_date ? `· à rendre le ${l.homework_due_date}` : ""}
                  </div>
                  <div className="whitespace-pre-wrap">{l.homework}</div>
                </div>
              )}
              {l.notify_sent_at && (
                <div className="text-xs text-muted-foreground mt-2">
                  Parents notifiés le {new Date(l.notify_sent_at).toLocaleString("fr-FR")}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
