/// <reference types="@webgpu/types" />

import "./style.css";
import shaderCode from "./shader.wgsl?raw";
import { mat4 } from "./math";
import type { Vec3 } from "./math";
import { gui, hexToRgb, initGUI, updateLightDisplay } from "./gui";
import { meshToFloat32Array, computeBounds, type IndexedMesh, type BoundingBox } from "./objLoader";
import { Arcball } from "./arcball";
import { Framebuffer, rasterize, type LightingParams } from "./rasterizer";

if (!navigator.gpu) throw new Error("WebGPU not supported");

const canvas = document.querySelector("#gfx-main") as HTMLCanvasElement;
if (!canvas) throw new Error("Canvas #gfx-main not found");

const adapter = await navigator.gpu.requestAdapter();
if (!adapter) throw new Error("No GPU adapter found");

const device = await adapter.requestDevice();
const context = canvas.getContext("webgpu")!;
const format  = navigator.gpu.getPreferredCanvasFormat();

let depthTexture: GPUTexture | null = null;
let normalTexture: GPUTexture | null = null;

function resize() {
  canvas.width  = Math.max(1, Math.floor(window.innerWidth  * devicePixelRatio));
  canvas.height = Math.max(1, Math.floor(window.innerHeight * devicePixelRatio));
  context.configure({ device, format, alphaMode: "premultiplied" });
  depthTexture?.destroy();
  depthTexture = device.createTexture({
    size: [canvas.width, canvas.height],
    format: "depth24plus",
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  normalTexture?.destroy();
  normalTexture = device.createTexture({
    size: [canvas.width, canvas.height],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
}
resize();
window.addEventListener("resize", resize);

function generateCube(): Float32Array {
  const faces: Array<{ n: Vec3; verts: number[][] }> = [
    { n: [ 0,  0,  1], verts: [[-1,-1, 1,0,1],[1,-1, 1,1,1],[1, 1, 1,1,0],[-1,-1, 1,0,1],[1, 1, 1,1,0],[-1, 1, 1,0,0]] },
    { n: [ 0,  0, -1], verts: [[ 1,-1,-1,0,1],[-1,-1,-1,1,1],[-1, 1,-1,1,0],[1,-1,-1,0,1],[-1, 1,-1,1,0],[1, 1,-1,0,0]] },
    { n: [-1,  0,  0], verts: [[-1,-1,-1,0,1],[-1,-1, 1,1,1],[-1, 1, 1,1,0],[-1,-1,-1,0,1],[-1, 1, 1,1,0],[-1, 1,-1,0,0]] },
    { n: [ 1,  0,  0], verts: [[ 1,-1, 1,0,1],[ 1,-1,-1,1,1],[ 1, 1,-1,1,0],[1,-1, 1,0,1],[1, 1,-1,1,0],[1, 1, 1,0,0]] },
    { n: [ 0,  1,  0], verts: [[-1, 1, 1,0,1],[ 1, 1, 1,1,1],[ 1, 1,-1,1,0],[-1, 1, 1,0,1],[1, 1,-1,1,0],[-1, 1,-1,0,0]] },
    { n: [ 0, -1,  0], verts: [[-1,-1,-1,0,1],[ 1,-1,-1,1,1],[ 1,-1, 1,1,0],[-1,-1,-1,0,1],[1,-1, 1,1,0],[-1,-1, 1,0,0]] },
  ];

  const data: number[] = [];
  for (const face of faces) {
    for (const v of face.verts) {
      data.push(v[0], v[1], v[2]);
      data.push(...face.n);
      data.push(v[3], v[4]);
    }
  }
  return new Float32Array(data);
}

function sphereVertex(
  phi: number, theta: number,
  stack: number, slice: number,
  stacks: number, slices: number
): number[] {
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinTh  = Math.sin(theta);
  const cosTh  = Math.cos(theta);

  const x = sinPhi * cosTh;
  const y = cosPhi;
  const z = sinPhi * sinTh;

  const nx = x, ny = y, nz = z;

  const u = slice / slices;
  const v = stack / stacks;

  return [x, y, z, nx, ny, nz, u, v];
}

function generateSphere(stacks: number, slices: number): Float32Array {

  const data: number[] = [];

  for(let i = 0; i<stacks; i++){
    const phi1 = Math.PI * (i/stacks);
    const phi2 = Math.PI * ((i + 1)/stacks);

    for(let j = 0; j<slices; j++){
      const theta1 = 2 * Math.PI * (j/slices);
      const theta2 = 2 * Math.PI * ((j + 1)/slices);

      const lfup = sphereVertex(phi1, theta1, i, j, stacks, slices);
      const rgup = sphereVertex(phi1, theta2, i, j + 1, stacks, slices);
      const lfdn = sphereVertex(phi2, theta1, i + 1, j, stacks, slices);
      const rgdn = sphereVertex(phi2, theta2, i + 1, j + 1, stacks, slices);

      data.push(...lfup, ...lfdn, ...rgdn);
      data.push(...lfup, ...rgdn, ...rgup);
    }
  }

  return new Float32Array(data);
}

let activeShape: "cube" | "sphere" | "obj" = "cube";
let loadedObjMesh: IndexedMesh | null = null;
let meshBounds: BoundingBox | null = null;

let useSoftwareRaster = false;
let currentVertexData: Float32Array = generateCube();

const canvas2d = document.createElement("canvas");
canvas2d.id = "gfx-software";
canvas2d.style.cssText = "position:absolute;top:0;left:0;width:100%;height:100%;display:none;pointer-events:none;";
document.body.appendChild(canvas2d);
const ctx2d = canvas2d.getContext("2d")!;

let softFB: Framebuffer | null = null;

function resizeSoftwareCanvas() {
  const scale = 0.25;
  canvas2d.width  = Math.max(1, Math.floor(window.innerWidth * scale));
  canvas2d.height = Math.max(1, Math.floor(window.innerHeight * scale));
  softFB = new Framebuffer(canvas2d.width, canvas2d.height);
}
resizeSoftwareCanvas();
window.addEventListener("resize", resizeSoftwareCanvas);

const TARGET_SIZE = 2.5;

const arcball = new Arcball(canvas);

function computeModelMatrix(): Float32Array {
  let base: Float32Array;
  if (activeShape === "obj" && meshBounds) {
    const { center, size } = meshBounds;
    const maxDim = Math.max(size[0], size[1], size[2]);
    const scale = maxDim > 0 ? TARGET_SIZE / maxDim : 1;
    const T = mat4.translation(-center[0], -center[1], -center[2]);
    const S = mat4.scaling(scale, scale, scale);
    base = mat4.multiply(S, T);
  } else {
    base = mat4.identity();
  }

  const R = arcball.getRotationMatrix();
  return mat4.multiply(R, base);
}

function buildVertexBuffer(shape: "cube" | "sphere" | "obj"): { buf: GPUBuffer; count: number } {
  let data: Float32Array;
  if (shape === "obj" && loadedObjMesh) {
    data = meshToFloat32Array(loadedObjMesh);
  } else if (shape === "sphere") {
    data = generateSphere(64, 64);
  } else {
    data = generateCube();
  }
  currentVertexData = data;
  const buf = device.createBuffer({
    size: data.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(buf, 0, data.buffer);
  return { buf, count: data.length / 8 };
}

let { buf: vertexBuffer, count: vertexCount } = buildVertexBuffer("cube");

const UNIFORM_SIZE = 288;

const uniformBuffer = device.createBuffer({
  size: UNIFORM_SIZE,
  usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
});

const uArrayBuf = new ArrayBuffer(UNIFORM_SIZE);
const uData     = new Float32Array(uArrayBuf);
const uData32   = new Uint32Array(uArrayBuf);

const shader = device.createShaderModule({ label: "Lighting Shader", code: shaderCode });

const pipeline = device.createRenderPipeline({
  label: "Lighting Pipeline",
  layout: "auto",
  vertex: {
    module: shader,
    entryPoint: "vs_main",
    buffers: [{
      arrayStride: 8 * 4,
      attributes: [
        { shaderLocation: 0, offset: 0,     format: "float32x3" },
        { shaderLocation: 1, offset: 3 * 4, format: "float32x3" },
        { shaderLocation: 2, offset: 6 * 4, format: "float32x2" },
      ],
    }],
  },
  fragment: { module: shader, entryPoint: "fs_main", targets: [
    { format },
    { format: "rgba8unorm" },
  ] },
  primitive: { topology: "triangle-list", cullMode: "back" },
  depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
});

function createDefaultTexture(): GPUTexture {
  const tex = device.createTexture({
    size: [1, 1],
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture(
    { texture: tex },
    new Uint8Array([255, 255, 255, 255]),
    { bytesPerRow: 4 },
    [1, 1]
  );
  return tex;
}

let albedoTexture = createDefaultTexture();
let albedoPixels: Uint8ClampedArray = new Uint8ClampedArray([255, 255, 255, 255]);
let albedoW = 1, albedoH = 1;

const texSampler = device.createSampler({
  magFilter: "linear",
  minFilter: "linear",
  addressModeU: "repeat",
  addressModeV: "repeat",
});

function createMainBindGroup(): GPUBindGroup {
  return device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniformBuffer } },
      { binding: 1, resource: texSampler },
      { binding: 2, resource: albedoTexture.createView() },
    ],
  });
}

let bindGroup = createMainBindGroup();

async function loadTexture(file: File): Promise<void> {
  const bitmap = await createImageBitmap(file);

  albedoTexture.destroy();
  albedoTexture = device.createTexture({
    size: [bitmap.width, bitmap.height],
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  device.queue.copyExternalImageToTexture(
    { source: bitmap },
    { texture: albedoTexture },
    [bitmap.width, bitmap.height]
  );

  const tmpCanvas = document.createElement("canvas");
  tmpCanvas.width = bitmap.width;
  tmpCanvas.height = bitmap.height;
  const tmpCtx = tmpCanvas.getContext("2d")!;
  tmpCtx.drawImage(bitmap, 0, 0);
  const imgData = tmpCtx.getImageData(0, 0, bitmap.width, bitmap.height);
  albedoPixels = imgData.data;
  albedoW = bitmap.width;
  albedoH = bitmap.height;

  bitmap.close();

  bindGroup = createMainBindGroup();

  console.log(`Texture loaded: ${albedoW}×${albedoH}`);
}

const blitShaderCode = `
  @vertex
  fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
    let x = f32(i32(i) / 2) * 4.0 - 1.0;
    let y = f32(i32(i) % 2) * 4.0 - 1.0;
    return vec4<f32>(x, y, 0.0, 1.0);
  }
  @group(0) @binding(0) var tex: texture_2d<f32>;
  @group(0) @binding(1) var samp: sampler;
  @fragment
  fn fs(@builtin(position) pos: vec4<f32>) -> @location(0) vec4<f32> {
    let dims = vec2<f32>(textureDimensions(tex));
    let uv = pos.xy / dims;
    return textureSample(tex, samp, uv);
  }
`;
const blitShader = device.createShaderModule({ label: "Blit Shader", code: blitShaderCode });
const blitSampler = device.createSampler({ magFilter: "nearest", minFilter: "nearest" });
const blitPipeline = device.createRenderPipeline({
  label: "Blit Pipeline",
  layout: "auto",
  vertex: { module: blitShader, entryPoint: "vs" },
  fragment: { module: blitShader, entryPoint: "fs", targets: [{ format }] },
  primitive: { topology: "triangle-list" },
});

const wireShaderCode = `
  struct Uniforms { mvp: mat4x4<f32> };
  @group(0) @binding(0) var<uniform> u: Uniforms;

  @vertex
  fn vs(@location(0) pos: vec3<f32>) -> @builtin(position) vec4<f32> {
    return u.mvp * vec4<f32>(pos, 1.0);
  }

  @fragment
  fn fs() -> @location(0) vec4<f32> {
    return vec4<f32>(1.0, 1.0, 1.0, 1.0);
  }
`;
const wireShader = device.createShaderModule({ label: "Wireframe Shader", code: wireShaderCode });
const wirePipeline = device.createRenderPipeline({
  label: "Wireframe Pipeline",
  layout: "auto",
  vertex: {
    module: wireShader, entryPoint: "vs",
    buffers: [{
      arrayStride: 8 * 4,
      attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }],
    }],
  },
  fragment: { module: wireShader, entryPoint: "fs", targets: [{ format }] },
  primitive: { topology: "line-list" },
  depthStencil: {
    format: "depth24plus",
    depthWriteEnabled: false,
    depthCompare: "less-equal",
  },
});

const depthOnlyShaderCode = `
  struct Uniforms { mvp: mat4x4<f32> };
  @group(0) @binding(0) var<uniform> u: Uniforms;
  @vertex
  fn vs(@location(0) pos: vec3<f32>) -> @builtin(position) vec4<f32> {
    return u.mvp * vec4<f32>(pos, 1.0);
  }
  @fragment fn fs() {}
`;
const depthOnlyShader = device.createShaderModule({ label: "DepthOnly Shader", code: depthOnlyShaderCode });
const depthOnlyPipeline = device.createRenderPipeline({
  label: "DepthOnly Pipeline",
  layout: "auto",
  vertex: {
    module: depthOnlyShader, entryPoint: "vs",
    buffers: [{
      arrayStride: 8 * 4,
      attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }],
    }],
  },
  primitive: { topology: "triangle-list", cullMode: "none" },
  depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
});

const wireUniformBuffer = device.createBuffer({
  size: 64,
  usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
});

const wireBindGroup = device.createBindGroup({
  layout: wirePipeline.getBindGroupLayout(0),
  entries: [{ binding: 0, resource: { buffer: wireUniformBuffer } }],
});

function buildWireframeIndexBuffer(vertCount: number): { buf: GPUBuffer; count: number } {
  const numTris = (vertCount / 3) | 0;
  const indices = new Uint32Array(numTris * 6);
  for (let t = 0; t < numTris; t++) {
    const base = t * 3;
    const out = t * 6;
    indices[out + 0] = base + 0; indices[out + 1] = base + 1;
    indices[out + 2] = base + 1; indices[out + 3] = base + 2;
    indices[out + 4] = base + 2; indices[out + 5] = base + 0;
  }
  const buf = device.createBuffer({
    size: indices.byteLength,
    usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(buf, 0, indices);
  return { buf, count: indices.length };
}

let { buf: wireIndexBuffer, count: wireIndexCount } = buildWireframeIndexBuffer(vertexCount);

initGUI(
  (shape) => {
    activeShape = shape;
    vertexBuffer.destroy();
    ({ buf: vertexBuffer, count: vertexCount } = buildVertexBuffer(shape));
    wireIndexBuffer.destroy();
    ({ buf: wireIndexBuffer, count: wireIndexCount } = buildWireframeIndexBuffer(vertexCount));
  },
  (mesh) => {
    loadedObjMesh = mesh;
    meshBounds = computeBounds(mesh);
    activeShape = "obj";
    vertexBuffer.destroy();
    ({ buf: vertexBuffer, count: vertexCount } = buildVertexBuffer("obj"));
    wireIndexBuffer.destroy();
    ({ buf: wireIndexBuffer, count: wireIndexCount } = buildWireframeIndexBuffer(vertexCount));

    arcball.reset();

    console.log(
      `OBJ loaded: ${mesh.numTriangles} triangles, ${mesh.vertices.length} vertices\n` +
      `  Bounds: min=[${meshBounds.min.map(n=>n.toFixed(2))}] max=[${meshBounds.max.map(n=>n.toFixed(2))}]\n` +
      `  Center: [${meshBounds.center.map(n=>n.toFixed(2))}]  Size: [${meshBounds.size.map(n=>n.toFixed(2))}]`
    );
  },
  (isSoftware) => {
    useSoftwareRaster = isSoftware;
    canvas.style.display = isSoftware ? "none" : "block";
    canvas2d.style.display = isSoftware ? "block" : "none";
  },
  (file) => {
    loadTexture(file);
  }
);

let lastTime    = performance.now();
const startTime = performance.now();

function frame(now: number) {
  Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  const t  = (now - startTime) / 1000;

  const aspect = window.innerWidth / window.innerHeight;
  const fovRad = (arcball.fov * Math.PI) / 180;
  const nearPlane = 0.1;
  const farPlane = 500;
  const proj   = mat4.perspective(fovRad, aspect, nearPlane, farPlane);
  const view   = arcball.getViewMatrix();
  const model  = computeModelMatrix();
  const normM  = mat4.normalMatrix(model);
  const mvp    = mat4.multiply(mat4.multiply(proj, view), model);

  let lx = gui.lightX, ly = gui.lightY, lz = gui.lightZ;
  if (gui.autoRotLight) {
    lx = Math.cos(t * 0.8) * 4.5;
    lz = Math.sin(t * 0.8) * 4.5;
    updateLightDisplay(lx, lz);
  }

  const [or, og, ob] = hexToRgb(gui.objectColor);
  const [lr, lg, lb] = hexToRgb(gui.lightColor);
  const camPos = arcball.getCameraWorldPos();

  if (useSoftwareRaster && softFB) {

    const params: LightingParams = {
      lightPos: [lx, ly, lz],
      lightColor: [lr, lg, lb],
      camPos,
      objectColor: [or, og, ob],
      ambient: gui.ambient,
      diffuse: gui.diffuse,
      specular: gui.specular,
      shininess: gui.shininess,
      modelId: gui.modelId,
      wireframe: gui.wireframe,
      texPixels: albedoPixels,
      texW: albedoW,
      texH: albedoH,
    };

    softFB.clear(0.08, 0.08, 0.12);

    rasterize(softFB, currentVertexData, currentVertexData.length / 8, mvp, model, normM, params);

    const imageData = gui.showNormals ? softFB.normalToImageData() : softFB.toImageData();
    ctx2d.putImageData(imageData, 0, 0);

  } else {

    uData.set(mvp,   0);
    uData.set(model, 16);
    uData.set(normM, 32);
    uData[48] = lx;          uData[49] = ly;          uData[50] = lz; uData[51] = 0;
    uData[52] = lr;          uData[53] = lg;           uData[54] = lb; uData[55] = 0;
    uData[56] = gui.ambient; uData[57] = gui.diffuse;  uData[58] = gui.specular; uData[59] = gui.shininess;
    uData[60] = camPos[0]; uData[61] = camPos[1]; uData[62] = camPos[2];
    uData32[63] = gui.modelId;
    uData[64] = or; uData[65] = og; uData[66] = ob;
    uData[67] = t;

    device.queue.writeBuffer(uniformBuffer, 0, uArrayBuf);

    const encoder = device.createCommandEncoder();

    const screenView = context.getCurrentTexture().createView();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: gui.showNormals
            ? device.createTexture({
                size: [canvas.width, canvas.height], format, usage: GPUTextureUsage.RENDER_ATTACHMENT,
              }).createView()
            : screenView,
          clearValue: { r: 0.08, g: 0.08, b: 0.12, a: 1 },
          loadOp: "clear", storeOp: "store",
        },
        {
          view: normalTexture!.createView(),
          clearValue: { r: 0.5, g: 0.5, b: 0.5, a: 1 },
          loadOp: "clear", storeOp: "store",
        },
      ],
      depthStencilAttachment: {
        view: depthTexture!.createView(),
        depthClearValue: 1, depthLoadOp: "clear", depthStoreOp: "store",
      },
    });

    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.setVertexBuffer(0, vertexBuffer);
    pass.draw(vertexCount);
    pass.end();

    if (gui.wireframe) {
      device.queue.writeBuffer(wireUniformBuffer, 0, mvp.buffer);

      const depthOnlyBindGroup = device.createBindGroup({
        layout: depthOnlyPipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: wireUniformBuffer } }],
      });
      const depthPass = encoder.beginRenderPass({
        colorAttachments: [],
        depthStencilAttachment: {
          view: depthTexture!.createView(),
          depthClearValue: 1, depthLoadOp: "clear", depthStoreOp: "store",
        },
      });
      depthPass.setPipeline(depthOnlyPipeline);
      depthPass.setBindGroup(0, depthOnlyBindGroup);
      depthPass.setVertexBuffer(0, vertexBuffer);
      depthPass.draw(vertexCount);
      depthPass.end();

      const wirePass = encoder.beginRenderPass({
        colorAttachments: [{
          view: screenView,
          loadOp: "clear", storeOp: "store",
          clearValue: { r: 0.08, g: 0.08, b: 0.12, a: 1 },
        }],
        depthStencilAttachment: {
          view: depthTexture!.createView(),
          depthLoadOp: "load", depthStoreOp: "store",
        },
      });
      wirePass.setPipeline(wirePipeline);
      wirePass.setBindGroup(0, wireBindGroup);
      wirePass.setVertexBuffer(0, vertexBuffer);
      wirePass.setIndexBuffer(wireIndexBuffer, "uint32");
      wirePass.drawIndexed(wireIndexCount);
      wirePass.end();
    }

    if (gui.showNormals) {
      const blitBindGroup = device.createBindGroup({
        layout: blitPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: normalTexture!.createView() },
          { binding: 1, resource: blitSampler },
        ],
      });
      const blitPass = encoder.beginRenderPass({
        colorAttachments: [{
          view: screenView,
          loadOp: "clear", storeOp: "store",
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
        }],
      });
      blitPass.setPipeline(blitPipeline);
      blitPass.setBindGroup(0, blitBindGroup);
      blitPass.draw(3);
      blitPass.end();
    }

    device.queue.submit([encoder.finish()]);
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);