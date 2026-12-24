/** @central The look of the laboratory. Five full pages side by side, each one flat field of the world's own colours; the type is the world's Archivo. */
import { INKS } from './paint.ts';

export const LOOK = `
.lab { --dusk: ${INKS.dusk}; --deep: ${INKS.deep}; --sand: ${INKS.sand}; --pale: ${INKS.pale}; --ember: ${INKS.ember}; --edge: clamp(16px, 2.6vw, 40px); position: fixed; inset: 0; z-index: 5; color-scheme: dark; background: var(--deep); color: var(--pale); font: 400 15px/1.45 Archivo, "Helvetica Neue", Arial, sans-serif; font-stretch: 100%; letter-spacing: -0.005em; }
.lab *, .lab *::before { box-sizing: border-box; min-width: 0; }
.lab button { all: unset; box-sizing: border-box; cursor: pointer; }
.lab button:focus-visible, .lab input:focus-visible, .lab a:focus-visible, .lab-pages:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
.lab button[disabled] { opacity: 0.38; cursor: default; }
.lab h2, .lab h3, .lab p, .lab dl, .lab dd, .lab ul { margin: 0; padding: 0; }
.lab h2 { font-size: clamp(32px, 4.6vw, 62px); line-height: 0.98; font-weight: 700; font-stretch: 125%; letter-spacing: -0.035em; text-wrap: balance; }
.lab h3 { font-size: 15px; font-weight: 700; font-stretch: 112%; }
.lab sub, .lab sup { font-size: 0.66em; line-height: 0; }
.lab-top { position: absolute; z-index: 3; top: 0; left: 0; right: 0; display: flex; justify-content: space-between; align-items: center; gap: 12px 28px; padding: 10px var(--edge); font-stretch: 118%; color: var(--ink); transition: color 0.35s; pointer-events: none; }
.lab-top > * { pointer-events: auto; }
.lab-top button { padding: 11px 0; min-height: 44px; }
.lab-top nav { display: flex; gap: clamp(14px, 2.4vw, 34px); overflow-x: auto; scrollbar-width: none; }
.lab-top nav button { opacity: 0.66; white-space: nowrap; }
.lab-top nav button[aria-current="true"] { opacity: 1; font-weight: 700; text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 7px; }
.lab-pages { position: absolute; inset: 0; display: flex; overflow-x: auto; overflow-y: hidden; scroll-snap-type: x mandatory; scrollbar-width: none; overscroll-behavior: contain; }
.lab-pages::-webkit-scrollbar, .lab-top nav::-webkit-scrollbar { display: none; }
.lab-page { position: relative; flex: 0 0 100%; height: 100%; scroll-snap-align: start; scroll-snap-stop: always; overflow-y: auto; overflow-x: clip; padding: 72px var(--edge) 28px; }
.lab-page[data-page="atoms"] { background: var(--sand); color: var(--deep); color-scheme: light; }
.lab-page[data-page="pairs"] { background: var(--ember); color: var(--deep); color-scheme: light; }
.lab-page[data-page="shelf"] { background: var(--dusk); }
.lab-page[data-page="method"] { background: var(--pale); color: var(--deep); color-scheme: light; }

.lab [hidden] { display: none !important; }
.lab .lab-main, .lab .lab-quiet { min-height: 44px; padding: 10px 20px !important; border-radius: 22px; font-weight: 700; font-stretch: 112%; text-align: center; }
.lab .lab-main { background: var(--ember) !important; color: var(--deep); }
.lab .lab-main:hover:not([disabled]) { background: var(--sand) !important; }
.lab .lab-quiet { opacity: 1; box-shadow: inset 0 0 0 1.5px currentColor; }
.lab .lab-quiet:hover:not([disabled]) { background: color-mix(in srgb, currentColor 14%, transparent) !important; }

.groups { display: inline-flex; flex-wrap: wrap; gap: 4px 7px; font-variant-numeric: tabular-nums; }
.groups span { display: inline-flex; flex-direction: column; }
.groups b { font-weight: 700; font-stretch: 112%; line-height: 1.05; letter-spacing: 0; }
.groups i { font-style: normal; font-size: 13px; line-height: 1.25; letter-spacing: -0.01em; opacity: 0.78; }
.groups .zeros b { font-weight: 400; }
.notes { display: flex; flex-wrap: wrap; gap: 0 18px; font-variant-numeric: tabular-nums; }

[data-page="jar"] { padding: 0; overflow: hidden; }
#jar-view { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-x; cursor: grab; }
#jar-view:active { cursor: grabbing; }
.jar-side { position: absolute; top: 76px; bottom: 132px; width: min(31vw, 390px); display: flex; flex-direction: column; gap: 18px; pointer-events: none; overflow-y: auto; scrollbar-width: none; }
.jar-side > * { pointer-events: auto; flex: none; }
.jar-in { left: var(--edge); }
.jar-out { right: var(--edge); }
.portion { display: grid; grid-template-columns: 44px 1fr auto; gap: 2px 12px; align-items: center; padding: 9px 0; }
.portion + .portion { border-top: 1px solid rgba(253, 234, 221, 0.24); }
.portion .ball { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; font-weight: 700; }
.portion .ball svg { width: 100%; height: 100%; }
.portion .groups { font-size: 21px; }
.portion .notes { font-size: 14px; }
.portion .short { color: var(--sand); font-weight: 700; }
.steps { display: flex; align-items: center; }
.steps button { width: 44px; height: 44px; display: grid; place-items: center; font-size: 24px; border-radius: 50%; }
.steps button:hover { background: rgba(253, 234, 221, 0.18); }
.steps output { width: 1.6em; text-align: center; font-weight: 700; font-size: 18px; font-variant-numeric: tabular-nums; }
.dial label { display: flex; justify-content: space-between; gap: 12px; font-weight: 700; }
.dial label span { font-weight: 400; }
.lab input[type=range] { display: block; width: 100%; height: 40px; margin: 0; accent-color: var(--ember); background: transparent; }
.choice { display: flex; gap: 22px; }
.choice button { padding: 10px 0; opacity: 0.72; }
.choice button[aria-pressed="true"] { opacity: 1; font-weight: 700; text-decoration: underline; text-decoration-color: var(--ember); text-decoration-thickness: 3px; text-underline-offset: 7px; }
.lab .result-name h2 { font-size: clamp(28px, 3.3vw, 50px); overflow-wrap: break-word; hyphens: auto; }
.result-name { display: flex; flex-direction: column; gap: 8px; }
.result-name .formula { font-size: 19px; font-stretch: 112%; }
.facts { display: grid; grid-template-columns: auto 1fr; gap: 5px 18px; }
.facts dt { opacity: 0.84; }
.facts dd { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
.traits { list-style: none; display: grid; gap: 7px; }
.traits b { font-stretch: 112%; }
.known { font-size: 14px; }
.known a, .method a { color: inherit; text-underline-offset: 3px; }
.jar-make { position: absolute; left: 50%; bottom: 128px; transform: translateX(-50%); display: flex; gap: 10px; white-space: nowrap; }
.lab .jar-make .lab-quiet { background: rgba(18, 20, 43, 0.5); }
.jar-says { position: absolute; left: 0; right: 0; bottom: 182px; text-align: center; font-weight: 700; pointer-events: none; }
.jar-under { display: contents; }
.strip { position: absolute; left: 0; right: 0; bottom: 0; display: flex; gap: 2px; overflow-x: auto; padding: 0 var(--edge) 12px; background: linear-gradient(transparent, rgba(18, 20, 43, 0.72) 46%); padding-top: 26px; scrollbar-width: thin; scrollbar-color: var(--sand) transparent; }
.strip button { flex: 0 0 76px; padding: 7px 8px; border-radius: 12px; display: flex; flex-direction: column; }
.strip button:hover { background: rgba(253, 234, 221, 0.16); }
.strip b { font-size: 22px; line-height: 1.1; font-stretch: 112%; }
.strip small { font-size: 13px; white-space: nowrap; }
.strip .dot { width: 26px; height: 5px; border-radius: 3px; margin-bottom: 5px; }

.spread { display: grid; grid-template-columns: minmax(250px, 0.75fr) minmax(0, 2fr); gap: 24px clamp(24px, 3.4vw, 60px); min-height: 100%; align-content: start; }
.lab .about h2 { font-size: clamp(26px, 2.7vw, 40px); line-height: 1.04; overflow-wrap: normal; }
.about { display: flex; flex-direction: column; gap: 16px; }
.about .symbol { display: flex; align-items: center; gap: 18px; }
.about .symbol svg { width: clamp(110px, 12vw, 170px); height: auto; flex: none; overflow: visible; }
.about .groups { font-size: clamp(20px, 2vw, 28px); }
.about .lead { font-size: 17px; max-width: 34em; }
.table { display: grid; grid-template-columns: repeat(18, minmax(0, 1fr)); gap: 3px; align-content: start; }
.table button { position: relative; aspect-ratio: 1 / 1.08; padding: 5px 6px; overflow: hidden; border-radius: 6px; background: color-mix(in srgb, var(--deep) 8%, transparent); display: flex; flex-direction: column; justify-content: space-between; }
.table button::before { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: var(--full, 0%); background: var(--fill, transparent); }
.table button > * { position: relative; }
.table button:hover { box-shadow: inset 0 0 0 2px var(--deep); }
.table button[aria-pressed="true"] { box-shadow: inset 0 0 0 3px var(--deep); }
.table b { font-size: clamp(14px, 1.45vw, 21px); line-height: 1; font-stretch: 105%; }
.table small { font-size: clamp(10px, 0.82vw, 13px); line-height: 1.1; white-space: nowrap; }
.table .gap { grid-column: 1 / -1; height: 8px; }
.under { display: flex; flex-wrap: wrap; gap: 12px 22px; align-items: center; margin-top: 18px; }
.under select { font: inherit; font-size: 16px; min-height: 44px; padding: 0 12px; color: inherit; background: transparent; border: 1.5px solid currentColor; border-radius: 22px; }
.under p { flex: 1 1 260px; }
.scale { display: flex; align-items: center; gap: 10px; }
.scale i { display: block; width: 150px; height: 12px; border-radius: 6px; background: linear-gradient(90deg, #ffd9c2, #ff9a6c, #8c2f4b, #1b1e3c); }

.lean { position: relative; height: 92px; }
.lean svg { width: 100%; height: 100%; overflow: visible; }
.meets { display: flex; align-items: center; gap: 18px; }
.meets svg { height: 110px; width: auto; max-width: 48%; }

.jars { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 270px), 1fr)); gap: 34px clamp(22px, 3vw, 48px); margin-top: 28px; }
.jars article { display: flex; flex-direction: column; gap: 9px; }
.jars .picture { height: 168px; display: grid; place-items: center; border-radius: 30px 30px 18px 18px; background: linear-gradient(180deg, rgba(253, 234, 221, 0.06), rgba(253, 234, 221, 0.17)); border-top: 7px solid #c98d66; }
.jars .picture svg { max-width: 88%; max-height: 146px; width: calc(var(--w) * 1.5px); height: auto; }
.jars .groups { font-size: 20px; }
.jars .acts { display: flex; gap: 10px; margin-top: 4px; }
.jars .acts button { padding: 8px 15px !important; }
.shelf-head { display: flex; flex-wrap: wrap; gap: 10px 40px; align-items: end; justify-content: space-between; }
.shelf-head p { max-width: 38em; }

.method .kinds { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 26px clamp(22px, 3vw, 48px); margin-top: 26px; }
.method .kinds p { margin-top: 6px; max-width: 34em; }
.method .proof { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 24px clamp(24px, 3.4vw, 60px); margin-top: 34px; }
.method svg { width: 100%; height: auto; display: block; }
.method svg text { font-size: 11px; fill: var(--deep); }
.method .built { columns: 3 130px; column-gap: 22px; margin-top: 10px; list-style: none; font-size: 14px; }
.method .built li { break-inside: avoid; padding: 2px 0; }

.lab-warning { position: absolute; inset: 0; display: none; place-items: center; text-align: center; padding: 20vh 34vw; }
.lab[data-drawn="flat"] .lab-warning { display: grid; }
.lab[data-drawn="flat"] #jar-view { visibility: hidden; }
.lab-warning svg { width: min(100%, 420px); height: auto; max-height: 46vh; }

@media (max-width: 900px) {
  .lab-page { padding-top: 66px; }
  .spread, .method .proof, .method .kinds { grid-template-columns: minmax(0, 1fr); }
  .table-scroll { overflow-x: auto; margin-inline: calc(var(--edge) * -1); padding-inline: var(--edge); }
  .table { width: 860px; }
  .table small { font-size: 12px; }
  .table b { font-size: 18px; }
  [data-page="jar"] { overflow-y: auto; }
  #jar-view { position: sticky; top: 0; height: 58%; display: block; }
  .jar-side { position: static; width: auto; padding: 0 var(--edge); overflow: visible; }
  .jar-in { padding-top: 14px; }
  .jar-out { padding-top: 26px; padding-bottom: 24px; }
  .jar-under { display: block; position: relative; background: var(--deep); padding-bottom: 104px; }
  .jar-make { position: static; transform: none; padding: 16px var(--edge) 0; flex-wrap: wrap; }
  .jar-says { position: absolute; bottom: auto; top: -34px; }
  .strip { position: sticky; background: var(--deep); padding-top: 8px; }
  .method svg text { font-size: 19px; }
  .lab-warning { position: absolute; height: 58%; padding: 70px 20px 20px; }
}
@media (prefers-reduced-motion: reduce) { .lab-top { transition: none; } }
`;
