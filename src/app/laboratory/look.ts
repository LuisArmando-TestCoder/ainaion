/** @central The look of the laboratory: the world's own menu, laid over the world's own meadows. White Archivo on a still of the world, large words for what can be done, small columns for what is known, no boxes. Type, sizes, slides and their names come from look.css, which the menu shares; only what the laboratory alone needs is here. Text never shares space with the header or the molecule, because each has its own place in the grid. */
import { INKS } from './paint.ts';

export const LOOK = `
.lab { --deep: ${INKS.deep}; --title: clamp(28px, 6.4vmin, 64px); --read: max(13px, var(--small)); --top: calc(var(--edge) * 2 + 1.2 * var(--label)); --bottom: calc(var(--edge) * 2 + var(--line)); position: fixed; inset: 0; z-index: 5; overflow: hidden; color-scheme: dark; background: var(--deep); text-shadow: var(--glow); }
.lab[data-alone] { --top: var(--edge); }
.lab *, .lab *::before, .lab *::after { box-sizing: border-box; min-width: 0; }
.lab button[disabled] { opacity: 0.4; cursor: default; text-decoration: none; }
.lab :is(input, select, a, .slides):focus-visible { outline: 1.5px solid #fff; outline-offset: 3px; }
.lab .slides:focus-visible { outline-offset: -3px; }
.lab :is(h1, h2, p, dl, dd, ul) { margin: 0; padding: 0; }
.lab h2 { font-size: inherit; font-weight: 700; }
.lab a { color: inherit; text-underline-offset: 0.28em; }
.lab :is(sub, sup) { font-size: 0.7em; line-height: 0; }
.lab [hidden] { display: none !important; }

.lab .slides { inset: 0; mask: none; }
.lab .slide { position: relative; padding: 0; contain: strict; }
.lab .slide-names { position: absolute; }
.lab-close { position: absolute; left: var(--edge); top: var(--edge); opacity: 0.75; }
.lab-close::before { content: ""; position: absolute; inset: -12px; }
.lab-close:is(:hover, :focus-visible) { opacity: 1; }
.lab-view { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.sheet { position: absolute; inset: var(--top) 0 var(--bottom); padding: 6px var(--edge) 12px; overflow: hidden auto; scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.4) transparent; font-size: var(--read); line-height: 1.5; letter-spacing: 0; container: sheet / inline-size; }
.sheet > * { max-width: 100%; }

.title { display: flex; flex-direction: column; align-items: flex-start; font-size: var(--title); line-height: 1; letter-spacing: -0.04em; }
.lab .title h1 { font-size: inherit; font-weight: 700; overflow-wrap: anywhere; text-wrap: balance; }
.lab .title [data-length="long"] { font-size: 0.68em; line-height: 1.1; }
.lab .title [data-length="longest"] { font-size: max(16px, 0.56em); line-height: 1.2; letter-spacing: -0.01em; }
.lab .title [data-length="endless"] { font-size: max(14px, 0.38em); line-height: 1.25; letter-spacing: 0; }
.title small { display: block; margin: 0.5em 0 0.9em; font-size: var(--read); line-height: 1.4; letter-spacing: 0; }
.lab .lead { max-width: 44em; margin-top: 1.2em; }
.columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 2.2em clamp(22px, 3.4vw, 56px); margin-top: 2.6em; }
.columns h2 { margin-bottom: 0.45em; }
.facts { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0 1.6em; font-variant-numeric: tabular-nums; }
.traits { list-style: none; }
.digits { display: inline-flex; flex-wrap: wrap; gap: 2px 0.42em; font-size: clamp(17px, 2.6vmin, 24px); font-variant-numeric: tabular-nums; }
.digits span { display: inline-flex; flex-direction: column; }
.digits b { font-weight: 700; line-height: 1.1; }
.digits i { font-style: normal; font-size: 11.5px; line-height: 1.25; }
.digits .zeros b { font-weight: 400; }
.notes { font-stretch: 100%; display: flex; flex-wrap: wrap; gap: 0 1.6em; font-variant-numeric: tabular-nums; }

[data-page="molecule"] .sheet { display: grid; padding: 0; overflow: hidden; container-type: normal; grid-template: "made picture recipe" minmax(0, 1fr) "foot foot foot" auto "strip strip strip" auto / minmax(0, 1fr) minmax(0, 1.25fr) minmax(0, 1fr); }
.molecule-picture { grid-area: picture; position: relative; }
#molecule-view { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-x; cursor: grab; }
#molecule-view:active { cursor: grabbing; }
.molecule-text, .molecule-made { display: contents; }
.molecule-made, .molecule-recipe { padding: 6px var(--edge) 14px; overflow: hidden auto; scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.4) transparent; }
:is(.molecule-made, [data-page="atoms"], [data-page="pairs"]) .title { font-size: max(28px, min(var(--title), 4.4vw)); }
.molecule-made { grid-area: made; display: flex; flex-direction: column; gap: 1.6em; }
.molecule-recipe { grid-area: recipe; }
.molecule-facts { display: grid; gap: 1.1em; align-content: start; }
.molecule-recipe { display: grid; gap: 1.1em; align-content: start; }
.portion { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; margin-bottom: 1.1em; }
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
.foot { grid-area: foot; min-height: 1.5em; padding: 0 var(--edge); text-align: center; }
.strip { grid-area: strip; display: flex; gap: 4px; overflow-x: auto; padding: 8px calc(var(--edge) - 6px) 12px; scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.4) transparent; }
.strip button { flex: 0 0 auto; min-width: 58px; padding: 6px; display: flex; flex-direction: column; }
.strip :is(b, small) { white-space: nowrap; }
.strip b { font-size: var(--label); }
.strip small { font-size: 11.5px; }
.line { display: block; width: var(--full, 0%); height: 2.5px; margin-top: 3px; background: var(--fill, transparent); }

:is([data-page="atoms"], [data-page="pairs"]) .sheet { display: grid; grid-template: "title chart" auto "about chart" 1fr / minmax(0, 1fr) minmax(0, 2.1fr); gap: 1.6em clamp(22px, 3.4vw, 56px); }
:is([data-page="atoms"], [data-page="pairs"]) .title { grid-area: title; }
.about { grid-area: about; display: grid; gap: 1.1em; align-content: start; }
.about svg { display: block; width: min(100%, 230px); height: auto; overflow: visible; }
.chart { grid-area: chart; }
.table-room { container: table / inline-size; }
.table { display: grid; grid-template-columns: repeat(18, minmax(0, 1fr)); row-gap: clamp(3px, 0.7cqw, 9px); }
.table button { grid-column: var(--column); grid-row: var(--row); padding: 4px 3px 5px; min-height: 40px; }
.table button[data-none] { opacity: 0.72; }
.table button[aria-pressed="true"] { outline: 1.5px solid #fff; opacity: 1; }
.table b { display: block; font-size: clamp(14px, 2.3cqw, 21px); line-height: 1.1; font-weight: 400; }
.table button:not([data-none]) b { font-weight: 700; }
.table small { display: block; font-size: 11.5px; line-height: 1.25; white-space: nowrap; min-height: 1.25em; font-stretch: 100%; }
.under { display: flex; flex-wrap: wrap; gap: 0.6em 1.6em; align-items: center; margin-top: 1.6em; }
.under p { flex: 1 1 18em; }
.under button { font-weight: 700; padding: 10px 0; }
.lab select { font: inherit; color: inherit; background: transparent; border: 0; border-bottom: 1.5px solid #fff; border-radius: 0; min-height: 40px; padding: 0; }
.lab option { color: #fff; background: var(--deep); }

.shelved { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr)); gap: 2.6em clamp(22px, 3.4vw, 56px); margin-top: 2.6em; }
.shelved article { display: grid; gap: 0.5em; align-content: end; }
.shelved .picture { height: 150px; display: grid; place-items: center start; }
.shelved .picture svg { max-width: 100%; max-height: 150px; width: calc(var(--w) * 1.3px); height: auto; }
.shelved .choice button { font-weight: 700; opacity: 1; }

.proof { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); gap: 2.2em clamp(22px, 3.4vw, 56px); margin-top: 2.6em; }
.proof h2 { margin-bottom: 0.9em; }
.proof svg { width: 100%; height: auto; display: block; }
.proof svg text { font-size: 13px; fill: #fff; }
.built { columns: 150px; column-gap: 1.6em; list-style: none; }
.built li { break-inside: avoid; }

.lab-warning { position: absolute; inset: 0; display: none; place-items: center; }
.lab[data-drawn="flat"] .lab-warning { display: grid; }
.lab[data-drawn="flat"] #molecule-view { visibility: hidden; }
.lab-warning svg { width: min(90%, 420px); height: auto; max-height: 80%; }

@container table (max-width: 540px) {
  .table { grid-template-columns: repeat(40, minmax(0, 1fr)); }
  .table button { grid-column: var(--fold-column); grid-row: var(--fold-row); }
}
@media (max-width: 860px), (max-height: 560px) {
  [data-page="molecule"] .sheet { grid-template: "picture" minmax(0, 0.85fr) "text" minmax(0, 1fr) "foot" auto "strip" auto / minmax(0, 1fr); }
  .molecule-text { grid-area: text; display: flex; flex-direction: column; gap: 1.8em; padding: 6px var(--edge) 14px; overflow: hidden auto; scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.4) transparent; }
  .molecule-made { display: contents; }
  .molecule-text > *, .molecule-made > * { flex: none; }
  .molecule-recipe { order: 1; padding: 0; overflow: visible; }
  .molecule-facts { order: 2; }
}
@media (max-height: 560px) and (min-width: 521px) {
  [data-page="molecule"] .sheet { grid-template: "picture text" minmax(0, 1fr) "foot foot" auto "strip strip" auto / minmax(0, 0.8fr) minmax(0, 1.2fr); }
  .foot { min-height: 0; }
}
@media (max-width: 860px) {
  :is([data-page="atoms"], [data-page="pairs"]) .sheet { display: flex; flex-direction: column; }
  :is([data-page="atoms"], [data-page="pairs"]) .sheet > * { flex: none; }
}
@media (max-width: 480px) { .lab { font-stretch: 105%; } }
@media (pointer: coarse) {
  .lab :is(.choice, .under) button { min-height: 44px; padding-block: 11px; }
  .steps button { width: 46px; height: 44px; line-height: 44px; }
  .lab input[type=range] { height: 44px; }
  .title button { padding: 5px 0; }
}
@media (prefers-reduced-motion: reduce) { .lab button { transition: none; } }
`;
