import { useEffect, useRef, useState } from "react";
import { Clock, Flame, Footprints, Snowflake, TrendingUp, Users } from "lucide-react";
import { Link } from "wouter";
import Screen from "@/components/Screen";
import { useSpots } from "@/lib/spots";
import { distM, hoursStatusLabel, isOpenNow, type Spot } from "@/lib/data";
import { fetchMarket, type Quote } from "@/lib/market";

const UP = "#30d158";
const DOWN = "#ff453a";
const WALK_M_PER_MIN = 80;

function Spark({ series, color, height, grid }: { series: number[]; color: string; height: number; grid?: boolean }) {
  const lo = Math.min(...series);
  const span = Math.max(...series) - lo || 1;
  const line = series.map((v, i) => `${(i / (series.length - 1)) * 100},${4 + (1 - (v - lo) / span) * 32}`).join(" ");
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="w-full" style={{ height }} aria-hidden>
      {grid && [4, 20, 36].map((g) => <line key={g} x1="0" x2="100" y1={g} y2={g} stroke="white" strokeOpacity={0.08} vectorEffect="non-scaling-stroke" />)}
      {grid && <polygon points={`0,40 ${line} 100,40`} fill={color} opacity={0.18} />}
      <polyline points={line} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

// Plain-words mood for a week-over-week change.
function mood(change: number) {
  if (change >= 10) return { label: "On fire", Icon: Flame };
  if (change > 0) return { label: "Heating up", Icon: TrendingUp };
  if (change < 0) return { label: "Cooling off", Icon: Snowflake };
  return { label: "Steady", Icon: TrendingUp };
}

// "Closes 11:00 PM" -> "Open til 11p"
const friendlyHours = (label: string) =>
  label.replace("Closes ", "Open til ").replace(":00", "").replace(/ ?PM/, "p").replace(/ ?AM/, "a").replace("Midnight", "12a").replace("Closed today", "Closed");

function Photo({ spot, className }: { spot: Spot; className: string }) {
  const src = spot.imgs[0] ?? spot.img;
  return src ? (
    <img src={src} alt="" className={`object-cover ${className}`} />
  ) : (
    <div className={`bg-gradient-to-br from-teal to-brand-blue ${className}`} />
  );
}

export default function Market() {
  const spots = useSpots();
  // undefined = loading, null = failed
  const [quotes, setQuotes] = useState<Quote[] | null | undefined>(undefined);
  const [me, setMe] = useState<[number, number] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    fetchMarket().then(setQuotes);
    navigator.geolocation?.getCurrentPosition((p) => setMe([p.coords.longitude, p.coords.latitude]), () => {}, { timeout: 8000 });
  }, []);

  const rows = (quotes ?? [])
    .flatMap(({ spot_id, series }) => {
      const spot = spots.find((s) => s.id === spot_id);
      if (!spot || spot.category === "Parks") return [];
      const vol = series[series.length - 1];
      const change = vol - series[series.length - 8]; // vs a week ago
      const walk = me ? Math.max(1, Math.round((distM(me, [spot.lng, spot.lat]) * 1.25) / WALK_M_PER_MIN)) : null;
      return [{ spot, series, vol, change, walk, open: isOpenNow(spot), color: change < 0 ? DOWN : UP }];
    })
    .sort((a, b) => b.change - a.change || b.vol - a.vol)
    .slice(0, 10);

  const sel = rows.find((r) => r.spot.id === picked) ?? rows[0];
  const signed = (c: number) => `${c > 0 ? "+" : c < 0 ? "−" : ""}${Math.abs(c)}`;

  return (
    <Screen className="overflow-hidden bg-black">
      <div ref={top} className="h-full overflow-y-auto px-4 pb-[var(--bline-nav-space)] pt-[max(1rem,env(safe-area-inset-top))]">
        <h1 className="mt-2 text-[28px] font-bold leading-tight">What's hot on the trail</h1>
        <p className="text-sm text-zinc-400">The spots people are checking out this week</p>

        {!sel ? (
          <div className="mt-6 flex flex-col items-center gap-2 rounded-3xl bg-[#1c1c1e] px-6 py-10 text-center text-zinc-400">
            <Flame size={32} />
            <p>
              {quotes === undefined
                ? "Loading…"
                : quotes === null
                  ? "Couldn't load right now. Try again later."
                  : "Nothing's trending yet. A spot shows up once 3 people check it out."}
            </p>
          </div>
        ) : (
          <>
            {/* Hero: the place first */}
            <Link href={`/spot/${sel.spot.id}`} className="relative mt-4 block h-64 overflow-hidden rounded-3xl">
              <Photo spot={sel.spot} className="absolute inset-0 h-full w-full" />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
              <span className="absolute left-4 top-4 rounded-full bg-black/60 px-3 py-1 text-sm font-bold backdrop-blur">
                #{rows.indexOf(sel) + 1}
              </span>
              <div className="absolute inset-x-4 bottom-4">
                {(() => {
                  const { label, Icon } = mood(sel.change);
                  return (
                    <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-bold text-black" style={{ background: sel.color }}>
                      <Icon size={14} strokeWidth={2.5} /> {label} · {signed(sel.change)} this week
                    </span>
                  );
                })()}
                <p className="mt-2 text-[26px] font-bold leading-tight">{sel.spot.name}</p>
                <p className="mt-1 flex flex-wrap gap-x-3 text-[13px] text-zinc-300">
                  <span className="flex items-center gap-1"><Users size={13} /> {sel.vol} checked it out</span>
                  {sel.walk != null && <span className="flex items-center gap-1"><Footprints size={13} /> {sel.walk} min walk</span>}
                  <span className="flex items-center gap-1"><Clock size={13} /> {friendlyHours(hoursStatusLabel(sel.spot))}</span>
                </p>
              </div>
            </Link>

            {/* Trend: second */}
            <div className="mt-3 rounded-3xl bg-[#1c1c1e] p-4">
              <div className="flex items-baseline justify-between">
                <p className="text-[15px] font-semibold">2-week trend</p>
                <p className="text-[13px] text-zinc-400">
                  High {Math.max(...sel.series)} · Low {Math.min(...sel.series)}
                </p>
              </div>
              <div className="mt-2">
                <Spark series={sel.series} color={sel.color} height={90} grid />
              </div>
            </div>

            {/* Top 10 */}
            <p className="mt-6 text-xl font-bold">Top 10</p>
            <ul className="mt-2 space-y-2">
              {rows.map((r, i) => (
                <li key={r.spot.id}>
                  <button
                    onClick={() => {
                      setPicked(r.spot.id);
                      top.current?.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left ${r === sel ? "bg-white/10" : "bg-[#1c1c1e]"}`}
                  >
                    <span className="w-5 shrink-0 text-center text-[15px] font-bold text-zinc-500">{i + 1}</span>
                    <Photo spot={r.spot} className="size-12 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold leading-tight">{r.spot.name}</p>
                      <p className="mt-0.5 text-[12px] text-zinc-400">
                        {r.walk != null ? `${r.walk} min · ` : ""}
                        <span className={r.open ? "" : "text-zinc-500"}>{friendlyHours(hoursStatusLabel(r.spot))}</span>
                      </p>
                    </div>
                    <div className="w-12 shrink-0">
                      <Spark series={r.series} color={r.color} height={24} />
                    </div>
                    <span className="w-11 shrink-0 rounded-lg py-1 text-center text-[13px] font-bold text-black tabular-nums" style={{ background: r.color }}>
                      {signed(r.change)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Screen>
  );
}
