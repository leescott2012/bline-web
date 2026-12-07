import { useEffect, useState } from "react";
import { TrendingUp } from "lucide-react";
import { Link } from "wouter";
import Screen from "@/components/Screen";
import { useSpots } from "@/lib/spots";
import { distM, hoursStatusLabel, isOpenNow } from "@/lib/data";
import { fetchMarket, type Quote } from "@/lib/market";

const UP = "#30d158";
const DOWN = "#ff453a";
const AMBER = "#ffb340";
const WALK_M_PER_MIN = 80;

// Board-style chart: grid lines, left scale, filled area.
function Chart({ series, color }: { series: number[]; color: string }) {
  const lo = Math.min(...series);
  const hi = Math.max(...series);
  const span = hi - lo || 1;
  const y = (v: number) => 4 + (1 - (v - lo) / span) * 72;
  const line = series.map((v, i) => `${(i / (series.length - 1)) * 100},${y(v)}`).join(" ");
  const ticks = [hi, Math.round((hi + lo) / 2), lo];
  return (
    <div className="flex gap-2">
      <div className="flex h-[150px] flex-col justify-between py-0.5 text-right text-[10px] tabular-nums text-zinc-500">
        {ticks.map((t, i) => <span key={i}>{t}</span>)}
      </div>
      <svg viewBox="0 0 100 80" preserveAspectRatio="none" className="h-[150px] flex-1" aria-hidden>
        {[4, 40, 76].map((g) => (
          <line key={g} x1="0" x2="100" y1={g} y2={g} stroke="white" strokeOpacity={0.08} vectorEffect="non-scaling-stroke" />
        ))}
        <polygon points={`0,80 ${line} 100,80`} fill={color} opacity={0.18} />
        <polyline points={line} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

// "Closes 11:00 PM" -> "til 11p", "Opens 5:00 PM" -> "5p"
const shortHours = (label: string) =>
  label.replace("Closes ", "til ").replace("Opens ", "").replace(":00", "").replace(/ ?PM/, "p").replace(/ ?AM/, "a").replace("Closed today", "Closed").replace("Midnight", "12a").replace("Noon", "12p");

export default function Market() {
  const spots = useSpots();
  // undefined = loading, null = failed
  const [quotes, setQuotes] = useState<Quote[] | null | undefined>(undefined);
  const [me, setMe] = useState<[number, number] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    fetchMarket().then(setQuotes);
    navigator.geolocation?.getCurrentPosition(
      (p) => setMe([p.coords.longitude, p.coords.latitude]),
      () => {},
      { timeout: 8000 },
    );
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
  const arrow = (c: number) => (c > 0 ? "▲" : c < 0 ? "▼" : "–");

  return (
    <Screen className="overflow-hidden bg-black">
      <div className="h-full overflow-y-auto px-3 pb-[var(--bline-nav-space)] pt-[max(1rem,env(safe-area-inset-top))]">
        <h1 className="mt-2 px-1 text-[13px] font-bold uppercase tracking-[0.2em] text-zinc-400">The Trail Exchange</h1>

        {!sel ? (
          <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-line bg-panel px-6 py-10 text-center text-zinc-400">
            <TrendingUp size={32} />
            <p>
              {quotes === undefined
                ? "Loading…"
                : quotes === null
                  ? "Couldn't load the market. Try again later."
                  : "Not enough activity yet. A spot shows up once 3 people check it out."}
            </p>
          </div>
        ) : (
          <>
            {/* Featured ticker */}
            <Link href={`/spot/${sel.spot.id}`} className="mt-3 block rounded-xl border border-white/10 bg-[#0d1117] p-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="truncate text-[15px] font-bold uppercase" style={{ color: AMBER }}>{sel.spot.name}</p>
                <p className="shrink-0 text-[15px] font-bold tabular-nums" style={{ color: sel.color }}>
                  {sel.vol} {arrow(sel.change)} {Math.abs(sel.change)}
                </p>
              </div>
              <div className="mt-2">
                <Chart series={sel.series} color={sel.color} />
              </div>
              <div className="mt-1 flex justify-between pl-7 text-[10px] text-zinc-500">
                <span>2 wks ago</span>
                <span>1 wk ago</span>
                <span>Today</span>
              </div>
              <div className="mt-3 grid grid-cols-3 border-t border-white/10 pt-2 text-[11px] uppercase text-zinc-500">
                <div>Volume<p className="text-[15px] font-bold text-white tabular-nums">{sel.vol}</p></div>
                <div>High<p className="text-[15px] font-bold text-white tabular-nums">{Math.max(...sel.series)}</p></div>
                <div>Low<p className="text-[15px] font-bold text-white tabular-nums">{Math.min(...sel.series)}</p></div>
              </div>
            </Link>

            {/* The board */}
            <p className="mt-4 px-1 text-[13px] font-bold uppercase tracking-[0.2em] text-zinc-400">Top 10 movers</p>
            <div className="mt-2 overflow-hidden rounded-xl border border-white/10 bg-[#0d1117] font-semibold">
              <div className="grid grid-cols-[1fr_2.4rem_3rem_2.6rem_3.6rem] gap-1 border-b border-white/10 px-3 py-2 text-[10px] uppercase tracking-wider text-zinc-500">
                <span>Spot</span>
                <span className="text-right">Vol</span>
                <span className="text-right">Chg</span>
                <span className="text-right">Walk</span>
                <span className="text-right">Hours</span>
              </div>
              {rows.map((r) => (
                <button
                  key={r.spot.id}
                  onClick={() => setPicked(r.spot.id)}
                  className={`grid w-full grid-cols-[1fr_2.4rem_3rem_2.6rem_3.6rem] items-center gap-1 px-3 py-2.5 text-left text-[13px] tabular-nums ${
                    r === sel ? "bg-white/10" : ""
                  }`}
                >
                  <span className="uppercase leading-tight" style={{ color: AMBER }}>
                    <span className="mr-1.5 text-zinc-500">{rows.indexOf(r) + 1}</span>
                    {r.spot.name}
                  </span>
                  <span className="text-right text-white">{r.vol}</span>
                  <span className="text-right" style={{ color: r.color }}>{arrow(r.change)} {Math.abs(r.change)}</span>
                  <span className="text-right text-white">{r.walk == null ? "—" : `${r.walk}m`}</span>
                  <span className={`text-right ${r.open ? "text-white" : "text-zinc-500"}`}>{shortHours(hoursStatusLabel(r.spot))}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 px-1 text-[11px] text-zinc-500">
              Vol: people who checked out the spot this week. Chg: versus last week. Walk: minutes from you.
            </p>
          </>
        )}
      </div>
    </Screen>
  );
}
