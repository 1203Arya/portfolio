import * as THREE from "three";
import * as shapes from "./shapes";
import { lineFragment, pointFragment, snowFragment, snowVertex, vertex } from "./shader";

export type ShapeName = Exclude<keyof typeof shapes, "Grid" | "Shape">;
export type Place = {
  /** Centre, in halves of the screen from the middle. */
  x?: number;
  y?: number;
  size?: number;
  tilt?: number;
  turn?: number;
  roll?: number;
  /** Radians a second. */
  spin?: number;
  /** How far it rises, in half screens, for each screen scrolled past its start. */
  rise?: number;
};
export type Stop = {
  shape: ShapeName;
  /** Scroll positions where the shape is complete, and where it starts to change into the next. */
  start: () => number;
  end: () => number;
  wide: Place;
  tall?: Place;
  pulse?: number;
  waves?: number;
  glints?: number;
  light?: number;
};
type Measured = Stop & { a: number; b: number };

const FOV = 38;
const CAMERA = 5.6;

export class Deep {
  born = { v: 0 };
  leave = { v: 0 };
  /** Light left while someone is reading over it. */
  hush = { v: 1 };
  energy = { v: 0.5 };
  turn = { v: 0 };
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 30);
  private grid: shapes.Grid;
  private made = new Map<ShapeName, Float32Array>();
  private from: THREE.BufferAttribute;
  private to: THREE.BufferAttribute;
  private shown: [string, string] = ["", ""];
  private uniforms;
  private snow: THREE.ShaderMaterial;
  private stops: Measured[] = [];
  private raf = 0;
  private last = 0;
  private time = 0;
  private wide = true;
  private goal = new THREE.Vector3();
  private lean = new THREE.Vector2();
  private slow = 0;
  private ratio = 1;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance" });
    this.renderer.setClearColor(0, 0);
    const small = window.innerWidth < 1000;
    const n = small ? 230 : 460;
    const m = small ? 110 : 150;
    const gold = small ? 46 : 58;
    this.grid = { n, m, trace: (i) => i % gold === 20 };

    const strand = new Float32Array(n * m * 4);
    const lines = new Uint32Array(n * (m - 1) * 2);
    const dots: number[] = [];
    for (let i = 0, c = 0; i < n; i++) {
      const r = Math.abs(Math.sin(i * 91.7) * 4375.85) % 1;
      const r2 = Math.abs(Math.sin(i * 47.3 + 2) * 9631.1) % 1;
      for (let j = 0; j < m; j++) {
        const v = i * m + j;
        strand.set([j / (m - 1), r, this.grid.trace(i) ? 1 : 0, r2], v * 4);
        if (j < m - 1) {
          lines[c++] = v;
          lines[c++] = v + 1;
        }
        if ((j + i) % 3 === 0) dots.push(v);
      }
    }
    this.from = new THREE.BufferAttribute(new Float32Array(n * m * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.to = new THREE.BufferAttribute(new Float32Array(n * m * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const shared = new THREE.BufferAttribute(strand, 4);
    const geometry = (index: THREE.BufferAttribute) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("from", this.from);
      g.setAttribute("to", this.to);
      g.setAttribute("strand", shared);
      g.setIndex(index);
      return g;
    };
    this.uniforms = {
      fromPlace: { value: new THREE.Matrix4() },
      toPlace: { value: new THREE.Matrix4() },
      fromLife: { value: new THREE.Vector4() },
      toLife: { value: new THREE.Vector4() },
      k: { value: 0 },
      time: { value: 0 },
      born: { value: 0 },
      leave: { value: 0 },
      energy: { value: 0.5 },
      dpr: { value: 1 },
      pointer: { value: new THREE.Vector3() },
    };
    const material = (fragmentShader: string, strength: number) =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader,
        uniforms: { ...this.uniforms, strength: { value: strength } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
      });
    const web = new THREE.LineSegments(geometry(new THREE.BufferAttribute(lines, 1)), material(lineFragment, small ? 0.42 : 0.33));
    const beads = new THREE.Points(geometry(new THREE.BufferAttribute(new Uint32Array(dots), 1)), material(pointFragment, 0.36));

    const flakes = small ? 90 : 220;
    const at = new Float32Array(flakes * 3).map((_, i) => (i % 3 === 2 ? Math.random() * 6 - 2.5 : Math.random() * 8 - 4));
    const cloud = new THREE.BufferGeometry();
    cloud.setAttribute("position3", new THREE.BufferAttribute(at, 3));
    cloud.setDrawRange(0, flakes);
    this.snow = new THREE.ShaderMaterial({
      vertexShader: snowVertex,
      fragmentShader: snowFragment,
      uniforms: { time: this.uniforms.time, dpr: this.uniforms.dpr, drift: { value: 0 } },
      transparent: true,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });
    const falling = new THREE.Points(cloud, this.snow);
    for (const o of [falling, web, beads]) {
      o.frustumCulled = false;
      this.scene.add(o);
    }
    this.camera.position.z = CAMERA;
    this.resize();
    window.addEventListener("resize", this.resize);
    window.addEventListener("pointermove", this.move, { passive: true });
    document.addEventListener("visibilitychange", this.visible);
  }

  setPage(stops: Stop[] | null) {
    this.stops = (stops ?? []).map((s) => ({ ...s, a: 0, b: 0 }));
    this.measure();
  }

  measure() {
    for (const s of this.stops) {
      s.a = s.start();
      s.b = Math.max(s.a, s.end());
    }
  }

  /** The visitor's answer at the gate: the strands go through, or turn away. */
  answer(to: "approve" | "deny") {
    if (this.answered === to) return;
    const last = this.answered;
    this.answered = to;
    this.pour = { from: last, k: 0 };
  }
  private answered: "approve" | "deny" = "approve";
  private pour: { from: "approve" | "deny"; k: number } | null = null;

  start() {
    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("pointermove", this.move);
    document.removeEventListener("visibilitychange", this.visible);
    this.scene.traverse((o) => {
      if (o instanceof THREE.LineSegments || o instanceof THREE.Points) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private visible = () => (document.hidden ? cancelAnimationFrame(this.raf) : this.start());

  private resize = () => {
    const { innerWidth: w, innerHeight: h } = window;
    // Phones change height as their toolbars slide away. Keep the drawing still then.
    if (this.canvas.width && this.wide === w >= 1000 && Math.abs(this.canvas.clientWidth - w) < 2 && Math.abs(this.size.y - h) < 140 && this.size.x === w) return;
    this.size.set(w, h);
    this.wide = w >= 1000;
    this.scale(Math.min(window.devicePixelRatio, this.wide ? 1.75 : 2));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.measure();
  };
  private size = new THREE.Vector2();

  private scale(ratio: number) {
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.size.x, this.size.y, false);
    this.uniforms.dpr.value = ratio;
  }

  private move = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const t = Math.tan((FOV * Math.PI) / 360);
    this.goal.set((e.clientX / this.size.x) * 2 - 1, 1 - (e.clientY / this.size.y) * 2, 1);
    this.goal.x *= t * this.camera.aspect;
    this.goal.y *= t;
  };

  private points(name: ShapeName) {
    let p = this.made.get(name);
    if (!p) this.made.set(name, (p = shapes[name](this.grid)));
    return p;
  }

  private place(s: Measured, y: number, into: THREE.Matrix4, life: THREE.Vector4) {
    const p = { ...s.wide, ...(this.wide ? undefined : s.tall) };
    const halfH = Math.tan((FOV * Math.PI) / 360) * CAMERA;
    const halfW = halfH * this.camera.aspect;
    const past = Math.max(-1, Math.min(4, (y - s.a) / this.size.y));
    const position = new THREE.Vector3((p.x ?? 0) * halfW, ((p.y ?? 0) + past * (p.rise ?? 0)) * halfH, 0);
    const turn = (p.turn ?? 0) + (p.spin ?? 0) * this.time + (s.shape === "network" ? this.turn.v : 0) + this.lean.x * 0.25;
    const q = new THREE.Quaternion()
      .setFromEuler(new THREE.Euler((p.tilt ?? 0) - this.lean.y * 0.16, 0, p.roll ?? 0))
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn));
    const size = p.size ?? 1;
    into.compose(position, q, new THREE.Vector3(size, size, size));
    life.set(s.pulse ?? 0, s.waves ?? 0, s.glints ?? 1, (s.light ?? 1) * this.hush.v);
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    // Slow machines get fewer pixels before they get fewer frames.
    this.slow = now - this.last > 30 ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow > 24 && this.ratio > 0.8) {
      this.slow = 0;
      this.scale(Math.max(0.75, this.ratio * 0.78));
    }
    this.last = now;
    this.time += dt;
    const u = this.uniforms;
    u.time.value = this.time;
    u.born.value = this.born.v;
    u.leave.value = this.leave.v;
    u.energy.value = this.energy.v;
    const soft = 1 - Math.exp(-dt * 7);
    u.pointer.value.lerp(this.goal, soft);
    this.lean.lerp(new THREE.Vector2(this.goal.x, this.goal.y), 1 - Math.exp(-dt * 2.5));
    const y = window.scrollY;
    this.snow.uniforms.drift.value = (y / this.size.y) * 0.35;

    if (!this.stops.length) return this.renderer.clear();
    let i = 0;
    while (i < this.stops.length - 1 && y > this.stops[i + 1].a) i++;
    const a = this.stops[i];
    const b = this.stops[Math.min(i + 1, this.stops.length - 1)];
    let k = a === b ? 0 : Math.max(0, Math.min(1, (y - a.b) / Math.max(1, b.a - a.b)));
    const standing = (n: ShapeName) => (n === "approve" ? this.answered : n);
    const named: [ShapeName, ShapeName] = [standing(a.shape), standing(b.shape)];
    let c = b;
    if (this.pour) {
      this.pour.k += dt / 1.1;
      if (this.pour.k >= 1 || a.shape !== "approve" || k > 0) this.pour = null;
      else {
        named[0] = this.pour.from;
        named[1] = this.answered;
        c = a;
        k = this.pour.k;
      }
    }
    for (const [slot, attribute] of [this.from, this.to].entries()) {
      if (this.shown[slot] === named[slot]) continue;
      this.shown[slot] = named[slot];
      attribute.array.set(this.points(named[slot]));
      attribute.needsUpdate = true;
    }
    this.place(a, y, u.fromPlace.value, u.fromLife.value);
    this.place(c, y, u.toPlace.value, u.toLife.value);
    u.k.value = k;
    this.renderer.render(this.scene, this.camera);
  };
}
