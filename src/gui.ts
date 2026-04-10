import { parseOBJ, type IndexedMesh } from "./objLoader";

export const gui = {
  modelId:      0,
  ambient:      0.12,
  diffuse:      0.75,
  specular:     0.60,
  shininess:    32,
  lightX:       3.0,
  lightY:       4.0,
  lightZ:       3.0,
  autoRotLight: true,
  objectColor:  "#4a9eff",
  lightColor:   "#ffffff",
  showNormals:  false,
  wireframe:    false,
};

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

const MODEL_DESCS: Record<number, string> = {
  0: "Flat: face normal derived from dpdx/dpdy — one colour per triangle, hard faceted edges.",
  1: "Gouraud: lighting computed per vertex in vs_main, interpolated across the face. Implement gouraudLighting() in shader.wgsl.",
  2: "Phong: smooth normals interpolated per pixel, full lighting in fs_main. Implement phongLighting() in shader.wgsl.",
  3: "Blinn-Phong: like Phong but uses half-vector H=normalize(L+V) for specular. Implement blinnPhongLighting() in shader.wgsl.",
};

export function updateLightDisplay(lx: number, lz: number) {
  (document.getElementById("lightX") as HTMLInputElement).value = lx.toFixed(1);
  document.getElementById("lightX-val")!.textContent = lx.toFixed(1);
  (document.getElementById("lightZ") as HTMLInputElement).value = lz.toFixed(1);
  document.getElementById("lightZ-val")!.textContent = lz.toFixed(1);
}

function slider(id: string, label: string, min: number, max: number, step: number, val: number) {
  return `
  <div class="slider-row">
    <span class="slider-label">${label}</span>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}">
    <span class="slider-val" id="${id}-val">${val}</span>
  </div>`;
}

