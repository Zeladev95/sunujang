import { createFileRoute, Outlet, Navigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_app/hr")({
  component: HrLayout,
});

function HrLayout() {
  const { hasRole, rolesLoading } = useAuth();
  if (rolesLoading) {
    return <div className="p-8 text-muted-foreground text-sm">Chargement…</div>;
  }
  if (!hasRole("admin") && !hasRole("accountant")) return <Navigate to="/unauthorized" />;
  return <Outlet />;
}
