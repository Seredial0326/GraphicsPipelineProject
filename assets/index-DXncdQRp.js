(function(){const t=document.createElement("link").relList;if(t&&t.supports&&t.supports("modulepreload"))return;for(const r of document.querySelectorAll('link[rel="modulepreload"]'))n(r);new MutationObserver(r=>{for(const i of r)if(i.type==="childList")for(const s of i.addedNodes)s.tagName==="LINK"&&s.rel==="modulepreload"&&n(s)}).observe(document,{childList:!0,subtree:!0});function o(r){const i={};return r.integrity&&(i.integrity=r.integrity),r.referrerPolicy&&(i.referrerPolicy=r.referrerPolicy),r.crossOrigin==="use-credentials"?i.credentials="include":r.crossOrigin==="anonymous"?i.credentials="omit":i.credentials="same-origin",i}function n(r){if(r.ep)return;r.ep=!0;const i=o(r);fetch(r.href,i)}})();const ae=`struct Uniforms {
  mvp        : mat4x4<f32>,
  model      : mat4x4<f32>,
  normalMat  : mat4x4<f32>,

  lightPos   : vec3<f32>,
  _p0        : f32,

  lightColor : vec3<f32>,
  _p1        : f32,

  ambient    : f32,
  diffuse    : f32,
  specular   : f32,
  shininess  : f32,

  camPos     : vec3<f32>,
  model_id   : u32,

  objectColor : vec3<f32>,
  time        : f32,
};

@group(0) @binding(0) var<uniform> u : Uniforms;
@group(0) @binding(1) var texSampler : sampler;
@group(0) @binding(2) var texAlbedo  : texture_2d<f32>;

struct VSIn {
  @location(0) position : vec3<f32>,
  @location(1) normal   : vec3<f32>,
  @location(2) uv       : vec2<f32>,
};

struct VSOut {
  @builtin(position) clipPos : vec4<f32>,
  @location(0) worldPos      : vec3<f32>,
  @location(1) worldNormal   : vec3<f32>,
  @location(2) uv            : vec2<f32>,

  @location(3) gouraudColor  : vec3<f32>,
};

fn flatShading(fragWorldPos: vec3<f32>) -> vec3<f32> {
  let dx    = dpdx(fragWorldPos);
  let dy    = dpdy(fragWorldPos);
  let faceN = normalize(cross(dx, dy));

  let L = normalize(u.lightPos - fragWorldPos);
  let V = normalize(u.camPos   - fragWorldPos);

  let ambientC = u.ambient * u.lightColor;

  let NdotL    = max(dot(faceN, L), 0.0);
  let diffuseC = u.diffuse * NdotL * u.lightColor;

  var specularC = vec3<f32>(0.0);
  if NdotL > 0.0 {
    let R = reflect(-L, faceN);
    let RdotV = max(dot(R, V), 0.0);
    specularC = u.specular * pow(RdotV, u.shininess) * u.lightColor;
  }

  return (ambientC + diffuseC + specularC) * u.objectColor;
}

fn gouraudLighting(N: vec3<f32>, vertWorldPos: vec3<f32>) -> vec3<f32> {
  let L = normalize(u.lightPos - vertWorldPos);
  let V = normalize(u.camPos   - vertWorldPos);

  let ambientC = u.ambient * u.lightColor;

  let NdotL    = max(dot(N, L), 0.0);
  let diffuseC = u.diffuse * NdotL * u.lightColor;

  var specularC = vec3<f32>(0.0);
  if NdotL > 0.0 {
    let R = reflect(-L, N);
    let RdotV = max(dot(R, V), 0.0);
    specularC = u.specular * pow(RdotV, u.shininess) * u.lightColor;
  }

  return (ambientC + diffuseC + specularC) * u.objectColor;
}

fn phongLighting(N: vec3<f32>, fragWorldPos: vec3<f32>) -> vec3<f32> {
  let L = normalize(u.lightPos - fragWorldPos);
  let V = normalize(u.camPos   - fragWorldPos);

  let ambientC = u.ambient * u.lightColor;

  let NdotL    = max(dot(N, L), 0.0);
  let diffuseC = u.diffuse * NdotL * u.lightColor;

  var specularC = vec3<f32>(0.0);
  if NdotL > 0.0 {
    let R = reflect(-L, N);
    let RdotV = max(dot(R, V), 0.0);
    specularC = u.specular * pow(RdotV, u.shininess) * u.lightColor;
  }

  return (ambientC + diffuseC + specularC) * u.objectColor;
}

fn blinnPhongLighting(N: vec3<f32>, fragWorldPos: vec3<f32>) -> vec3<f32> {
  let L = normalize(u.lightPos - fragWorldPos);
  let V = normalize(u.camPos   - fragWorldPos);

  let ambientC = u.ambient * u.lightColor;

  let NdotL    = max(dot(N, L), 0.0);
  let diffuseC = u.diffuse * NdotL * u.lightColor;

  var specularC = vec3<f32>(0.0);
  if NdotL > 0.0 {
    let H     = normalize(L + V);
    let NdotH = max(dot(N, H), 0.0);
    specularC = u.specular * pow(NdotH, u.shininess) * u.lightColor;
  }

  return (ambientC + diffuseC + specularC) * u.objectColor;
}

@vertex
fn vs_main(input: VSIn) -> VSOut {
  var out: VSOut;

  let worldPos4    = u.model    * vec4<f32>(input.position, 1.0);
  let worldNormal4 = u.normalMat * vec4<f32>(input.normal, 0.0);

  out.clipPos     = u.mvp * vec4<f32>(input.position, 1.0);
  out.worldPos    = worldPos4.xyz;
  out.worldNormal = normalize(worldNormal4.xyz);
  out.uv          = input.uv;

  if u.model_id == 1u {
    out.gouraudColor = gouraudLighting(out.worldNormal, out.worldPos);
  } else {
    out.gouraudColor = vec3<f32>(0.0);
  }

  return out;
}

struct FSOut {
  @location(0) color  : vec4<f32>,
  @location(1) normal : vec4<f32>,
};

@fragment
fn fs_main(input: VSOut) -> FSOut {
  var out: FSOut;
  var color: vec3<f32>;
  let N = normalize(input.worldNormal);

  var shadingN: vec3<f32>;

  switch u.model_id {
    case 0u: {
      let dx = dpdx(input.worldPos);
      let dy = dpdy(input.worldPos);
      shadingN = normalize(cross(dx, dy));
      color = flatShading(input.worldPos);
    }
    case 1u: {
      shadingN = N;
      color = input.gouraudColor;
    }
    case 2u: {
      shadingN = N;
      color = phongLighting(N, input.worldPos);
    }
    default: {
      shadingN = N;
      color = blinnPhongLighting(N, input.worldPos);
    }
  }

  out.color  = vec4<f32>(color, 1.0);

  let texColor = textureSample(texAlbedo, texSampler, input.uv).rgb;
  out.color = vec4<f32>(color * texColor, 1.0);

  out.normal = vec4<f32>(shadingN * 0.5 + 0.5, 1.0);
  return out;
}
`,W={add(e,t){return[e[0]+t[0],e[1]+t[1],e[2]+t[2]]},sub(e,t){return[e[0]-t[0],e[1]-t[1],e[2]-t[2]]},scale(e,t){return[e[0]*t,e[1]*t,e[2]*t]},dot(e,t){return e[0]*t[0]+e[1]*t[1]+e[2]*t[2]},cross(e,t){return[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]]},normalize(e){const t=Math.hypot(e[0],e[1],e[2])||1;return[e[0]/t,e[1]/t,e[2]/t]}},E={identity(){const e=new Float32Array(16);return e[0]=1,e[5]=1,e[10]=1,e[15]=1,e},multiply(e,t){const o=new Float32Array(16);for(let n=0;n<4;n++)for(let r=0;r<4;r++)o[n*4+r]=e[0+r]*t[n*4+0]+e[4+r]*t[n*4+1]+e[8+r]*t[n*4+2]+e[12+r]*t[n*4+3];return o},transpose(e){const t=new Float32Array(16);for(let o=0;o<4;o++)for(let n=0;n<4;n++)t[n*4+o]=e[o*4+n];return t},invert(e){const t=new Float32Array(16),o=e[0],n=e[1],r=e[2],i=e[3],s=e[4],c=e[5],d=e[6],a=e[7],m=e[8],u=e[9],f=e[10],g=e[11],v=e[12],l=e[13],p=e[14],h=e[15],B=o*c-n*s,V=o*d-r*s,L=o*a-i*s,b=n*d-r*c,T=n*a-i*c,U=r*a-i*d,z=m*l-u*v,I=m*p-f*v,C=m*h-g*v,G=u*p-f*l,A=u*h-g*l,F=f*h-g*p;let y=B*F-V*A+L*G+b*C-T*I+U*z;return y?(y=1/y,t[0]=(c*F-d*A+a*G)*y,t[1]=(d*C-s*F-a*I)*y,t[2]=(s*A-c*C+a*z)*y,t[3]=(c*I-s*G-d*z)*y,t[4]=(r*A-n*F-i*G)*y,t[5]=(o*F-r*C+i*I)*y,t[6]=(n*C-o*A-i*z)*y,t[7]=(o*G-n*I+r*z)*y,t[8]=(l*U-p*T+h*b)*y,t[9]=(p*L-v*U-h*V)*y,t[10]=(v*T-l*L+h*B)*y,t[11]=(l*V-v*b-p*B)*y,t[12]=(f*T-u*U-g*b)*y,t[13]=(m*U-f*L+g*V)*y,t[14]=(u*L-m*T-g*B)*y,t[15]=(m*b-u*V+f*B)*y,t):E.identity()},normalMatrix(e){return E.transpose(E.invert(e))},translation(e,t,o){const n=E.identity();return n[12]=e,n[13]=t,n[14]=o,n},scaling(e,t,o){const n=E.identity();return n[0]=e,n[5]=t,n[10]=o,n},rotationX(e){const t=Math.cos(e),o=Math.sin(e),n=E.identity();return n[5]=t,n[6]=o,n[9]=-o,n[10]=t,n},rotationY(e){const t=Math.cos(e),o=Math.sin(e),n=E.identity();return n[0]=t,n[2]=-o,n[8]=o,n[10]=t,n},rotationZ(e){const t=Math.cos(e),o=Math.sin(e),n=E.identity();return n[0]=t,n[1]=o,n[4]=-o,n[5]=t,n},perspective(e,t,o,n){const r=1/Math.tan(e/2),i=new Float32Array(16);return i[0]=r/t,i[5]=r,i[10]=n/(o-n),i[11]=-1,i[14]=n*o/(o-n),i},lookAt(e,t,o){const n=W.normalize(W.sub(e,t)),r=W.normalize(W.cross(o,n)),i=W.cross(n,r),s=new Float32Array(16);return s[0]=r[0],s[4]=r[1],s[8]=r[2],s[12]=-W.dot(r,e),s[1]=i[0],s[5]=i[1],s[9]=i[2],s[13]=-W.dot(i,e),s[2]=n[0],s[6]=n[1],s[10]=n[2],s[14]=-W.dot(n,e),s[3]=0,s[7]=0,s[11]=0,s[15]=1,s}};function le(e){const t=[],o=[],n=[],r=[],i=[],s=new Map;function c(u){if(s.has(u))return s.get(u);const f=u.split("/");let g=parseInt(f[0],10);g<0?g=t.length+g:g-=1;let v=-1;f.length>1&&f[1]!==""&&(v=parseInt(f[1],10),v<0?v=n.length+v:v-=1);let l=-1;f.length>2&&f[2]!==""&&(l=parseInt(f[2],10),l<0?l=o.length+l:l-=1);const p={position:t[g]??[0,0,0],normal:l>=0?o[l]??[0,1,0]:[0,1,0],uv:v>=0?n[v]??[0,0]:[0,0]},h=r.length;return r.push(p),s.set(u,h),h}const d=e.split(`
`);for(const u of d){const f=u.trim();if(f===""||f.startsWith("#"))continue;const g=f.split(/\s+/);switch(g[0]){case"v":{const l=parseFloat(g[1]),p=parseFloat(g[2]),h=parseFloat(g[3]);t.push([l,p,h]);break}case"vn":{const l=parseFloat(g[1]),p=parseFloat(g[2]),h=parseFloat(g[3]);o.push([l,p,h]);break}case"vt":{const l=parseFloat(g[1]),p=parseFloat(g[2])??0;n.push([l,p]);break}case"f":{const l=g.slice(1);if(l.length<3)break;const p=c(l[0]);for(let h=1;h<l.length-1;h++){const B=c(l[h]),V=c(l[h+1]);i.push(p,B,V)}break}}}const a=ce(r,i);o.length===0&&de(r,i,a),n.length===0&&ue(r);const m=i.length/3;return console.log(`OBJ loaded: ${r.length} unique vertices, ${m} triangles, ${t.length} positions, ${o.length} normals, ${n.length} UVs`),{vertices:r,indices:i,numTriangles:m,faceNormals:a}}function ce(e,t){const o=t.length/3,n=new Array(o);for(let r=0;r<o;r++){const i=e[t[r*3+0]].position,s=e[t[r*3+1]].position,c=e[t[r*3+2]].position,d=[s[0]-i[0],s[1]-i[1],s[2]-i[2]],a=[c[0]-i[0],c[1]-i[1],c[2]-i[2]],m=d[1]*a[2]-d[2]*a[1],u=d[2]*a[0]-d[0]*a[2],f=d[0]*a[1]-d[1]*a[0],g=Math.hypot(m,u,f)||1;n[r]=[m/g,u/g,f/g]}return n}function de(e,t,o){const n=t.length/3;for(const r of e)r.normal=[0,0,0];for(let r=0;r<n;r++){const i=o[r];for(let s=0;s<3;s++){const c=e[t[r*3+s]];c.normal[0]+=i[0],c.normal[1]+=i[1],c.normal[2]+=i[2]}}for(const r of e){const i=Math.hypot(r.normal[0],r.normal[1],r.normal[2])||1;r.normal[0]/=i,r.normal[1]/=i,r.normal[2]/=i}}function ue(e){let t=0,o=0,n=0;for(const i of e)t+=i.position[0],o+=i.position[1],n+=i.position[2];const r=e.length||1;t/=r,o/=r,n/=r;for(const i of e){const s=i.position[0]-t,c=i.position[1]-o,d=i.position[2]-n,a=Math.hypot(s,c,d)||1,m=s/a,u=c/a,f=d/a,g=Math.atan2(f,m),v=Math.asin(Math.max(-1,Math.min(1,u)));i.uv[0]=.5+g/(2*Math.PI),i.uv[1]=.5+v/Math.PI}}function fe(e){const o=new Float32Array(e.indices.length*8);for(let n=0;n<e.indices.length;n++){const r=e.vertices[e.indices[n]],i=n*8;o[i+0]=r.position[0],o[i+1]=r.position[1],o[i+2]=r.position[2],o[i+3]=r.normal[0],o[i+4]=r.normal[1],o[i+5]=r.normal[2],o[i+6]=r.uv[0],o[i+7]=r.uv[1]}return o}function he(e){let t=1/0,o=1/0,n=1/0,r=-1/0,i=-1/0,s=-1/0;for(const m of e.vertices){const[u,f,g]=m.position;u<t&&(t=u),f<o&&(o=f),g<n&&(n=g),u>r&&(r=u),f>i&&(i=f),g>s&&(s=g)}const c=[(t+r)/2,(o+i)/2,(n+s)/2],d=[r-t,i-o,s-n],a=Math.hypot(d[0],d[1],d[2])/2;return{min:[t,o,n],max:[r,i,s],center:c,size:d,radius:a}}const x={modelId:0,ambient:.12,diffuse:.75,specular:.6,shininess:32,lightX:3,lightY:4,lightZ:3,autoRotLight:!0,objectColor:"#4a9eff",lightColor:"#ffffff",showNormals:!1,wireframe:!1};function zt(e){const t=parseInt(e.slice(1),16);return[(t>>16&255)/255,(t>>8&255)/255,(t&255)/255]}const me={0:"Flat: face normal derived from dpdx/dpdy — one colour per triangle, hard faceted edges.",1:"Gouraud: lighting computed per vertex in vs_main, interpolated across the face. Implement gouraudLighting() in shader.wgsl.",2:"Phong: smooth normals interpolated per pixel, full lighting in fs_main. Implement phongLighting() in shader.wgsl.",3:"Blinn-Phong: like Phong but uses half-vector H=normalize(L+V) for specular. Implement blinnPhongLighting() in shader.wgsl."};function ge(e,t){document.getElementById("lightX").value=e.toFixed(1),document.getElementById("lightX-val").textContent=e.toFixed(1),document.getElementById("lightZ").value=t.toFixed(1),document.getElementById("lightZ-val").textContent=t.toFixed(1)}function Y(e,t,o,n,r,i){return`
  <div class="slider-row">
    <span class="slider-label">${t}</span>
    <input type="range" id="${e}" min="${o}" max="${n}" step="${r}" value="${i}">
    <span class="slider-val" id="${e}-val">${i}</span>
  </div>`}function pe(e,t,o,n){const r=document.createElement("div");r.id="gui",r.innerHTML=`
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
    ${Y("ambient","Ambient (Ka)",0,1,.01,x.ambient)}
    ${Y("diffuse","Diffuse (Kd)",0,1,.01,x.diffuse)}
    ${Y("specular","Specular (Ks)",0,1,.01,x.specular)}
    ${Y("shininess","Shininess (n)",1,256,1,x.shininess)}
  </div>

  <div class="gui-section">
    <div class="gui-label">Light</div>
    ${Y("lightX","X",-8,8,.1,x.lightX)}
    ${Y("lightY","Y",-8,8,.1,x.lightY)}
    ${Y("lightZ","Z",-8,8,.1,x.lightZ)}
    <label class="checkbox-row">
      <input type="checkbox" id="autoRotLight" checked> Auto-rotate light
    </label>
  </div>

  <div class="gui-section">
    <div class="gui-label">Colors</div>
    <div class="color-row"><span>Object</span><input type="color" id="objectColor" value="${x.objectColor}"></div>
    <div class="color-row"><span>Light</span><input type="color" id="lightColor"  value="${x.lightColor}"></div>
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
</div>`,document.body.appendChild(r);function i(){document.getElementById("model-desc").textContent=me[x.modelId]}i(),document.querySelectorAll(".model-btn").forEach(a=>{a.addEventListener("click",()=>{x.modelId=Number(a.dataset.id),document.querySelectorAll(".model-btn").forEach(m=>m.classList.remove("active")),a.classList.add("active"),i()})}),document.querySelectorAll(".shape-btn").forEach(a=>{a.addEventListener("click",()=>{const m=a.dataset.shape;document.querySelectorAll(".shape-btn").forEach(f=>f.classList.remove("active")),a.classList.add("active");const u=document.getElementById("shape-desc");m==="obj"?u.textContent="Loaded OBJ mesh.":m==="sphere"?u.textContent="Implement generateSphere() in main.ts to see the sphere.":u.textContent="Cube is provided as a reference.",e(m)})});const s=document.getElementById("objFileInput"),c=document.getElementById("obj-shape-btn");s.addEventListener("change",async()=>{const a=s.files?.[0];if(!a)return;const m=await a.text(),u=le(m);document.getElementById("obj-filename").textContent=a.name,c.disabled=!1,c.style.opacity="1",document.querySelectorAll(".shape-btn").forEach(f=>f.classList.remove("active")),c.classList.add("active"),document.getElementById("shape-desc").textContent=`Loaded: ${u.vertices.length} vertices, ${u.numTriangles} triangles.`,t(u)});const d=document.getElementById("texFileInput");d.addEventListener("change",()=>{const a=d.files?.[0];a&&(document.getElementById("tex-filename").textContent=a.name,document.getElementById("tex-desc").textContent=`Texture: ${a.name} — spherical UV mapping applied.`,n&&n(a))}),["ambient","diffuse","specular","shininess","lightX","lightY","lightZ"].forEach(a=>{const m=document.getElementById(a),u=document.getElementById(`${a}-val`);m.addEventListener("input",()=>{x[a]=parseFloat(m.value),u.textContent=m.value})}),document.getElementById("autoRotLight").addEventListener("change",a=>{x.autoRotLight=a.target.checked}),document.getElementById("objectColor").addEventListener("input",a=>{x.objectColor=a.target.value}),document.getElementById("lightColor").addEventListener("input",a=>{x.lightColor=a.target.value}),document.querySelectorAll(".render-btn").forEach(a=>{a.addEventListener("click",()=>{const m=a.dataset.renderer;document.querySelectorAll(".render-btn").forEach(g=>g.classList.remove("active")),a.classList.add("active");const u=document.getElementById("renderer-desc"),f=m==="cpu";u.textContent=f?"CPU software rasterization with barycentric interpolation (reduced resolution).":"Hardware-accelerated GPU rasterization.",o&&o(f)})}),document.getElementById("showNormals").addEventListener("change",a=>{x.showNormals=a.target.checked}),document.getElementById("wireframe").addEventListener("change",a=>{x.wireframe=a.target.checked})}function q(){return[1,0,0,0]}function At(e,t){return[e[0]*t[0]-e[1]*t[1]-e[2]*t[2]-e[3]*t[3],e[0]*t[1]+e[1]*t[0]+e[2]*t[3]-e[3]*t[2],e[0]*t[2]-e[1]*t[3]+e[2]*t[0]+e[3]*t[1],e[0]*t[3]+e[1]*t[2]-e[2]*t[1]+e[3]*t[0]]}function wt(e){const t=Math.hypot(e[0],e[1],e[2],e[3])||1;return[e[0]/t,e[1]/t,e[2]/t,e[3]/t]}function ve(e){const[t,o,n,r]=e,i=new Float32Array(16);return i[0]=1-2*(n*n+r*r),i[1]=2*(o*n+t*r),i[2]=2*(o*r-t*n),i[3]=0,i[4]=2*(o*n-t*r),i[5]=1-2*(o*o+r*r),i[6]=2*(n*r+t*o),i[7]=0,i[8]=2*(o*r+t*n),i[9]=2*(n*r-t*o),i[10]=1-2*(o*o+n*n),i[11]=0,i[12]=0,i[13]=0,i[14]=0,i[15]=1,i}class xe{currentQuat=q();dragQuat=q();dragging=!1;startVec=[0,0,1];_distance=5;minDist=.5;maxDist=50;_fov=60;minFov=5;maxFov=120;panOffset=[0,0,0];panStart=[0,0];panning=!1;canvas;constructor(t){this.canvas=t,this.bindEvents()}get distance(){return this._distance}get fov(){return this._fov}getRotation(){return this.dragging?wt(At(this.dragQuat,this.currentQuat)):this.currentQuat}getRotationMatrix(){return ve(this.getRotation())}getViewMatrix(){const t=[this.panOffset[0],this.panOffset[1],this._distance],o=[this.panOffset[0],this.panOffset[1],0];return E.lookAt(t,o,[0,1,0])}getCameraWorldPos(){return[this.panOffset[0],this.panOffset[1],this._distance]}reset(){this.currentQuat=q(),this.dragQuat=q(),this._distance=5,this._fov=60,this.panOffset=[0,0,0]}projectToSphere(t,o){const n=this.canvas.getBoundingClientRect(),r=2*(t-n.left)/n.width-1,i=-(2*(o-n.top)/n.height-1),s=r*r+i*i;if(s<=1)return[r,i,Math.sqrt(1-s)];{const c=Math.sqrt(s);return[r/c,i/c,0]}}computeRotation(t,o){const n=t[1]*o[2]-t[2]*o[1],r=t[2]*o[0]-t[0]*o[2],i=t[0]*o[1]-t[1]*o[0],s=t[0]*o[0]+t[1]*o[1]+t[2]*o[2];return wt([s,n,r,i])}bindEvents(){const t=this.canvas;t.addEventListener("mousedown",n=>{n.button===0?(this.dragging=!0,this.startVec=this.projectToSphere(n.clientX,n.clientY),this.dragQuat=q()):(n.button===1||n.button===2)&&(this.panning=!0,this.panStart=[n.clientX,n.clientY]),n.preventDefault()}),t.addEventListener("mousemove",n=>{if(this.dragging){const r=this.projectToSphere(n.clientX,n.clientY);this.dragQuat=this.computeRotation(this.startVec,r)}if(this.panning){const r=n.clientX-this.panStart[0],i=n.clientY-this.panStart[1],s=this._distance*.002;this.panOffset=[this.panOffset[0]-r*s,this.panOffset[1]+i*s,0],this.panStart=[n.clientX,n.clientY]}});const o=()=>{this.dragging&&(this.currentQuat=wt(At(this.dragQuat,this.currentQuat)),this.dragQuat=q(),this.dragging=!1),this.panning=!1};t.addEventListener("mouseup",o),t.addEventListener("mouseleave",o),t.addEventListener("wheel",n=>{if(n.preventDefault(),n.shiftKey)this._fov=Math.max(this.minFov,Math.min(this.maxFov,this._fov+n.deltaY*.05));else{const r=1+n.deltaY*.001;this._distance=Math.max(this.minDist,Math.min(this.maxDist,this._distance*r))}},{passive:!1}),t.addEventListener("contextmenu",n=>n.preventDefault())}}class we{width;height;color;depth;normal;constructor(t,o){this.width=t,this.height=o,this.color=new Uint8ClampedArray(t*o*4),this.depth=new Float32Array(t*o),this.normal=new Float32Array(t*o*3)}clear(t,o,n){const r=t*255|0,i=o*255|0,s=n*255|0;for(let c=0;c<this.width*this.height;c++){const d=c*4;this.color[d]=r,this.color[d+1]=i,this.color[d+2]=s,this.color[d+3]=255,this.depth[c]=1;const a=c*3;this.normal[a]=0,this.normal[a+1]=0,this.normal[a+2]=0}}setPixel(t,o,n,r,i,s){if(t<0||t>=this.width||o<0||o>=this.height)return;const c=o*this.width+t;if(n>=this.depth[c])return;this.depth[c]=n;const d=c*4;this.color[d]=Math.min(255,Math.max(0,r*255|0)),this.color[d+1]=Math.min(255,Math.max(0,i*255|0)),this.color[d+2]=Math.min(255,Math.max(0,s*255|0)),this.color[d+3]=255}toImageData(){return new ImageData(new Uint8ClampedArray(this.color),this.width,this.height)}normalToImageData(){const t=new Uint8ClampedArray(this.width*this.height*4);for(let o=0;o<this.width*this.height;o++){const n=o*3,r=o*4;t[r]=(this.normal[n]+1)*.5*255|0,t[r+1]=(this.normal[n+1]+1)*.5*255|0,t[r+2]=(this.normal[n+2]+1)*.5*255|0,t[r+3]=255}return new ImageData(t,this.width,this.height)}}function be(e,t,o,n,r,i){const s=r[0]*e[0]+r[4]*e[1]+r[8]*e[2]+r[12],c=r[1]*e[0]+r[5]*e[1]+r[9]*e[2]+r[13],d=r[2]*e[0]+r[6]*e[1]+r[10]*e[2]+r[14],a=i[0]*t[0]+i[4]*t[1]+i[8]*t[2],m=i[1]*t[0]+i[5]*t[1]+i[9]*t[2],u=i[2]*t[0]+i[6]*t[1]+i[10]*t[2],f=Math.hypot(a,m,u)||1;return{clipX:n[0]*e[0]+n[4]*e[1]+n[8]*e[2]+n[12],clipY:n[1]*e[0]+n[5]*e[1]+n[9]*e[2]+n[13],clipZ:n[2]*e[0]+n[6]*e[1]+n[10]*e[2]+n[14],clipW:n[3]*e[0]+n[7]*e[1]+n[11]*e[2]+n[15],worldPos:[s,c,d],worldNormal:[a/f,m/f,u/f],uv:o}}function bt(e,t,o){const n=1/e.clipW,r=e.clipX*n,i=e.clipY*n,s=e.clipZ*n;return{screenX:(r+1)*.5*t,screenY:(1-i)*.5*o,screenZ:(s+1)*.5,worldPos:e.worldPos,worldNormal:e.worldNormal,uv:e.uv}}function ye(e,t,o){const n=1-o;return{clipX:n*e.clipX+o*t.clipX,clipY:n*e.clipY+o*t.clipY,clipZ:n*e.clipZ+o*t.clipZ,clipW:n*e.clipW+o*t.clipW,worldPos:[n*e.worldPos[0]+o*t.worldPos[0],n*e.worldPos[1]+o*t.worldPos[1],n*e.worldPos[2]+o*t.worldPos[2]],worldNormal:D([n*e.worldNormal[0]+o*t.worldNormal[0],n*e.worldNormal[1]+o*t.worldNormal[1],n*e.worldNormal[2]+o*t.worldNormal[2]]),uv:[n*e.uv[0]+o*t.uv[0],n*e.uv[1]+o*t.uv[1]]}}function yt(e){return e.clipZ+e.clipW>=0}function Pe(e,t,o){const n=[e,t,o],r=[yt(e),yt(t),yt(o)],i=+r[0]+ +r[1]+ +r[2];if(i===3)return[[e,t,o]];if(i===0)return[];function s(g,v){const l=g.clipZ+g.clipW,p=v.clipZ+v.clipW,h=l/(l-p);return ye(g,v,h)}if(i===1){let g=r[0]?0:r[1]?1:2;const v=n[g],l=n[(g+1)%3],p=n[(g+2)%3],h=s(v,l),B=s(v,p);return[[v,h,B]]}let c=r[0]?r[1]?2:1:0;const d=n[c],a=n[(c+1)%3],m=n[(c+2)%3],u=s(a,d),f=s(m,d);return[[a,m,f],[a,f,u]]}function Ce(e,t,o){if(o.texW<=1&&o.texH<=1)return[o.texPixels[0]/255,o.texPixels[1]/255,o.texPixels[2]/255];const n=(e%1+1)%1,r=(t%1+1)%1,i=Math.min(o.texW-1,n*o.texW|0),c=(Math.min(o.texH-1,(1-r)*o.texH|0)*o.texW+i)*4;return[o.texPixels[c]/255,o.texPixels[c+1]/255,o.texPixels[c+2]/255]}function Pt(e,t,o,n,r,i){return(o-e)*(i-t)-(n-t)*(r-e)}function D(e){const t=Math.hypot(e[0],e[1],e[2])||1;return[e[0]/t,e[1]/t,e[2]/t]}function k(e,t){return[e[0]-t[0],e[1]-t[1],e[2]-t[2]]}function ot(e,t){return e[0]*t[0]+e[1]*t[1]+e[2]*t[2]}function _(e,t){return[e[0]*t,e[1]*t,e[2]*t]}function tt(e,t){return[e[0]+t[0],e[1]+t[1],e[2]+t[2]]}function Ne(e,t){const o=2*ot(e,t);return[e[0]-o*t[0],e[1]-o*t[1],e[2]-o*t[2]]}function Me(e,t){return[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]]}function J(e,t,o){const n=D(k(o.lightPos,t)),r=D(k(o.camPos,t)),i=_(o.lightColor,o.ambient),s=Math.max(ot(e,n),0),c=_(o.lightColor,o.diffuse*s);let d=[0,0,0];if(s>0){const m=Ne(_(n,-1),e),u=Math.max(ot(m,r),0);d=_(o.lightColor,o.specular*Math.pow(u,o.shininess))}const a=tt(tt(i,c),d);return[a[0]*o.objectColor[0],a[1]*o.objectColor[1],a[2]*o.objectColor[2]]}function Le(e,t,o){const n=D(k(o.lightPos,t)),r=D(k(o.camPos,t)),i=_(o.lightColor,o.ambient),s=Math.max(ot(e,n),0),c=_(o.lightColor,o.diffuse*s);let d=[0,0,0];if(s>0){const m=D(tt(n,r)),u=Math.max(ot(e,m),0);d=_(o.lightColor,o.specular*Math.pow(u,o.shininess))}const a=tt(tt(i,c),d);return[a[0]*o.objectColor[0],a[1]*o.objectColor[1],a[2]*o.objectColor[2]]}function Ie(e,t,o,n,r,i,s){const c=e.width,d=e.height,a=o/3|0;for(let m=0;m<a;m++){const u=m*3,f=[];for(let v=0;v<3;v++){const l=(u+v)*8,p=[t[l],t[l+1],t[l+2]],h=[t[l+3],t[l+4],t[l+5]],B=[t[l+6],t[l+7]];f.push(be(p,h,B,n,r,i))}const g=Pe(f[0],f[1],f[2]);for(const v of g){const l=bt(v[0],c,d),p=bt(v[1],c,d),h=bt(v[2],c,d),B=k(p.worldPos,l.worldPos),V=k(h.worldPos,l.worldPos);let L=D(Me(B,V)),b=null;s.modelId===1&&(b=[J(l.worldNormal,l.worldPos,s),J(p.worldNormal,p.worldPos,s),J(h.worldNormal,h.worldPos,s)]);const T=Math.max(0,Math.floor(Math.min(l.screenX,p.screenX,h.screenX))),U=Math.min(c-1,Math.ceil(Math.max(l.screenX,p.screenX,h.screenX))),z=Math.max(0,Math.floor(Math.min(l.screenY,p.screenY,h.screenY))),I=Math.min(d-1,Math.ceil(Math.max(l.screenY,p.screenY,h.screenY)));let C=Pt(l.screenX,l.screenY,p.screenX,p.screenY,h.screenX,h.screenY);if(Math.abs(C)<1e-6||C>0)continue;C<0&&(L=[-L[0],-L[1],-L[2]],C=-C);const G=1/C;for(let A=z;A<=I;A++)for(let F=T;F<=U;F++){const y=F+.5,Vt=A+.5,N=-Pt(p.screenX,p.screenY,h.screenX,h.screenY,y,Vt)*G,M=-Pt(h.screenX,h.screenY,l.screenX,l.screenY,y,Vt)*G,S=1-N-M;if(N<0||M<0||S<0)continue;if(s.wireframe){const re=.02*Math.sqrt(C),ie=Math.min(N,M,S)*Math.sqrt(C),pt=N*l.screenZ+M*p.screenZ+S*h.screenZ,Q=A*c+F;if(pt>=e.depth[Q])continue;if(ie>re){e.depth[Q]=pt;continue}e.depth[Q]=pt;const at=Q*4;e.color[at]=255,e.color[at+1]=255,e.color[at+2]=255,e.color[at+3]=255;const se=D([N*l.worldNormal[0]+M*p.worldNormal[0]+S*h.worldNormal[0],N*l.worldNormal[1]+M*p.worldNormal[1]+S*h.worldNormal[1],N*l.worldNormal[2]+M*p.worldNormal[2]+S*h.worldNormal[2]]),vt=s.modelId===0?L:se,xt=Q*3;e.normal[xt]=vt[0],e.normal[xt+1]=vt[1],e.normal[xt+2]=vt[2];continue}const Ot=N*l.screenZ+M*p.screenZ+S*h.screenZ,it=A*c+F;if(Ot>=e.depth[it])continue;const ut=[N*l.worldPos[0]+M*p.worldPos[0]+S*h.worldPos[0],N*l.worldPos[1]+M*p.worldPos[1]+S*h.worldPos[1],N*l.worldPos[2]+M*p.worldPos[2]+S*h.worldPos[2]],ft=D([N*l.worldNormal[0]+M*p.worldNormal[0]+S*h.worldNormal[0],N*l.worldNormal[1]+M*p.worldNormal[1]+S*h.worldNormal[1],N*l.worldNormal[2]+M*p.worldNormal[2]+S*h.worldNormal[2]]),ne=N*l.uv[0]+M*p.uv[0]+S*h.uv[0],oe=N*l.uv[1]+M*p.uv[1]+S*h.uv[1];let R;switch(s.modelId){case 0:R=J(L,ut,s);break;case 1:R=[N*b[0][0]+M*b[1][0]+S*b[2][0],N*b[0][1]+M*b[1][1]+S*b[2][1],N*b[0][2]+M*b[1][2]+S*b[2][2]];break;case 2:R=J(ft,ut,s);break;default:R=Le(ft,ut,s);break}const ht=Ce(ne,oe,s);R=[R[0]*ht[0],R[1]*ht[1],R[2]*ht[2]],e.depth[it]=Ot;const st=it*4;e.color[st]=Math.min(255,R[0]*255|0),e.color[st+1]=Math.min(255,R[1]*255|0),e.color[st+2]=Math.min(255,R[2]*255|0),e.color[st+3]=255;const mt=s.modelId===0?L:ft,gt=it*3;e.normal[gt]=mt[0],e.normal[gt+1]=mt[1],e.normal[gt+2]=mt[2]}}}}if(!navigator.gpu)throw new Error("WebGPU not supported");const O=document.querySelector("#gfx-main");if(!O)throw new Error("Canvas #gfx-main not found");const Wt=await navigator.gpu.requestAdapter();if(!Wt)throw new Error("No GPU adapter found");const w=await Wt.requestDevice(),Yt=O.getContext("webgpu"),rt=navigator.gpu.getPreferredCanvasFormat();let et=null,dt=null;function Xt(){O.width=Math.max(1,Math.floor(window.innerWidth*devicePixelRatio)),O.height=Math.max(1,Math.floor(window.innerHeight*devicePixelRatio)),Yt.configure({device:w,format:rt,alphaMode:"premultiplied"}),et?.destroy(),et=w.createTexture({size:[O.width,O.height],format:"depth24plus",usage:GPUTextureUsage.RENDER_ATTACHMENT}),dt?.destroy(),dt=w.createTexture({size:[O.width,O.height],format:"rgba8unorm",usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING})}Xt();window.addEventListener("resize",Xt);function _t(){const e=[{n:[0,0,1],verts:[[-1,-1,1,0,1],[1,-1,1,1,1],[1,1,1,1,0],[-1,-1,1,0,1],[1,1,1,1,0],[-1,1,1,0,0]]},{n:[0,0,-1],verts:[[1,-1,-1,0,1],[-1,-1,-1,1,1],[-1,1,-1,1,0],[1,-1,-1,0,1],[-1,1,-1,1,0],[1,1,-1,0,0]]},{n:[-1,0,0],verts:[[-1,-1,-1,0,1],[-1,-1,1,1,1],[-1,1,1,1,0],[-1,-1,-1,0,1],[-1,1,1,1,0],[-1,1,-1,0,0]]},{n:[1,0,0],verts:[[1,-1,1,0,1],[1,-1,-1,1,1],[1,1,-1,1,0],[1,-1,1,0,1],[1,1,-1,1,0],[1,1,1,0,0]]},{n:[0,1,0],verts:[[-1,1,1,0,1],[1,1,1,1,1],[1,1,-1,1,0],[-1,1,1,0,1],[1,1,-1,1,0],[-1,1,-1,0,0]]},{n:[0,-1,0],verts:[[-1,-1,-1,0,1],[1,-1,-1,1,1],[1,-1,1,1,0],[-1,-1,-1,0,1],[1,-1,1,1,0],[-1,-1,1,0,0]]}],t=[];for(const o of e)for(const n of o.verts)t.push(n[0],n[1],n[2]),t.push(...o.n),t.push(n[3],n[4]);return new Float32Array(t)}function lt(e,t,o,n,r,i){const s=Math.sin(e),c=Math.cos(e),d=Math.sin(t),a=Math.cos(t),m=s*a,u=c,f=s*d,g=m,v=u,l=f,p=n/i,h=o/r;return[m,u,f,g,v,l,p,h]}function Se(e,t){const o=[];for(let n=0;n<e;n++){const r=Math.PI*(n/e),i=Math.PI*((n+1)/e);for(let s=0;s<t;s++){const c=2*Math.PI*(s/t),d=2*Math.PI*((s+1)/t),a=lt(r,c,n,s,e,t),m=lt(r,d,n,s+1,e,t),u=lt(i,c,n+1,s,e,t),f=lt(i,d,n+1,s+1,e,t);o.push(...a,...u,...f),o.push(...a,...f,...m)}}return new Float32Array(o)}let Ct="cube",Nt=null,X=null,$t=!1,Mt=_t();const j=document.createElement("canvas");j.id="gfx-software";j.style.cssText="position:absolute;top:0;left:0;width:100%;height:100%;display:none;pointer-events:none;";document.body.appendChild(j);const Ee=j.getContext("2d");let H=null;function Zt(){j.width=Math.max(1,Math.floor(window.innerWidth*.25)),j.height=Math.max(1,Math.floor(window.innerHeight*.25)),H=new we(j.width,j.height)}Zt();window.addEventListener("resize",Zt);const Be=2.5,nt=new xe(O);function Te(){let e;if(Ct==="obj"&&X){const{center:o,size:n}=X,r=Math.max(n[0],n[1],n[2]),i=r>0?Be/r:1,s=E.translation(-o[0],-o[1],-o[2]),c=E.scaling(i,i,i);e=E.multiply(c,s)}else e=E.identity();const t=nt.getRotationMatrix();return E.multiply(t,e)}function Lt(e){let t;e==="obj"&&Nt?t=fe(Nt):e==="sphere"?t=Se(64,64):t=_t(),Mt=t;const o=w.createBuffer({size:t.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});return w.queue.writeBuffer(o,0,t.buffer),{buf:o,count:t.length/8}}let{buf:$,count:Z}=Lt("cube");const qt=288,Ht=w.createBuffer({size:qt,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),Ut=new ArrayBuffer(qt),P=new Float32Array(Ut),Ue=new Uint32Array(Ut),Ft=w.createShaderModule({label:"Lighting Shader",code:ae}),kt=w.createRenderPipeline({label:"Lighting Pipeline",layout:"auto",vertex:{module:Ft,entryPoint:"vs_main",buffers:[{arrayStride:32,attributes:[{shaderLocation:0,offset:0,format:"float32x3"},{shaderLocation:1,offset:12,format:"float32x3"},{shaderLocation:2,offset:24,format:"float32x2"}]}]},fragment:{module:Ft,entryPoint:"fs_main",targets:[{format:rt},{format:"rgba8unorm"}]},primitive:{topology:"triangle-list",cullMode:"back"},depthStencil:{format:"depth24plus",depthWriteEnabled:!0,depthCompare:"less"}});function Ve(){const e=w.createTexture({size:[1,1],format:"rgba8unorm",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});return w.queue.writeTexture({texture:e},new Uint8Array([255,255,255,255]),{bytesPerRow:4},[1,1]),e}let ct=Ve(),Qt=new Uint8ClampedArray([255,255,255,255]),It=1,St=1;const Oe=w.createSampler({magFilter:"linear",minFilter:"linear",addressModeU:"repeat",addressModeV:"repeat"});function Jt(){return w.createBindGroup({layout:kt.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:Ht}},{binding:1,resource:Oe},{binding:2,resource:ct.createView()}]})}let Kt=Jt();async function ze(e){const t=await createImageBitmap(e);ct.destroy(),ct=w.createTexture({size:[t.width,t.height],format:"rgba8unorm",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT}),w.queue.copyExternalImageToTexture({source:t},{texture:ct},[t.width,t.height]);const o=document.createElement("canvas");o.width=t.width,o.height=t.height;const n=o.getContext("2d");n.drawImage(t,0,0),Qt=n.getImageData(0,0,t.width,t.height).data,It=t.width,St=t.height,t.close(),Kt=Jt(),console.log(`Texture loaded: ${It}×${St}`)}const Ae=`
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
`,Rt=w.createShaderModule({label:"Blit Shader",code:Ae}),Fe=w.createSampler({magFilter:"nearest",minFilter:"nearest"}),jt=w.createRenderPipeline({label:"Blit Pipeline",layout:"auto",vertex:{module:Rt,entryPoint:"vs"},fragment:{module:Rt,entryPoint:"fs",targets:[{format:rt}]},primitive:{topology:"triangle-list"}}),Re=`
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
`,Dt=w.createShaderModule({label:"Wireframe Shader",code:Re}),te=w.createRenderPipeline({label:"Wireframe Pipeline",layout:"auto",vertex:{module:Dt,entryPoint:"vs",buffers:[{arrayStride:32,attributes:[{shaderLocation:0,offset:0,format:"float32x3"}]}]},fragment:{module:Dt,entryPoint:"fs",targets:[{format:rt}]},primitive:{topology:"line-list"},depthStencil:{format:"depth24plus",depthWriteEnabled:!1,depthCompare:"less-equal"}}),je=`
  struct Uniforms { mvp: mat4x4<f32> };
  @group(0) @binding(0) var<uniform> u: Uniforms;
  @vertex
  fn vs(@location(0) pos: vec3<f32>) -> @builtin(position) vec4<f32> {
    return u.mvp * vec4<f32>(pos, 1.0);
  }
  @fragment fn fs() {}
`,De=w.createShaderModule({label:"DepthOnly Shader",code:je}),Gt=w.createRenderPipeline({label:"DepthOnly Pipeline",layout:"auto",vertex:{module:De,entryPoint:"vs",buffers:[{arrayStride:32,attributes:[{shaderLocation:0,offset:0,format:"float32x3"}]}]},primitive:{topology:"triangle-list",cullMode:"none"},depthStencil:{format:"depth24plus",depthWriteEnabled:!0,depthCompare:"less"}}),Et=w.createBuffer({size:64,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),Ge=w.createBindGroup({layout:te.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:Et}}]});function Bt(e){const t=e/3|0,o=new Uint32Array(t*6);for(let r=0;r<t;r++){const i=r*3,s=r*6;o[s+0]=i+0,o[s+1]=i+1,o[s+2]=i+1,o[s+3]=i+2,o[s+4]=i+2,o[s+5]=i+0}const n=w.createBuffer({size:o.byteLength,usage:GPUBufferUsage.INDEX|GPUBufferUsage.COPY_DST});return w.queue.writeBuffer(n,0,o),{buf:n,count:o.length}}let{buf:K,count:Tt}=Bt(Z);pe(e=>{Ct=e,$.destroy(),{buf:$,count:Z}=Lt(e),K.destroy(),{buf:K,count:Tt}=Bt(Z)},e=>{Nt=e,X=he(e),Ct="obj",$.destroy(),{buf:$,count:Z}=Lt("obj"),K.destroy(),{buf:K,count:Tt}=Bt(Z),nt.reset(),console.log(`OBJ loaded: ${e.numTriangles} triangles, ${e.vertices.length} vertices
  Bounds: min=[${X.min.map(t=>t.toFixed(2))}] max=[${X.max.map(t=>t.toFixed(2))}]
  Center: [${X.center.map(t=>t.toFixed(2))}]  Size: [${X.size.map(t=>t.toFixed(2))}]`)},e=>{$t=e,O.style.display=e?"none":"block",j.style.display=e?"block":"none"},e=>{ze(e)});performance.now();const We=performance.now();function ee(e){const t=(e-We)/1e3,o=window.innerWidth/window.innerHeight,n=nt.fov*Math.PI/180,s=E.perspective(n,o,.1,500),c=nt.getViewMatrix(),d=Te(),a=E.normalMatrix(d),m=E.multiply(E.multiply(s,c),d);let u=x.lightX,f=x.lightY,g=x.lightZ;x.autoRotLight&&(u=Math.cos(t*.8)*4.5,g=Math.sin(t*.8)*4.5,ge(u,g));const[v,l,p]=zt(x.objectColor),[h,B,V]=zt(x.lightColor),L=nt.getCameraWorldPos();if($t&&H){const b={lightPos:[u,f,g],lightColor:[h,B,V],camPos:L,objectColor:[v,l,p],ambient:x.ambient,diffuse:x.diffuse,specular:x.specular,shininess:x.shininess,modelId:x.modelId,wireframe:x.wireframe,texPixels:Qt,texW:It,texH:St};H.clear(.08,.08,.12),Ie(H,Mt,Mt.length/8,m,d,a,b);const T=x.showNormals?H.normalToImageData():H.toImageData();Ee.putImageData(T,0,0)}else{P.set(m,0),P.set(d,16),P.set(a,32),P[48]=u,P[49]=f,P[50]=g,P[51]=0,P[52]=h,P[53]=B,P[54]=V,P[55]=0,P[56]=x.ambient,P[57]=x.diffuse,P[58]=x.specular,P[59]=x.shininess,P[60]=L[0],P[61]=L[1],P[62]=L[2],Ue[63]=x.modelId,P[64]=v,P[65]=l,P[66]=p,P[67]=t,w.queue.writeBuffer(Ht,0,Ut);const b=w.createCommandEncoder(),T=Yt.getCurrentTexture().createView(),U=b.beginRenderPass({colorAttachments:[{view:x.showNormals?w.createTexture({size:[O.width,O.height],format:rt,usage:GPUTextureUsage.RENDER_ATTACHMENT}).createView():T,clearValue:{r:.08,g:.08,b:.12,a:1},loadOp:"clear",storeOp:"store"},{view:dt.createView(),clearValue:{r:.5,g:.5,b:.5,a:1},loadOp:"clear",storeOp:"store"}],depthStencilAttachment:{view:et.createView(),depthClearValue:1,depthLoadOp:"clear",depthStoreOp:"store"}});if(U.setPipeline(kt),U.setBindGroup(0,Kt),U.setVertexBuffer(0,$),U.draw(Z),U.end(),x.wireframe){w.queue.writeBuffer(Et,0,m.buffer);const z=w.createBindGroup({layout:Gt.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:Et}}]}),I=b.beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:et.createView(),depthClearValue:1,depthLoadOp:"clear",depthStoreOp:"store"}});I.setPipeline(Gt),I.setBindGroup(0,z),I.setVertexBuffer(0,$),I.draw(Z),I.end();const C=b.beginRenderPass({colorAttachments:[{view:T,loadOp:"clear",storeOp:"store",clearValue:{r:.08,g:.08,b:.12,a:1}}],depthStencilAttachment:{view:et.createView(),depthLoadOp:"load",depthStoreOp:"store"}});C.setPipeline(te),C.setBindGroup(0,Ge),C.setVertexBuffer(0,$),C.setIndexBuffer(K,"uint32"),C.drawIndexed(Tt),C.end()}if(x.showNormals){const z=w.createBindGroup({layout:jt.getBindGroupLayout(0),entries:[{binding:0,resource:dt.createView()},{binding:1,resource:Fe}]}),I=b.beginRenderPass({colorAttachments:[{view:T,loadOp:"clear",storeOp:"store",clearValue:{r:0,g:0,b:0,a:1}}]});I.setPipeline(jt),I.setBindGroup(0,z),I.draw(3),I.end()}w.queue.submit([b.finish()])}requestAnimationFrame(ee)}requestAnimationFrame(ee);
