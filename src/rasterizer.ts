import type { Vec3, Mat4 } from "./math";

export class Framebuffer {
  width: number;
  height: number;
  color: Uint8ClampedArray;
  depth: Float32Array;
  normal: Float32Array;

  constructor(w: number, h: number) {
    this.width = w;
    this.height = h;
    this.color = new Uint8ClampedArray(w * h * 4);
    this.depth = new Float32Array(w * h);
    this.normal = new Float32Array(w * h * 3);
  }

  clear(r: number, g: number, b: number): void {
    const r8 = (r * 255) | 0;
    const g8 = (g * 255) | 0;
    const b8 = (b * 255) | 0;
    for (let i = 0; i < this.width * this.height; i++) {
      const j = i * 4;
      this.color[j]     = r8;
      this.color[j + 1] = g8;
      this.color[j + 2] = b8;
      this.color[j + 3] = 255;
      this.depth[i] = 1.0;
      const n = i * 3;
      this.normal[n]     = 0;
      this.normal[n + 1] = 0;
      this.normal[n + 2] = 0;
    }
  }

  setPixel(x: number, y: number, z: number, r: number, g: number, b: number): void {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return;

    const idx = y * this.width + x;

    if (z >= this.depth[idx]) return;

    this.depth[idx] = z;
    const j = idx * 4;
    this.color[j]     = Math.min(255, Math.max(0, (r * 255) | 0));
    this.color[j + 1] = Math.min(255, Math.max(0, (g * 255) | 0));
    this.color[j + 2] = Math.min(255, Math.max(0, (b * 255) | 0));
    this.color[j + 3] = 255;
  }

  toImageData(): ImageData {
    return new ImageData(new Uint8ClampedArray(this.color), this.width, this.height);
  }

  normalToImageData(): ImageData {
    const pixels = new Uint8ClampedArray(this.width * this.height * 4);
    for (let i = 0; i < this.width * this.height; i++) {
      const n = i * 3;
      const j = i * 4;
      pixels[j]     = ((this.normal[n]     + 1) * 0.5 * 255) | 0;
      pixels[j + 1] = ((this.normal[n + 1] + 1) * 0.5 * 255) | 0;
      pixels[j + 2] = ((this.normal[n + 2] + 1) * 0.5 * 255) | 0;
      pixels[j + 3] = 255;
    }
    return new ImageData(pixels, this.width, this.height);
  }
}

interface ClipVertex {
  clipX: number; clipY: number; clipZ: number; clipW: number;
  worldPos: Vec3;
  worldNormal: Vec3;
  uv: [number, number];
}

interface TransformedVertex {
  screenX: number;
  screenY: number;
  screenZ: number;
  worldPos: Vec3;
  worldNormal: Vec3;
  uv: [number, number];
}

export interface LightingParams {
  lightPos: Vec3;
  lightColor: Vec3;
  camPos: Vec3;
  objectColor: Vec3;
  ambient: number;
  diffuse: number;
  specular: number;
  shininess: number;
  modelId: number;
  wireframe: boolean;
  texPixels: Uint8ClampedArray;
  texW: number;
  texH: number;
}

function toClipSpace(
  pos: Vec3, normal: Vec3, uv: [number, number],
  mvp: Mat4, model: Mat4, normalMat: Mat4
): ClipVertex {
  const wx = model[0]*pos[0] + model[4]*pos[1] + model[8]*pos[2]  + model[12];
  const wy = model[1]*pos[0] + model[5]*pos[1] + model[9]*pos[2]  + model[13];
  const wz = model[2]*pos[0] + model[6]*pos[1] + model[10]*pos[2] + model[14];

  const nnx = normalMat[0]*normal[0] + normalMat[4]*normal[1] + normalMat[8]*normal[2];
  const nny = normalMat[1]*normal[0] + normalMat[5]*normal[1] + normalMat[9]*normal[2];
  const nnz = normalMat[2]*normal[0] + normalMat[6]*normal[1] + normalMat[10]*normal[2];
  const nLen = Math.hypot(nnx, nny, nnz) || 1;

  return {
    clipX: mvp[0]*pos[0] + mvp[4]*pos[1] + mvp[8]*pos[2]  + mvp[12],
    clipY: mvp[1]*pos[0] + mvp[5]*pos[1] + mvp[9]*pos[2]  + mvp[13],
    clipZ: mvp[2]*pos[0] + mvp[6]*pos[1] + mvp[10]*pos[2] + mvp[14],
    clipW: mvp[3]*pos[0] + mvp[7]*pos[1] + mvp[11]*pos[2] + mvp[15],
    worldPos: [wx, wy, wz],
    worldNormal: [nnx / nLen, nny / nLen, nnz / nLen],
    uv,
  };
}

