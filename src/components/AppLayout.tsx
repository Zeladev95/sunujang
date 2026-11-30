import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { SignedAvatarImage } from "@/components/SignedImg";
import { NotificationsBell } from "@/components/NotificationsBell";
import { useAuth } from "@/lib/auth";
import {
  GraduationCap,
  LayoutDashboard,
  Users,
  School,
  UserCog,
  ClipboardList,
  Wallet,
  Banknote,
  ShieldCheck,
  Settings,
  Building2,
  BarChart3,
  FileDown,
  FileText,
  LogOut,
  Menu,
  BookOpen,
  UtensilsCrossed,
  CalendarDays,
  NotebookPen,
  ClipboardCheck,
  Gavel,
  DoorOpen,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  Megaphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEffect, useState, type ComponentType } from "react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  useAppSettings,
  useGlobalAcademicYear,
  useActiveAcademicYearOverride,
  setActiveAcademicYear,
} from "@/lib/app-settings";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type NavItem = {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  roles: readonly string[];
};

type NavGroup = {
  type: "group";
  label: string;
  icon: ComponentType<{ className?: string }>;
  roles: readonly string[];
  children: NavItem[];
};

type NavEntry = NavItem | NavGroup;

const NAV: readonly NavEntry[] = [
  {
    to: "/dashboard",
    label: "Tableau de bord",
    icon: LayoutDashboard,
    roles: ["admin", "teacher", "accountant", "parent"],
  },
  { to: "/classes", label: "Classes", icon: School, roles: ["admin", "teacher"] },
  {
    type: "group",
    label: "Élèves",
    icon: Users,
    roles: ["admin", "teacher", "accountant", "parent"],
    children: [
      {
        to: "/students",
        label: "Liste des élèves",
        icon: Users,
        roles: ["admin", "teacher", "accountant", "parent"],
      },
      {
        to: "/attendance",
        label: "Absences & retards",
        icon: ClipboardCheck,
        roles: ["admin", "teacher", "parent"],
      },
      {
        to: "/student-attendance-summary",
        label: "Bilan présence",
        icon: ClipboardCheck,
        roles: ["admin", "teacher"],
      },
      {
        to: "/grades",
        label: "Notes & Bulletins",
        icon: ClipboardList,
        roles: ["admin", "teacher", "parent"],
      },
      {
        to: "/bulletin-template",
        label: "Modèle de bulletin",
        icon: FileText,
        roles: ["admin", "teacher"],
      },
      {
        to: "/payments",
        label: "Paiements scolarité",
        icon: Wallet,
        roles: ["admin", "accountant", "parent"],
      },
      {
        to: "/meals",
        label: "Restauration",
        icon: UtensilsCrossed,
        roles: ["admin", "accountant"],
      },
    ],
  },
  {
    type: "group",
    label: "Enseignants",
    icon: UserCog,
    roles: ["admin", "accountant", "teacher"],
    children: [
      {
        to: "/teachers",
        label: "Liste des enseignants",
        icon: UserCog,
        roles: ["admin", "accountant"],
      },
      {
        to: "/teacher-attendance",
        label: "Présence",
        icon: ClipboardCheck,
        roles: ["admin", "accountant", "teacher"],
      },
    ],
  },
  {
    type: "group",
    label: "RH & Paie",
    icon: Banknote,
    roles: ["admin", "accountant"],
    children: [
      {
        to: "/hr",
        label: "Tableau de bord RH",
        icon: LayoutDashboard,
        roles: ["admin", "accountant"],
      },
      {
        to: "/hr/calendar",
        label: "Calendrier scolaire",
        icon: CalendarDays,
        roles: ["admin", "accountant"],
      },
      {
        to: "/hr/holidays",
        label: "Jours fériés",
        icon: CalendarDays,
        roles: ["admin", "accountant"],
      },
      {
        to: "/hr/payroll",
        label: "Génération de paie",
        icon: Banknote,
        roles: ["admin", "accountant"],
      },
      { to: "/hr/payslips", label: "Bulletins", icon: FileDown, roles: ["admin", "accountant"] },
      {
        to: "/hr/payslip-template",
        label: "Modèle de bulletin de paie",
        icon: FileText,
        roles: ["admin"],
      },
      {
        to: "/hr/profiles",
        label: "Contrats & rémunération",
        icon: UserCog,
        roles: ["admin", "accountant"],
      },
      {
        to: "/hr/advances",
        label: "Avances & prêts",
        icon: UserCog,
        roles: ["admin", "accountant"],
      },
      { to: "/hr/settings", label: "Paramètres paie", icon: Settings, roles: ["admin"] },
    ],
  },
  { to: "/subjects", label: "Matières", icon: BookOpen, roles: ["admin", "teacher"] },
  { to: "/rooms", label: "Salles de classe", icon: DoorOpen, roles: ["admin", "teacher"] },
  {
    to: "/timetable",
    label: "Emploi du temps",
    icon: CalendarDays,
    roles: ["admin", "teacher", "parent"],
  },
  {
    to: "/lessons",
    label: "Cahier de textes",
    icon: NotebookPen,
    roles: ["admin", "teacher", "parent"],
  },
  {
    to: "/council",
    label: "Conseils de classe",
    icon: Gavel,
    roles: ["admin", "teacher"],
  },
  {
    to: "/reports",
    label: "Graphiques & Rapports",
    icon: BarChart3,
    roles: ["admin", "accountant"],
  },
  {
    to: "/communications",
    label: "Communication",
    icon: Megaphone,
    roles: ["admin", "teacher"],
  },
  { to: "/exports", label: "Historique exports", icon: FileDown, roles: ["admin", "accountant"] },
  { to: "/promotion", label: "Passage de classe", icon: GraduationCap, roles: ["admin"] },
  { to: "/users", label: "Utilisateurs & rôles", icon: ShieldCheck, roles: ["admin"] },
  { to: "/audit", label: "Journal d'audit", icon: ShieldCheck, roles: ["admin"] },
  {
    to: "/security",
    label: "Sécurité du compte",
    icon: ShieldCheck,
    roles: ["admin", "teacher", "accountant", "parent"],
  },
  { to: "/settings", label: "Paramètres", icon: Settings, roles: ["admin"] },
  {
    to: "/saas",
    label: "Administration SaaS",
    icon: Building2,
    roles: ["superadmin"],
  },
];

