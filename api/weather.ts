/**
 * GET /api/weather — current conditions at Ponce City Market from Apple
 * WeatherKit, signed server-side so the key never ships to the client.
 * Returns 503 until the WEATHERKIT_* env vars are set; the client then falls
 * back to Open-Meteo. Cached at the edge, so Apple is called ~once per 10 min.
 */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createSign } from "node:crypto";

const LAT = 33.7726, LON = -84.366;

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");

// Accept the .p8 however it was pasted: real or literal newlines, spaces,
// with or without the BEGIN/END lines.
const pem = (raw: string) => {
  const body = raw.replace(/\\n/g, "").replace(/-----[^-]+-----/g, "").replace(/[\s"']/g, "");
  return `-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g)?.join("\n")}\n-----END PRIVATE KEY-----\n`;
};

function token(teamId: string, keyId: string, serviceId: string, key: string) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: "ES256", kid: keyId, id: `${teamId}.${serviceId}` });
  const body = b64({ iss: teamId, sub: serviceId, iat: now, exp: now + 600 });
  const sig = createSign("SHA256").update(`${head}.${body}`).sign({ key, dsaEncoding: "ieee-p1363" });
  return `${head}.${body}.${sig.toString("base64url")}`;
}

// Apple's condition names → the WMO codes the app's icons already use.
const wmo = (c: string) =>
  /thunder|hurricane|tropical/i.test(c) ? 95
  : /snow|sleet|blizzard|flurries|wintry/i.test(c) ? 73
  : /rain|drizzle|showers|hail/i.test(c) ? 63
  : /fog|haze|smok|dust/i.test(c) ? 45
  : /^(cloudy|mostlycloudy)$/i.test(c) ? 3
  : /partlycloudy/i.test(c) ? 2
  : /mostlyclear/i.test(c) ? 1
  : 0;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "GET") return res.status(405).json({ error: "GET only." });

  const { WEATHERKIT_TEAM_ID: team, WEATHERKIT_KEY_ID: kid, WEATHERKIT_SERVICE_ID: sid, WEATHERKIT_PRIVATE_KEY: key } = process.env;
  if (!team || !kid || !sid || !key) return res.status(503).json({ error: "Server not configured." });

  try {
    const r = await fetch(`https://weatherkit.apple.com/api/v1/weather/en/${LAT}/${LON}?dataSets=currentWeather`, {
      headers: { Authorization: `Bearer ${token(team, kid, sid, pem(key))}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      console.error("weatherkit rejected", r.status);
      return res.status(502).json({ error: "Weather service error." });
    }
    const cw = (await r.json()).currentWeather;
    if (!cw) return res.status(502).json({ error: "No current weather." });
    res.setHeader("Cache-Control", "public, s-maxage=600");
    return res.status(200).json({
      tempF: Math.round((cw.temperature * 9) / 5 + 32),
      label: String(cw.conditionCode).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase(),
      code: wmo(String(cw.conditionCode)),
    });
  } catch (e) {
    console.error("weatherkit failed", (e as Error).message);
    return res.status(502).json({ error: "Weather service unavailable." });
  }
}
