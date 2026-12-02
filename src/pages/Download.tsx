/**
 * Public marketing page at "/" on the web (the iPhone app never shows it, see App.tsx).
 * Same shape as the Dumpstr page, after west.download: floating nav pill, big headline
 * beside a phone, a puzzle grid, how it works, FAQ, footer.
 *
 * public/shots are real captures from the iPhone app, chosen to show no faces and none
 * of the third-party venue photos. Each tile's words describe its own screenshot, and
 * only features in the current TestFlight build belong here.
 * Set VITE_APP_STORE_URL once the App Store listing exists. No fake ratings or reviews.
 */
import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

const TESTFLIGHT_URL = "https://testflight.apple.com/join/vBGnDBqa";
const STORE_URL = import.meta.env.VITE_APP_STORE_URL as string | undefined;
const DOWNLOAD_URL = STORE_URL || TESTFLIGHT_URL;
const DOWNLOAD_LABEL = STORE_URL ? "Download free" : "Join the beta";
const SUPPORT = "mailto:support@chamillioncollective.com";

type Shot = { src: string; alt: string };
const SHOTS = {
  trail: { src: "/shots/trail.jpg", alt: "B-line map of Atlanta with the trail loop drawn in green" },
  pins: { src: "/shots/pins.jpg", alt: "Map filled with rating pins for places along the trail" },
  filters: { src: "/shots/filters.jpg", alt: "Show on map menu: Dining, Parks, Public Art, Markets, Trail Access" },
  preview: { src: "/shots/preview.jpg", alt: "3D walking preview over a satellite view with the route in green and the distance to go" },
  friends: { src: "/shots/friends.jpg", alt: "Friends on the Trail screen with location sharing switched off" },
  restrooms: { src: "/shots/restrooms.jpg", alt: "Map with restroom markers around the loop" },
  conditions: { src: "/shots/conditions.jpg", alt: "Trail conditions: current weather and the usual busiest hours on the Eastside Trail" },
} satisfies Record<string, Shot>;

const STEPS = [
  ["1", "Join the beta", "Free on iPhone through Apple's TestFlight."],
  ["2", "Sign in", "We send a code to your email or phone."],
  ["3", "Pick your vibe", "Food, parks, art or markets."],
  ["4", "Start walking", "Tap a spot and follow the turns."],
];

const FAQ = [
  ["What is B-line?", "An independent guide to the Atlanta BeltLine: places to eat and explore, walking directions, friends on the trail and trail conditions."],
  ["Is it an official BeltLine app?", "No. B-line is independent and not affiliated with, endorsed by, or sponsored by Atlanta BeltLine, Inc."],
  ["Is it free?", "Yes, the beta is free to join."],
  ["Why do I have to sign in?", "Friends and the crowd view only work when there is a real person behind each account. You get a one-time code by email or text, with no password to remember."],
  ["Can people see where I am?", "Only if you turn sharing on. You choose which friends see you, and you can switch it off any time."],
  ["Which phones work?", "iPhone. There is no Android app yet."],
];