export function initGUI(
  onShapeChange: (shape: "cube" | "sphere" | "obj") => void,
  onObjLoaded: (mesh: IndexedMesh) => void,
  onRendererToggle?: (useSoftware: boolean) => void,
  onTextureFile?: (file: File) => void
) {
  const overlay = document.createElement("div");
  overlay.id = "gui";
  overlay.innerHTML = `
<div class="gui-panel">
  <div class="gui-title">Lighting Assignment</div>

  <div class="gui-section">
    <div class="gui-label">Shading Model</div>
    <div class="model-btns">
      <button class="model-btn active" data-id="0">Flat</button>
      <button class="model-btn" data-id="1">Gouraud</button>
      <button class="model-btn" data-id="2">Phong</button>
      <button class="model-btn" data-id="3">Blinn-Phong</button>
    </div>
    <div class="model-desc" id="model-desc"></div>
  </div>

  <div class="gui-section">
    <div class="gui-label">Geometry</div>
    <div class="model-btns">
      <button class="shape-btn active" data-shape="cube">Cube</button>
      <button class="shape-btn" data-shape="sphere">Sphere</button>
      <button class="shape-btn" data-shape="obj" id="obj-shape-btn" style="opacity:0.5" disabled>OBJ Mesh</button>
    </div>
    <div style="margin-top:6px;">
      <label class="obj-upload-label" style="cursor:pointer; color:#7af; font-size:0.82em; text-decoration:underline;">
        Load .obj file
        <input type="file" id="objFileInput" accept=".obj" style="display:none;">
      </label>
      <span id="obj-filename" style="font-size:0.78em; color:#aaa; margin-left:6px;"></span>
    </div>
    <div class="model-desc" id="shape-desc">Cube is provided. Implement generateSphere() in main.ts.</div>
  </div>

  <div class="gui-section">
    <div class="gui-label">Material</div>
    ${slider("ambient",   "Ambient (Ka)",  0,   1,   0.01, gui.ambient)}
    ${slider("diffuse",   "Diffuse (Kd)",  0,   1,   0.01, gui.diffuse)}
    ${slider("specular",  "Specular (Ks)", 0,   1,   0.01, gui.specular)}
    ${slider("shininess", "Shininess (n)", 1,   256, 1,    gui.shininess)}
  </div>

  <div class="gui-section">
    <div class="gui-label">Light</div>
    ${slider("lightX", "X", -8, 8, 0.1, gui.lightX)}
    ${slider("lightY", "Y", -8, 8, 0.1, gui.lightY)}
    ${slider("lightZ", "Z", -8, 8, 0.1, gui.lightZ)}
    <label class="checkbox-row">
      <input type="checkbox" id="autoRotLight" checked> Auto-rotate light
    </label>
  </div>

  <div class="gui-section">
    <div class="gui-label">Colors</div>
    <div class="color-row"><span>Object</span><input type="color" id="objectColor" value="${gui.objectColor}"></div>
    <div class="color-row"><span>Light</span><input type="color" id="lightColor"  value="${gui.lightColor}"></div>
  </div>

  <div class="gui-section">
    <div class="gui-label">Texture</div>
    <div style="margin-bottom:6px;">
      <label class="obj-upload-label" style="cursor:pointer; color:#7af; font-size:0.82em; text-decoration:underline;">
        Load texture image
        <input type="file" id="texFileInput" accept="image/*" style="display:none;">
      </label>
      <span id="tex-filename" style="font-size:0.78em; color:#aaa; margin-left:6px;"></span>
    </div>
    <div class="model-desc" id="tex-desc">No texture loaded — using solid object color. Spherical UV mapping is applied automatically.</div>
  </div>

  <div class="gui-section">
    <div class="gui-label">Renderer</div>
    <div class="model-btns">
      <button class="render-btn active" data-renderer="gpu">GPU (WebGPU)</button>
      <button class="render-btn" data-renderer="cpu">CPU (Software)</button>
    </div>
    <label class="checkbox-row" id="show-normals-row" style="margin-top:6px;">
      <input type="checkbox" id="showNormals"> Show Normal Buffer
    </label>
    <label class="checkbox-row" style="margin-top:4px;">
      <input type="checkbox" id="wireframe"> Wireframe (hidden-surface removal)
    </label>
    <div class="model-desc" id="renderer-desc">Hardware-accelerated GPU rasterization.</div>
  </div>

  <div class="gui-hint">Left-drag rotate · Scroll zoom · Shift+scroll FOV · Right-drag pan</div>
</div>`;
  document.body.appendChild(overlay);

  function updateDesc() {
    document.getElementById("model-desc")!.textContent = MODEL_DESCS[gui.modelId];
  }
  updateDesc();

  document.querySelectorAll<HTMLButtonElement>(".model-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      gui.modelId = Number(btn.dataset.id);
      document.querySelectorAll(".model-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      updateDesc();
    });
  });

  // Shape buttons
  document.querySelectorAll<HTMLButtonElement>(".shape-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const shape = btn.dataset.shape as "cube" | "sphere" | "obj";
      document.querySelectorAll(".shape-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const descEl = document.getElementById("shape-desc")!;
      if (shape === "obj") {
        descEl.textContent = "Loaded OBJ mesh.";
      } else if (shape === "sphere") {
        descEl.textContent = "Implement generateSphere() in main.ts to see the sphere.";
      } else {
        descEl.textContent = "Cube is provided as a reference.";
      }
      onShapeChange(shape);
    });
  });

  const objInput = document.getElementById("objFileInput") as HTMLInputElement;
  const objBtn = document.getElementById("obj-shape-btn") as HTMLButtonElement;

  objInput.addEventListener("change", async () => {
    const file = objInput.files?.[0];
    if (!file) return;

    const text = await file.text();
    const mesh = parseOBJ(text);

    document.getElementById("obj-filename")!.textContent = file.name;

    objBtn.disabled = false;
    objBtn.style.opacity = "1";
    document.querySelectorAll(".shape-btn").forEach(b => b.classList.remove("active"));
    objBtn.classList.add("active");
    document.getElementById("shape-desc")!.textContent =
      `Loaded: ${mesh.vertices.length} vertices, ${mesh.numTriangles} triangles.`;

    onObjLoaded(mesh);
  });

  const texInput = document.getElementById("texFileInput") as HTMLInputElement;
  texInput.addEventListener("change", () => {
    const file = texInput.files?.[0];
    if (!file) return;
    document.getElementById("tex-filename")!.textContent = file.name;
    document.getElementById("tex-desc")!.textContent = `Texture: ${file.name} — spherical UV mapping applied.`;
    if (onTextureFile) onTextureFile(file);
  });

  (["ambient", "diffuse", "specular", "shininess", "lightX", "lightY", "lightZ"] as const).forEach(id => {
    const el    = document.getElementById(id) as HTMLInputElement;
    const valEl = document.getElementById(`${id}-val`)!;
    el.addEventListener("input", () => {
      (gui as unknown as Record<string, number>)[id] = parseFloat(el.value);
      valEl.textContent = el.value;
    });
  });

  (document.getElementById("autoRotLight") as HTMLInputElement)
    .addEventListener("change", e => { gui.autoRotLight = (e.target as HTMLInputElement).checked; });

  (document.getElementById("objectColor") as HTMLInputElement)
    .addEventListener("input", e => { gui.objectColor = (e.target as HTMLInputElement).value; });

  (document.getElementById("lightColor") as HTMLInputElement)
    .addEventListener("input", e => { gui.lightColor = (e.target as HTMLInputElement).value; });

  document.querySelectorAll<HTMLButtonElement>(".render-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const renderer = btn.dataset.renderer;
      document.querySelectorAll(".render-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const descEl = document.getElementById("renderer-desc")!;
      const isSoftware = renderer === "cpu";
      descEl.textContent = isSoftware
        ? "CPU software rasterization with barycentric interpolation (reduced resolution)."
        : "Hardware-accelerated GPU rasterization.";
      if (onRendererToggle) onRendererToggle(isSoftware);
    });
  });

  (document.getElementById("showNormals") as HTMLInputElement)
    .addEventListener("change", e => { gui.showNormals = (e.target as HTMLInputElement).checked; });

  (document.getElementById("wireframe") as HTMLInputElement)
    .addEventListener("change", e => { gui.wireframe = (e.target as HTMLInputElement).checked; });
}