// Glowing-white monochrome theme. Colour is kept only where it carries meaning:
// the opponent's expected move (rose), the premove (ice blue), time pressure (amber).
export const COLORS = {
  glow: '#FFFFFF',
  silver: '#C9CED8',
  ink: '#F2F4F8',
  reply: '#FF7A88',
  premove: '#8CD2FF',
  warn: '#FFC46B',
  bg: '#08080A',
};

const W = (a) => `rgba(255,255,255,${a})`;

export const PANEL_CSS = `
:host { all: initial; }
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
.root { position: fixed; inset: 0; pointer-events: none; z-index: 2147483600;
  font: 500 14px/1.35 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif; color: ${COLORS.ink}; }

/* Floating button */
.fab { position: fixed; width: 58px; height: 58px; border-radius: 50%; pointer-events: auto; touch-action: none;
  background: #000; border: 0; padding: 0; cursor: pointer; user-select: none; -webkit-user-select: none;
  box-shadow: 0 0 0 1.5px ${W(0.85)}, 0 0 18px ${W(0.35)}, 0 0 42px ${W(0.12)}, 0 10px 26px rgba(0,0,0,.6);
  transition: transform .15s ease, box-shadow .3s ease, filter .2s; }
.fab img { width: 100%; height: 100%; border-radius: 50%; display: block; pointer-events: none; }
.fab:active { transform: scale(.94); }
.fab.off { box-shadow: 0 0 0 1.5px ${W(0.25)}, 0 10px 26px rgba(0,0,0,.6); filter: brightness(.45); }
.fab.thinking::after { content: ""; position: absolute; inset: -5px; border-radius: 50%;
  border: 1.5px solid transparent; border-top-color: ${W(0.95)}; border-left-color: ${W(0.25)};
  filter: drop-shadow(0 0 4px ${W(0.8)}); animation: spin .8s linear infinite; }
.fab .badge { position: absolute; right: -3px; bottom: -3px; width: 20px; height: 20px; border-radius: 50%;
  background: ${COLORS.warn}; color: #1d1200; font: 900 11px/20px -apple-system, system-ui, sans-serif; text-align: center;
  box-shadow: 0 0 10px rgba(255,196,107,.7); display: none; }
.fab.pressure .badge { display: block; }
@keyframes spin { to { transform: rotate(360deg); } }

/* Panel */
.panel { display: flex; flex-direction: column; position: fixed; width: min(352px, calc(100vw - 20px)); max-height: min(78vh, 680px); overflow: hidden; pointer-events: auto;
  border-radius: 22px; padding: 14px 14px 12px;
  background: linear-gradient(165deg, rgba(28,29,34,.9), rgba(8,8,10,.94) 55%);
  backdrop-filter: blur(20px) saturate(1.2); -webkit-backdrop-filter: blur(20px) saturate(1.2);
  border: 1px solid ${W(0.14)};
  box-shadow: 0 0 0 1px rgba(0,0,0,.7), 0 28px 70px rgba(0,0,0,.65), inset 0 1px 0 ${W(0.08)}, 0 0 60px ${W(0.05)};
  opacity: 0; transform: translateY(10px) scale(.98); transition: opacity .18s ease, transform .18s ease; visibility: hidden;
  }
.body { overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; min-height: 0; }
.body::-webkit-scrollbar { width: 0; }
.page { display: none; }
.page.on { display: block; }
.tabs { display: flex; flex: none; gap: 2px; padding: 3px; margin-bottom: 10px; border-radius: 13px; background: ${W(0.05)}; border: 1px solid ${W(0.07)}; }
.tab { flex: 1; min-height: 36px; border: 0; border-radius: 10px; background: transparent; color: ${W(0.6)}; font: 700 13px/1 inherit; font-family: inherit; cursor: pointer; }
.tab.on { background: ${W(0.14)}; color: #fff; text-shadow: 0 0 10px ${W(0.6)}; }
.panel.open { opacity: 1; transform: none; visibility: visible; }
.panel.sheet { left: 0 !important; right: 0; bottom: 0 !important; top: auto !important; width: 100vw; border-radius: 22px 22px 0 0;
  padding-bottom: calc(14px + env(safe-area-inset-bottom)); height: 52vh; max-height: 52vh; }

/* Pages with a board of their own: more height, less of the site behind. */
.panel.tall { max-height: min(92vh, 860px); }
.panel.sheet.tall { height: 88vh; max-height: 88vh; }
@media (orientation: portrait) and (max-height: 700px) { .panel.sheet.tall { height: 94vh; max-height: 94vh; } }
@media (orientation: landscape) and (max-height: 500px) {
  .panel { max-height: 96vh; }
  .panel.tall { width: min(720px, calc(100vw - 20px)); height: 96vh; max-height: 96vh; }
  .head { margin-bottom: 8px; } .tabs { margin-bottom: 8px; } .tab { min-height: 32px; }
}

/* Phones: a strip under the board, dragged up to the whole sheet */
.grab { display: none; width: 100%; height: 22px; margin: -14px 0 2px; padding: 0; border: 0; background: none; cursor: pointer; touch-action: none; flex: none; }
.grab i { display: block; width: 40px; height: 5px; margin: 9px auto 0; border-radius: 3px; background: ${W(0.35)}; }
.strip { display: none; align-items: center; gap: 10px; touch-action: none; user-select: none; -webkit-user-select: none; }
.sheet .grab { display: block; }
.sheet .head { touch-action: none; }
.has-sheet .fab { display: none; }
.panel.sheet.folded { height: auto; max-height: none; padding-bottom: calc(10px + env(safe-area-inset-bottom)); }
.folded > .head, .folded > .tabs, .folded > .body { display: none; }
.folded > .strip { display: flex; }
.s-main { flex: 1; min-width: 0; cursor: pointer; }
.s-row { display: flex; align-items: center; gap: 12px; min-height: 36px; }
.s-san { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 800 30px/1.15 ui-monospace, "SF Mono", Menlo, monospace; color: #fff; text-shadow: 0 0 6px ${W(0.8)}, 0 0 18px ${W(0.4)}; }
.s-san.soft { font: 700 16px/1.3 -apple-system, system-ui, sans-serif; text-shadow: 0 0 12px ${W(0.35)}; }
.s-san.view { font-size: 22px; }
.s-san.opp { color: ${COLORS.reply}; font-size: 24px; text-shadow: 0 0 14px rgba(255,122,136,.35); }
.busy .s-san.soft { animation: pulse 1.2s ease-in-out infinite; }
.s-chance { font: 800 17px/1 -apple-system, system-ui, sans-serif; color: ${W(0.85)}; font-variant-numeric: tabular-nums; }
.s-line { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; min-height: 20px; font-size: 13px; color: ${W(0.65)}; }
.s-line b { font: 700 15px/1 ui-monospace, "SF Mono", Menlo, monospace; color: #fff; margin-right: 6px; }
.s-line .dot { width: 8px; height: 8px; border-radius: 50%; }
.s-line .warn { color: ${COLORS.warn}; font-weight: 700; }
.thin .s-line { display: none; }
.s-x { flex: none; width: 40px; height: 40px; }

/* Mini hint next to the button while the panel is closed */
.mini { position: fixed; pointer-events: none; display: none; align-items: center; gap: 9px; height: 38px; padding: 0 13px;
  border-radius: 19px; background: rgba(8,8,10,.86); border: 1px solid ${W(0.22)};
  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); box-shadow: 0 8px 22px rgba(0,0,0,.55), 0 0 18px ${W(0.06)}; white-space: nowrap; }
.mini.show { display: flex; }
.mini b { font: 800 17px/1 ui-monospace, "SF Mono", Menlo, monospace; color: #fff; text-shadow: 0 0 10px ${W(0.75)}; }
.mini.ask { pointer-events: auto; cursor: pointer; height: 44px; border-radius: 22px; border-color: ${W(0.55)}; box-shadow: 0 8px 22px rgba(0,0,0,.55), 0 0 22px ${W(0.25)}; }
.mini .soft { font: 700 15px/1 -apple-system, system-ui, sans-serif; }
.mini span.w { color: ${W(0.75)}; }
.mini .opp { color: ${COLORS.reply}; text-shadow: none; }
.mini span { font: 700 12px/1 ui-monospace, "SF Mono", Menlo, monospace; color: ${COLORS.premove}; }
.mini em { font: 700 12px/1 ui-monospace, "SF Mono", Menlo, monospace; color: ${W(0.5)}; font-style: normal; }

.mini .risk, .line.warn { color: ${COLORS.warn}; }
.line.ok { color: ${W(0.5)}; }

.head { flex: none; display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
.head img { width: 34px; height: 34px; border-radius: 50%; box-shadow: 0 0 0 1px ${W(0.5)}, 0 0 14px ${W(0.3)}; }
.brand { flex: 1; min-width: 0; }
.brand b { display: block; font: 800 18px/1.1 -apple-system, "SF Pro Display", system-ui, sans-serif; letter-spacing: .4px;
  color: #fff; text-shadow: 0 0 12px ${W(0.55)}, 0 0 2px ${W(0.9)}; }
.status { font-size: 12px; color: ${W(0.5)}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.status i { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 6px; background: ${W(0.25)}; vertical-align: 1px; }
.status i.ok { background: #fff; box-shadow: 0 0 8px #fff; }
.status i.busy { background: #fff; animation: pulse 1s ease-in-out infinite; }
.status i.err { background: ${COLORS.reply}; box-shadow: 0 0 8px ${COLORS.reply}; }
@keyframes pulse { 50% { opacity: .25; } }
.x { width: 36px; height: 36px; border-radius: 50%; border: 0; background: ${W(0.07)}; color: ${W(0.8)}; font-size: 18px; line-height: 36px; cursor: pointer; }

/* Hint card */
.card { position: relative; border-radius: 18px; padding: 14px; margin-bottom: 12px; overflow: hidden;
  background: radial-gradient(130% 120% at 0% 0%, ${W(0.1)}, ${W(0)} 60%), ${W(0.025)};
  border: 1px solid ${W(0.1)}; }
.card .label { font-size: 11px; letter-spacing: 1.4px; text-transform: uppercase; color: ${W(0.45)}; }
.card .main { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin: 2px 0 10px; }
.card .san { font: 800 40px/1.05 ui-monospace, "SF Mono", Menlo, monospace; color: #fff; letter-spacing: -.5px;
  text-shadow: 0 0 6px ${W(0.9)}, 0 0 22px ${W(0.45)}; }
.card .san.muted { color: ${W(0.35)}; text-shadow: none; font-size: 22px; }
.card .san.opp { color: ${COLORS.reply}; text-shadow: 0 0 16px rgba(255,122,136,.35); font-size: 30px; }
.pill { font: 700 13px/1 ui-monospace, "SF Mono", Menlo, monospace; padding: 7px 10px; border-radius: 999px; background: #fff; color: #0a0a0a; box-shadow: 0 0 14px ${W(0.35)}; }
.pill.neg { background: #000; color: #fff; border: 1px solid ${W(0.3)}; box-shadow: none; }
.line { display: flex; align-items: center; gap: 9px; padding: 7px 0 0; font-size: 13px; color: ${W(0.65)}; }
.line + .line { border-top: 1px dashed ${W(0.08)}; margin-top: 7px; }
.line .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.line b { margin-left: auto; font: 700 16px/1 ui-monospace, "SF Mono", Menlo, monospace; color: #fff; }
.dot.r { background: ${COLORS.reply}; box-shadow: 0 0 8px ${COLORS.reply}; }
.dot.a { background: ${COLORS.premove}; box-shadow: 0 0 8px ${COLORS.premove}; }

.dot.w { background: #fff; box-shadow: 0 0 8px #fff; }
.opening { font-size: 13px; font-weight: 700; color: ${W(0.85)}; margin-bottom: 8px; }
.opening:empty, .rv-open:empty { display: none; }
.card .san.soft { font: 700 19px/1.25 -apple-system, system-ui, sans-serif; letter-spacing: 0; text-shadow: 0 0 14px ${W(0.35)}; }
.card .san.view { font-size: 26px; }
.reveal { width: 100%; min-height: 44px; font-size: 14px; background: ${W(0.12)}; color: #fff; border-color: ${W(0.35)}; box-shadow: 0 0 18px ${W(0.12)}; }
.habit { margin: 0 0 10px; }
.wait { animation: pulse 1.2s ease-in-out infinite; }
.more { display: block; width: 100%; min-height: 36px; margin: 6px 0 -8px; border: 0; background: none; color: ${W(0.6)}; font: 600 13px/1 inherit; font-family: inherit; cursor: pointer; }
.rest { margin-top: 10px; padding-top: 4px; border-top: 1px dashed ${W(0.08)}; }
.rest .why { margin: 6px 0; }
.kv + .reveal { margin-top: 10px; }
.why { list-style: none; margin: 0 0 12px; padding: 0; font-size: 14px; color: ${W(0.88)}; }
.why li { padding: 2px 0 2px 16px; position: relative; }
.why li::before { content: ""; position: absolute; left: 2px; top: 10px; width: 6px; height: 6px; border-radius: 50%; background: #fff; box-shadow: 0 0 8px #fff; }
.lines .line + .why { margin: 6px 0 4px 17px; font-size: 13px; }
.odds { height: 6px; border-radius: 3px; background: ${W(0.12)}; overflow: hidden; }
.odds i { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, ${W(0.55)}, #fff); }
.odds-t { display: flex; justify-content: space-between; font-size: 12px; color: ${W(0.6)}; margin-top: 5px; }
.odds-t b { color: #fff; }
.reveal + .odds, .lines > .grade ~ .odds { margin-top: 12px; }
.alts { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; margin-top: 10px; padding-top: 10px; border-top: 1px dashed ${W(0.08)}; font-size: 12px; color: ${W(0.6)}; }
.alts b { font: 700 14px/1 ui-monospace, "SF Mono", Menlo, monospace; color: ${W(0.9)}; }
.alts em { font-style: normal; margin-right: 6px; }
.grade { font-size: 14px; font-weight: 700; color: ${W(0.88)}; }
.grade b { color: ${COLORS.warn}; }
.grade.bad b { color: ${COLORS.reply}; }
.grade.top b { color: #fff; text-shadow: 0 0 10px #fff; }

/* Review */
.rv-read { font-size: 13px; color: ${W(0.65)}; margin: 8px 0; min-height: 18px; }
.rv-read b { color: #fff; }
.rv-plot { position: relative; height: 96px; border-radius: 10px; background: rgba(0,0,0,.45); touch-action: pan-y; }
.rv-plot svg { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 10px; }
.rv-plot polygon { fill: ${W(0.16)}; }
.rv-plot polyline { fill: none; stroke: #fff; stroke-width: 2; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
.rv-plot .mid { stroke: ${W(0.2)}; stroke-width: 1; vector-effect: non-scaling-stroke; }
.rv-dots i { position: absolute; width: 10px; height: 10px; margin: -5px; border-radius: 50%; background: ${COLORS.warn}; box-shadow: 0 0 0 2px #08080a; }
.rv-dots i { pointer-events: none; }
.rv-dots i.minor { width: 7px; height: 7px; margin: -3.5px; opacity: .75; }
.rv-dots i.bad { background: ${COLORS.reply}; }
.rv-dots i.top { background: #fff; box-shadow: 0 0 0 2px #08080a, 0 0 12px #fff; }
.ticks { display: flex; justify-content: space-between; font-size: 11px; color: ${W(0.5)}; margin-top: 5px; }
.rv-cur { position: absolute; top: 0; bottom: 0; width: 1px; background: ${W(0.7)}; display: none; pointer-events: none; }
.rv-sides { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.rv-acc { font-size: 26px; font-weight: 800; line-height: 1.2; color: #fff; margin-top: 6px; text-shadow: 0 0 14px ${W(0.4)}; }
.gr { display: grid; grid-template-columns: 28px 26px 1fr 28px; align-items: center; min-height: 28px; font-size: 13px; color: ${W(0.8)}; }
.gr b { color: #fff; font-variant-numeric: tabular-nums; }
.gr b:last-child { text-align: right; }
.gr.none { color: ${W(0.4)}; }
.gr.none b { color: ${W(0.4)}; }
.gi { font-weight: 900; color: ${W(0.75)}; }
.g-brilliant, .g-best { color: #fff; text-shadow: 0 0 10px #fff; }
.g-inaccuracy, .g-mistake { color: ${COLORS.warn}; }
.g-blunder { color: ${COLORS.reply}; }
.mom { width: 100%; min-height: 40px; border: 0; background: none; font: inherit; font-size: 13px; color: ${W(0.75)}; text-align: left; cursor: pointer; }
.moment { padding: 2px 0 10px 31px; font-size: 13px; color: ${W(0.75)}; }
.moment b { color: #fff; }
.none-yet { padding-top: 6px; }
.share { margin: 0 0 10px; }
.line small { font-size: 12px; color: ${W(0.5)}; }
.rv-m { width: 22px; font-weight: 900; color: ${COLORS.warn}; }
.rv-worst em { width: auto; font-style: normal; }
.rv-worst { min-height: 44px; }
.rv-sum .kv { font-size: 13px; }
.rv-m.bad { color: ${COLORS.reply}; }
.rv-m.top { color: #fff; text-shadow: 0 0 10px #fff; }

.threat-line { margin-top: 10px; padding: 8px 10px; border-radius: 10px; font-size: 13px; color: #fff; background: rgba(255,122,136,.12); border: 1px solid rgba(255,122,136,.4); display: none; }
.threat-line.show { display: block; }

/* Example board of the arrow settings, preview of an opening */
.group { margin: 14px 4px 8px; font-size: 11px; font-weight: 700; letter-spacing: 1.2px; text-transform: uppercase; color: ${W(0.5)}; }
.group:first-child { margin-top: 2px; }
.pv .mb { aspect-ratio: 2; }
.op-view { position: sticky; top: 0; z-index: 1; display: flex; gap: 12px; align-items: center; background: #131418; border-color: ${W(0.14)}; box-shadow: 0 10px 18px rgba(8,8,10,.8); }
.op-board { flex: none; width: 128px; }
.op-board .mb { border-radius: 8px; }
.op-text { flex: 1; min-width: 0; }
.op-name { font-size: 15px; }
.op-line { margin-top: 8px; font: 600 12px/1.5 ui-monospace, "SF Mono", Menlo, monospace; color: ${W(0.8)}; }

/* Sections */
.sec { border-radius: 16px; padding: 12px; margin-bottom: 10px; background: ${W(0.025)}; border: 1px solid ${W(0.07)}; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.title { font-weight: 700; font-size: 13px; color: #fff; }
.sub { font-size: 12px; color: ${W(0.45)}; margin-top: 3px; }
.elo { font: 800 26px/1 ui-monospace, "SF Mono", Menlo, monospace; color: #fff; text-shadow: 0 0 6px ${W(0.8)}, 0 0 18px ${W(0.35)}; }
.chips { display: flex; gap: 6px; margin: 10px 0 8px; }
.chip { flex: 1; border: 1px solid ${W(0.1)}; background: ${W(0.03)}; color: ${W(0.7)};
  border-radius: 10px; min-height: 36px; padding: 7px 0; font: 600 12px/1 inherit; font-family: inherit; cursor: pointer; }
.chip.on { background: ${W(0.92)}; border-color: #fff; color: #08080a; box-shadow: 0 0 16px ${W(0.3)}; }
.chips.wrap { flex-wrap: wrap; }
.chips.wrap .chip { flex: 0 1 auto; padding: 7px 10px; }
.chip .auto { color: #55595f; font-size: 10px; display: block; margin-top: 3px; }
.chip[data-rate] .auto { color: inherit; font-size: 14px; }
input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 30px; background: transparent; margin: 4px 0 0; }
input[type=range]::-webkit-slider-runnable-track { height: 4px; border-radius: 2px;
  background: linear-gradient(90deg, ${W(0.55)}, #fff var(--p, 50%), ${W(0.12)} var(--p, 50%)); }
input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 22px; height: 22px; margin-top: -9px; border-radius: 50%;
  background: #fff; border: 0; box-shadow: 0 0 0 4px ${W(0.12)}, 0 0 16px ${W(0.8)}; }
.step { display: flex; align-items: center; gap: 10px; }
.step input { flex: 1; min-width: 0; }
.stp { width: 40px; height: 40px; flex: none; border-radius: 50%; border: 1px solid ${W(0.14)}; background: ${W(0.05)}; color: #fff; font-size: 20px; line-height: 1; cursor: pointer; }
.link { border: 0; background: none; color: ${W(0.8)}; font-size: 12px; padding: 6px 0; text-decoration: underline; cursor: pointer; }
.count { font-size: 12px; color: ${W(0.55)}; }
button:focus-visible, [role=switch]:focus-visible, input:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.eff { margin-top: 8px; font-size: 12px; padding: 8px 10px; border-radius: 10px; background: rgba(0,0,0,.35); color: ${W(0.7)}; border: 1px solid ${W(0.06)}; }
.eff.hot { background: rgba(255,196,107,.08); color: #FFDDA8; border-color: rgba(255,196,107,.35); }

.chips + .chips { margin-top: 0; }
.tg { display: flex; align-items: center; justify-content: space-between; padding: 9px 0; gap: 12px; cursor: pointer; }
.tg + .tg { border-top: 1px solid ${W(0.05)}; }
.sw { position: relative; width: 46px; height: 28px; flex: none; border-radius: 14px; background: ${W(0.12)}; transition: background .2s, box-shadow .2s; }
.sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: ${W(0.75)}; transition: transform .2s, background .2s; box-shadow: 0 2px 6px rgba(0,0,0,.5); }
.sw.on { background: #fff; box-shadow: 0 0 14px ${W(0.45)}; }
.sw.on::after { transform: translateX(18px); background: #0a0a0c; }

.fold-h { display: flex; align-items: center; gap: 12px; cursor: pointer; }
.fold-h > div:first-child { flex: 1; min-width: 0; }
.fold-h > span { color: ${W(0.5)}; transition: transform .2s; }
.fold.open > .fold-h > span { transform: rotate(90deg); }
.fold-b { display: none; margin-top: 10px; }
.fold.open > .fold-b { display: block; }
.part { margin-top: 12px; padding-top: 12px; border-top: 1px solid ${W(0.06)}; }
.sub.hot { color: ${COLORS.warn}; }

.adv-h { display: flex; align-items: center; justify-content: space-between; cursor: pointer; }
.adv-h span { transition: transform .2s; color: ${W(0.5)}; }
.adv.open .adv-h span { transform: rotate(90deg); }
.adv-b { display: none; margin-top: 10px; }
.adv.open .adv-b { display: block; }
.kv { display: flex; justify-content: space-between; font-size: 12px; color: ${W(0.6)}; margin-top: 10px; }
.kv b { font-family: ui-monospace, "SF Mono", Menlo, monospace; color: #fff; }
.note { font-size: 11px; color: ${W(0.4)}; margin-top: 8px; line-height: 1.4; }
.diag-list { font-size: 11px; line-height: 1.35; color: ${W(0.65)}; max-height: 180px; overflow-y: auto; }
.dl { padding: 3px 0; border-bottom: 1px solid ${W(0.05)}; }
.dl span { font-family: ui-monospace, "SF Mono", Menlo, monospace; color: ${W(0.4)}; margin-right: 6px; }
.dl em { display: block; font-style: normal; color: ${W(0.35)}; word-break: break-all; }
.dl.bad { color: ${COLORS.warn}; }
.diag-live { font: 11px/1.4 ui-monospace, "SF Mono", Menlo, monospace; color: ${W(0.8)}; margin-top: 4px; word-break: break-word; user-select: text; -webkit-user-select: text; }
.bk-text { box-sizing: border-box; width: 100%; margin-top: 10px; padding: 10px; border: 1px solid ${W(0.14)}; border-radius: 10px; background: rgba(0,0,0,.4); color: #fff; font: 16px/1.3 inherit; font-family: inherit; resize: none; }
.bk-restore:disabled { opacity: .4; }
.diag-btns { display: flex; gap: 6px; margin-top: 10px; }

.foot { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 2px; }
.stat { border-radius: 12px; padding: 8px; background: ${W(0.025)}; border: 1px solid ${W(0.05)}; text-align: center; }
.stat b { display: block; font: 700 14px/1.1 ui-monospace, "SF Mono", Menlo, monospace; color: #fff; }
.stat span { font-size: 10px; color: ${W(0.4)}; text-transform: uppercase; letter-spacing: .8px; }
@media (prefers-reduced-motion: reduce) { * { animation-duration: 1.6s !important; transition: none !important; } }
`;

