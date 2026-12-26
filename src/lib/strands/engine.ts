import {
  BufferAttribute,
  Color,
  DataTexture,
  FloatType,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  BufferGeometry,
  Camera,
  LineSegments,
  Mesh,
  RawShaderMaterial,
  RGBAFormat,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  CustomBlending,
  AddEquation,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from "three";
import { gsap } from "gsap";
import { fragment, gridFragment, gridVertex, vertex } from "./shader";
import { TRACE, type Frame, type Grid, type Shape } from "./shapes";

/** One drawing, tied to the element it belongs to so that it scrolls with the page. */
export type Keyframe = {
  key: string;
  anchor: HTMLElement;
  build: (grid: Grid, frame: Frame) => Shape;
  /** The drawing area inside the anchor. Defaults to the whole anchor. */
  stage?: HTMLElement;
  wave?: number;
  flow?: number;
  /** Hide the drawing below this share of the window, so that it draws as you scroll. */
  drawTo?: number;
  turn?: () => number;
};
/** At scroll position `y`, the page shows keyframe `k`. Between stops it blends. */
export type Stop = { y: number; k: number };
export type Page = { frames: Keyframe[]; stops: (height: number) => Stop[]; opening?: boolean };

type Loaded = { shape: Shape; pos: DataTexture; ink: DataTexture; tween?: gsap.core.Tween };

const isPhone = () => window.innerWidth < 1024;
const token = (name: string) => new Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim()).convertLinearToSRGB();

export class Strands {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new Camera();
  private mesh: Mesh<InstancedBufferGeometry, RawShaderMaterial>;
  private ground: LineSegments<BufferGeometry, RawShaderMaterial>;
  private grid: Grid;
  private page: Page | null = null;
  private loaded: Loaded[] = [];
  private stops: Stop[] = [];
  private hold = { k: -1, amount: 0 };
  private pointer = { x: -999, y: -999, force: 0, speed: 0, moved: 0 };
  private last = "";
  private slow = 0;
  private lost = false;
  private running = false;
  private under: HTMLElement[] = [];
  private quiet: HTMLElement[] = [];
  private onResize = gsap.delayedCall(0.2, () => this.measure()).pause();
  /** 0 is the drawing, 1 is every strand pulled into one line across the screen. */
  line = { v: 0 };
  reveal = { v: 1 };

  constructor(private canvas: HTMLCanvasElement) {
    const phone = isPhone() || window.matchMedia("(pointer: coarse)").matches;
    this.grid = { strands: 54, points: phone ? 256 : 512 };
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
    this.renderer.setClearColor(0x000000, 0);

    const blending = { transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;
    const uniforms = {
      uPosA: { value: null as DataTexture | null },
      uInkA: { value: null as DataTexture | null },
      uPosB: { value: null as DataTexture | null },
      uInkB: { value: null as DataTexture | null },
      uMix: { value: 0 },
      uTime: { value: 0 },
      uLine: { value: 0 },
      uReveal: { value: 1 },
      uSwing: { value: phone ? 14 : 34 },
      uPointer: { value: new Vector2(-999, -999) },
      uPointerForce: { value: 0 },
      uView: { value: new Vector2(1, 1) },
      uGrid: { value: new Vector2(this.grid.points, this.grid.strands) },
      uA: { value: new Vector4() },
      uB: { value: new Vector4() },
      uViewA: { value: new Vector3() },
      uViewB: { value: new Vector3() },
      uWaterline: { value: new Vector2(1e5, 1e5) },
      uPixelRatio: { value: 1 },
      uDrawTo: { value: 1e5 },
      uQuiet: { value: Array.from({ length: 12 }, () => new Vector4(-1e4, -1e4, -1e4, -1e4)) },
      uMist: { value: token("--mist") },
      uPetrol: { value: token("--petrol") },
      uStrand: { value: token("--strand") },
      uTrace: { value: token("--trace") },
      uCost: { value: token("--cost") },
    };
    this.mesh = new Mesh(new InstancedBufferGeometry(), new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: vertex, fragmentShader: fragment, uniforms, ...blending }));
    this.mesh.frustumCulled = false;
    this.buildRibbon();

