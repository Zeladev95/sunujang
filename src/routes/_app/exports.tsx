import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Download, Trash2, FileText } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { useConfirm } from "@/lib/confirm";

export const Route = createFileRoute("/_app/exports")({
  component: ExportsPage,
});

type ExportRow = {
  id: string;
  user_id: string;
  user_email: string | null;
  academic_year: string;
  file_path: string;
  file_name: string;
  file_size: number | null;
  created_at: string;
};

function formatSize(n: number | null) {
  if (!n) return "—";
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} Ko`;
  return `${(n / 1024 / 1024).toFixed(2)} Mo`;
}

function ExportsPage() {
  const askConfirm = useConfirm();
  const { roles } = useAuth();
  const isAdmin = roles.includes("admin" as any);
  const qc = useQueryClient();

  const q = useQuery({
    queryKey: ["pdf_exports"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pdf_exports")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as ExportRow[];
    },
  });

  const download = async (row: ExportRow) => {
    const { data, error } = await supabase.storage
      .from("exports")
      .createSignedUrl(row.file_path, 60);
    if (error || !data?.signedUrl) {
      toast.error("Téléchargement impossible : " + (error?.message ?? ""));
      return;
    }
    const a = document.createElement("a");
    a.href = data.signedUrl;
    a.download = row.file_name;
    a.target = "_blank";
    a.click();
  };

  const remove = async (row: ExportRow) => {
    if (!(await askConfirm({ description: `Supprimer définitivement "${row.file_name}" ?` })))
      return;
    const s = await supabase.storage.from("exports").remove([row.file_path]);
    if (s.error) {
      toast.error(s.error.message);
      return;
    }
    const d = await supabase.from("pdf_exports").delete().eq("id", row.id);
    if (d.error) {
      toast.error(d.error.message);
      return;
    }
    toast.success("Supprimé");
    qc.invalidateQueries({ queryKey: ["pdf_exports"] });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Historique des exports PDF</h1>
        <p className="text-muted-foreground mt-1">
          Tous les rapports générés depuis la page Graphiques & Rapports.
        </p>
      </div>

      <div className="bg-card rounded-2xl border border-border overflow-hidden">
        {q.isLoading ? (
          <p className="p-6 text-muted-foreground">Chargement…</p>
        ) : !q.data?.length ? (
          <div className="p-10 text-center text-muted-foreground">
            <FileText className="size-10 mx-auto mb-3 opacity-50" />
            Aucun export pour le moment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Fichier</th>
                  <th className="px-4 py-3 font-medium">Année scolaire</th>
                  <th className="px-4 py-3 font-medium">Utilisateur</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Taille</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {q.data.map((row) => (
                  <tr key={row.id} className="border-t border-border">
                    <td className="px-4 py-3 font-medium">{row.file_name}</td>
                    <td className="px-4 py-3">{row.academic_year}</td>
                    <td className="px-4 py-3 text-muted-foreground">{row.user_email ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {new Date(row.created_at).toLocaleString("fr-FR")}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{formatSize(row.file_size)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => download(row)}>
                          <Download className="size-4" />
                          Télécharger
                        </Button>
                        {isAdmin && (
                          <Button size="sm" variant="ghost" onClick={() => remove(row)}>
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