const CSS = `
@import url("https://api.fontshare.com/v2/css?f[]=cabinet-grotesk@700,800&display=swap");
.dl{position:fixed;inset:0;overflow-y:auto;overflow-x:hidden;scroll-behavior:smooth;background:#f4f1e9;color:#0e1c12;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.dl a{color:inherit}
.dl h1,.dl h2,.dl h3,.dl-brand{font-family:"Cabinet Grotesk",-apple-system,BlinkMacSystemFont,system-ui,sans-serif}
.dl-nav{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:20;width:min(1080px,calc(100% - 24px));box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;padding:10px 12px 10px 14px;border-radius:24px;background:rgba(255,255,255,.8);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border:1px solid rgba(14,28,18,.08);box-shadow:0 10px 30px rgba(14,28,18,.08)}
.dl-brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:21px;text-decoration:none}
.dl-brand img{width:34px;height:34px;border-radius:9px}
.dl-links{display:flex;gap:28px;font-size:14px;font-weight:600}
.dl-links a{text-decoration:none;color:#3d4a40}
.dl-btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 26px;border-radius:999px;background:#0e1c12;color:#fff!important;font-weight:700;font-size:15px;text-decoration:none;transition:transform .2s}
.dl-btn:hover{transform:translateY(-2px)}
.dl-btn.go{background:#60bb46;color:#08150b!important;min-height:56px;padding:0 34px;font-size:17px;box-shadow:0 10px 34px rgba(96,187,70,.4)}
.dl-hero{max-width:1080px;margin:0 auto;padding:120px 24px 40px;display:grid;grid-template-columns:1.1fr .9fr;gap:40px;align-items:center;min-height:100dvh;box-sizing:border-box}
.dl-hero h1{font-size:clamp(52px,7.6vw,92px);line-height:.95;margin:0 0 22px;font-weight:800;letter-spacing:-.025em}
.dl-hero h1 span{color:#2f8f2a;display:block}
.dl-lead{font-size:clamp(19px,2.2vw,23px);line-height:1.4;color:#44524a;margin:0 0 30px;max-width:30ch}
.dl-note{font-size:13px;color:#667069;margin:14px 0 0}
.dl-sec{max-width:1080px;margin:0 auto;padding:64px 24px;scroll-margin-top:90px}
.dl-sec h2{font-size:clamp(32px,4.6vw,52px);line-height:1.04;margin:0 0 14px;font-weight:800;letter-spacing:-.015em}
.dl-kick{color:#2f7d2a;font-weight:700;letter-spacing:.2em;font-size:12px;text-transform:uppercase;margin:0 0 12px}
.dl-steps{display:grid;grid-template-columns:repeat(4,1fr);border-radius:28px;overflow:hidden;background:#fff;border:1px solid #e4e0d5}
.dl-step{padding:26px 24px;border-right:1px solid #e4e0d5}
.dl-step:last-child{border-right:0}
.dl-step b{display:block;color:#2f7d2a;font-size:13px;letter-spacing:.2em;margin-bottom:10px}
.dl-step h3{margin:0 0 6px;font-size:23px;font-weight:800}
.dl-step p{margin:0;color:#55625a;font-size:15px;line-height:1.45}

/* real iPhone: screen captures already include the island and status bar */
.dl-device{container-type:inline-size;width:min(100%,300px);margin:0 auto}
.dl-body{position:relative;width:100%;aspect-ratio:424/896;border-radius:15.4cqw;padding:2.6cqw;box-sizing:border-box;background:linear-gradient(145deg,#5a5a5e 0%,#1c1c1e 35%,#2a2a2d 70%,#606064 100%);box-shadow:0 0 0 .3cqw #0b0b0c,inset 0 0 0 .35cqw rgba(255,255,255,.2),0 30px 60px rgba(14,28,18,.28)}
.dl-screen{position:relative;width:100%;height:100%;border-radius:12.9cqw;overflow:hidden;background:#f9f6ef;box-shadow:0 0 0 .6cqw #000}
.dl-shot{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.dl-home{z-index:2;position:absolute;bottom:1.9cqw;left:50%;transform:translateX(-50%);width:32.8cqw;height:1.3cqw;border-radius:99px;background:rgba(0,0,0,.75)}
.dl-body i{position:absolute;background:linear-gradient(90deg,#2a2a2d,#4b4b4f);border-radius:.6cqw}
.dl-btn-a{left:-.55cqw;top:17.5%;width:.9cqw;height:3.6%}
.dl-btn-v1{left:-.55cqw;top:24%;width:.9cqw;height:6.4%}
.dl-btn-v2{left:-.55cqw;top:32%;width:.9cqw;height:6.4%}
.dl-btn-p{right:-.55cqw;top:27%;width:.9cqw;height:10%}

/* puzzle grid */
.dl-bento{display:grid;grid-template-columns:repeat(6,1fr);gap:20px}
.dl-bento>div>.dl-tile{height:100%;box-sizing:border-box}
.s2{grid-column:span 2}.s3{grid-column:span 3}.s4{grid-column:span 4}.s6{grid-column:span 6}
.dl-tile{position:relative;overflow:hidden;border-radius:34px;background:#fff;border:1px solid #e4e0d5;padding:38px 32px;text-align:center;display:flex;flex-direction:column;align-items:center}
.dl-tile.green{background:#dcefd2;border-color:#cbe5be}
.dl-tile.night{background:#0e1c12;border-color:#0e1c12;color:#f4f1e9}
.dl-tile.sky{background:#dbe9f5;border-color:#c9ddee}
.dl-tile h3{line-height:1.1;margin:0 0 10px;font-size:clamp(25px,2.9vw,34px);font-weight:800;letter-spacing:-.01em}
.dl-tile p{margin:0;color:#44524a;font-size:17px;line-height:1.45;max-width:36ch}
.dl-tile.night p{color:#b9c8bd}
.dl-clip{position:relative;overflow:hidden;display:flex;justify-content:center}
/* bleeds to the tile edges so the phone's shadow is never cut into a box */
.dl-clip.up{height:390px;width:calc(100% + 64px);margin:auto -32px -38px;margin-top:auto}
.dl-tile>p:has(+.dl-clip){margin-bottom:28px}
.dl-clip.up .dl-device{position:absolute;top:6px;width:min(76%,290px)}
.s2 .dl-clip.up .dl-device{width:min(84%,290px)}
/* whole phone: both the weather (top) and busy hours (bottom) must show */
.dl-full{width:100%;margin-top:28px}.dl-full .dl-device{width:min(76%,270px)}
.dl-row{display:grid;grid-template-columns:1fr 1fr;gap:44px;align-items:center;width:100%;text-align:left}
.dl-row.flip .dl-device{order:2}
.dl-row .dl-device{width:min(100%,270px)}
.dl-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
.dl-chips span{border:1px solid rgba(128,160,136,.4);border-radius:999px;padding:7px 14px;font-size:13.5px;font-weight:600}
.dl-faq details{border-bottom:1px solid #ddd8cc;padding:18px 0}
.dl-faq summary{cursor:pointer;font-weight:700;font-size:18px;list-style:none;display:flex;justify-content:space-between;gap:16px}
.dl-faq summary::-webkit-details-marker{display:none}
.dl-faq summary::after{content:"+";color:#2f7d2a}
.dl-faq details[open] summary::after{content:"–"}
.dl-faq p{color:#55625a;line-height:1.55;margin:10px 0 0;max-width:62ch}
.dl-cta{text-align:center;padding:80px 24px}
.dl-cta h2{font-size:clamp(34px,5vw,56px);margin:0 0 24px;font-weight:800}
.dl-foot{text-align:center;color:#667069;font-size:13px;line-height:1.5;padding:28px 24px max(env(safe-area-inset-bottom),32px);border-top:1px solid #ddd8cc}
.dl-foot nav{display:flex;gap:22px;justify-content:center;flex-wrap:wrap}
.dl-foot p{max-width:68ch;margin:14px auto 0}
@media(max-width:820px){
 .dl-links{display:none}
 .dl-hero{grid-template-columns:1fr;text-align:center;padding-top:110px;min-height:0}
 .dl-lead{margin-left:auto;margin-right:auto}
 .dl-steps{grid-template-columns:1fr 1fr}
 .dl-step:nth-child(2){border-right:0}.dl-step:nth-child(-n+2){border-bottom:1px solid #e4e0d5}
 .s2,.s3,.s4,.s6{grid-column:span 6}
 .dl-row{grid-template-columns:1fr;text-align:center;gap:28px}
 .dl-row p{margin:0 auto}
 .dl-row.flip .dl-device{order:0}
 .dl-chips{justify-content:center}
 .dl-tile{padding:30px 20px}
 .dl-clip.up{width:calc(100% + 40px);margin:auto -20px -30px}
 .dl-clip.up .dl-device,.s2 .dl-clip.up .dl-device{width:min(76%,290px)}
 .dl-sec{padding:48px 20px}
}
@media(prefers-reduced-motion:reduce){.dl{scroll-behavior:auto}.dl-btn{transition:none}}
`;

