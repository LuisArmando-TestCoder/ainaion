/** @central How a written line is read from the picture of all signs, on rock, on clay, aboard the ship and in the air over a book. `writtenAt` tells how deep a place lies inside the paint, from minus a half to a half, and `writtenLine` turns that into a line that is sharp from near and calm from afar: `softest` is the least width of its edge, and `nudge` lets a rough ground eat into it. The shader brings the picture as `signs` and `signSampler`. */
export const WRITTEN_LINES_WGSL = `
fn writtenAt(place: vec2f) -> f32 {
  return textureSample(signs, signSampler, place).r - 0.5;
}

fn writtenLine(known: f32, softest: f32, nudge: f32) -> f32 {
  let soft = max(fwidth(known), softest);
  return smoothstep(-soft, soft, known + nudge);
}
`;
