/** @central The look of the laboratory: the world's own menu, laid over the living world. White Archivo, large words for what can be done, small columns for what is known, no boxes. Type, sizes, slides and their names come from look.css, which the menu shares; only what the laboratory alone needs is here. Nothing here may scroll: every piece has the width of one column, and leaves.ts puts it where it fits. */
import { INKS } from './paint.ts';

export const LOOK = `
.lab { --deep: ${INKS.deep}; --title: clamp(28px, 5.4vmin, 56px); --read: max(13px, var(--small)); --top: calc(var(--edge) * 2 + 1.2 * var(--label)); --bottom: calc(var(--edge) * 2 + var(--line)); position: fixed; inset: 0; z-index: 5; overflow: hidden; color-scheme: dark; text-shadow: var(--glow); animation: lab-opens 0.7s 0.15s backwards; }
@keyframes lab-opens { from { opacity: 0; } }
.lab *, .lab *::before, .lab *::after { box-sizing: border-box; min-width: 0; }
.lab button[disabled] { opacity: 0.4; cursor: default; text-decoration: none; }
.lab :is(input, select, a, .slides):focus-visible { outline: 1.5px solid #fff; outline-offset: 3px; }
.lab .slides:focus-visible { outline: none; }
.lab :is(h1, h2, p, dl, dd, ul) { margin: 0; padding: 0; }
.lab h2 { font-size: inherit; font-weight: 700; }
.lab a { color: inherit; text-underline-offset: 0.28em; }
.lab :is(sub, sup) { font-size: 0.7em; line-height: 0; }
.lab [hidden] { display: none !important; }

.lab > .slides { inset: 0; mask: none; }
.lab .slide { position: relative; padding: 0; contain: strict; scroll-snap-align: none; }
.stop { position: absolute; top: 0; width: 1px; height: 1px; scroll-snap-align: start; scroll-snap-stop: always; }
.lab .slide-names { position: absolute; padding: 0; gap: clamp(9px, 2.6vmin, 34px); }
.lab .slide-names button { opacity: 0.7; translate: 0 0; }
.lab .slide-names button::before { inset: -12px -4px; }
.lab .slide-names button[aria-current="true"] { opacity: 1; font-weight: 700; text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 0.4em; }
.lab-close { position: absolute; left: var(--edge); top: var(--edge); opacity: 0.75; }
.lab-close::before { content: ""; position: absolute; inset: -12px; }
.lab-close:is(:hover, :focus-visible) { opacity: 1; }
.lab-count { position: absolute; right: var(--edge); top: var(--edge); }
.count { display: grid; grid-template-columns: 1.6em minmax(3.6em, auto) 1.6em; text-align: center; font-variant-numeric: tabular-nums; }
.count button { position: relative; opacity: 0.75; }
.count button::before { content: ""; position: absolute; inset: -12px -4px; }
.count button:is(:hover, :focus-visible) { opacity: 1; text-decoration: none; }
.progress { position: absolute; inset: calc(100% + 5px) 0 auto; display: flex; gap: 3px; }
.progress i { flex: 1; height: 2px; background: #fff; opacity: 0.35; transition: opacity 0.3s; }
.progress i[data-passed] { opacity: 1; }
.sheet { position: absolute; inset: var(--top) auto var(--bottom) 0; width: 100vw; padding: 0 var(--edge); font-size: var(--read); line-height: 1.5; letter-spacing: 0; font-weight: 500; text-shadow: 0 0 2px rgba(0, 0, 0, 0.6), 0 0 6px rgba(0, 0, 0, 0.45), 0 0 18px rgba(0, 0, 0, 0.55); }
.title { font-weight: 400; }
.piece { position: absolute; width: var(--column); contain: layout style; }
.piece > :is(p, div) + :is(p, div) { margin-top: 0.5em; }

.title { display: flex; flex-direction: column; align-items: flex-start; font-size: var(--title); line-height: 1; letter-spacing: -0.04em; }
.lab .title h1 { font-size: inherit; font-weight: 700; overflow-wrap: anywhere; text-wrap: balance; }
.lab .title [data-length="long"] { font-size: 0.68em; line-height: 1.1; }
.lab .title [data-length="longest"] { font-size: max(16px, 0.5em); line-height: 1.2; letter-spacing: -0.01em; }
.lab .title [data-length="endless"] { font-size: max(14px, 0.36em); line-height: 1.25; letter-spacing: 0; }
.title small { display: block; margin-top: 0.5em; font-size: var(--read); line-height: 1.4; letter-spacing: 0; overflow-wrap: anywhere; }
.title h1 + button { margin-top: 0.3em; }
.title button { font-size: 0.8em; padding: 2px 0; }
.facts { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0 1.6em; font-variant-numeric: tabular-nums; }
.digits { display: inline-flex; flex-wrap: wrap; gap: 2px 0.42em; font-size: clamp(17px, 2.6vmin, 24px); font-variant-numeric: tabular-nums; }
.digits span { display: inline-flex; flex-direction: column; }
.digits b { font-weight: 700; line-height: 1.1; }
.digits i { font-style: normal; font-size: 11.5px; line-height: 1.25; }
.digits .zeros b { font-weight: 400; }
.notes { font-stretch: 100%; display: flex; flex-wrap: wrap; gap: 0 1.6em; font-variant-numeric: tabular-nums; }

.molecule-picture { position: absolute; }
#molecule-view { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-x; cursor: grab; }
#molecule-view:active { cursor: grabbing; }
.portion { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
.portion > :nth-child(n+3) { grid-column: 1 / -1; }
.portion .swatch { display: inline-block; width: 0.62em; height: 0.62em; margin-right: 0.6em; border-radius: 50%; background: var(--fill); }
.portion .short { font-weight: 700; }
.steps { display: flex; align-items: center; }
.steps button:last-child { text-align: right; padding-right: 4px; }
.steps button { width: 40px; height: 36px; text-align: center; line-height: 36px; font-size: 21px; }
.steps output { min-width: 1.6em; text-align: center; font-weight: 700; font-size: var(--label); font-variant-numeric: tabular-nums; }
.dial label { display: flex; justify-content: space-between; gap: 12px; font-weight: 700; }
.dial label span { font-weight: 400; }
.choice { display: flex; flex-wrap: wrap; gap: 0 1.6em; }
.choice button { padding: 4px 0; opacity: 0.8; }
.choice button[aria-pressed="true"] { opacity: 1; font-weight: 700; }
.lab input[type=range] { appearance: none; display: block; width: 100%; height: 32px; margin: 0; background: linear-gradient(#fff, #fff) center / 100% 1.5px no-repeat; cursor: pointer; }
.lab input[type=range]::-webkit-slider-thumb { appearance: none; width: 15px; height: 15px; border-radius: 50%; background: #fff; }
.lab input[type=range]::-moz-range-thumb { width: 15px; height: 15px; border: 0; border-radius: 50%; background: #fff; }
.foot { position: absolute; text-align: center; }
.foot:not(:empty) { padding-block: 4px; }
.strip { position: absolute; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 16px; align-items: center; }
.strip[data-stacked] { grid-template-columns: minmax(0, 1fr); }
.strip[data-stacked] .count { grid-row: 1; justify-self: end; }
.lab .picker { position: relative; mask: none; clip-path: inset(0 1px); text-shadow: inherit; }
.picker > * { flex: 0 0 100%; scroll-snap-align: start; scroll-snap-stop: always; }
.strip .count { position: relative; margin-bottom: 7px; font-size: var(--read); }
.strip .count button { min-height: 24px; min-width: 24px; line-height: 24px; }
.tiles { display: flex; gap: 4px; }
.tiles button { flex: 0 0 auto; width: calc(var(--units) * 68px - 4px); padding: 6px 6px 6px 0; display: flex; flex-direction: column; }
.tiles :is(b, small) { white-space: nowrap; }
.tiles b { font-size: var(--label); }
.tiles [data-units="2"] b { font-size: min(17px, var(--label)); font-stretch: 100%; }
.tiles [data-units="3"] b { font-size: min(14px, var(--label)); font-stretch: 100%; }
.tiles small { font-size: 11.5px; }
.line { display: block; width: var(--full, 0%); height: 2.5px; margin-top: 3px; background: var(--fill, transparent); }

.piece svg { display: block; width: min(100%, 230px, calc(var(--room) * 0.8)); height: auto; overflow: visible; }
[data-table="whole"] .table { position: absolute; display: grid; grid-template-columns: repeat(18, minmax(0, 1fr)); }
[data-table="whole"] .block { display: contents; }
[data-table="split"] .block { position: absolute; width: var(--column); display: grid; grid-template-columns: repeat(var(--across), minmax(0, 1fr)); }
.table button { height: var(--cell); padding: 3px 3px 0; }
[data-table="whole"] .table button { grid-column: var(--column-whole); grid-row: var(--row-whole); }
[data-table="split"] .table button { grid-column: var(--column-own); grid-row: var(--row-own); }
.table button[data-none] { opacity: 0.72; }
.table button[aria-pressed="true"] { outline: 1.5px solid #fff; outline-offset: -1px; opacity: 1; }
.table b { display: block; font-size: var(--letter); line-height: 1.1; font-weight: 400; }
.table button:not([data-none]) b { font-weight: 700; }
.table small { display: block; font-size: 11.5px; line-height: 1.25; white-space: nowrap; min-height: 1.25em; font-stretch: 100%; }
[data-tight] .table small { display: none; }
.under { display: flex; flex-wrap: wrap; gap: 0.3em 1.6em; align-items: center; }
.under p { flex: 1 1 100%; }
.under button { font-weight: 700; padding: 10px 0; }
.lab select { font: inherit; color: inherit; background: transparent; border: 0; border-bottom: 1.5px solid #fff; border-radius: 0; min-height: 40px; padding: 0; }
.lab option { color: #fff; background: var(--deep); }

.shelved { display: grid; gap: 0.4em; }
.shelved h2 { overflow-wrap: anywhere; }
.shelved .drawn { height: min(130px, calc(var(--room) * 0.24)); display: grid; place-items: center start; }
.shelved .drawn svg { max-width: 100%; max-height: min(130px, calc(var(--room) * 0.24)); width: calc(var(--w) * 1.3px); }
.shelved .choice button { font-weight: 700; opacity: 1; }

.proof svg { width: min(100%, 420px, calc(var(--room) * 0.9)); }
.proof svg text { font-size: 16px; fill: #fff; }
.built { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 1.6em; list-style: none; }

.lab-warning { position: absolute; inset: 0; display: none; place-items: center; }
.lab[data-drawn="flat"] .lab-warning { display: grid; }
.lab[data-drawn="flat"] #molecule-view { visibility: hidden; }
.lab-warning svg { width: min(90%, 420px); height: 90%; }

@media (max-width: 760px), (max-height: 560px) {
  .title button { font-size: 0.72em; }
  .acts { flex-direction: row; flex-wrap: wrap; gap: 0 0.7em; }
}
@media (max-width: 480px) { .lab { font-stretch: 105%; } }
@media (max-height: 420px) {
  .notes { display: none; }
  .shelved { grid-template-columns: 1fr auto; gap: 0 1em; }
  .shelved > * { grid-column: 1 / -1; }
  .shelved .drawn, .shelved .drawn svg { max-height: 34px; }
  .digits { row-gap: 0; }
  .shelved .weight { grid-column: 1; align-self: center; }
  .shelved .choice { grid-column: 2; }
}
@media (pointer: coarse) {
  .lab :is(.choice, .under) button { min-height: 44px; padding-block: 11px; }
  .steps button { width: 46px; height: 44px; line-height: 44px; }
  .lab input[type=range] { height: 44px; }
  .title button { padding: 5px 0; }
}
@media (prefers-reduced-motion: reduce) { .lab, .lab button, .progress i { transition: none; animation: none; } }
`;
