import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { useAuth, type AppRole } from "@/lib/auth";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { X, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useState } from "react";

export const Route = createFileRoute("/_app/users")({
  component: UsersPage,
});

const ROLES: AppRole[] = ["admin", "teacher", "accountant", "parent"];

function UsersPage() {
  const { hasRole, loading, user } = useAuth();
  const qc = useQueryClient();

  const deleteUser = async (user_id: string) => {
    const { data, error } = await supabase.functions.invoke("delete-user", {
      body: { user_id },
    });
    if (error || (data as any)?.error) {
      return toast.error((data as any)?.error || error?.message || "Erreur");
    }
    toast.success("Utilisateur supprimé");
    qc.invalidateQueries({ queryKey: ["profiles"] });
    qc.invalidateQueries({ queryKey: ["all-user-roles"] });
  };

  const { data: profiles = [] } = useQuery({
    queryKey: ["profiles"],
    queryFn: async () =>
      (await supabase.from("profiles").select("*").order("created_at", { ascending: false }))
        .data ?? [],
    enabled: hasRole("admin"),
  });

  const { data: roles = [] } = useQuery({
    queryKey: ["all-user-roles"],
    queryFn: async () => (await supabase.from("user_roles").select("*")).data ?? [],
    enabled: hasRole("admin"),
  });

  if (loading) return <div className="text-muted-foreground">Chargement…</div>;
  if (!hasRole("admin")) return <Navigate to="/unauthorized" />;

  const rolesByUser = new Map<string, AppRole[]>();
  for (const r of roles) {
    const arr = rolesByUser.get(r.user_id) ?? [];
    arr.push(r.role as AppRole);
    rolesByUser.set(r.user_id, arr);
  }

  const addRole = async (user_id: string, role: AppRole) => {
    const { error } = await supabase.from("user_roles").insert({ user_id, role });
    if (error) return toast.error(error.message);
    toast.success("Rôle attribué");
    qc.invalidateQueries({ queryKey: ["all-user-roles"] });
  };

  const removeRole = async (user_id: string, role: AppRole) => {
    if (user_id === user?.id && role === "admin") {
      return toast.error("Vous ne pouvez pas retirer votre propre rôle administrateur.");
    }
    const { error } = await supabase
      .from("user_roles")
      .delete()
      .eq("user_id", user_id)
      .eq("role", role);
    if (error) return toast.error(error.message);
    toast.success("Rôle retiré");
    qc.invalidateQueries({ queryKey: ["all-user-roles"] });
  };

  return (
    <div>
      <PageHeader
        title="Utilisateurs & rôles"
        description="Attribuez les rôles aux utilisateurs inscrits."
      />
      <div className="border border-border rounded-lg bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nom</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Rôles actuels</TableHead>
              <TableHead className="w-56">Ajouter un rôle</TableHead>
              <TableHead className="w-20 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {profiles.map((p) => {
              const userRoles = rolesByUser.get(p.id) ?? [];
              const available = ROLES.filter((r) => !userRoles.includes(r));
              return (
                <UserRow
                  key={p.id}
                  id={p.id}
                  name={p.full_name || "—"}
                  email={p.email || "—"}
                  userRoles={userRoles}
                  available={available}
                  onAdd={addRole}
                  onRemove={removeRole}
                  onDelete={deleteUser}
                  isSelf={p.id === user?.id}
                />
              );
            })}
            {profiles.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                  Aucun utilisateur.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function UserRow({
  id,
  name,
  email,
  userRoles,
  available,
  onAdd,
  onRemove,
  onDelete,
  isSelf,
}: {
  id: string;
  name: string;
  email: string;
  userRoles: AppRole[];
  available: AppRole[];
  onAdd: (uid: string, r: AppRole) => void;
  onRemove: (uid: string, r: AppRole) => void;
  onDelete: (uid: string) => void;
  isSelf: boolean;
}) {
  const [pick, setPick] = useState<string>("");
  return (
    <TableRow>
      <TableCell className="font-medium">{name}</TableCell>
      <TableCell className="text-muted-foreground">{email}</TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-1.5">
          {userRoles.length === 0 && <span className="text-muted-foreground text-sm">Aucun</span>}
          {userRoles.map((r) => {
            const protectedRole = isSelf && r === "admin";
            return (
              <Badge key={r} variant="secondary" className="gap-1 capitalize">
                {r}
                <button
                  onClick={() => onRemove(id, r)}
                  disabled={protectedRole}
                  title={
                    protectedRole
                      ? "Vous ne pouvez pas retirer votre propre rôle administrateur"
                      : undefined
                  }
                  className={
                    protectedRole ? "cursor-not-allowed opacity-40" : "hover:text-destructive"
                  }
                  aria-label={`Retirer ${r}`}
                >
                  <X className="size-3" />
                </button>
              </Badge>
            );
          })}
        </div>
      </TableCell>
      <TableCell>
        <div className="flex gap-2">
          <Select value={pick} onValueChange={setPick}>
            <SelectTrigger>
              <SelectValue placeholder="Choisir…" />
            </SelectTrigger>
            <SelectContent>
              {available.map((r) => (
                <SelectItem key={r} value={r} className="capitalize">
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            disabled={!pick}
            onClick={() => {
              if (pick) {
                onAdd(id, pick as AppRole);
                setPick("");
              }
            }}
          >
            Ajouter
          </Button>
        </div>
      </TableCell>
      <TableCell className="text-right">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button size="icon" variant="ghost" disabled={isSelf} aria-label="Supprimer">
              <Trash2 className="size-4 text-destructive" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Supprimer cet utilisateur ?</AlertDialogTitle>
              <AlertDialogDescription>
                Cette action est irréversible. {name} sera définitivement supprimé.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction onClick={() => onDelete(id)}>Supprimer</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </TableCell>
    </TableRow>
  );
}
