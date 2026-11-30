import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { toast } from "sonner";
import { Plus, Trash2, Layers } from "lucide-react";
import { useConfirm } from "@/lib/confirm";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  subject: any;
  canEdit: boolean;
};

export function SubjectCoefficientsDialog({ open, onOpenChange, subject, canEdit }: Props) {
  const askConfirm = useConfirm();
  const qc = useQueryClient();
  const [newLevel, setNewLevel] = useState("");
  const [newCoef, setNewCoef] = useState(1);

  const { data: levels = [] } = useQuery({
    queryKey: ["class-levels"],
    enabled: open,
    queryFn: async () => {
      const { data } = await supabase.from("classes").select("level").not("level", "is", null);
      return Array.from(new Set((data ?? []).map((r: any) => r.level).filter(Boolean))).sort();
    },
  });

  const { data: rows = [] } = useQuery({
    queryKey: ["subject-coefficients", subject?.id],
    enabled: !!subject?.id && open,
    queryFn: async () =>
      (
        await supabase
          .from("subject_level_coefficients")
          .select("*")
          .eq("subject_id", subject.id)
          .order("level")
      ).data ?? [],
  });

  useEffect(() => {
    if (open) {
      setNewLevel("");
      setNewCoef(Number(subject?.coefficient ?? 1));
    }
  }, [open, subject]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["subject-coefficients", subject?.id] });

  const add = async () => {
    if (!newLevel) return toast.error("Choisir un niveau");
    if (newCoef <= 0) return toast.error("Coefficient invalide");
    const { error } = await supabase
      .from("subject_level_coefficients")
      .upsert(
        { subject_id: subject.id, level: newLevel, coefficient: newCoef },
        { onConflict: "subject_id,level" },
      );
    if (error) return toast.error(error.message);
    toast.success("Coefficient enregistré");
    setNewLevel("");
    setNewCoef(Number(subject?.coefficient ?? 1));
    refresh();
  };

  const update = async (id: string, value: number) => {
    const { error } = await supabase
      .from("subject_level_coefficients")
      .update({ coefficient: value, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) return toast.error(error.message);
    refresh();
  };

  const remove = async (id: string) => {
    if (!(await askConfirm({ description: "Supprimer ce coefficient ?" }))) return;
    const { error } = await supabase.from("subject_level_coefficients").delete().eq("id", id);
    if (error) return toast.error(error.message);
    refresh();
  };

  const usedLevels = new Set(rows.map((r: any) => r.level));
  const availableLevels = levels.filter((l: any) => !usedLevels.has(l));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="size-5" /> Coefficients par niveau — {subject?.name}
          </DialogTitle>
        </DialogHeader>

        <div className="rounded-lg border p-3 bg-muted/30 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Coefficient par défaut</span>
            <span className="font-semibold">
              {Number(subject?.coefficient ?? 1).toLocaleString("fr-FR")}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Utilisé si aucun coefficient spécifique n'est défini pour le niveau de la classe.
          </p>
        </div>

        <div className="space-y-1.5 max-h-72 overflow-y-auto">
          {rows.map((r: any) => (
            <div key={r.id} className="flex items-center gap-2 rounded-lg border p-2">
              <span className="px-2 py-1 rounded bg-primary/10 text-primary text-xs font-semibold min-w-12 text-center">
                {r.level}
              </span>
              <Input
                type="number"
                step="0.5"
                min={0}
                defaultValue={Number(r.coefficient)}
                disabled={!canEdit}
                className="h-8 max-w-28"
                onBlur={(e) => {
                  const v = Number(e.target.value);
                  if (v !== Number(r.coefficient)) update(r.id, v);
                }}
              />
              <span className="text-xs text-muted-foreground flex-1">coefficient</span>
              {canEdit && (
                <Button size="icon" variant="ghost" onClick={() => remove(r.id)}>
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              )}
            </div>
          ))}
          {rows.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">
              Aucun coefficient spécifique. Le coefficient par défaut sera utilisé.
            </p>
          )}
        </div>

        {canEdit && (
          <div className="rounded-lg border p-3 space-y-2">
            <p className="text-sm font-medium">Ajouter un coefficient</p>
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <Label className="text-xs">Niveau</Label>
                <Select value={newLevel} onValueChange={setNewLevel}>
                  <SelectTrigger>
                    <SelectValue placeholder="Niveau..." />
                  </SelectTrigger>
                  <SelectContent>
                    {availableLevels.length === 0 && (
                      <div className="px-2 py-1.5 text-xs text-muted-foreground">
                        Tous les niveaux sont assignés
                      </div>
                    )}
                    {availableLevels.map((l: any) => (
                      <SelectItem key={l} value={l}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Coefficient</Label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  value={newCoef}
                  onChange={(e) => setNewCoef(Number(e.target.value))}
                  className="w-28"
                />
              </div>
              <Button onClick={add} disabled={!newLevel}>
                <Plus className="size-4" />
              </Button>
            </div>
            {levels.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Aucun niveau défini sur les classes. Renseignez le champ « niveau » d'au moins une
                classe.
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fermer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
