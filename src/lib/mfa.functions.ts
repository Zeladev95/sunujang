import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const removeMfaFactor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ factorId: z.string().min(1) }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: list, error: listError } = await supabaseAdmin.auth.admin.mfa.listFactors({
      userId: context.userId,
    });
    if (listError) throw new Error(listError.message);
    const owned = (list?.factors ?? []).some((f) => f.id === data.factorId);
    if (!owned) throw new Error("Facteur introuvable pour ce compte.");

    const { error } = await supabaseAdmin.auth.admin.mfa.deleteFactor({
      id: data.factorId,
      userId: context.userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Génère 10 nouveaux codes de récupération (les anciens sont révoqués). */
export const generateRecoveryCodes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { hashRecoveryCode, makeRecoveryCode } = await import("./mfa-codes.server");

    const codes = Array.from({ length: 10 }, () => makeRecoveryCode());
    await supabaseAdmin.from("mfa_recovery_codes").delete().eq("user_id", context.userId);
    const rows = await Promise.all(
      codes.map(async (c) => ({
        user_id: context.userId,
        code_hash: await hashRecoveryCode(c),
      })),
    );
    const { error } = await supabaseAdmin.from("mfa_recovery_codes").insert(rows);
    if (error) throw new Error(error.message);
    return { codes };
  });

/** Nombre de codes de récupération restants. */
export const recoveryCodesStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("mfa_recovery_codes")
      .select("id, used_at")
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    const total = data?.length ?? 0;
    const remaining = (data ?? []).filter((r) => !r.used_at).length;
    return { total, remaining };
  });

/**
 * Consomme un code de récupération : le code est marqué utilisé et les facteurs
 * TOTP sont désenrôlés pour permettre à l'utilisateur de se connecter puis de
 * reconfigurer sa 2FA.
 */
export const consumeRecoveryCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ code: z.string().min(6).max(64) }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { hashRecoveryCode, normalizeRecoveryCode } = await import("./mfa-codes.server");

    const hash = await hashRecoveryCode(normalizeRecoveryCode(data.code));
    const { data: match, error } = await supabaseAdmin
      .from("mfa_recovery_codes")
      .select("id")
      .eq("user_id", context.userId)
      .eq("code_hash", hash)
      .is("used_at", null)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!match) throw new Error("Code de récupération invalide ou déjà utilisé.");

    await supabaseAdmin
      .from("mfa_recovery_codes")
      .update({ used_at: new Date().toISOString() })
      .eq("id", match.id);

    const { data: list } = await supabaseAdmin.auth.admin.mfa.listFactors({
      userId: context.userId,
    });
    for (const f of list?.factors ?? []) {
      await supabaseAdmin.auth.admin.mfa.deleteFactor({ id: f.id, userId: context.userId });
    }

    const { data: rest } = await supabaseAdmin
      .from("mfa_recovery_codes")
      .select("id")
      .eq("user_id", context.userId)
      .is("used_at", null);
    return { ok: true, remaining: rest?.length ?? 0 };
  });