    const steps = 14;
    const lines: number[] = [];
    for (let i = -steps; i <= steps; i++)
      for (let j = -steps; j < steps; j++) {
        const [a, b, c] = [(i / steps) * 1.5, (j / steps) * 1.5, ((j + 1) / steps) * 1.5];
        lines.push(a, b, a, c, b, a, c, a);
      }
    const g = new BufferGeometry();
    g.setAttribute("aXZ", new BufferAttribute(new Float32Array(lines), 2));
    // three.js sizes a draw from the position attribute.
    g.setAttribute("position", new BufferAttribute(new Float32Array((lines.length / 2) * 3), 3));
    this.ground = new LineSegments(
      g,
      new RawShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: gridVertex,
        fragmentShader: gridFragment,
        uniforms: { uView: uniforms.uView, uGround: { value: new Vector4() }, uCentre: { value: new Vector2() }, uInk: { value: token("--strand") } },
        ...blending,
      }),
    );
    this.ground.frustumCulled = false;
    this.scene.add(this.ground, this.mesh);

    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lost = true;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.lost = false;
      this.measure();
    });
  }

  private buildRibbon() {
    const { strands, points } = this.grid;
    const at = new Float32Array(points * 4);
    const index = new Uint16Array((points - 1) * 6);
    for (let j = 0; j < points; j++) {
      at.set([j, -1, j, 1], j * 4);
      if (j < points - 1) index.set([j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 2, j * 2 + 1, j * 2 + 3], j * 6);
    }
    const ids = [...Array(strands).keys()].filter((i) => i !== TRACE).concat(TRACE);
    const g = new InstancedBufferGeometry();
    g.setAttribute("aAt", new BufferAttribute(at, 2));
    g.setIndex(new BufferAttribute(index, 1));
    g.setAttribute("aId", new InstancedBufferAttribute(new Float32Array(ids), 1));
    g.instanceCount = strands;
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    this.mesh.material.uniforms.uGrid.value.set(points, strands);
  }

  start() {
    if (this.running) return;
    this.running = true;
    gsap.ticker.add(this.tick);
    window.addEventListener("resize", this.resized);
    window.addEventListener("pointermove", this.moved, { passive: true });
  }

  stop() {
    this.running = false;
    gsap.ticker.remove(this.tick);
    window.removeEventListener("resize", this.resized);
    window.removeEventListener("pointermove", this.moved);
    this.onResize.pause();
    this.clear();
  }

  dispose() {
    this.stop();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.renderer.dispose();
  }

  private clear() {
    for (const l of this.loaded) {
      l.tween?.kill();
      l.pos.dispose();
      l.ink.dispose();
    }
    this.loaded = [];
  }

  setPage(page: Page | null) {
    this.page = page;
    this.hold = { k: -1, amount: 0 };
    this.measure();
  }

  private resized = () => this.onResize.restart(true);

  private moved = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    this.pointer.moved = Math.min(1, this.pointer.moved + Math.hypot(e.clientX - this.pointer.x, e.clientY - this.pointer.y) / 90);
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
  };

  private frame(k: Keyframe): Frame {
    const a = k.anchor.getBoundingClientRect();
    const s = (k.stage ?? k.anchor).getBoundingClientRect();
    return { W: window.innerWidth, H: k.anchor.offsetHeight, stage: { x: s.left, y: s.top - a.top, w: s.width, h: s.height }, phone: isPhone() };
  }

  /** Read the layout again and redraw every shape for it. */
  measure() {
    const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
    const ratio = Math.min(window.devicePixelRatio, this.slow > 1 ? 1 : 1.5);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    const u = this.mesh.material.uniforms;
    u.uView.value.set(w, h);
    u.uPixelRatio.value = ratio;
    this.clear();
    this.last = "";
    if (!this.page) return;
    this.loaded = this.page.frames.map((k) => {
      const shape = k.build(this.grid, this.frame(k));
      const make = (data: Float32Array) => {
        const t = new DataTexture(data as Float32Array<ArrayBuffer>, this.grid.points, this.grid.strands, RGBAFormat, FloatType);
        t.needsUpdate = true;
        return t;
      };
      return { shape, pos: make(shape.pos), ink: make(shape.ink) };
    });
    this.under = [...document.querySelectorAll<HTMLElement>("main [data-under]")];
    this.quiet = [...document.querySelectorAll<HTMLElement>("main [data-quiet]")];
    this.restop();
  }

  /** Work out again which scroll positions show which drawing. */
  restop() {
    let y = -1;
    this.stops = (this.page?.stops(window.innerHeight) ?? []).map((s) => ({ ...s, y: (y = Math.max(y + 1, s.y)) }));
    this.last = "";
  }

  /** Redraw one shape in place, for a button press or an opening panel. */
  reshape(key: string, duration = 0.9) {
    const i = this.page?.frames.findIndex((k) => k.key === key) ?? -1;
    const l = this.loaded[i];
    if (!this.page || !l) return;
    const next = this.page.frames[i].build(this.grid, this.frame(this.page.frames[i]));
    l.tween?.kill();
    l.shape.view = next.view;
    if (!duration) {
      l.shape.pos.set(next.pos);
      l.shape.ink.set(next.ink);
      l.pos.needsUpdate = l.ink.needsUpdate = true;
      this.last = "";
      return;
    }
    const from = { pos: l.shape.pos.slice(), ink: l.shape.ink.slice() };
    const t = { v: 0 };
    l.tween = gsap.to(t, {
      v: 1,
      duration,
      ease: "strand",
      onUpdate: () => {
        for (let n = 0; n < next.pos.length; n++) {
          l.shape.pos[n] = from.pos[n] + (next.pos[n] - from.pos[n]) * t.v;
          l.shape.ink[n] = from.ink[n] + (next.ink[n] - from.ink[n]) * t.v;
        }
        l.pos.needsUpdate = l.ink.needsUpdate = true;
        this.last = "";
      },
    });
  }

  /** Show keyframe `key` early, while the page is still on the one before it. */
  bring(key: string) {
    const k = this.page?.frames.findIndex((f) => f.key === key) ?? -1;
    if (this.hold.k !== k) this.hold = { k, amount: 0 };
    gsap.to(this.hold, { amount: 1, duration: 0.9, ease: "strand", overwrite: true });
  }

  /** The station nearest the pointer, if one is close enough. */
  nearest<T extends { x: number; y: number; z: number }>(key: string, points: T[], x: number, y: number) {
    const i = this.page?.frames.findIndex((f) => f.key === key) ?? -1;
    const view = this.loaded[i]?.shape.view;
    if (!this.page || !view) return null;
    const top = this.page.frames[i].anchor.getBoundingClientRect().top;
    const turn = this.page.frames[i].turn?.() ?? 0;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    let best: (T & { x: number; y: number }) | null = null;
    let near = 26;
    for (const p of points) {
      // The same projection as place() in the shader.
      const [px, py, pz] = [p.x * view.scale, p.y * view.scale, p.z * view.scale];
      const [qx, qz] = [px * c + pz * s, -px * s + pz * c];
      const k = 1500 / (1500 - (qz * Math.cos(0.62) + py * Math.sin(0.62)));
      const sx = view.x + qx * k;
      const sy = view.y + (qz * Math.sin(0.62) - py * Math.cos(0.62)) * k + top;
      const d = Math.hypot(sx - x, sy - y);
      if (d < near) {
        near = d;
        best = { ...p, x: sx, y: sy };
      }
    }
    return best;
  }

  private at(y: number) {
    const s = this.stops;
    if (!s.length) return 0;
    let v = s[s.length - 1].k;
    if (y <= s[0].y) v = s[0].k;
    else
      for (let i = 1; i < s.length; i++)
        if (y < s[i].y) {
          v = s[i - 1].k + ((y - s[i - 1].y) / (s[i].y - s[i - 1].y)) * (s[i].k - s[i - 1].k);
          break;
        }
    const { k, amount } = this.hold;
    if (k > 0 && v > k - 1 && v < k) return Math.max(v, k - 1 + amount);
    if (k > 0 && v === k - 1 && amount > 0) return k - 1 + amount;
    if (v < k - 1 || v > k) this.hold.k = -1;
    return v;
  }

  private tick = (time: number, delta: number) => {
    const { page, loaded } = this;
    if (!page || !loaded.length || this.lost || document.hidden) return;
    const u = this.mesh.material.uniforms;
    const f = this.at(window.scrollY);
    const a = Math.min(loaded.length - 1, Math.floor(f + 1e-4));
    const b = Math.min(loaded.length - 1, a + 1);
    const m = Math.min(1, Math.max(0, f - a));

    // The strands behave like plucked strings: pushed by movement, then a damped spring.
    const p = this.pointer;
    const dt = Math.min(delta, 40) / 1000;
    p.speed += (p.moved - p.force) * 150 * dt;
    p.speed *= Math.exp(-7 * dt);
    p.force += p.speed * dt;
    p.moved *= Math.exp(-2.2 * dt);

    const set = (l: Loaded, k: Keyframe, o: Vector4, v: Vector3) => {
      const top = k.anchor.getBoundingClientRect().top;
      const turn = k.turn?.() ?? 0;
      o.set(top, k.wave ?? 0, k.flow ?? 0, l.shape.view ? 1 : 0);
      if (l.shape.view) v.set(l.shape.view.x, l.shape.view.y, turn);
    };
    set(loaded[a], page.frames[a], u.uA.value, u.uViewA.value);
    set(loaded[b], page.frames[b], u.uB.value, u.uViewB.value);

    const alive = u.uA.value.y + u.uA.value.z + (m > 0 ? u.uB.value.y + u.uB.value.z : 0) > 0 || Math.abs(p.force) > 0.002 || Math.abs(p.speed) > 0.02;
    const state = [f, u.uA.value.x, u.uB.value.x, u.uViewA.value.z, u.uViewB.value.z, this.line.v, this.reveal.v].map((n) => n.toFixed(4)).join();
    if (!alive && state === this.last) return;
    this.last = state;

    u.uPosA.value = loaded[a].pos;
    u.uInkA.value = loaded[a].ink;
    u.uPosB.value = loaded[b].pos;
    u.uInkB.value = loaded[b].ink;
    u.uMix.value = m;
    u.uTime.value = time;
    u.uLine.value = this.line.v;
    u.uReveal.value = this.reveal.v;
    u.uPointer.value.set(p.x, p.y);
    u.uPointerForce.value = p.force;
    const H = u.uView.value.y;
    const draw = (k: Keyframe) => (k.drawTo ? k.drawTo * H : H * 1.6);
    const end = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
    u.uDrawTo.value = this.line.v > 0 || end ? 1e5 : draw(page.frames[a]) * (1 - m) + draw(page.frames[b]) * m;

    let top = 1e5;
    let bottom = -1e5;
    for (const el of this.under) {
      const r = el.getBoundingClientRect();
      top = Math.min(top, r.top);
      bottom = Math.max(bottom, r.bottom);
    }
    u.uWaterline.value.set(top, bottom);

    let q = 0;
    const rects = u.uQuiet.value as Vector4[];
    for (const el of this.quiet) {
      if (q === rects.length) break;
      const r = el.getBoundingClientRect();
      if (r.bottom > 0 && r.top < H && r.width && el.checkVisibility?.({ visibilityProperty: true }) !== false) rects[q++].set(r.left - 10, r.top - 8, r.right + 10, r.bottom + 8);
    }
    while (q < rects.length) rects[q++].set(-1e4, -1e4, -1e4, -1e4);

    const solid = u.uB.value.w > 0.5 ? m : 0;
    const flat = u.uA.value.w > 0.5 ? 1 - m : 0;
    const strength = Math.max(solid, flat) * (1 - this.line.v);
    this.ground.visible = strength > 0.01;
    if (this.ground.visible) {
      const use = solid > flat ? { o: u.uB.value, v: u.uViewB.value, l: loaded[b] } : { o: u.uA.value, v: u.uViewA.value, l: loaded[a] };
      const g = this.ground.material.uniforms;
      g.uGround.value.set(use.o.x, use.l.shape.view!.scale, use.v.z, 0.16 * strength);
      g.uCentre.value.set(use.v.x, use.v.y);
      g.uInk.value = top < H && bottom > 0 ? u.uStrand.value : u.uPetrol.value;
    }
    this.renderer.render(this.scene, this.camera);
    this.watch(delta);
  };

  /** If frames stay slow for about a second, draw fewer points, then fewer pixels. */
  private late = 0;
  private watch(delta: number) {
    this.late = delta > 30 && delta < 400 ? this.late + delta : Math.max(0, this.late - delta * 2);
    if (this.late < 1200 || this.slow > 1) return;
    this.late = 0;
    this.slow++;
    if (this.slow === 1) {
      this.grid = { ...this.grid, points: Math.max(128, this.grid.points / 2) };
      this.buildRibbon();
    }
    gsap.delayedCall(0, () => this.measure());
  }
}
