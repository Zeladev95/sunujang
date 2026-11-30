import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FormDialog, PageHeader } from "@/components/FormDialog";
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
import { Trash2, Pencil } from "lucide-react";
import { useState } from "react";
import { useAppSettings } from "@/lib/app-settings";
import { useConfirm } from "@/lib/confirm";

export const Route = createFileRoute("/_app/classes")({
  component: ClassesPage,
});

function ClassesPage() {
  const askConfirm = useConfirm();
  const { hasRole } = useAuth();
  const qc = useQueryClient();
  const isAdmin = hasRole("admin");
  const settings = useAppSettings();
  const currentYear = settings.academic_year;
  const [editing, setEditing] = useState<any>(null);

  const { data: all = [], isPending } = useQuery({
    queryKey: ["classes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("classes").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });
  const data = all.filter((c: any) => c.year === currentYear);

  return (
    <div>
      <PageHeader
        title="Classes"
        description={`Année scolaire en cours : ${currentYear}`}
        action={
          isAdmin && (
            <FormDialog
              title="Nouvelle classe"
              initial={{ name: "", level: "", year: currentYear }}
              fields={[
                { name: "name", label: "Nom (ex: 6e A)", required: true },
                { name: "level", label: "Niveau (ex: 6e)" },
                { name: "year", label: "Année scolaire", required: true },
              ]}
              onSubmit={async (v) => {
                const { error } = await supabase.from("classes").insert(v);
                if (error) return toast.error(error.message);
                toast.success("Classe créée");
                qc.invalidateQueries({ queryKey: ["classes"] });
              }}
            />
          )
        }
      />

      <div className="bg-card rounded-2xl border border-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nom</TableHead>
              <TableHead>Niveau</TableHead>
              <TableHead>Année</TableHead>
              {isAdmin && <TableHead></TableHead>}
            </TableRow>
          </TableHeader>
          {isPending ? (
            <TableSkeleton columns={isAdmin ? 4 : 3} rows={5} />
          ) : (
            <TableBody>
              {data.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell>{c.level || "—"}</TableCell>
                  <TableCell>{c.year}</TableCell>
                  {isAdmin && (
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => setEditing(c)}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={async () => {
                          if (
                            !(await askConfirm({
                              description:
                                "Supprimer cette classe ? Cette action est irréversible.",
                            }))
                          )
                            return;
                          const { error } = await supabase.from("classes").delete().eq("id", c.id);
                          if (error) return toast.error(error.message);
                          qc.invalidateQueries({ queryKey: ["classes"] });
                        }}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {data.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    Aucune classe.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          )}
        </Table>
      </div>

      {editing && (
        <FormDialog
          open={!!editing}
          onOpenChange={(o) => !o && setEditing(null)}
          title="Modifier la classe"
          submitLabel="Mettre à jour"
          initial={{
            name: editing.name ?? "",
            level: editing.level ?? "",
            year: editing.year ?? currentYear,
          }}
          fields={[
            { name: "name", label: "Nom", required: true },
            { name: "level", label: "Niveau" },
            { name: "year", label: "Année scolaire", required: true },
          ]}
          onSubmit={async (v) => {
            const { error } = await supabase.from("classes").update(v).eq("id", editing.id);
            if (error) return toast.error(error.message);
            toast.success("Classe modifiée");
            qc.invalidateQueries({ queryKey: ["classes"] });
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