function toScreenSpace(cv: ClipVertex, W: number, H: number): TransformedVertex {
  const invW = 1.0 / cv.clipW;
  const ndcX = cv.clipX * invW;
  const ndcY = cv.clipY * invW;
  const ndcZ = cv.clipZ * invW;
  return {
    screenX: (ndcX + 1) * 0.5 * W,
    screenY: (1 - ndcY) * 0.5 * H,
    screenZ: (ndcZ + 1) * 0.5,
    worldPos: cv.worldPos,
    worldNormal: cv.worldNormal,
    uv: cv.uv,
  };
}

function lerpClipVertex(a: ClipVertex, b: ClipVertex, t: number): ClipVertex {
  const s = 1 - t;
  return {
    clipX: s * a.clipX + t * b.clipX,
    clipY: s * a.clipY + t * b.clipY,
    clipZ: s * a.clipZ + t * b.clipZ,
    clipW: s * a.clipW + t * b.clipW,
    worldPos: [
      s * a.worldPos[0] + t * b.worldPos[0],
      s * a.worldPos[1] + t * b.worldPos[1],
      s * a.worldPos[2] + t * b.worldPos[2],
    ],
    worldNormal: vecNormalize([
      s * a.worldNormal[0] + t * b.worldNormal[0],
      s * a.worldNormal[1] + t * b.worldNormal[1],
      s * a.worldNormal[2] + t * b.worldNormal[2],
    ]),
    uv: [s * a.uv[0] + t * b.uv[0], s * a.uv[1] + t * b.uv[1]],
  };
}

function insideNear(v: ClipVertex): boolean {
  return v.clipZ + v.clipW >= 0;
}

function clipTriangleNearPlane(v0: ClipVertex, v1: ClipVertex, v2: ClipVertex): ClipVertex[][] {
  const verts = [v0, v1, v2];
  const inside = [insideNear(v0), insideNear(v1), insideNear(v2)];
  const numInside = +inside[0] + +inside[1] + +inside[2];

  if (numInside === 3) return [[v0, v1, v2]];

  if (numInside === 0) return [];

  function intersectNear(a: ClipVertex, b: ClipVertex): ClipVertex {
    const dA = a.clipZ + a.clipW;
    const dB = b.clipZ + b.clipW;
    const t = dA / (dA - dB);
    return lerpClipVertex(a, b, t);
  }

  if (numInside === 1) {
    let inIdx = inside[0] ? 0 : inside[1] ? 1 : 2;
    const vIn = verts[inIdx];
    const vOut1 = verts[(inIdx + 1) % 3];
    const vOut2 = verts[(inIdx + 2) % 3];

    const a = intersectNear(vIn, vOut1);
    const b = intersectNear(vIn, vOut2);

    return [[vIn, a, b]];
  }

  let outIdx = !inside[0] ? 0 : !inside[1] ? 1 : 2;
  const vOut = verts[outIdx];
  const vIn1 = verts[(outIdx + 1) % 3];
  const vIn2 = verts[(outIdx + 2) % 3];

  const a = intersectNear(vIn1, vOut);
  const b = intersectNear(vIn2, vOut);

  return [
    [vIn1, vIn2, b],
    [vIn1, b, a],
  ];
}

function sampleTexture(u: number, v: number, p: LightingParams): Vec3 {
  if (p.texW <= 1 && p.texH <= 1) {
    return [p.texPixels[0]/255, p.texPixels[1]/255, p.texPixels[2]/255];
  }
  const wu = ((u % 1) + 1) % 1;
  const wv = ((v % 1) + 1) % 1;
  const px = Math.min(p.texW - 1, (wu * p.texW) | 0);
  const py = Math.min(p.texH - 1, ((1 - wv) * p.texH) | 0);
  const idx = (py * p.texW + px) * 4;
  return [
    p.texPixels[idx]     / 255,
    p.texPixels[idx + 1] / 255,
    p.texPixels[idx + 2] / 255,
  ];
}

function edgeFunction(
  ax: number, ay: number,
  bx: number, by: number,
  cx: number, cy: number
): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function vecNormalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0]/len, v[1]/len, v[2]/len];
}

function vecSub(a: Vec3, b: Vec3): Vec3 {
  return [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
}

function vecDot(a: Vec3, b: Vec3): number {
  return a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
}

function vecScale(v: Vec3, s: number): Vec3 {
  return [v[0]*s, v[1]*s, v[2]*s];
}

function vecAdd(a: Vec3, b: Vec3): Vec3 {
  return [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
}

function vecReflect(I: Vec3, N: Vec3): Vec3 {
  const d = 2 * vecDot(I, N);
  return [I[0] - d*N[0], I[1] - d*N[1], I[2] - d*N[2]];
}

function vecCross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1]*b[2] - a[2]*b[1],
    a[2]*b[0] - a[0]*b[2],
    a[0]*b[1] - a[1]*b[0],
  ];
}

