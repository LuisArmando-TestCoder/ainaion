export function worleyWgsl(periods: readonly [number, number, number, number], seed: number): string {
  return `
@group(0) @binding(0) var noiseVolume: texture_storage_3d<rgba8unorm, write>;

fn hash(c: vec3i, salt: u32) -> u32 {
  var h = (bitcast<u32>(c.x) * 0x8da6b343u) ^ (bitcast<u32>(c.y) * 0xd8163841u) ^ (bitcast<u32>(c.z) * 0xcb1ab31fu) ^ (salt * 0x165667b1u);
  h = h ^ (h >> 16u);
  h = h * 0x7feb352du;
  h = h ^ (h >> 15u);
  return h;
}

fn featurePoint(cell: vec3i, period: i32, salt: u32) -> vec3f {
  let wrapped = ((cell % vec3i(period)) + vec3i(period)) % vec3i(period);
  let h = hash(wrapped, salt);
  return vec3f(cell) + vec3f(f32(h & 0x3ffu), f32((h >> 10u) & 0x3ffu), f32((h >> 20u) & 0x3ffu)) / 1023.0;
}

fn worley(p: vec3f, period: i32, salt: u32) -> f32 {
  let scaled = p * f32(period);
  let base = vec3i(floor(scaled));
  var nearest = 9.0;
  for (var z = -1; z <= 1; z++) {
    for (var y = -1; y <= 1; y++) {
      for (var x = -1; x <= 1; x++) {
        let cell = base + vec3i(x, y, z);
        nearest = min(nearest, distance(scaled, featurePoint(cell, period, salt)));
      }
    }
  }
  return 1.0 - clamp(nearest, 0.0, 1.0);
}

@compute @workgroup_size(4, 4, 4)
fn bake(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(noiseVolume);
  if (any(id >= size)) {
    return;
  }
  let p = (vec3f(id) + 0.5) / vec3f(size);
  let value = vec4f(
    worley(p, ${periods[0]}, ${seed}u),
    worley(p, ${periods[1]}, ${seed + 1}u),
    worley(p, ${periods[2]}, ${seed + 2}u),
    worley(p, ${periods[3]}, ${seed + 3}u)
  );
  textureStore(noiseVolume, id, value);
}
`;
}
