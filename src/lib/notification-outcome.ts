export interface NotificationOutcome {
  queued: number;
  total: number;
  whatsappSent?: number;
  failed?: number;
  suppressed?: number;
  errorMessage?: string;
}

export function notificationAccepted(result: NotificationOutcome): boolean {
  return result.queued > 0 || (result.whatsappSent ?? 0) > 0;
}

export function notificationFeedback(result: NotificationOutcome): {
  level: "success" | "warning" | "error";
  message: string;
} {
  const sent = `${result.queued}/${result.total} mail(s) accepté(s) pour envoi, ${result.whatsappSent ?? 0} message(s) WhatsApp envoyé(s).`;
  const detail = result.errorMessage ?? "Certains destinataires sont bloqués ou l’envoi a échoué.";
  if (!notificationAccepted(result))
    return { level: "error", message: `Aucun message envoyé. ${detail}` };
  if (result.queued < result.total) return { level: "warning", message: `${sent} ${detail}` };
  return { level: "success", message: sent };
}