function phongLighting(N: Vec3, fragWorldPos: Vec3, p: LightingParams): Vec3 {
  const L = vecNormalize(vecSub(p.lightPos, fragWorldPos));
  const V = vecNormalize(vecSub(p.camPos, fragWorldPos));

  const ambientC = vecScale(p.lightColor, p.ambient);

  const NdotL = Math.max(vecDot(N, L), 0);
  const diffuseC = vecScale(p.lightColor, p.diffuse * NdotL);

  let specularC: Vec3 = [0, 0, 0];
  if (NdotL > 0) {
    const R = vecReflect(vecScale(L, -1), N);
    const RdotV = Math.max(vecDot(R, V), 0);
    specularC = vecScale(p.lightColor, p.specular * Math.pow(RdotV, p.shininess));
  }

  const lighting = vecAdd(vecAdd(ambientC, diffuseC), specularC);
  return [
    lighting[0] * p.objectColor[0],
    lighting[1] * p.objectColor[1],
    lighting[2] * p.objectColor[2],
  ];
}

function blinnPhongLighting(N: Vec3, fragWorldPos: Vec3, p: LightingParams): Vec3 {
  const L = vecNormalize(vecSub(p.lightPos, fragWorldPos));
  const V = vecNormalize(vecSub(p.camPos, fragWorldPos));

  const ambientC = vecScale(p.lightColor, p.ambient);

  const NdotL = Math.max(vecDot(N, L), 0);
  const diffuseC = vecScale(p.lightColor, p.diffuse * NdotL);

  let specularC: Vec3 = [0, 0, 0];
  if (NdotL > 0) {
    const H = vecNormalize(vecAdd(L, V));
    const NdotH = Math.max(vecDot(N, H), 0);
    specularC = vecScale(p.lightColor, p.specular * Math.pow(NdotH, p.shininess));
  }

  const lighting = vecAdd(vecAdd(ambientC, diffuseC), specularC);
  return [
    lighting[0] * p.objectColor[0],
    lighting[1] * p.objectColor[1],
    lighting[2] * p.objectColor[2],
  ];
}

