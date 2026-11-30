import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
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
import { Plus, Trash2, Printer, DoorOpen } from "lucide-react";
import { printBulletin } from "@/lib/print";
import { useConfirm } from "@/lib/confirm";

export const Route = createFileRoute("/_app/timetable")({ component: TimetablePage });

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) =>
  aStart < bEnd && bStart < aEnd;

function SlotDialog({ classes, subjects, teachers, rooms, allSlots, classId, onDone }: any) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({
    class_id: classId ?? "",
    subject_id: "",
    teacher_id: "",
    day_of_week: 0,
    start_time: "08:00",
    end_time: "09:00",
    room: "",
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="size-4" /> Créneau
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nouveau créneau</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!v.class_id || !v.subject_id) return toast.error("Classe et matière requises");
            const payload: any = { ...v };
            if (!payload.teacher_id) delete payload.teacher_id;
            const { error } = await supabase.from("timetable_slots").insert(payload);
            if (error) return toast.error(error.message);
            toast.success("Créneau ajouté");
            setOpen(false);
            onDone();
          }}
        >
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
            <Label>Enseignant</Label>
            <Select value={v.teacher_id} onValueChange={(x) => setV({ ...v, teacher_id: x })}>
              <SelectTrigger>
                <SelectValue placeholder="Enseignant" />
              </SelectTrigger>
              <SelectContent>
                {teachers.map((t: any) => {
                  const conflict = allSlots.some(
                    (s: any) =>
                      s.teacher_id === t.id &&
                      s.day_of_week === v.day_of_week &&
                      overlaps(
                        v.start_time,
                        v.end_time,
                        s.start_time?.slice(0, 5),
                        s.end_time?.slice(0, 5),
                      ),
                  );
                  return (
                    <SelectItem key={t.id} value={t.id}>
                      {t.full_name} {conflict ? "🔴 occupé" : "🟢 libre"}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <Label>Jour</Label>
              <Select
                value={String(v.day_of_week)}
                onValueChange={(x) => setV({ ...v, day_of_week: Number(x) })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DAYS.map((d, i) => (
                    <SelectItem key={i} value={String(i)}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Début</Label>
              <Input
                type="time"
                value={v.start_time}
                onChange={(e) => setV({ ...v, start_time: e.target.value })}
              />
            </div>
            <div>
              <Label>Fin</Label>
              <Input
                type="time"
                value={v.end_time}
                onChange={(e) => setV({ ...v, end_time: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Salle</Label>
            <Select
              value={v.room || "__none__"}
              onValueChange={(x) => setV({ ...v, room: x === "__none__" ? "" : x })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Choisir une salle" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">— Aucune —</SelectItem>
                {rooms.map((r: any) => {
                  const conflict = allSlots.some(
                    (s: any) =>
                      s.room === r.name &&
                      s.day_of_week === v.day_of_week &&
                      overlaps(
                        v.start_time,
                        v.end_time,
                        s.start_time?.slice(0, 5),
                        s.end_time?.slice(0, 5),
                      ),
                  );
                  return (
                    <SelectItem key={r.id} value={r.name}>
                      {r.name}
                      {r.capacity ? ` (${r.capacity}p)` : ""} {conflict ? "🔴 occupée" : "🟢 libre"}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground mt-1">
              Indication basée sur le jour et l'horaire choisis.
            </p>
          </div>
          <DialogFooter>
            <Button type="submit">Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TimetablePage() {
  const askConfirm = useConfirm();
  const { hasRole } = useAuth();
  const isAdmin = hasRole("admin");
  const qc = useQueryClient();
  const [classId, setClassId] = useState<string>("");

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
  const { data: rooms = [] } = useQuery({
    queryKey: ["rooms"],
    queryFn: async () =>
      (await supabase.from("rooms").select("*").eq("is_active", true).order("name")).data ?? [],
  });
  const { data: allSlots = [] } = useQuery({
    queryKey: ["timetable_slots_all"],
    queryFn: async () =>
      (
        await supabase
          .from("timetable_slots")
          .select(
            "id, day_of_week, start_time, end_time, room, class_id, teacher_id, subjects(name), classes(name), teachers(full_name)",
          )
      ).data ?? [],
  });
  const { data: slots = [] } = useQuery({
    queryKey: ["timetable_slots", classId],
    queryFn: async () => {
      let q = supabase
        .from("timetable_slots")
        .select("*, subjects(name), teachers(full_name), classes(name)")
        .order("day_of_week")
        .order("start_time");
      if (classId) q = q.eq("class_id", classId);
      return (await q).data ?? [];
    },
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["timetable_slots"] });
    qc.invalidateQueries({ queryKey: ["timetable_slots_all"] });
  };

  const slotsByDay = (d: number) => slots.filter((s: any) => s.day_of_week === d);

  const printTimetable = () => {
    if (!slots.length) return;
    const className = classId
      ? (classes.find((c: any) => c.id === classId)?.name ?? "")
      : "Toutes les classes";
    // Build hour rows from union of all start/end times
    const times = Array.from(
      new Set(slots.map((s: any) => `${s.start_time?.slice(0, 5)}–${s.end_time?.slice(0, 5)}`)),
    ).sort();
    const rows = times.map((t) => {
      return [
        t,
        ...DAYS.slice(0, 6).map((_, di) => {
          const cell = slots.find(
            (s: any) =>
              s.day_of_week === di &&
              `${s.start_time?.slice(0, 5)}–${s.end_time?.slice(0, 5)}` === t,
          );
          if (!cell) return "—";
          return [cell.subjects?.name, cell.room, cell.teachers?.full_name]
            .filter(Boolean)
            .join(" · ");
        }),
      ];
    });
    printBulletin({
      title: "Emploi du temps",
      headerRight: className,
      orientation: "landscape",
      columns: ["Horaire", ...DAYS.slice(0, 6)],
      rows,
    });
  };

  return (
    <div>
      <PageHeader
        title="Emploi du temps"
        description="Planning hebdomadaire par classe."
        action={
          <div className="flex gap-2 flex-wrap">
            <RoomAvailabilityDialog rooms={rooms} allSlots={allSlots} />
            <Button variant="outline" size="sm" onClick={printTimetable}>
              <Printer className="size-4" /> Imprimer
            </Button>
            {isAdmin && (
              <SlotDialog
                classes={classes}
                subjects={subjects}
                teachers={teachers}
                rooms={rooms}
                allSlots={allSlots}
                classId={classId}
                onDone={refresh}
              />
            )}
          </div>
        }
      />
      <div className="mb-4 max-w-xs">
        <Select
          value={classId || "__all__"}
          onValueChange={(v) => setClassId(v === "__all__" ? "" : v)}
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
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {DAYS.slice(0, 6).map((d, i) => (
          <div key={i} className="bg-card rounded-2xl border border-border p-4">
            <div className="font-semibold mb-2">{d}</div>
            {slotsByDay(i).length === 0 ? (
              <div className="text-xs text-muted-foreground">—</div>
            ) : (
              slotsByDay(i).map((s: any) => (
                <div
                  key={s.id}
                  className="border-l-2 border-primary pl-2 py-1 mb-2 text-sm flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="font-medium">
                      {s.start_time?.slice(0, 5)} – {s.end_time?.slice(0, 5)}
                    </div>
                    <div>
                      {s.subjects?.name}
                      {s.room ? ` · ${s.room}` : ""}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {s.teachers?.full_name ?? ""}
                    </div>
                  </div>
                  {isAdmin && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={async () => {
                        if (!(await askConfirm({ description: "Supprimer ce créneau ?" }))) return;
                        await supabase.from("timetable_slots").delete().eq("id", s.id);
                        refresh();
                      }}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function RoomAvailabilityDialog({ rooms, allSlots }: any) {
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(0);
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("09:00");

  const status = rooms.map((r: any) => {
    const conflicts = allSlots.filter(
      (s: any) =>
        s.room === r.name &&
        s.day_of_week === day &&
        overlaps(start, end, s.start_time?.slice(0, 5), s.end_time?.slice(0, 5)),
    );
    return { room: r, conflicts };
  });
  const free = status.filter((x: any) => x.conflicts.length === 0);
  const busy = status.filter((x: any) => x.conflicts.length > 0);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <DoorOpen className="size-4" /> Salles disponibles
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Disponibilité des salles</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <Label>Jour</Label>
            <Select value={String(day)} onValueChange={(x) => setDay(Number(x))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DAYS.map((d, i) => (
                  <SelectItem key={i} value={String(i)}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Début</Label>
            <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <Label>Fin</Label>
            <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
        {rooms.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucune salle enregistrée. Ajoutez-en depuis la page « Salles de classe ».
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
            <div>
              <div className="text-sm font-semibold text-emerald-600 mb-2">
                🟢 Libres ({free.length})
              </div>
              <div className="space-y-1">
                {free.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Aucune</p>
                ) : (
                  free.map((x: any) => (
                    <div key={x.room.id} className="text-sm border border-border rounded-lg p-2">
                      <div className="font-medium">{x.room.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {[x.room.building, x.room.capacity != null && `${x.room.capacity}p`]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div>
              <div className="text-sm font-semibold text-destructive mb-2">
                🔴 Occupées ({busy.length})
              </div>
              <div className="space-y-1">
                {busy.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Aucune</p>
                ) : (
                  busy.map((x: any) => (
                    <div key={x.room.id} className="text-sm border border-border rounded-lg p-2">
                      <div className="font-medium">{x.room.name}</div>
                      {x.conflicts.map((c: any) => (
                        <div key={c.id} className="text-xs text-muted-foreground">
                          {c.start_time?.slice(0, 5)}–{c.end_time?.slice(0, 5)} ·{" "}
                          {c.classes?.name ?? ""} · {c.subjects?.name ?? ""}
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
