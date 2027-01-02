/** @central Refuses a shader that reads what the card does not show it, without a card. Every pipeline is followed, from each place that asks for it, to its bind group layouts (followed-code.mjs) and to the texts of its shader on every planet (written-shaders.mjs), and each binding an entry point reaches (shader-reach.mjs) has to be in that layout, of the same kind and visible to that stage. Where a shader is written in several ways, only those that fit the layout are meant, and each of them has to fit on every planet. What the vertex stage asks of each corner has to be in the buffers it is given, as the same kind of number. A compiler that reads only the shader cannot see this, and a real card refuses the whole pipeline. A pipeline that cannot be followed is refused too: write it more plainly, or add its shader to verify/shader-sources.ts. `npm run card:stages`, and part of `npm run hand:over`. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { followedCode } from './followed-code.mjs';
import { entriesOf } from './shader-reach.mjs';
import { writtenShaders } from './written-shaders.mjs';

const PIPELINES = ['renderPipeline', 'computePipeline', 'createRenderPipeline', 'createComputePipeline'];
const MADE = ['shaderOf', 'createPipelineLayout', 'createBindGroupLayout'];
const KINDS = ['buffer', 'sampler', 'texture', 'storageTexture'];
const STAGES = ['vertex', 'fragment', 'compute'];
const COMPILER = 'late-pipeline.ts';

const numbersOf = (type) => (/^(u32|vec\d(u|<u32>))$/.test(type) ? 'u' : /^(i32|vec\d(i|<i32>))$/.test(type) ? 'i' : 'f');
const numbersIn = (format) => (format.startsWith('uint') ? 'u' : format.startsWith('sint') ? 'i' : 'f');
const unique = (all) => [...new Set(all)];
const show = (shown, binding, { stages, kinds }) => {
  const before = shown.get(binding) ?? { stages: [], kinds: [] };
  shown.set(binding, { stages: new Set([...before.stages, ...stages]), kinds: new Set([...before.kinds, ...kinds]) });
};
const placeOf = (node) => {
  const file = node.getSourceFile();
  return `${path.relative(process.cwd(), file.fileName)}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
};

function pipelineReader({ valuesOf, member, of, contextsOf }) {
  const membersOf = (holders, name) => holders.flatMap((holder) => member(holder, name));
  const argumentOf = ({ call, env }) => valuesOf(call.arguments.at(call.expression.getText() === 'shaderOf' ? 1 : 0), env);
  const literalsOf = (values) => unique(values.map(({ literal }) => literal).filter((literal) => literal !== undefined));

  const shownBy = (layout) => {
    const shown = new Map();
    const lost = [];
    const entries = membersOf(argumentOf(layout), 'entries');
    entries.filter(({ list }) => !list).forEach((value) => lost.push(value.lost ?? 'the entries of a layout'));
    entries.flatMap(({ list = [] }) => list).flatMap(of).forEach((entry) => {
      const [bindings, stages] = [literalsOf(member(entry, 'binding')), member(entry, 'visibility').flatMap(({ stages: seen = [] }) => seen)];
      if (bindings.length === 0 || stages.length === 0) lost.push(entry.lost ?? 'an entry of a layout');
      bindings.forEach((binding) => show(shown, binding, { stages: stages.map((stage) => stage.toLowerCase()), kinds: KINDS.filter((kind) => member(entry, kind).some((value) => !('literal' in value))) }));
    });
    return { shown, lost };
  };
  const groupsOf = (layouts) => {
    const [groups, lost] = [[], []];
    layouts.forEach((made) => {
      if (made.made !== 'createPipelineLayout') return lost.push(made.lost ?? 'its layout');
      return membersOf(argumentOf(made), 'bindGroupLayouts').forEach(({ list, lost: why }) => {
        if (!list) return lost.push(why ?? 'its list of layouts');
        return list.forEach((thunk, group) => of(thunk).filter((value) => !('literal' in value)).forEach((layout) => {
          if (layout.made !== 'createBindGroupLayout') return lost.push(layout.lost ?? 'a layout');
          const read = shownBy(layout);
          lost.push(...read.lost);
          groups[group] ??= new Map();
          return read.shown.forEach((seen, binding) => show(groups[group], binding, seen));
        }));
      });
    });
    return { groups, lost };
  };
  const attributesOf = (buffer) => member(buffer, 'attributes').flatMap(({ list = [] }) => list).flatMap(of).flatMap((attribute) => literalsOf(member(attribute, 'shaderLocation')).map((location) => [location, literalsOf(member(attribute, 'format'))]));
  const cornersOf = (parts) => {
    const buffers = membersOf(parts, 'buffers').filter((value) => !('literal' in value));
    const slots = buffers.flatMap(({ list = [] }) => list).map((slot) => of(slot).filter((value) => !('literal' in value)).map((buffer) => new Map(attributesOf(buffer))));
    const isLost = buffers.some(({ lost }) => lost) || slots.some((ways) => ways.length === 0 || ways.some(({ size }) => size === 0));
    const inEveryWay = (ways) => [...ways[0].keys()].filter((location) => ways.every((way) => way.has(location))).map((location) => [location, unique(ways.flatMap((way) => way.get(location)))]);
    return { corners: new Map(isLost ? [] : slots.flatMap(inEveryWay)), lost: isLost ? ['the corners it is given'] : [] };
  };
  const stageOf = (described, stage) => {
    const parts = membersOf(described, stage).filter((value) => !('literal' in value));
    if (parts.length === 0) return [];
    const modules = membersOf(parts, 'module');
    const codes = modules.filter(({ made }) => made === 'shaderOf').flatMap((made) => membersOf(argumentOf(made), 'code'));
    const { corners, lost: unfollowed } = stage === 'vertex' ? cornersOf(parts) : { corners: new Map(), lost: [] };
    return [{ stage, corners, unfollowed, entries: literalsOf(membersOf(parts, 'entryPoint')), producers: unique(codes.map(({ producer }) => producer).filter(Boolean)), lost: [...modules, ...codes].map(({ lost }) => lost).filter(Boolean) }];
  };
  return (call) => contextsOf(call).map((env) => {
    const described = valuesOf(call.arguments.at(-1), env);
    const layouts = membersOf(described, 'layout');
    const isAuto = layouts.some(({ literal }) => literal === 'auto');
    return { at: placeOf(call), isAuto, ...groupsOf(isAuto ? [] : layouts), stages: STAGES.flatMap((stage) => stageOf(described, stage)) };
  });
}

export function pipelinesIn(files, options, producers) {
  const code = followedCode(ts.createProgram(files, options), { producers, ends: new Set(MADE) });
  const read = pipelineReader(code);
  return PIPELINES.flatMap(code.callsOf).filter((call) => !call.getSourceFile().fileName.endsWith(COMPILER)).flatMap(read);
}

function mismatch(type, formats) {
  if (!formats) return 'which its corners do not carry';
  const wrong = formats.find((format) => numbersIn(format) !== numbersOf(type));
  if (wrong) return `and the corner holds ${wrong} there`;
  const colour = formats.find((format) => format.startsWith('unorm') && format.endsWith('x4'));
  return colour && type === 'vec3f' ? `and the corner holds a colour (${colour}) there` : undefined;
}

function faultsIn({ at, groups }, { stage, entries, producers, corners }, waysOf) {
  const wanted = ({ entry, stage: own }) => own === stage && (entries.length === 0 || entries.includes(entry));
  const shownAt = ({ group, binding }) => groups[group]?.get(binding);
  const fits = (reach) => shownAt(reach)?.kinds.has(reach.kind);
  const told = (producer, { name, group, binding, kind, way }) => {
    const shown = shownAt({ group, binding });
    const why = !shown ? 'is in no layout of this pipeline' : shown.kinds.has(kind) ? `is shown only to ${[...shown.stages].join(' and ')}` : `is a ${kind}, and the layout holds a ${[...shown.kinds].join(' or ')} there`;
    return `${at}: the ${stage} stage of ${producer} reads ${name} (group ${group}, binding ${binding}), which ${why}. The way there: ${way.join(' > ')}.`;
  };
  const uncarried = (producer) => waysOf(producer).flatMap((texts) => texts.flatMap((text) => text.filter(wanted))).flatMap(({ entry, corners: asked }) => asked.flatMap(({ location, type }) => {
    const why = mismatch(type, corners.get(location));
    return why ? [`${at}: ${entry} of ${producer} asks each corner for a ${type} at @location(${location}), ${why}.`] : [];
  }));
  const bare = producers.map(uncarried);
  const carried = bare.some((faults) => faults.length === 0) ? [] : bare.flat();
  return producers.flatMap((producer) => {
    const ways = waysOf(producer).map((texts) => texts.filter((text) => text.some(wanted)).map((text) => text.filter(wanted).flatMap(({ reaches }) => reaches))).filter((texts) => texts.length > 0);
    if (ways.length === 0) return [`${at} asks ${producer} for ${entries.join(' or ')}, which it does not write.`];
    const meant = ways.filter((texts) => texts.some((reaches) => reaches.every(fits)));
    return (meant.length > 0 ? meant : ways).flat(2).filter((reach) => !fits(reach) || !shownAt(reach).stages.has(stage)).map((reach) => told(producer, reach));
  }).concat(carried);
}

export function judged(pipelines, written) {
  const known = new Map();
  const waysOf = (producer) => known.get(producer) ?? known.set(producer, (written.get(producer) ?? []).map((texts) => [...texts].map(entriesOf))).get(producer);
  const faults = pipelines.filter(({ isAuto }) => !isAuto).flatMap((pipeline) => pipeline.stages.flatMap((stage) => faultsIn(pipeline, stage, waysOf)));
  const lost = pipelines.filter(({ isAuto }) => !isAuto).flatMap(({ at, lost: layouts, stages }) => [
    ...layouts.map((why) => `${at} cannot be followed: ${why}`),
    ...stages.flatMap(({ unfollowed = [] }) => unfollowed.map((why) => `${at} cannot be followed: ${why}`)),
    ...(stages.length === 0 ? [`${at} cannot be followed: its stages`] : []),
    ...stages.flatMap(({ stage, producers, lost: why }) => (producers.length === 0 ? [`${at} cannot be followed: the shader of its ${stage} stage${why.length ? `, ${why[0]}` : ''}`] : [])),
  ]);
  return { faults: unique(faults), lost: unique(lost) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const written = await writtenShaders();
  const { fileNames, options } = ts.parseJsonConfigFileContent(ts.readConfigFile('tsconfig.json', ts.sys.readFile).config, ts.sys, process.cwd());
  const pipelines = pipelinesIn(fileNames.filter((name) => name.includes('/src/')), options, new Set(written.keys()));
  const { faults, lost } = judged(pipelines, written);
  if (process.argv.includes('--all')) pipelines.forEach(({ at, isAuto, stages }) => console.log(at, isAuto ? 'auto' : stages.map(({ stage, entries, producers }) => `${stage} ${producers.join('|')}.${entries.join('|')}`).join('  ')));
  if (faults.length + lost.length > 0) {
    console.error([...faults, ...lost].join('\n'));
    process.exitCode = 1;
  } else console.log(`${unique(pipelines.map(({ at }) => at)).length} pipelines read only what the card shows them`);
}
