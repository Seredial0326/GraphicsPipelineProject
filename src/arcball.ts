import type { Mat4, Vec3 } from "./math";
import { mat4 } from "./math";

export type Quat = [number, number, number, number];

export function quatIdentity(): Quat {
  return [1, 0, 0, 0];
}

export function quatMultiply(a: Quat, b: Quat): Quat {
  return [
    a[0]*b[0] - a[1]*b[1] - a[2]*b[2] - a[3]*b[3],
    a[0]*b[1] + a[1]*b[0] + a[2]*b[3] - a[3]*b[2],
    a[0]*b[2] - a[1]*b[3] + a[2]*b[0] + a[3]*b[1],
    a[0]*b[3] + a[1]*b[2] - a[2]*b[1] + a[3]*b[0],
  ];
}

export function quatNormalize(q: Quat): Quat {
  const len = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0]/len, q[1]/len, q[2]/len, q[3]/len];
}

export function quatToMatrix(q: Quat): Mat4 {
  const [w, x, y, z] = q;
  const m = new Float32Array(16);

  m[0]  = 1 - 2*(y*y + z*z);
  m[1]  =     2*(x*y + w*z);
  m[2]  =     2*(x*z - w*y);
  m[3]  = 0;

  m[4]  =     2*(x*y - w*z);
  m[5]  = 1 - 2*(x*x + z*z);
  m[6]  =     2*(y*z + w*x);
  m[7]  = 0;

  m[8]  =     2*(x*z + w*y);
  m[9]  =     2*(y*z - w*x);
  m[10] = 1 - 2*(x*x + y*y);
  m[11] = 0;

  m[12] = 0;  m[13] = 0;  m[14] = 0;  m[15] = 1;
  return m;
}

export class Arcball {
  private currentQuat: Quat = quatIdentity();
  private dragQuat: Quat = quatIdentity();
  private dragging = false;
  private startVec: Vec3 = [0, 0, 1];

  private _distance = 5.0;
  private minDist = 0.5;
  private maxDist = 50.0;
  private _fov = 60;
  private minFov = 5;
  private maxFov = 120;

  private panOffset: Vec3 = [0, 0, 0];
  private panStart: [number, number] = [0, 0];
  private panning = false;

  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bindEvents();
  }

  get distance(): number { return this._distance; }
  get fov(): number { return this._fov; }

  getRotation(): Quat {
    if (this.dragging) {
      return quatNormalize(quatMultiply(this.dragQuat, this.currentQuat));
    }
    return this.currentQuat;
  }

  getRotationMatrix(): Mat4 {
    return quatToMatrix(this.getRotation());
  }

  getViewMatrix(): Mat4 {
    const eye: Vec3 = [this.panOffset[0], this.panOffset[1], this._distance];
    const target: Vec3 = [this.panOffset[0], this.panOffset[1], 0];
    return mat4.lookAt(eye, target, [0, 1, 0]);
  }

  getCameraWorldPos(): Vec3 {
    return [this.panOffset[0], this.panOffset[1], this._distance];
  }

  reset(): void {
    this.currentQuat = quatIdentity();
    this.dragQuat = quatIdentity();
    this._distance = 5.0;
    this._fov = 60;
    this.panOffset = [0, 0, 0];
  }

  private projectToSphere(screenX: number, screenY: number): Vec3 {
    const rect = this.canvas.getBoundingClientRect();

    const x =  (2 * (screenX - rect.left) / rect.width  - 1);
    const y = -(2 * (screenY - rect.top)  / rect.height - 1);

    const r2 = x * x + y * y;

    if (r2 <= 1.0) {
      return [x, y, Math.sqrt(1.0 - r2)];
    } else {
      const r = Math.sqrt(r2);
      return [x / r, y / r, 0];
    }
  }

  private computeRotation(p1: Vec3, p2: Vec3): Quat {
    const cx = p1[1]*p2[2] - p1[2]*p2[1];
    const cy = p1[2]*p2[0] - p1[0]*p2[2];
    const cz = p1[0]*p2[1] - p1[1]*p2[0];

    const dot = p1[0]*p2[0] + p1[1]*p2[1] + p1[2]*p2[2];

    return quatNormalize([dot, cx, cy, cz]);
  }

  private bindEvents(): void {
    const c = this.canvas;

    c.addEventListener("mousedown", (e: MouseEvent) => {
      if (e.button === 0) {
        this.dragging = true;
        this.startVec = this.projectToSphere(e.clientX, e.clientY);
        this.dragQuat = quatIdentity();
      } else if (e.button === 1 || e.button === 2) {
        this.panning = true;
        this.panStart = [e.clientX, e.clientY];
      }
      e.preventDefault();
    });

    c.addEventListener("mousemove", (e: MouseEvent) => {
      if (this.dragging) {
        const currentVec = this.projectToSphere(e.clientX, e.clientY);
        this.dragQuat = this.computeRotation(this.startVec, currentVec);
      }
      if (this.panning) {
        const dx = e.clientX - this.panStart[0];
        const dy = e.clientY - this.panStart[1];

        const panScale = this._distance * 0.002;
        this.panOffset = [
          this.panOffset[0] - dx * panScale,
          this.panOffset[1] + dy * panScale,
          0,
        ];
        this.panStart = [e.clientX, e.clientY];
      }
    });

    const endDrag = () => {
      if (this.dragging) {
        this.currentQuat = quatNormalize(quatMultiply(this.dragQuat, this.currentQuat));
        this.dragQuat = quatIdentity();
        this.dragging = false;
      }
      this.panning = false;
    };
    c.addEventListener("mouseup", endDrag);
    c.addEventListener("mouseleave", endDrag);

    c.addEventListener("wheel", (e: WheelEvent) => {
      e.preventDefault();
      if (e.shiftKey) {
        this._fov = Math.max(this.minFov, Math.min(this.maxFov, this._fov + e.deltaY * 0.05));
      } else {
        const zoomFactor = 1 + e.deltaY * 0.001;
        this._distance = Math.max(this.minDist, Math.min(this.maxDist, this._distance * zoomFactor));
      }
    }, { passive: false });

    c.addEventListener("contextmenu", (e) => e.preventDefault());
  }
}