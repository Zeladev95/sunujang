import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Identifiant d'établissement de l'utilisateur courant : l'historique des
// envois est technique (non soumis au RLS), on le cloisonne donc ici.
async function currentSchoolId(supabase: any, userId: string): Promise<string> {
  const { data } = await supabase
    .from("profiles")
    .select("school_id")
    .eq("id", userId)
    .maybeSingle();
  const schoolId = data?.school_id as string | null | undefined;
  if (!schoolId) throw new Response("Forbidden", { status: 403 });
  return schoolId;
}

export const getCommunicationRecipients = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const allowed = (roles ?? []).some(
      (r: { role: string }) => r.role === "admin" || r.role === "teacher",
    );
    if (!allowed) throw new Response("Forbidden", { status: 403 });

    const [classesRes, studentsRes, teachersRes] = await Promise.all([
      supabase.from("classes").select("id, name, year"),
      supabase
        .from("students")
        .select("id, full_name, parent_email, class_id, classes(name, year)")
        .eq("status", "actif"),
      supabase.from("teachers").select("id, full_name, email").eq("is_active", true),
    ]);

    return {
      classes: classesRes.data ?? [],
      students: studentsRes.data ?? [],
      teachers: teachersRes.data ?? [],
    };
  });

export const getCommunicationHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const isAdmin = (roles ?? []).some((r: { role: string }) => r.role === "admin");
    if (!isAdmin) throw new Response("Forbidden", { status: 403 });

    const schoolId = await currentSchoolId(supabase, userId);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("email_send_log")
      .select(
        "id, message_id, template_name, recipient_email, status, error_message, metadata, created_at",
      )
      .eq("metadata->>school_id", schoolId)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);

    // Dedupe by message_id (keep latest)
    const seen = new Set<string>();
    const rows: typeof data = [];
    for (const r of data ?? []) {
      const key = r.message_id ?? r.id;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push(r);
    }
    return { rows };
  });

export const deleteCommunicationHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ ids: z.array(z.string().uuid()).min(1).max(1000) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const isAdmin = (roles ?? []).some((r: { role: string }) => r.role === "admin");
    if (!isAdmin) throw new Response("Forbidden", { status: 403 });

    const schoolId = await currentSchoolId(supabase, userId);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: selectedRows, error: lookupError } = await supabaseAdmin
      .from("email_send_log")
      .select("id, message_id")
      .eq("metadata->>school_id", schoolId)
      .in("id", data.ids);
    if (lookupError) throw new Error(lookupError.message);

    const messageIds = Array.from(
      new Set((selectedRows ?? []).map((row) => row.message_id).filter(Boolean)),
    );
    let deleted = 0;

    if (messageIds.length > 0) {
      const { error, count } = await supabaseAdmin
        .from("email_send_log")
        .delete({ count: "exact" })
        .eq("metadata->>school_id", schoolId)
        .in("message_id", messageIds);
      if (error) throw new Error(error.message);
      deleted += count ?? 0;
    }

    const { error, count } = await supabaseAdmin
      .from("email_send_log")
      .delete({ count: "exact" })
      .eq("metadata->>school_id", schoolId)
      .in("id", data.ids);
    if (error) throw new Error(error.message);

    return { deleted: deleted + (count ?? 0) };
  });
