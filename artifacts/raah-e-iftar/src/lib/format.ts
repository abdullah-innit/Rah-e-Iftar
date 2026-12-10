export const TZ = "Asia/Karachi";
const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;

export function formatDeadline(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown time";
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d);
  return `${day}, ${time} PKT`;
}

export function relativeDeadline(iso: string, now = Date.now()): { label: string; urgent: boolean; passed: boolean } {
  const diff = new Date(iso).getTime() - now;
  if (diff <= 0) return { label: "Deadline passed", urgent: false, passed: true };
  const mins = Math.round(diff / 60000);
  if (mins < 60) return { label: `${mins} min left`, urgent: true, passed: false };
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return { label: `${hrs}h ${mins % 60}m left`, urgent: hrs < 2, passed: false };
  const days = Math.floor(hrs / 24);
  return { label: `${days} day${days > 1 ? "s" : ""} away`, urgent: false, passed: false };
}

/** "YYYY-MM-DDTHH:mm" in Asia/Karachi (UTC+5, no DST) -> UTC ISO string */
export function karachiLocalToUtcIso(local: string): string {
  return new Date(`${local}:00+05:00`).toISOString();
}

/** UTC ISO -> "YYYY-MM-DDTHH:mm" wall time in Asia/Karachi */
export function utcIsoToKarachiLocal(iso: string): string {
  const d = new Date(new Date(iso).getTime() + PKT_OFFSET_MS);
  return d.toISOString().slice(0, 16);
}

export function defaultKarachiDeadline(): string {
  const d = new Date(Date.now() + PKT_OFFSET_MS + 3 * 3600 * 1000);
  d.setUTCMinutes(0, 0, 0);
  return d.toISOString().slice(0, 16);
}

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function errorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (err && typeof err === "object") {
    const data = (err as { data?: unknown }).data;
    if (data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string") {
      return (data as { error: string }).error;
    }
    if (err instanceof Error && err.message) return err.message;
  }
  return fallback;
}
