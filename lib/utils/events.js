export function formatEventEntryFee(value) {
  const fee = String(value || "").trim();
  if (!fee || /^free\b/i.test(fee)) return fee ? fee.replace(/^free/i, "FREE") : "FREE";
  if (/^\d+(?:\.\d{1,2})?$/.test(fee)) {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 2 }).format(Number(fee));
  }
  return fee.replace(/₦\s*([\d,]+(?:\.\d{1,2})?)/g, (_, amount) => {
    const number = Number(amount.replaceAll(",", ""));
    return Number.isFinite(number)
      ? `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 2 }).format(number)}`
      : `₦${amount}`;
  });
}

export function formatEventDateTime(startsAt, endsAt = null) {
  if (!startsAt) return "Date to be announced";
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return "Date to be announced";
  const dateFormatter = new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
  if (!endsAt) {
    return `${dateFormatter.format(start)} · ${new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hourCycle: "h12" }).format(start)}`;
  }
  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime()) || end < start) {
    return `${dateFormatter.format(start)} · ${new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hourCycle: "h12" }).format(start)}`;
  }
  const startDate = dateFormatter.format(start);
  const endDate = dateFormatter.format(end);
  const timeFormatter = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hourCycle: "h12" });
  const startTime = timeFormatter.format(start);
  const endTime = timeFormatter.format(end);
  return startDate === endDate ? `${startDate} · ${startTime} – ${endTime}` : `${startDate} · ${startTime} – ${endDate} · ${endTime}`;
}

export function safeExternalUrl(value) {
  try {
    const parsed = new URL(String(value || ""));
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
  } catch {
    return "";
  }
}
