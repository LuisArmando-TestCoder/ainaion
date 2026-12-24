/** @central A headless browser cannot photograph a WebGPU canvas. `keepPictures` makes each canvas keep the picture it drew, and `showStill` lays that picture over the canvas as an ordinary one. Both run inside the page. */
export const keepPictures = () => {
  GPUCanvasContext.prototype.configure = function ({ device, format }) {
    Object.assign(this.canvas, { device, format });
  };
  GPUCanvasContext.prototype.unconfigure = function () {
    this.canvas.drawn?.destroy();
  };
  GPUCanvasContext.prototype.getCurrentTexture = function () {
    const { canvas } = this;
    if (canvas.drawn?.width === canvas.width && canvas.drawn.height === canvas.height) return canvas.drawn;
    canvas.drawn?.destroy();
    canvas.drawn = canvas.device.createTexture({ size: [canvas.width, canvas.height], format: canvas.format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC });
    return canvas.drawn;
  };
};

export const showStill = async (selector) => {
  const canvas = document.querySelector(selector);
  const { drawn, device } = canvas;
  const { width, height } = drawn;
  const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
  const buffer = device.createBuffer({ size: bytesPerRow * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const encoder = device.createCommandEncoder();
  encoder.copyTextureToBuffer({ texture: drawn }, { buffer, bytesPerRow }, [width, height]);
  device.queue.submit([encoder.finish()]);
  await buffer.mapAsync(GPUMapMode.READ);
  const raw = new Uint8Array(buffer.getMappedRange());
  const still = canvas.still ?? document.createElement('canvas');
  Object.assign(still, { width, height });
  still.style.cssText = `position:absolute;left:${canvas.offsetLeft}px;top:${canvas.offsetTop}px;width:${canvas.clientWidth}px;height:${canvas.clientHeight}px;pointer-events:none`;
  const pen = still.getContext('2d');
  const image = pen.createImageData(width, height);
  const isSwapped = drawn.format.startsWith('bgra');
  for (let at = 0; at < width * height; at++) {
    const from = Math.floor(at / width) * bytesPerRow + (at % width) * 4;
    image.data.set([raw[from + (isSwapped ? 2 : 0)], raw[from + 1], raw[from + (isSwapped ? 0 : 2)], raw[from + 3]], at * 4);
  }
  pen.putImageData(image, 0, 0);
  canvas.still = still;
  canvas.after(still);
  buffer.destroy();
};