export function rasterize(
  fb: Framebuffer,
  vertices: Float32Array,
  vertCount: number,
  mvp: Mat4,
  model: Mat4,
  normalMat: Mat4,
  params: LightingParams
): void {
  const W = fb.width;
  const H = fb.height;
  const numTriangles = (vertCount / 3) | 0;

  for (let t = 0; t < numTriangles; t++) {
    const base = t * 3;

    const clipVerts: ClipVertex[] = [];
    for (let i = 0; i < 3; i++) {
      const off = (base + i) * 8;
      const pos: Vec3  = [vertices[off], vertices[off+1], vertices[off+2]];
      const norm: Vec3 = [vertices[off+3], vertices[off+4], vertices[off+5]];
      const uv: [number, number] = [vertices[off+6], vertices[off+7]];
      clipVerts.push(toClipSpace(pos, norm, uv, mvp, model, normalMat));
    }

    const clippedTris = clipTriangleNearPlane(clipVerts[0], clipVerts[1], clipVerts[2]);

    for (const tri of clippedTris) {
      const v0 = toScreenSpace(tri[0], W, H);
      const v1 = toScreenSpace(tri[1], W, H);
      const v2 = toScreenSpace(tri[2], W, H);

    const e1 = vecSub(v1.worldPos, v0.worldPos);
    const e2 = vecSub(v2.worldPos, v0.worldPos);
    let faceNormal = vecNormalize(vecCross(e1, e2));

    let gouraudColors: Vec3[] | null = null;
    if (params.modelId === 1) {
      gouraudColors = [
        phongLighting(v0.worldNormal, v0.worldPos, params),
        phongLighting(v1.worldNormal, v1.worldPos, params),
        phongLighting(v2.worldNormal, v2.worldPos, params),
      ];
    }

    const minX = Math.max(0, Math.floor(Math.min(v0.screenX, v1.screenX, v2.screenX)));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(v0.screenX, v1.screenX, v2.screenX)));
    const minY = Math.max(0, Math.floor(Math.min(v0.screenY, v1.screenY, v2.screenY)));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(v0.screenY, v1.screenY, v2.screenY)));

    let area = edgeFunction(
      v0.screenX, v0.screenY,
      v1.screenX, v1.screenY,
      v2.screenX, v2.screenY
    );

    if (Math.abs(area) < 1e-6) continue;

    if (area > 0) continue;

    if (area < 0) {
      faceNormal = [-faceNormal[0], -faceNormal[1], -faceNormal[2]];
      area = -area;
    }

    const invArea = 1.0 / area;

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const sx = px + 0.5;
        const sy = py + 0.5;

        const w0 = -edgeFunction(v1.screenX, v1.screenY, v2.screenX, v2.screenY, sx, sy) * invArea;
        const w1 = -edgeFunction(v2.screenX, v2.screenY, v0.screenX, v0.screenY, sx, sy) * invArea;
        const w2 = 1.0 - w0 - w1;

        if (w0 < 0 || w1 < 0 || w2 < 0) continue;

        if (params.wireframe) {
          const edgeThreshold = 0.02 * Math.sqrt(area);
          const minBary = Math.min(w0, w1, w2) * Math.sqrt(area);

          const z = w0 * v0.screenZ + w1 * v1.screenZ + w2 * v2.screenZ;
          const fbIdx = py * W + px;
          if (z >= fb.depth[fbIdx]) continue;

          if (minBary > edgeThreshold) {
            fb.depth[fbIdx] = z;
            continue;
          }

          fb.depth[fbIdx] = z;
          const j = fbIdx * 4;
          fb.color[j] = 255; fb.color[j+1] = 255; fb.color[j+2] = 255; fb.color[j+3] = 255;

          const fragNormalW: Vec3 = vecNormalize([
            w0 * v0.worldNormal[0] + w1 * v1.worldNormal[0] + w2 * v2.worldNormal[0],
            w0 * v0.worldNormal[1] + w1 * v1.worldNormal[1] + w2 * v2.worldNormal[1],
            w0 * v0.worldNormal[2] + w1 * v1.worldNormal[2] + w2 * v2.worldNormal[2],
          ]);
          const sn = params.modelId === 0 ? faceNormal : fragNormalW;
          const ni = fbIdx * 3;
          fb.normal[ni] = sn[0]; fb.normal[ni+1] = sn[1]; fb.normal[ni+2] = sn[2];
          continue;
        }

        const z = w0 * v0.screenZ + w1 * v1.screenZ + w2 * v2.screenZ;

        const fbIdx = py * W + px;
        if (z >= fb.depth[fbIdx]) continue;

        const fragWorldPos: Vec3 = [
          w0 * v0.worldPos[0] + w1 * v1.worldPos[0] + w2 * v2.worldPos[0],
          w0 * v0.worldPos[1] + w1 * v1.worldPos[1] + w2 * v2.worldPos[1],
          w0 * v0.worldPos[2] + w1 * v1.worldPos[2] + w2 * v2.worldPos[2],
        ];

        const fragNormal: Vec3 = vecNormalize([
          w0 * v0.worldNormal[0] + w1 * v1.worldNormal[0] + w2 * v2.worldNormal[0],
          w0 * v0.worldNormal[1] + w1 * v1.worldNormal[1] + w2 * v2.worldNormal[1],
          w0 * v0.worldNormal[2] + w1 * v1.worldNormal[2] + w2 * v2.worldNormal[2],
        ]);

        const fragU = w0 * v0.uv[0] + w1 * v1.uv[0] + w2 * v2.uv[0];
        const fragV = w0 * v0.uv[1] + w1 * v1.uv[1] + w2 * v2.uv[1];

        let color: Vec3;

        switch (params.modelId) {
          case 0:
            color = phongLighting(faceNormal, fragWorldPos, params);
            break;

          case 1:
            color = [
              w0 * gouraudColors![0][0] + w1 * gouraudColors![1][0] + w2 * gouraudColors![2][0],
              w0 * gouraudColors![0][1] + w1 * gouraudColors![1][1] + w2 * gouraudColors![2][1],
              w0 * gouraudColors![0][2] + w1 * gouraudColors![1][2] + w2 * gouraudColors![2][2],
            ];
            break;

          case 2:
            color = phongLighting(fragNormal, fragWorldPos, params);
            break;

          default:
            color = blinnPhongLighting(fragNormal, fragWorldPos, params);
            break;
        }

        const texCol = sampleTexture(fragU, fragV, params);
        color = [color[0] * texCol[0], color[1] * texCol[1], color[2] * texCol[2]];

        fb.depth[fbIdx] = z;
        const j = fbIdx * 4;
        fb.color[j]     = Math.min(255, (color[0] * 255) | 0);
        fb.color[j + 1] = Math.min(255, (color[1] * 255) | 0);
        fb.color[j + 2] = Math.min(255, (color[2] * 255) | 0);
        fb.color[j + 3] = 255;

        const shadingNormal = params.modelId === 0 ? faceNormal : fragNormal;
        const ni = fbIdx * 3;
        fb.normal[ni]     = shadingNormal[0];
        fb.normal[ni + 1] = shadingNormal[1];
        fb.normal[ni + 2] = shadingNormal[2];
      }
    }
    }
  }
}