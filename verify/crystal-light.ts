/** @central Asks the graphics card how light goes through a crystal and holds the answers against what physics books say: how much a plain face throws back, the angle at which it is weakest, where everything is thrown back, a skin that hides a face by cancelling its light, and a prism of sixty degrees that turns blue more than red. */
import { CRYSTAL_OPTICS_WGSL } from '../src/engine/techniques/index.ts';
import { cauchyOf, CRYSTAL_MATTERS, indexAt } from '../src/engine/world/crystal/crystal-matter.ts';

const PRISM = Math.PI / 3;
const GREEN = 0.549;
const NEAR = 2e-3;
const { quartz } = CRYSTAL_MATTERS;
const quartzAt = (wave: number): number => indexAt(cauchyOf(quartz), wave);

interface Question {
  readonly about: string;
  readonly asks: string;
  readonly due: number;
}

const share = (value: number): string => value.toFixed(7);
const bare = (index: number): number => ((index - 1) / (index + 1)) ** 2;
const turnedBy = (index: number): number => 2 * Math.asin(index * Math.sin(PRISM / 2)) - PRISM;

function questions(): readonly Question[] {
  const index = quartzAt(GREEN);
  const weakest = Math.cos(Math.atan(index));
  const past = Math.cos(Math.asin(1 / index) + 0.02);
  const hides = Math.sqrt(index);
  const slanted = [0.2, 0.5, 0.9];
  return [
    { about: 'a face met straight on', asks: `thrownBack(1.0, 1.0, ${share(index)})`, due: bare(index) },
    { about: 'a face met at the angle of Brewster', asks: `thrownBack(${share(weakest)}, 1.0, ${share(index)})`, due: 0.5 * ((index ** 2 - 1) / (index ** 2 + 1)) ** 2 },
    { about: 'a wall met from inside past the critical angle', asks: `thrownBack(${share(past)}, ${share(index)}, 1.0)`, due: 1 },
    { about: 'a skin a quarter of a wave thin', asks: `skinShare(1.0, 1.0, ${share(hides)}, ${share((GREEN * 1000) / (4 * hides))}, ${share(index)}).g`, due: 0 },
    { about: 'a crack too narrow to be one', asks: `skinShare(0.9, ${share(index)}, 1.0, 0.0, ${share(index)}).g`, due: 0 },
    ...slanted.map((facing): Question => ({ about: `a skin of no thickness met at ${facing}`, asks: `skinShare(${share(facing)}, 1.0, 2.4, 0.0, ${share(index)}).g - thrownBack(${share(facing)}, 1.0, ${share(index)})`, due: 0 })),
    ...[0.4861, 0.6563].map((wave): Question => ({ about: `a prism turning ${wave} micrometres`, asks: `prismTurns(${share(quartzAt(wave))})`, due: turnedBy(quartzAt(wave)) })),
  ];
}

const askedWgsl = (asked: readonly Question[]): string => `
const CRYSTAL_FACES = 4u;
@group(0) @binding(0) var<storage, read_write> answers: array<f32>;

fn crystalPlane(body: ClearBody, face: u32) -> vec4f {
  let turn = f32(face) * ${share((2 * Math.PI) / 3)};
  return select(vec4f(cos(turn), 0.0, sin(turn), 1.0), vec4f(0.0, -1.0, 0.0, 9.0), face == 3u);
}

${CRYSTAL_OPTICS_WGSL}

fn prismTurns(index: f32) -> f32 {
  let prism = ClearBody(0u, 0.0, index);
  let enters = crystalPlane(prism, 1u).xyz;
  let leaves = crystalPlane(prism, 0u).xyz;
  let across = normalize(leaves - enters * dot(leaves, enters));
  let sine = index * ${share(Math.sin(PRISM / 2))};
  let way = -enters * sqrt(1.0 - sine * sine) + across * sine;
  let passed = throughCrystal(prism, enters + across, refract(way, enters, 1.0 / index), 1);
  return acos(clamp(dot(passed.way, way), -1.0, 1.0));
}

@compute @workgroup_size(1)
fn askLight() {
${asked.map(({ asks }, index) => `  answers[${index}] = ${asks};`).join('\n')}
}
`;

export async function wrongLight(): Promise<readonly string[]> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const asked = questions();
  const module = device.createShaderModule({ code: askedWgsl(asked) });
  const size = asked.length * 4;
  const answers = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const heard = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'askLight' } });
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: answers } }] }));
  pass.dispatchWorkgroups(1);
  pass.end();
  encoder.copyBufferToBuffer(answers, 0, heard, 0, size);
  device.queue.submit([encoder.finish()]);
  await heard.mapAsync(GPUMapMode.READ);
  const said = new Float32Array(heard.getMappedRange());
  return asked.flatMap(({ about, due }, index) => (Math.abs(said[index]! - due) < NEAR ? [] : [`${about}: ${said[index]!.toFixed(4)}, books say ${due.toFixed(4)}`]));
}
