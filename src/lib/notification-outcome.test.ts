import { describe, expect, it } from "vitest";
import { notificationAccepted, notificationFeedback } from "./notification-outcome";

describe("notification outcomes", () => {
  it("never marks an unsuccessful notification as accepted", () => {
    expect(notificationAccepted({ queued: 0, total: 1, whatsappSent: 0 })).toBe(false);
    expect(notificationFeedback({ queued: 0, total: 1, failed: 1 }).level).toBe("error");
  });
  it("accepts an actual WhatsApp send even when email failed", () => {
    expect(notificationAccepted({ queued: 0, total: 1, whatsappSent: 1 })).toBe(true);
    expect(notificationFeedback({ queued: 0, total: 1, whatsappSent: 1 }).level).toBe("warning");
  });
  it("reports partial email failures without treating all recipients as sent", () => {
    expect(notificationFeedback({ queued: 1, total: 2, failed: 1 }).level).toBe("warning");
  });
  it("reports complete acceptance separately from mailbox delivery", () => {
    expect(notificationFeedback({ queued: 2, total: 2 }).level).toBe("success");
  });
});
