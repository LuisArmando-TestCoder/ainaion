/** @central The look of the laboratory: the world's own menu, laid over the living world. White Archivo, large words for what can be done, small columns for what is known, every part in the menu's own glass. Type, sizes, slides and their names come from look.css, which the menu shares; only what the laboratory alone needs is here. Nothing here may scroll: every piece has the width of one column, and leaves.ts puts it where it fits. */
import { INKS } from './paint.ts';

export const LOOK = `
.lab { --deep: ${INKS.deep}; --title: clamp(28px, 5.4vmin, 56px); --read: max(13px, var(--small)); --sign: clamp(46px, 8.6vmin, 88px); --pad: clamp(9px, 1.7vmin, 18px); --top: calc(var(--edge) * 1.5 + var(--dock) + 2 * var(--rim)); --bottom: calc(var(--edge) * 1.7 + var(--dock) + var(--line) + 2 * var(--rim)); position: fixed; inset: 0; z-index: 5; overflow: hidden; color-scheme: dark; text-shadow: var(--glow); animation: lab-opens 0.7s 0.15s backwards; }
@keyframes lab-opens { from { opacity: 0; } }
.lab *, .lab *::before, .lab *::after { box-sizing: border-box; min-width: 0; }
.lab button[disabled] { opacity: 0.4; cursor: default; text-decoration: none; }
.lab :is(input, a, .slides):focus-visible { outline: 1.5px solid #fff; outline-offset: 3px; }
.lab .slides:focus-visible { outline: none; }
.lab :is(h1, h2, p, dl, dd, ul) { margin: 0; padding: 0; }
.lab .slide h2 { font-size: inherit; font-weight: 700; animation: none; }
.lab a { color: inherit; text-underline-offset: 0.28em; }
.lab :is(sub, sup) { font-size: 0.7em; line-height: 0; }
.lab [hidden] { display: none !important; }

.lab > .slides { inset: 0; mask: none; }
.lab .slide { position: relative; padding: 0; contain: strict; scroll-snap-align: none; }
.stop { position: absolute; top: 0; width: 1px; height: 1px; scroll-snap-align: start; scroll-snap-stop: always; }
.lab .slide-names { position: absolute; padding-inline: calc(16px + 3 * var(--rim)); }
.lab .slide-names button { opacity: 1; translate: 0 0; }
.lab .picture { width: var(--sign); height: var(--sign); margin: 0; animation: none; }
.lab > :is(.slide-names, .lab-close) .picture { width: var(--dock); height: var(--dock); }
.signs { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.7em 0.5em; }
.sign { flex: 0 0 max(74px, var(--sign) * 1.24); display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; line-height: 1.25; font-stretch: 105%; }
.sign:hover { text-decoration: none; }
.sign > b { margin-top: 0.25em; font-variant-numeric: tabular-nums; }
.sign > small { font-size: max(11.5px, 0.86em); margin-top: 0.15em; }
button.sign[aria-pressed="true"] > small { font-weight: 700; text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 0.35em; }
.told { display: grid; grid-template-columns: calc(var(--sign) * 1.3) minmax(0, 1fr); gap: 0 1em; align-items: center; }
.told p + p { margin-top: 0.5em; }
.told small:empty { display: none; }
.wire { height: min(210px, calc(var(--room) * 0.34)); }
.lab .wire .picture { width: 100%; height: 100%; }
.ends { display: flex; justify-content: space-between; margin-inline: 22%; --ball: 26px; font-size: 12px; }
.ball { position: relative; display: grid; place-items: center; width: var(--ball); height: var(--ball); border: 1.3px solid rgba(255, 255, 255, 0.72); border-radius: 50%; line-height: 1; font-stretch: 100%; letter-spacing: -0.02em; }
.ball::after { content: ""; position: absolute; left: 85.4%; top: 14.6%; width: 7px; height: 7px; translate: -50% -50%; border-radius: 50%; background: var(--fill, #fff); box-shadow: 0 0 5px rgba(0, 0, 0, 0.45); }
.ball.made { display: block; width: max-content; max-width: 100%; min-width: var(--ball); padding-inline: 0.6em; border-radius: 99px; line-height: calc(var(--ball) - 2.6px); text-align: center; overflow: clip; text-overflow: ellipsis; }
.ball.made::after { display: none; }
.lab > :is(.lab-close, .lab-count) { position: absolute; top: calc(var(--edge) * 0.8); height: calc(var(--dock) + 2 * var(--rim)); }
.lab-close { left: var(--edge); display: flex; align-items: center; gap: 0.6em; padding: var(--rim) 1em var(--rim) calc(2 * var(--rim)); font-size: var(--small); }
.lab-count { right: var(--edge); padding: 0 1em 4px; }
.count { display: grid; grid-template-columns: 1.6em minmax(3.6em, auto) 1.6em; align-items: center; text-align: center; font-variant-numeric: tabular-nums; }
.count button { position: relative; opacity: 0.75; }
.count button::before { content: ""; position: absolute; inset: -12px -4px; }
.count button:is(:hover, :focus-visible) { opacity: 1; text-decoration: none; }
.lab-count .progress { inset: auto 1.4em calc(var(--rim) + 1px); }
.progress { position: absolute; inset: calc(100% + 5px) 0 auto; display: flex; gap: 3px; }
.progress i { flex: 1; height: 2px; background: #fff; opacity: 0.35; transition: opacity 0.3s; }
.progress i[data-passed] { opacity: 1; }
.sheet { position: absolute; inset: var(--top) auto var(--bottom) 0; width: 100vw; padding: 0 var(--edge); font-size: var(--read); line-height: 1.5; letter-spacing: 0; font-weight: 500; text-shadow: 0 0 2px rgba(0, 0, 0, 0.6), 0 0 6px rgba(0, 0, 0, 0.45), 0 0 18px rgba(0, 0, 0, 0.55); }
.title { font-weight: 400; }
.lab .piece { position: absolute; width: var(--column); padding: var(--pad); contain: layout style; }
.lab p.piece { text-align: center; }
.piece:empty { display: none; }
.lab[data-plain] [data-glass]:not(:empty) { border-radius: 24px; background: linear-gradient(155deg, rgba(255, 255, 255, 0.13), rgba(255, 255, 255, 0.04) 40%); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.24); }
.lab[data-plain] [data-glass="pill"]:not(:empty) { border-radius: 99px; }
.lab .piece > :is(p, div) + :is(p, div) { margin-top: 0.5em; }

.title { display: flex; flex-direction: column; align-items: center; text-align: center; font-size: var(--title); line-height: 1; letter-spacing: -0.04em; }
.lab .title h1 { font-size: inherit; font-weight: 700; overflow-wrap: anywhere; text-wrap: balance; }
.lab .title [data-length="long"] { font-size: 0.68em; line-height: 1.1; }
.lab .title [data-length="longest"] { font-size: max(16px, 0.5em); line-height: 1.2; letter-spacing: -0.01em; }
.lab .title [data-length="endless"] { font-size: max(14px, 0.36em); line-height: 1.25; letter-spacing: 0; }
.title small { display: block; margin-top: 0.5em; font-size: var(--read); line-height: 1.4; letter-spacing: 0; overflow-wrap: anywhere; }
.digits { display: flex; justify-content: center; flex-wrap: wrap; gap: 5px 0.42em; font-size: clamp(17px, 2.6vmin, 24px); font-variant-numeric: tabular-nums; }
.digits span { display: inline-flex; flex-direction: column; align-items: center; }
.digits b { font-weight: 700; line-height: 1.1; }
.digits i { font-style: normal; font-size: 11.5px; line-height: 1.25; }
.digits .zeros b { font-weight: 400; }
.notes { font-stretch: 100%; display: flex; flex-wrap: wrap; justify-content: center; gap: 0 1.6em; font-variant-numeric: tabular-nums; }

.molecule-picture { position: absolute; }
#molecule-view { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-x; cursor: grab; }
#molecule-view:active { cursor: grabbing; }
.portion { display: grid; grid-template-columns: calc(var(--sign) * 1.24) minmax(0, 1fr) auto; gap: 0 0.8em; align-items: center; --ball: calc(var(--sign) * 0.72); }
.portion .sign { grid-row: 1; }
.portion .steps { grid-row: 1; grid-column: 3; }
.portion .ball { font-size: calc(var(--ball) * 0.4); margin: 0; }
.portion .ball.made { font-size: 13px; padding-inline: 0.4em; }
.portion .short { font-weight: 700; }
.steps { display: flex; align-items: center; }
.steps button { width: 40px; height: 36px; text-align: center; line-height: 36px; font-size: 21px; }
.steps output { min-width: 1.6em; text-align: center; font-weight: 700; font-size: var(--label); font-variant-numeric: tabular-nums; }
.dial { display: grid; grid-template-columns: calc(var(--sign) * 1.24) minmax(0, 1fr); gap: 0 0.8em; }
.dial .sign { grid-row: span 2; }
.dial label { align-self: end; }
.dial label span { font-weight: 700; }
.lab input[type=range] { appearance: none; display: block; width: 100%; height: 32px; margin: 0; background: linear-gradient(#fff, #fff) center / 100% 1.5px no-repeat; cursor: pointer; }
.lab input[type=range]::-webkit-slider-thumb { appearance: none; width: 15px; height: 15px; border-radius: 50%; background: #fff; }
.lab input[type=range]::-moz-range-thumb { width: 15px; height: 15px; border: 0; border-radius: 50%; background: #fff; }
.foot { position: absolute; text-align: center; }
.lab .foot:not(:empty) { padding: 4px 1em; }
.strip { position: absolute; padding: calc(var(--pad) * 0.6) var(--pad); display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 16px; align-items: center; }
.strip[data-stacked] { grid-template-columns: minmax(0, 1fr); }
.strip[data-stacked] .count { grid-row: 1; justify-self: end; }
.lab .picker { position: relative; mask: none; clip-path: inset(0 1px); text-shadow: inherit; }
.picker > * { flex: 0 0 100%; scroll-snap-align: start; scroll-snap-stop: always; }
.strip .count { position: relative; margin-bottom: 7px; font-size: var(--read); }
.strip .count button { min-height: 24px; min-width: 24px; line-height: 24px; }
.tiles { display: flex; justify-content: center; gap: 4px; }
.tiles button { flex: 0 0 auto; width: calc(var(--units) * 68px - 4px); padding: 4px 0; display: flex; flex-direction: column; align-items: center; justify-content: center; --ball: clamp(34px, 5.4vmin, 46px); }
.tiles button:hover { text-decoration: none; }
.tiles .ball { font-size: calc(var(--ball) * 0.4); }
.tiles .ball.made { font-size: 13px; }
.tiles small { font-size: 11.5px; line-height: 1.4; white-space: nowrap; }
.line { display: block; width: var(--full, 0%); height: 2px; margin-top: 2px; background: rgba(255, 255, 255, 0.55); }

.piece svg { display: block; width: min(100%, 230px, calc(var(--room) * 0.8)); height: auto; overflow: visible; }
[data-table="whole"] .table { position: absolute; padding: var(--pad); display: grid; grid-template-columns: repeat(18, minmax(0, 1fr)); }
[data-table="whole"] .block { display: contents; }
[data-table="split"] .block { position: absolute; width: var(--column); display: grid; grid-template-columns: repeat(var(--across), minmax(0, 1fr)); }
.table button { height: var(--cell); display: flex; flex-direction: column; align-items: center; justify-content: center; }
.table button:hover { text-decoration: none; }
.table button:hover .ball { scale: 1.12; }
.table .ball { transition: scale 0.25s; }
[data-table="whole"] .table button { grid-column: var(--column-whole); grid-row: var(--row-whole); }
[data-table="split"] .table button { grid-column: var(--column-own); grid-row: var(--row-own); }
.table button[data-none] .ball { border-color: transparent; font-weight: 400; opacity: 0.85; }
.table button[data-none] .ball::after { display: none; }
.table .ball::after { width: 5px; height: 5px; }
.table button[aria-pressed="true"] .ball { border-color: #fff; box-shadow: 0 0 0 1.5px #fff; font-weight: 700; opacity: 1; }
.table b { font-size: var(--letter); }
.table small { display: block; font-size: 11.5px; line-height: 1.25; white-space: nowrap; min-height: 1.25em; font-stretch: 100%; }
[data-tight] .table small { display: none; }

.shelved { display: grid; gap: 0.5em; justify-items: center; text-align: center; }
.shelved .wire { width: 100%; height: min(170px, calc(var(--room) * 0.28)); }
.shelved h2 { overflow-wrap: anywhere; }

.proof svg { width: min(100%, 420px, calc(var(--room) * 0.9)); }
.proof svg text { font-size: 16px; fill: #fff; }
.built { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 1.6em; list-style: none; }

.lab-warning { position: absolute; inset: 0; display: none; place-items: center; }
.lab[data-drawn="flat"] .lab-warning { display: grid; }
.lab[data-drawn="flat"] #molecule-view { visibility: hidden; }
.lab-warning svg { width: min(90%, 420px); height: 90%; }

@media (max-width: 760px), (max-height: 560px) {
  .lab { --sign: clamp(44px, 11vmin, 58px); }
}
@media (max-width: 480px) { .lab { font-stretch: 105%; } }
@media (max-height: 420px) {
  .lab { --pad: 8px; --top: calc(var(--edge) * 0.5 + var(--dock) + 2 * var(--rim) + var(--line) + 8px); --bottom: calc(var(--edge) * 0.6); }
  .lab .slide-names { top: calc(var(--edge) * 0.5); bottom: auto; }
  .lab > :is(.lab-close, .lab-count) { top: calc(var(--edge) * 0.5 + var(--line) / 2); }
  .notes { display: none; }
  .digits { row-gap: 0; }
  .told { grid-template-columns: 1fr; }
  .piece.told > .sign { display: none; }
  .shelved { grid-template-columns: minmax(0, 1fr) auto; gap: 2px 0.8em; }
  .shelved > * { grid-column: 1; }
  .shelved .wire { height: 40px; }
  .shelved .signs { grid-column: 2; grid-row: 1 / span 5; width: 78px; align-content: center; }
}
@media (max-height: 340px) { .shelved p:not(.weight) { display: none; } }
@media (pointer: coarse) {
  .steps button { width: 46px; height: 44px; line-height: 44px; }
  .lab input[type=range] { height: 44px; }
}
@media (prefers-reduced-motion: reduce) { .lab, .lab button, .progress i { transition: none; animation: none; } }
`;
