import { useEffect, useId, useState } from "react";
import { Clock, Flame, Footprints, Heart, Snowflake, TrendingUp, Users } from "lucide-react";
import { Link } from "wouter";
import Screen from "@/components/Screen";
import { useSpots } from "@/lib/spots";
import { useFavorites } from "@/lib/favorites";
import { distM, hoursStatusLabel, isOpenNow, type Spot } from "@/lib/data";
import { fetchMarket, type Quote } from "@/lib/market";

const UP = "#30d158";
const DOWN = "#ff453a";
const WALK_M_PER_MIN = 80;
const TABS = ["Trending", "Nearby", "Favorites"] as const;

// Glowing area chart: gradient fill fading to nothing, blurred copy of the line under it.
function GlowChart({ series, color, height, axis }: { series: number[]; color: string; height: number; axis?: boolean }) {
  const id = useId().replace(/:/g, "");
  const lo = Math.min(...series);
  const hi = Math.max(...series);
  const span = hi - lo || 1;
  const line = series.map((v, i) => `${(i / (series.length - 1)) * 100},${4 + (1 - (v - lo) / span) * 32}`).join(" ");
  return (
    <div className="flex gap-2">
      {axis && (
        <div className="flex flex-col justify-between text-right text-[10px] tabular-nums text-white/50" style={{ height }}>
          <span>{hi}</span>
          <span>{Math.round((hi + lo) / 2)}</span>
          <span>{lo}</span>
        </div>
      )}
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="flex-1" style={{ height }} aria-hidden>
        <defs>
          <linearGradient id={`f${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity={0.55} />
            <stop offset="1" stopColor={color} stopOpacity={0} />
          </linearGradient>
          <filter id={`g${id}`} x="-10%" y="-50%" width="120%" height="200%">
            <feGaussianBlur stdDeviation="1.6" />
          </filter>
        </defs>
        <polygon points={`0,40 ${line} 100,40`} fill={`url(#f${id})`} />
        <polyline points={line} fill="none" stroke={color} strokeWidth={4} opacity={0.7} filter={`url(#g${id})`} vectorEffect="non-scaling-stroke" />
        <polyline points={line} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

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
  return src ? <img src={src} alt="" className={`object-cover ${className}`} /> : <div className={`bg-gradient-to-br from-teal to-brand-blue ${className}`} />;
}

export default function Market() {
  const spots = useSpots();
  const favs = useFavorites();
  // undefined = loading, null = failed
  const [quotes, setQuotes] = useState<Quote[] | null | undefined>(undefined);
  const [me, setMe] = useState<[number, number] | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Trending");
  const [picked, setPicked] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    fetchMarket().then(setQuotes);
    navigator.geolocation?.getCurrentPosition((p) => setMe([p.coords.longitude, p.coords.latitude]), () => {}, { timeout: 8000 });
  }, []);

  const all = (quotes ?? []).flatMap(({ spot_id, series }) => {
    const spot = spots.find((s) => s.id === spot_id);
    if (!spot || spot.category === "Parks") return [];
    const vol = series[series.length - 1];
    const change = vol - series[series.length - 8]; // vs a week ago
    const walk = me ? Math.max(1, Math.round((distM(me, [spot.lng, spot.lat]) * 1.25) / WALK_M_PER_MIN)) : null;
    return [{ spot, series, vol, change, walk, open: isOpenNow(spot), color: change < 0 ? DOWN : UP }];
  });
  const rows = (
    tab === "Nearby"
      ? all.filter((r) => r.walk != null).sort((a, b) => a.walk! - b.walk!)
      : tab === "Favorites"
        ? all.filter((r) => favs.includes(r.spot.id)).sort((a, b) => b.change - a.change)
        : all.sort((a, b) => b.change - a.change || b.vol - a.vol)
  ).slice(0, 10);

  const sel = rows.find((r) => r.spot.id === picked) ?? rows[0];
  const signed = (c: number) => `${c > 0 ? "▲" : c < 0 ? "▼" : ""} ${Math.abs(c)}`.trim();
  const empty =
    quotes === undefined
      ? "Loading…"
      : quotes === null
        ? "Couldn't load right now. Try again later."
        : tab === "Nearby" && !me
          ? "Turn on location to see what's hot near you."
          : tab === "Favorites" && all.length > 0
            ? "None of your saved spots are trending yet. Tap the heart on a spot to watch it here."
            : "Nothing's trending yet. A spot shows up once 3 people check it out.";

  return (
    <Screen className="overflow-hidden bg-black">
      {/* Black band behind the clock once the skyline has scrolled away, so the
          sticky pills never slide under the time. */}
      <div className={`pointer-events-none absolute inset-x-0 top-0 z-20 h-[env(safe-area-inset-top)] bg-black transition-opacity ${scrolled ? "opacity-100" : "opacity-0"}`} />
      <div onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 120)} className="h-full overflow-y-auto pb-[var(--bline-nav-space)]">
        {/* Skyline header */}
        <header className="relative h-48">
          <img src="/images/piedmont-park-skyline.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/20 to-black" />
          <div className="absolute inset-x-4 bottom-3">
            <h1 className="text-[30px] font-bold leading-tight drop-shadow">The Trail Exchange</h1>
            <p className="text-sm text-white/75">What people are checking out this week</p>
          </div>
        </header>

        <div className="sticky top-[env(safe-area-inset-top)] z-10 bg-black px-4 py-2">
          <div className="flex gap-2">
            {TABS.map((t) => (
              <button
                key={t}
                onClick={() => {
                  setTab(t);
                  setPicked(null);
                }}
                className={`rounded-full px-4 py-1.5 text-[14px] font-semibold ${t === tab ? "bg-gradient-to-r from-[#ff375f] to-[#bf5af2] text-white" : "bg-white/10 text-zinc-300"}`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="px-4">
          {!sel ? (
            <div className="mt-4 flex flex-col items-center gap-2 rounded-3xl bg-[#1c1c1e] px-6 py-10 text-center text-zinc-400">
              {tab === "Favorites" ? <Heart size={32} /> : <Flame size={32} />}
              <p>{empty}</p>
            </div>
          ) : (
            <>
              {/* Featured: photo first, chart inside the card */}
              <div className="mt-4 overflow-hidden rounded-3xl bg-[#16161a] ring-1 ring-white/10">
                <Link href={`/spot/${sel.spot.id}`} className="relative block h-48">
                  <Photo spot={sel.spot} className="absolute inset-0 h-full w-full" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#16161a] via-black/30 to-transparent" />
                  <span className="absolute left-3 top-3 rounded-full bg-black/60 px-3 py-1 text-sm font-bold backdrop-blur">#{rows.indexOf(sel) + 1}</span>
                  <div className="absolute inset-x-4 bottom-2">
                    {(() => {
                      const { label, Icon } = mood(sel.change);
                      return (
                        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-bold text-black" style={{ background: sel.color }}>
                          <Icon size={14} strokeWidth={2.5} /> {label} · {signed(sel.change)} this week
                        </span>
                      );
                    })()}
                    <p className="mt-1.5 text-[24px] font-bold leading-tight">{sel.spot.name}</p>
                  </div>
                </Link>
                <div className="px-4 pb-4">
                  <p className="flex flex-wrap gap-x-3 text-[13px] text-zinc-300">
                    <span className="flex items-center gap-1"><Users size={13} /> {sel.vol} checked it out</span>
                    {sel.walk != null && <span className="flex items-center gap-1"><Footprints size={13} /> {sel.walk} min walk</span>}
                    <span className="flex items-center gap-1"><Clock size={13} /> {friendlyHours(hoursStatusLabel(sel.spot))}</span>
                  </p>
                  <div className="mt-3">
                    <GlowChart series={sel.series} color={sel.color} height={110} axis />
                  </div>
                  <div className="mt-1 flex justify-between pl-6 text-[10px] text-zinc-500">
                    <span>2 wks ago</span>
                    <span>1 wk ago</span>
                    <span>Today</span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 divide-x divide-white/10 rounded-2xl bg-white/5 py-2 text-center text-[10px] uppercase tracking-wider text-zinc-500">
                    <div>Volume<p className="text-[17px] font-bold text-white tabular-nums">{sel.vol}</p></div>
                    <div>High<p className="text-[17px] font-bold text-white tabular-nums">{Math.max(...sel.series)}</p></div>
                    <div>Low<p className="text-[17px] font-bold text-white tabular-nums">{Math.min(...sel.series)}</p></div>
                  </div>
                </div>
              </div>

              <p className="mt-6 text-xl font-bold">Top 10</p>
              <ul className="mt-2 space-y-2">
                {rows.map((r, i) => (
                  <li key={r.spot.id}>
                    <button
                      onClick={() => setPicked(r.spot.id)}
                      className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left ring-1 ${r === sel ? "bg-white/10 ring-[#bf5af2]/70" : "bg-[#16161a] ring-white/5"}`}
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
                        <GlowChart series={r.series} color={r.color} height={26} />
                      </div>
                      <span className="w-12 shrink-0 text-right text-[14px] font-bold tabular-nums" style={{ color: r.color }}>
                        {signed(r.change)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </Screen>
  );
}
