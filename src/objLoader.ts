import type { Vec3 } from "./math";

export interface Vertex {
  position: Vec3;
  normal: Vec3;
  uv: [number, number];
}

export interface IndexedMesh {
  vertices: Vertex[];
  indices: number[];
  numTriangles: number;
  faceNormals: Vec3[];
}

export function parseOBJ(objText: string): IndexedMesh {
  const positions: Vec3[] = [];
  const normals: Vec3[] = [];
  const uvs: [number, number][] = [];

  const vertices: Vertex[] = [];
  const indices: number[] = [];

  const vertexMap = new Map<string, number>();

  function processVertex(token: string): number {
    if (vertexMap.has(token)) {
      return vertexMap.get(token)!;
    }

    const parts = token.split("/");

    let posIdx = parseInt(parts[0], 10);
    if (posIdx < 0) posIdx = positions.length + posIdx;
    else posIdx -= 1;

    let uvIdx = -1;
    if (parts.length > 1 && parts[1] !== "") {
      uvIdx = parseInt(parts[1], 10);
      if (uvIdx < 0) uvIdx = uvs.length + uvIdx;
      else uvIdx -= 1;
    }

    let normIdx = -1;
    if (parts.length > 2 && parts[2] !== "") {
      normIdx = parseInt(parts[2], 10);
      if (normIdx < 0) normIdx = normals.length + normIdx;
      else normIdx -= 1;
    }

    const vertex: Vertex = {
      position: positions[posIdx] ?? [0, 0, 0],
      normal: normIdx >= 0 ? (normals[normIdx] ?? [0, 1, 0]) : [0, 1, 0],
      uv: uvIdx >= 0 ? (uvs[uvIdx] ?? [0, 0]) : [0, 0],
    };

    const newIndex = vertices.length;
    vertices.push(vertex);
    vertexMap.set(token, newIndex);
    return newIndex;
  }

  const lines = objText.split("\n");

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) continue;

    const parts = line.split(/\s+/);
    const keyword = parts[0];

    switch (keyword) {
      case "v": {
        const x = parseFloat(parts[1]);
        const y = parseFloat(parts[2]);
        const z = parseFloat(parts[3]);
        positions.push([x, y, z]);
        break;
      }

      case "vn": {
        const nx = parseFloat(parts[1]);
        const ny = parseFloat(parts[2]);
        const nz = parseFloat(parts[3]);
        normals.push([nx, ny, nz]);
        break;
      }

      case "vt": {
        const u = parseFloat(parts[1]);
        const v = parseFloat(parts[2]) ?? 0;
        uvs.push([u, v]);
        break;
      }

      case "f": {
        const faceVertices = parts.slice(1);
        if (faceVertices.length < 3) break;

        const v0 = processVertex(faceVertices[0]);
        for (let i = 1; i < faceVertices.length - 1; i++) {
          const v1 = processVertex(faceVertices[i]);
          const v2 = processVertex(faceVertices[i + 1]);
          indices.push(v0, v1, v2);
        }
        break;
      }
    }
  }

  const faceNormals = computeFaceNormals(vertices, indices);

  if (normals.length === 0) {
    computeVertexNormals(vertices, indices, faceNormals);
  }

  if (uvs.length === 0) {
    computeSphericalUVs(vertices);
  }

  const numTriangles = indices.length / 3;

  console.log(
    `OBJ loaded: ${vertices.length} unique vertices, ` +
    `${numTriangles} triangles, ` +
    `${positions.length} positions, ${normals.length} normals, ${uvs.length} UVs`
  );

  return {
    vertices,
    indices,
    numTriangles,
    faceNormals,
  };
}

function computeFaceNormals(vertices: Vertex[], indices: number[]): Vec3[] {
  const numTriangles = indices.length / 3;
  const faceNormals: Vec3[] = new Array(numTriangles);

  for (let i = 0; i < numTriangles; i++) {
    const a = vertices[indices[i * 3 + 0]].position;
    const b = vertices[indices[i * 3 + 1]].position;
    const c = vertices[indices[i * 3 + 2]].position;

    const e1: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];

    const nx = e1[1] * e2[2] - e1[2] * e2[1];
    const ny = e1[2] * e2[0] - e1[0] * e2[2];
    const nz = e1[0] * e2[1] - e1[1] * e2[0];

    const len = Math.hypot(nx, ny, nz) || 1;
    faceNormals[i] = [nx / len, ny / len, nz / len];
  }

  return faceNormals;
}

