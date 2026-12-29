import type { LookPoint } from "./lookPoints";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { distM } from "@/lib/data";
import { supabase } from "./supabase";
// Real turn-by-turn directions via OpenRouteService (free API key, foot-walking
// profile -- routes on actual trail/path data, not just roads). Falls back to
// null (caller decides what to show instead) when no key is configured or the
// request fails, so the app degrades gracefully rather than crashing.

export interface RouteStep {
  at: number; // fraction of total distance where this step begins (0..1)
  icon: "up" | "right" | "left" | "flag";
  dist: string;
  text: string;
  name?: string; // street/trail name, drawn along the route line
}

export interface RouteResult {
  coordinates: [number, number][];
  steps: RouteStep[];
  distanceMi: number;
  durationMin: number;
}

interface OrsStep {
  distance: number;
  duration: number;
  type: number;
  instruction: string;
  name?: string;
}

interface OrsResponse {
  features?: {
    geometry?: { coordinates: [number, number][] };
    properties?: { segments?: { distance: number; duration: number; steps: OrsStep[] }[] };
  }[];
}

const M_TO_MI = 0.000621371;

export const IS_IOS = Capacitor.getPlatform() === "ios";

// iPhone only: Apple's directions (no key, no quota). The server route is the backup.
export const AppleMap = registerPlugin<{
  route(o: { from: [number, number]; to: [number, number] }): Promise<OrsResponse>;
  // Apple map screen; `focus` opens on one place with Look Around showing.
  // `focus.name` labels the Look Around search ("Finding the street by Ponce City Market…").
  open(o: { spots: { name: string; category: string; lat: number; lng: number; look?: LookPoint }[]; focus?: { lat: number; lng: number; name?: string; look?: LookPoint } }): Promise<void>;
  // Apple's 3D map behind the page while walking. `route` redraws the line.
  nav(o: { center: [number, number]; heading?: number; route?: [number, number][] }): Promise<void>;
  navEnd(): Promise<void>;
}>("AppleMap");

async function fetchServerRoute(from: [number, number], to: [number, number]): Promise<OrsResponse | null> {
  // ORS key stays server-side; the proxy needs the signed-in user's token.
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return null;
  const res = await fetch("https://bline-web.vercel.app/api/route", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to }),
  });
  return res.ok ? res.json() : null;
}

// ORS maneuver types -> our icon set. Anything not a clear left/right/arrival
// reads as "continue straight".
const STEP_ICON: Record<number, RouteStep["icon"]> = {
  0: "left", 2: "left", 4: "left", 12: "left",
  1: "right", 3: "right", 5: "right", 13: "right",
  10: "flag",
};

function formatDist(m: number): string {
  const mi = m * M_TO_MI;
  if (mi < 0.1) return `${Math.round(m * 3.28084)} ft`;
  return `${mi.toFixed(1)} mi`;
}

export async function fetchRoute(from: [number, number], to: [number, number]): Promise<RouteResult | null> {
  try {
    const apple = IS_IOS
      ? await AppleMap.route({ from, to }).catch(() => null)
      : null;
    const data = apple ?? (await fetchServerRoute(from, to));
    if (!data) return null;
    const feature = data.features?.[0];
    const coordinates = feature?.geometry?.coordinates;
    const segment = feature?.properties?.segments?.[0];
    if (!coordinates?.length || !segment) return null;

    const totalM = segment.distance;
    let cum = 0;
    const steps: RouteStep[] = segment.steps.map((s) => {
      const at = totalM > 0 ? cum / totalM : 0;
      cum += s.distance;
      return {
        at,
        icon: STEP_ICON[s.type] ?? "up",
        dist: s.type === 10 ? "Arrive" : formatDist(s.distance),
        text: s.instruction,
        // ORS uses "-" for unnamed paths; treat that as no label at all.
        name: s.name && s.name !== "-" ? s.name : undefined,
      };
    });

    return { coordinates, steps, distanceMi: totalM * M_TO_MI, durationMin: Math.round(segment.duration / 60) };
  } catch {
    return null;
  }
}

// ── path math, shared by both navigation screens ──────────────────────────
// Lived in NavigateEnhanced; Navigate3D needs the same walk-along-the-line
// maths to drive its camera, and two copies would drift.

export function cumulative(route: [number, number][]) {
  const cum: number[] = [0];
  for (let i = 1; i < route.length; i++)
    cum.push(cum[i - 1] + distM(route[i - 1], route[i]));
  return cum;
}

export function bearing(a: [number, number], b: [number, number]) {
  const toR = Math.PI / 180,
    toD = 180 / Math.PI;
  const y = Math.sin((b[0] - a[0]) * toR) * Math.cos(b[1] * toR);
  const x =
    Math.cos(a[1] * toR) * Math.sin(b[1] * toR) -
    Math.sin(a[1] * toR) * Math.cos(b[1] * toR) * Math.cos((b[0] - a[0]) * toR);
  return (Math.atan2(y, x) * toD + 360) % 360;
}

export function posAt(
  p: number,
  route: [number, number][],
  cum: number[]
): { pos: [number, number]; brg: number } {
  const total = cum[cum.length - 1];
  const d = p * total;
  let i = 0;
  while (i < cum.length - 2 && cum[i + 1] < d) i++;
  const seg = cum[i + 1] - cum[i] || 1;
  const t = (d - cum[i]) / seg;
  const a = route[i],
    b = route[i + 1];
  return {
    pos: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
    brg: bearing(a, b),
  };
}