function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, delay, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}

function Phone({ shot, eager, video }: { shot: Shot; eager?: boolean; video?: string }) {
  const reduce = useReducedMotion();
  return (
    <div className="dl-device">
      <div className="dl-body">
        <i className="dl-btn-a" /><i className="dl-btn-v1" /><i className="dl-btn-v2" /><i className="dl-btn-p" />
        <div className="dl-screen">
          {video && !reduce ? (
            <video className="dl-shot" src={video} poster={shot.src} autoPlay muted loop playsInline preload="auto" aria-label={shot.alt} />
          ) : (
            <img className="dl-shot" src={shot.src} alt={shot.alt} width={804} height={1748} loading={eager ? "eager" : "lazy"} decoding="async" />
          )}
          <span className="dl-home" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

export default function Download() {
  const cta = <a className="dl-btn go" href={DOWNLOAD_URL} rel="noopener">{DOWNLOAD_LABEL}</a>;
  return (
    <div className="dl">
      <style>{CSS}</style>

      <header className="dl-nav">
        <a href="#top" className="dl-brand"><img src="/icons/icon-192.png" alt="" />B-line</a>
        <nav className="dl-links" aria-label="Main">
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
          <a href="#faq">FAQ</a>
          <a href={SUPPORT}>Contact</a>
        </nav>
        <a className="dl-btn" href={DOWNLOAD_URL} rel="noopener">{DOWNLOAD_LABEL}</a>
      </header>

      <main id="top">
        <section className="dl-hero">
          <Reveal>
            <h1>Your BeltLine, <span>one tap away.</span></h1>
            <p className="dl-lead">Find where to eat, what to see and how to walk there. B-line puts the Atlanta BeltLine in your pocket.</p>
            {cta}
            <p className="dl-note">{STORE_URL ? "Free for iPhone." : "Free on iPhone. Independent, made for people who walk it."}</p>
          </Reveal>
          <Reveal delay={0.1}>
            <Phone shot={{ src: "/shots/trail.jpg", alt: "Short video of B-line: the trail map, then a 3D preview of a walk behind Ponce City Market" }} video="/shots/demo.mp4" eager />
          </Reveal>
        </section>

        <section className="dl-sec" id="how" style={{ paddingTop: 24 }}>
          <Reveal>
            <p className="dl-kick">How it works</p>
            <h2>From couch to trail in minutes</h2>
          </Reveal>
          <Reveal delay={0.05}>
            <div className="dl-steps" style={{ marginTop: 24 }}>
              {STEPS.map(([n, t, d]) => (
                <div className="dl-step" key={n}><b>{n}</b><h3>{t}</h3><p>{d}</p></div>
              ))}
            </div>
          </Reveal>
        </section>

        <section className="dl-sec" id="features" style={{ paddingTop: 24 }}>
          <div className="dl-bento">
            <Reveal className="s3"><div className="dl-tile">
              <h3>Your next stop is right there</h3>
              <p>See places along the trail on one map, with ratings on the pins.</p>
              <div className="dl-clip up"><Phone shot={SHOTS.pins} /></div>
            </div></Reveal>
            <Reveal className="s3" delay={0.06}><div className="dl-tile green">
              <h3>Show only what you came for</h3>
              <p>Dining, parks, public art, markets or trail access. Tap what you want.</p>
              <div className="dl-clip up"><Phone shot={SHOTS.filters} /></div>
            </div></Reveal>

            <Reveal className="s6"><div className="dl-tile night">
              <div className="dl-row">
                <Phone shot={SHOTS.preview} />
                <div>
                  <h3>Walk it before you walk it</h3>
                  <p>Fly the stretch behind Ponce City Market in 3D. When you head out, B-line gives you walking directions with spoken turns.</p>
                  <div className="dl-chips"><span>3D preview</span><span>Walking directions</span><span>Spoken turns</span></div>
                </div>
              </div>
            </div></Reveal>

            <Reveal className="s4"><div className="dl-tile sky">
              <div className="dl-row flip">
                <Phone shot={SHOTS.friends} />
                <div>
                  <h3>Meet up, on your terms</h3>
                  <p>Add friends and find each other on the trail. You stay invisible until you switch sharing on.</p>
                </div>
              </div>
            </div></Reveal>
            <Reveal className="s2" delay={0.06}><div className="dl-tile">
              <h3>Gotta go?</h3>
              <p>See where public restrooms are around the loop.</p>
              <div className="dl-clip up"><Phone shot={SHOTS.restrooms} /></div>
            </div></Reveal>

            <Reveal className="s3"><div className="dl-tile">
              <h3>Know before you go</h3>
              <p>Check the weather and the usual busy hours. Live crowd levels appear when enough people are sharing.</p>
              <div className="dl-full"><Phone shot={SHOTS.conditions} /></div>
            </div></Reveal>
            <Reveal className="s3" delay={0.06}><div className="dl-tile green" style={{ justifyContent: "center", minHeight: 460 }}>
              <h3 style={{ fontSize: "clamp(36px,4.6vw,58px)" }}>Your spot is your business.</h3>
              <p style={{ marginTop: 6 }}>Location sharing is your choice. Turn it off and you drop off friends' maps and the crowd map. Delete your account in the app any time.</p>
              <div className="dl-chips" style={{ justifyContent: "center" }}><span>Sharing is optional</span><span>No password</span><span>Delete any time</span></div>
            </div></Reveal>
          </div>
        </section>

        <section className="dl-sec dl-faq" id="faq">
          <Reveal>
            <p className="dl-kick">Questions</p>
            <h2>Good to know</h2>
          </Reveal>
          <div style={{ marginTop: 20 }}>
            {FAQ.map(([q, a]) => (
              <details key={q}><summary>{q}</summary><p>{a}</p></details>
            ))}
          </div>
        </section>

        <section className="dl-cta">
          <Reveal>
            <h2>See you on the trail.</h2>
            {cta}
          </Reveal>
        </section>
      </main>

      <footer className="dl-foot">
        <nav aria-label="Footer">
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms of Service</a>
          <a href={SUPPORT}>Contact</a>
        </nav>
        <p>B-line is independent and not affiliated with, endorsed by, or sponsored by Atlanta BeltLine, Inc. BeltLine is a trademark of Atlanta BeltLine, Inc.</p>
        <p>© Chamillion Collective</p>
      </footer>
    </div>
  );
}