export const OVERLAY_CSS = `
.wc-ov { position: fixed; pointer-events: none; z-index: 2147483500; }
.wc-ov svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.wc-ov svg .enter { animation: wcIn .22s ease-out both; }
@keyframes wcThreat { 50% { opacity: .35; } }
.wc-ov svg .threat { animation: wcThreat 1s ease-in-out 3; }
/* The main arrow is drawn once from the piece to the target, then a ring leaves the target square. */
.wc-ov svg .trace { stroke-dasharray: 1; animation: wcTrace .3s cubic-bezier(.3,.7,.2,1) both; }
.wc-ov svg .tip { animation: wcIn .14s ease-out .2s both; }
.wc-ov svg .land, .wc-ov svg .nudge { transform-box: fill-box; transform-origin: center; }
.wc-ov svg .land { animation: wcLand .6s ease-out .26s both; }
.wc-ov svg .nudge { animation: wcLand 1.8s ease-out 4 both; }
.wc-ov svg .nudge.late { animation-delay: .9s; }
@keyframes wcTrace { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes wcLand { from { opacity: .9; transform: scale(.55); } to { opacity: 0; transform: scale(1.35); } }
@media (prefers-reduced-motion: reduce) { .wc-ov svg * { animation: none !important; } .wc-ov svg .land, .wc-ov svg .nudge { display: none; } }
@keyframes wcIn { from { opacity: 0; } to { opacity: 1; } }
.wc-bar { position: absolute; top: 0; bottom: 0; left: 0; width: 7px; border-radius: 4px; overflow: hidden;
  background: #111; box-shadow: 0 0 0 1px rgba(0,0,0,.7), 0 0 10px rgba(255,255,255,.12); transition: opacity .2s; }
.wc-bar i { position: absolute; left: 0; right: 0; background: #fff; box-shadow: 0 0 8px #fff; transition: height .45s cubic-bezier(.2,.8,.2,1); }
`;
