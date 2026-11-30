import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export type School = {
  id: string;
  name: string;
  code: string;
  address: string | null;
  phone: string | null;
  email: string | null;
};

/**
 * Établissement courant de l'utilisateur connecté.
 * Toutes les données sont cloisonnées côté base par `school_id`,
 * on n'a donc besoin de cet identifiant que pour les écritures ciblées.
 */
export function useSchool() {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ["current-school", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("school_id")
        .eq("id", user!.id)
        .maybeSingle();
      const schoolId = profile?.school_id ?? null;
      if (!schoolId) return { schoolId: null, school: null as School | null };
      const { data: school } = await supabase
        .from("schools")
        .select("id,name,code,address,phone,email")
        .eq("id", schoolId)
        .maybeSingle();
      return { schoolId, school: (school ?? null) as School | null };
    },
  });

  return {
    schoolId: q.data?.schoolId ?? null,
    school: q.data?.school ?? null,
    loading: q.isPending,
  };
}

export function useSchoolId() {
  return useSchool().schoolId;
}
