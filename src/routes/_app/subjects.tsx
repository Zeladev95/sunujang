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
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Trash2, Pencil, Search, X, BookOpen, Layers } from "lucide-react";
import { useEffect, useState } from "react";
import { Pager } from "@/components/Pager";
import { SubjectCoefficientsDialog } from "@/components/SubjectCoefficientsDialog";
import { useConfirm } from "@/lib/confirm";

export const Route = createFileRoute("/_app/subjects")({
  component: SubjectsPage,
});

function SubjectsPage() {
  const askConfirm = useConfirm();
  const { hasRole } = useAuth();
  const qc = useQueryClient();
  const isAdmin = hasRole("admin");
  const [editing, setEditing] = useState<any>(null);
  const [coefFor, setCoefFor] = useState<any>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects"],
    queryFn: async () => (await supabase.from("subjects").select("*").order("name")).data ?? [],
  });

  useEffect(() => {
    setPage(1);
  }, [query, pageSize, subjects.length]);

  const q = query.trim().toLowerCase();
  const visible = subjects.filter(
    (s: any) => !q || s.name?.toLowerCase().includes(q) || s.id?.toLowerCase().includes(q),
  );
  const paginated = visible.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div>
      <PageHeader
        title="Matières"
        description="Gérez les matières enseignées et leurs coefficients."
        action={
          isAdmin && (
            <FormDialog
              title="Nouvelle matière"
              initial={{ name: "", coefficient: 1 }}
              fields={[
                { name: "name", label: "Nom de la matière", required: true },
                {
                  name: "coefficient",
                  label: "Coefficient",
                  type: "number",
                  step: "0.5",
                  required: true,
                },
              ]}
              onSubmit={async (v) => {
                const { error } = await supabase.from("subjects").insert(v);
                if (error) return toast.error(error.message);
                toast.success("Matière ajoutée");
                qc.invalidateQueries({ queryKey: ["subjects"] });
              }}
            />
          )
        }
      />

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="size-4 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="Rechercher (nom, ID...)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-8 pr-8 h-9"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Effacer"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <span className="text-xs text-muted-foreground">
          {visible.length} matière{visible.length > 1 ? "s" : ""}
        </span>
      </div>

      <div className="bg-card rounded-2xl border border-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Matière</TableHead>
              <TableHead>Coefficient</TableHead>
              {isAdmin && <TableHead className="w-24"></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginated.map((s: any) => (
              <TableRow key={s.id}>
                <TableCell className="font-medium flex items-center gap-2">
                  <span className="size-8 rounded-lg bg-primary/10 text-primary grid place-items-center">
                    <BookOpen className="size-4" />
                  </span>
                  {s.name}
                </TableCell>
                <TableCell>{Number(s.coefficient).toLocaleString("fr-FR")}</TableCell>
                {isAdmin && (
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Coefficients par niveau"
                      onClick={() => setCoefFor(s)}
                    >
                      <Layers className="size-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => setEditing(s)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={async () => {
                        if (
                          !(await askConfirm({
                            description: "Supprimer cette matière ? Cette action est irréversible.",
                          }))
                        )
                          return;
                        const { error } = await supabase.from("subjects").delete().eq("id", s.id);
                        if (error) return toast.error(error.message);
                        toast.success("Matière supprimée");
                        qc.invalidateQueries({ queryKey: ["subjects"] });
                      }}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
            {visible.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-muted-foreground py-8">
                  Aucune matière.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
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
        <FormDialog
          open={!!editing}
          onOpenChange={(o) => !o && setEditing(null)}
          title="Modifier la matière"
          submitLabel="Mettre à jour"
          initial={{
            name: editing.name ?? "",
            coefficient: Number(editing.coefficient ?? 1),
          }}
          fields={[
            { name: "name", label: "Nom de la matière", required: true },
            {
              name: "coefficient",
              label: "Coefficient",
              type: "number",
              step: "0.5",
              required: true,
            },
          ]}
          onSubmit={async (v) => {
            const { error } = await supabase.from("subjects").update(v).eq("id", editing.id);
            if (error) return toast.error(error.message);
            toast.success("Matière modifiée");
            qc.invalidateQueries({ queryKey: ["subjects"] });
            setEditing(null);
          }}
        />
      )}

      {coefFor && (
        <SubjectCoefficientsDialog
          open={!!coefFor}
          onOpenChange={(o) => !o && setCoefFor(null)}
          subject={coefFor}
          canEdit={isAdmin}
        />
      )}
    </div>
  );
}