function computeVertexNormals(
  vertices: Vertex[],
  indices: number[],
  faceNormals: Vec3[]
): void {
  const numTriangles = indices.length / 3;

  for (const v of vertices) {
    v.normal = [0, 0, 0];
  }

  for (let i = 0; i < numTriangles; i++) {
    const fn = faceNormals[i];

    for (let j = 0; j < 3; j++) {
      const v = vertices[indices[i * 3 + j]];
      v.normal[0] += fn[0];
      v.normal[1] += fn[1];
      v.normal[2] += fn[2];
    }
  }

  for (const v of vertices) {
    const len = Math.hypot(v.normal[0], v.normal[1], v.normal[2]) || 1;
    v.normal[0] /= len;
    v.normal[1] /= len;
    v.normal[2] /= len;
  }
}

function computeSphericalUVs(vertices: Vertex[]): void {
  let cx = 0, cy = 0, cz = 0;
  for (const v of vertices) {
    cx += v.position[0];
    cy += v.position[1];
    cz += v.position[2];
  }
  const n = vertices.length || 1;
  cx /= n; cy /= n; cz /= n;

  for (const v of vertices) {
    const dx = v.position[0] - cx;
    const dy = v.position[1] - cy;
    const dz = v.position[2] - cz;
    const len = Math.hypot(dx, dy, dz) || 1;

    const nx = dx / len;
    const ny = dy / len;
    const nz = dz / len;

    const theta = Math.atan2(nz, nx);
    const phi   = Math.asin(Math.max(-1, Math.min(1, ny)));

    v.uv[0] = 0.5 + theta / (2 * Math.PI);
    v.uv[1] = 0.5 + phi / Math.PI;
  }
}

export function meshToFloat32Array(mesh: IndexedMesh): Float32Array {
  const floatsPerVertex = 8;
  const data = new Float32Array(mesh.indices.length * floatsPerVertex);

  for (let i = 0; i < mesh.indices.length; i++) {
    const v = mesh.vertices[mesh.indices[i]];
    const offset = i * floatsPerVertex;
    data[offset + 0] = v.position[0];
    data[offset + 1] = v.position[1];
    data[offset + 2] = v.position[2];
    data[offset + 3] = v.normal[0];
    data[offset + 4] = v.normal[1];
    data[offset + 5] = v.normal[2];
    data[offset + 6] = v.uv[0];
    data[offset + 7] = v.uv[1];
  }

  return data;
}

export async function loadOBJ(url: string): Promise<IndexedMesh> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load OBJ from "${url}": ${response.statusText}`);
  }
  const text = await response.text();
  return parseOBJ(text);
}

export function* iterateTriangles(mesh: IndexedMesh) {
  for (let i = 0; i < mesh.numTriangles; i++) {
    const i0 = mesh.indices[i * 3 + 0];
    const i1 = mesh.indices[i * 3 + 1];
    const i2 = mesh.indices[i * 3 + 2];
    yield {
      index: i,
      v0: mesh.vertices[i0],
      v1: mesh.vertices[i1],
      v2: mesh.vertices[i2],
    };
  }
}

export interface BoundingBox {
  min: Vec3;
  max: Vec3;
  center: Vec3;
  size: Vec3;
  radius: number;
}

export function computeBounds(mesh: IndexedMesh): BoundingBox {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (const v of mesh.vertices) {
    const [x, y, z] = v.position;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  const center: Vec3 = [
    (minX + maxX) / 2,
    (minY + maxY) / 2,
    (minZ + maxZ) / 2,
  ];

  const size: Vec3 = [
    maxX - minX,
    maxY - minY,
    maxZ - minZ,
  ];

  const radius = Math.hypot(size[0], size[1], size[2]) / 2;

  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    center,
    size,
    radius,
  };
}