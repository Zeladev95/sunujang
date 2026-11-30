export interface ResendEmailInput {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
  idempotencyKey?: string;
}

export interface ResendEmailResult {
  id: string;
}

export class ResendEmailError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "ResendEmailError";
  }
}

const DEFAULT_FROM = "Sunu Jang <noreply@notify.sunujang.online>";

export async function sendResendEmail(
  input: ResendEmailInput,
): Promise<ResendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  if (!input.to || (Array.isArray(input.to) && input.to.length === 0)) {
    throw new Error("Email recipient is required");
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };

  if (input.idempotencyKey) {
    headers["Idempotency-Key"] = input.idempotencyKey;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers,
    body: JSON.stringify({
      from: input.from ?? DEFAULT_FROM,
      to: Array.isArray(input.to) ? input.to : [input.to],
      subject: input.subject,
      html: input.html,
      ...(input.text ? { text: input.text } : {}),
      ...(input.replyTo ? { reply_to: input.replyTo } : {}),
    }),
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      typeof result.message === "string"
        ? result.message
        : `Resend API error: ${response.status}`;

    throw new ResendEmailError(
      message,
      response.status,
      typeof result.name === "string" ? result.name : undefined,
    );
  }

  if (typeof result.id !== "string") {
    throw new Error("Resend did not return an email ID");
  }

  return { id: result.id };
}
