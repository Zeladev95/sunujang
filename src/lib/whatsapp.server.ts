// Envoi de messages WhatsApp via Twilio (passerelle Lovable). Serveur uniquement.
const GATEWAY_URL = "https://connector-gateway.lovable.dev/twilio";
// Numéro d'envoi par défaut : bac à sable WhatsApp Twilio.
const DEFAULT_FROM = "+14155238886";

/** Normalise un numéro au format E.164 (+221 par défaut pour le Sénégal). */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = String(raw).replace(/[\s.\-()]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (!s.startsWith("+")) {
    if (/^7\d{8}$/.test(s) || /^3\d{8}$/.test(s)) s = "+221" + s;
    else if (/^221\d{9}$/.test(s)) s = "+" + s;
    else return null;
  }
  return /^\+\d{8,15}$/.test(s) ? s : null;
}

export function whatsappConfigured(): boolean {
  return !!process.env.LOVABLE_API_KEY && !!process.env.TWILIO_API_KEY;
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Limite anti-abus : nb de messages d'un objet vers un numéro sur la dernière heure. */
export async function recentSendCount(phone: string, purpose: string): Promise<number> {
  const db = await admin();
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await db
    .from("whatsapp_messages" as any)
    .select("id", { count: "exact", head: true })
    .eq("to_phone", phone)
    .eq("purpose", purpose)
    .gte("created_at", since);
  return count ?? 0;
}

export async function sendWhatsApp(opts: {
  to: string;
  body: string;
  purpose: string;
  schoolId?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const to = normalizePhone(opts.to);
  if (!to) return { ok: false, error: "Numéro invalide" };
  const lovableKey = process.env.LOVABLE_API_KEY;
  const twilioKey = process.env.TWILIO_API_KEY;
  if (!lovableKey || !twilioKey) return { ok: false, error: "WhatsApp non configuré" };
  const from = normalizePhone(process.env.TWILIO_WHATSAPP_FROM) ?? DEFAULT_FROM;

  let ok = false;
  let sid: string | null = null;
  let error: string | undefined;
  try {
    const res = await fetch(`${GATEWAY_URL}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": twilioKey,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        To: `whatsapp:${to}`,
        From: `whatsapp:${from}`,
        Body: opts.body.slice(0, 1600),
      }),
    });
    const text = await res.text();
    if (res.ok) {
      ok = true;
      try {
        sid = JSON.parse(text).sid ?? null;
      } catch {
        /* ignore */
      }
    } else {
      error = `Twilio ${res.status}: ${text.slice(0, 500)}`;
      console.error("WhatsApp send failed", error);
    }
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  try {
    const db = await admin();
    await db.from("whatsapp_messages" as any).insert({
      school_id: opts.schoolId ?? null,
      to_phone: to,
      purpose: opts.purpose,
      status: ok ? "sent" : "failed",
      provider_sid: sid,
      error_message: error ?? null,
    });
  } catch (e) {
    console.error("WhatsApp log failed", e);
  }
  return { ok, error };
}
