import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Trash2, Pencil, DoorOpen } from "lucide-react";
import { useConfirm } from "@/lib/confirm";

export const Route = createFileRoute("/_app/rooms")({ component: RoomsPage });

function RoomDialog({ initial, onDone }: { initial?: any; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({
    name: initial?.name ?? "",
    building: initial?.building ?? "",
    floor: initial?.floor ?? "",
    capacity: initial?.capacity ?? "",
    notes: initial?.notes ?? "",
    is_active: initial?.is_active ?? true,
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {initial ? (
          <Button size="icon" variant="ghost">
            <Pencil className="size-4" />
          </Button>
        ) : (
          <Button>
            <Plus className="size-4" /> Nouvelle salle
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initial ? "Modifier la salle" : "Nouvelle salle"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!v.name.trim()) return toast.error("Nom requis");
            const payload: any = {
              name: v.name.trim(),
              building: v.building || null,
              floor: v.floor || null,
              capacity: v.capacity === "" ? null : Number(v.capacity),
              notes: v.notes || null,
              is_active: v.is_active,
            };
            const { error } = initial
              ? await supabase.from("rooms").update(payload).eq("id", initial.id)
              : await supabase.from("rooms").insert(payload);
            if (error) return toast.error(error.message);
            toast.success("Enregistré");
            setOpen(false);
            onDone();
          }}
        >
          <div>
            <Label>Nom de la salle</Label>
            <Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Bâtiment</Label>
              <Input
                value={v.building}
                onChange={(e) => setV({ ...v, building: e.target.value })}
              />
            </div>
            <div>
              <Label>Étage</Label>
              <Input value={v.floor} onChange={(e) => setV({ ...v, floor: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Capacité</Label>
            <Input
              type="number"
              min={0}
              value={v.capacity}
              onChange={(e) => setV({ ...v, capacity: e.target.value })}
            />
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea
              rows={2}
              value={v.notes}
              onChange={(e) => setV({ ...v, notes: e.target.value })}
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="active"
              checked={v.is_active}
              onChange={(e) => setV({ ...v, is_active: e.target.checked })}
            />
            <Label htmlFor="active">Salle active</Label>
          </div>
          <DialogFooter>
            <Button type="submit">Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RoomsPage() {
  const askConfirm = useConfirm();
  const { hasRole } = useAuth();
  const isAdmin = hasRole("admin");
  const qc = useQueryClient();
  const { data: rooms = [] } = useQuery({
    queryKey: ["rooms"],
    queryFn: async () => (await supabase.from("rooms").select("*").order("name")).data ?? [],
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["rooms"] });

  return (
    <div>
      <PageHeader
        title="Salles de classe"
        description="Liste des salles disponibles pour les cours."
        action={isAdmin && <RoomDialog onDone={refresh} />}
      />
      {rooms.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border text-center py-10 text-muted-foreground text-sm">
          <DoorOpen className="size-8 mx-auto mb-2 opacity-50" /> Aucune salle enregistrée.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {rooms.map((r: any) => (
            <div key={r.id} className="bg-card rounded-2xl border border-border p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold flex items-center gap-2">
                    <DoorOpen className="size-4 text-primary" /> {r.name}
                    {!r.is_active && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                        inactive
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {[
                      r.building,
                      r.floor && `Étage ${r.floor}`,
                      r.capacity != null && `${r.capacity} places`,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </div>
                  {r.notes && <p className="text-sm mt-2 whitespace-pre-wrap">{r.notes}</p>}
                </div>
                {isAdmin && (
                  <div className="flex gap-1">
                    <RoomDialog initial={r} onDone={refresh} />
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={async () => {
                        if (
                          !(await askConfirm({ description: `Supprimer la salle "${r.name}" ?` }))
                        )
                          return;
                        const { error } = await supabase.from("rooms").delete().eq("id", r.id);
                        if (error) return toast.error(error.message);
                        refresh();
                      }}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