const COLLAPSE_KEY = "sunujang:sidebar-collapsed";

export function AppLayout() {
  const { user, roles, signOut } = useAuth();
  const settings = useAppSettings();
  const nav = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(COLLAPSE_KEY) === "1";
  });
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    }
  }, [collapsed]);

  const { data: meProfile } = useQuery({
    queryKey: ["my-profile-avatar", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("avatar_url, full_name")
        .eq("id", user!.id)
        .maybeSingle();
      return data as { avatar_url: string | null; full_name: string | null } | null;
    },
  });

  const isTeacherOnly = roles.includes("teacher") && !roles.includes("admin");
  const isParentOnly =
    roles.includes("parent") &&
    !roles.includes("admin") &&
    !roles.includes("teacher") &&
    !roles.includes("accountant");
  const PARENT_ALLOWED = ["/grades", "/payments", "/timetable", "/lessons", "/attendance"];

  const itemAllowed = (n: NavItem) => {
    if (isParentOnly) return PARENT_ALLOWED.includes(n.to);
    if (isTeacherOnly) return n.roles.includes("teacher");
    return n.roles.some((r) => roles.includes(r as any));
  };

  const isGroup = (e: NavEntry): e is NavGroup => "type" in e && e.type === "group";
  const allowed: NavEntry[] = NAV.flatMap<NavEntry>((entry) => {
    if (isGroup(entry)) {
      const children = entry.children.filter(itemAllowed);
      if (children.length === 0) return [];
      return [{ ...entry, children }];
    }
    return itemAllowed(entry) ? [entry] : [];
  });

  const isGroupActive = (g: NavGroup) => g.children.some((c) => path.startsWith(c.to));

  return (
    <TooltipProvider delayDuration={150}>
      <div className="min-h-dvh flex bg-background lg:h-dvh lg:overflow-hidden">
        {open && (
          <div
            className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm lg:hidden animate-in fade-in"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
        )}
        <aside
          className={cn(
            "fixed lg:sticky inset-y-0 left-0 lg:top-0 z-40 h-dvh lg:h-dvh bg-card border-r border-border flex flex-col transition-[width,transform] duration-300 ease-out",
            collapsed ? "lg:w-[72px]" : "lg:w-64",
            "w-64",
            open ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
          )}
        >
          <div
            className={cn(
              "border-b border-border flex items-center gap-3 transition-all",
              collapsed ? "p-3 justify-center" : "p-5",
            )}
          >
            {settings.logo_url ? (
              <img
                src={settings.logo_url}
                alt="logo"
                className="size-10 rounded-xl object-contain bg-secondary border border-border shrink-0"
              />
            ) : (
              <div className="size-10 rounded-xl bg-gradient-to-br from-primary to-primary/70 text-primary-foreground grid place-items-center shadow-sm shrink-0">
                <GraduationCap className="size-5" />
              </div>
            )}
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-tight truncate">{settings.school_name}</p>
                <YearSwitcher />
              </div>
            )}
          </div>
          <nav className="flex-1 p-3 space-y-1 overflow-y-auto scrollbar-thin">
            {allowed.map((entry) => {
              if (isGroup(entry)) {
                const Icon = entry.icon;
                const activeGroup = isGroupActive(entry);
                const isOpen = openGroups[entry.label] ?? activeGroup;
                if (collapsed) {
                  return (
                    <Tooltip key={entry.label}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => setCollapsed(false)}
                          className={cn(
                            "w-full flex items-center justify-center p-2.5 rounded-lg transition-all hover:scale-105",
                            activeGroup
                              ? "bg-primary/10 text-primary"
                              : "text-foreground hover:bg-secondary",
                          )}
                        >
                          <Icon className="size-5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="right">{entry.label}</TooltipContent>
                    </Tooltip>
                  );
                }
                return (
                  <div key={entry.label}>
                    <button
                      type="button"
                      onClick={() => setOpenGroups((prev) => ({ ...prev, [entry.label]: !isOpen }))}
                      className={cn(
                        "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors",
                        activeGroup
                          ? "bg-secondary text-foreground"
                          : "text-foreground hover:bg-secondary",
                      )}
                    >
                      <Icon className="size-4" />
                      <span className="flex-1 text-left">{entry.label}</span>
                      <ChevronDown
                        className={cn(
                          "size-4 transition-transform",
                          isOpen ? "rotate-0" : "-rotate-90",
                        )}
                      />
                    </button>
                    {isOpen && (
                      <div className="mt-1 ml-3 pl-3 border-l border-border space-y-1 animate-in fade-in slide-in-from-top-1">
                        {entry.children.map((c) => {
                          const CIcon = c.icon;
                          const active = path === c.to;
                          return (
                            <Link
                              key={c.to}
                              to={c.to}
                              onClick={() => setOpen(false)}
                              className={cn(
                                "flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all",
                                active
                                  ? "bg-primary text-primary-foreground shadow-sm"
                                  : "text-foreground hover:bg-secondary hover:translate-x-0.5",
                              )}
                            >
                              <CIcon className="size-4" />
                              {c.label}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }
              const n = entry;
              const Icon = n.icon;
              const active = path.startsWith(n.to);
              if (collapsed) {
                return (
                  <Tooltip key={n.to}>
                    <TooltipTrigger asChild>
                      <Link
                        to={n.to}
                        onClick={() => setOpen(false)}
                        className={cn(
                          "w-full flex items-center justify-center p-2.5 rounded-lg transition-all hover:scale-105",
                          active
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "text-foreground hover:bg-secondary",
                        )}
                      >
                        <Icon className="size-5" />
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="right">{n.label}</TooltipContent>
                  </Tooltip>
                );
              }
              return (
                <Link
                  key={n.to}
                  to={n.to}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all",
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-foreground hover:bg-secondary hover:translate-x-0.5",
                  )}
                >
                  <Icon className="size-4" />
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className={cn("border-t border-border", collapsed ? "p-2" : "p-3")}>
            {collapsed ? (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      to="/profile"
                      onClick={() => setOpen(false)}
                      className="flex items-center justify-center p-2 mb-1 rounded-lg hover:bg-secondary"
                    >
                      <Avatar className="size-9 shrink-0">
                        {meProfile?.avatar_url && (
                          <SignedAvatarImage src={meProfile.avatar_url} alt="avatar" />
                        )}
                        <AvatarFallback>
                          {(meProfile?.full_name || user?.email || "?").slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right">{user?.email}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="w-full"
                      onClick={async () => {
                        await signOut();
                        nav({ to: "/login" });
                      }}
                    >
                      <LogOut className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">Déconnexion</TooltipContent>
                </Tooltip>
              </>
            ) : (
              <>
                <Link
                  to="/profile"
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 mb-2 rounded-lg transition-colors",
                    path.startsWith("/profile") ? "bg-secondary" : "hover:bg-secondary",
                  )}
                >
                  <Avatar className="size-9 shrink-0">
                    {meProfile?.avatar_url && (
                      <SignedAvatarImage src={meProfile.avatar_url} alt="avatar" />
                    )}
                    <AvatarFallback>
                      {(meProfile?.full_name || user?.email || "?").slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{user?.email}</p>
                    <p className="text-xs text-muted-foreground capitalize truncate">
                      {roles.join(", ") || "—"}
                    </p>
                  </div>
                </Link>
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-2"
                  onClick={async () => {
                    await signOut();
                    nav({ to: "/login" });
                  }}
                >
                  <LogOut className="size-4" /> Déconnexion
                </Button>
              </>
            )}
          </div>
        </aside>

        <div className="flex-1 flex min-h-dvh min-w-0 flex-col bg-background lg:min-h-0">
          <header className="h-14 shrink-0 border-b border-border bg-card/80 backdrop-blur-md flex items-center px-4 gap-3 sticky top-0 z-20">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setOpen(!open)}
              className="lg:hidden"
              aria-label="Ouvrir le menu"
            >
              <Menu className="size-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:inline-flex"
              aria-label={collapsed ? "Déplier la sidebar" : "Replier la sidebar"}
            >
              {collapsed ? (
                <PanelLeftOpen className="size-5" />
              ) : (
                <PanelLeftClose className="size-5" />
              )}
            </Button>
            <p className="font-semibold lg:hidden">{settings.school_name || "Sunujang"}</p>
            <div className="ml-auto flex items-center gap-1">
              <NotificationsBell />
            </div>
          </header>
          <main
            key={path}
            className="flex-1 min-w-0 overflow-x-hidden bg-background p-4 lg:min-h-0 lg:overflow-auto lg:p-8 animate-in fade-in slide-in-from-bottom-2 duration-300"
          >
            <Outlet />
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}

function YearSwitcher() {
  const globalYear = useGlobalAcademicYear();
  const override = useActiveAcademicYearOverride();
  const active = override ?? globalYear;

  const { data: classYears = [] } = useQuery({
    queryKey: ["classes-years"],
    queryFn: async () => {
      const { data } = await supabase.from("classes").select("year");
      const set = new Set<string>();
      (data ?? []).forEach((c: { year: string | null }) => {
        if (c.year) set.add(c.year);
      });
      return Array.from(set);
    },
    staleTime: 60_000,
  });

  const years = Array.from(new Set<string>([globalYear, active, ...classYears]))
    .sort()
    .reverse();

  return (
    <div className="mt-0.5">
      <Select
        value={active}
        onValueChange={(v) => setActiveAcademicYear(v === globalYear ? null : v)}
      >
        <SelectTrigger
          className="h-6 px-1.5 py-0 text-xs border-0 bg-transparent text-muted-foreground hover:text-foreground gap-1 [&>svg]:size-3 focus:ring-0 focus:ring-offset-0 shadow-none"
          aria-label="Année scolaire active"
          title="Changer votre année scolaire active (local à votre session)"
        >
          <span className="truncate">
            Année <SelectValue />
          </span>
        </SelectTrigger>
        <SelectContent>
          {years.map((y) => (
            <SelectItem key={y} value={y} className="text-xs">
              {y}
              {y === globalYear ? " (défaut)" : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
