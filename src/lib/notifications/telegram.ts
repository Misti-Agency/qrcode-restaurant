import "server-only";

export async function sendAdminTelegramNotification(text: string): Promise<{
  sent: boolean;
  reason?: string;
}> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();

  if (!botToken || !chatId) {
    return {
      sent: false,
      reason: "TELEGRAM_BOT_TOKEN or TELEGRAM_ADMIN_CHAT_ID not configured yet.",
    };
  }

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          disable_web_page_preview: true,
        }),
      }
    );
    if (!res.ok) {
      return { sent: false, reason: `Telegram API HTTP ${res.status}` };
    }
    return { sent: true };
  } catch (err) {
    console.error("Telegram notification error:", err);
    return { sent: false, reason: "Network error sending Telegram alert." };
  }
}
