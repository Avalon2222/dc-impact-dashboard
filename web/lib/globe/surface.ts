import type { CustomLayerInterface, CustomRenderMethodInput, Map as MlMap } from "maplibre-gl";
import { rampAt } from "../lenses";
import { sphere, subsolar } from "../sun";
import { bitmap, invert, ProgramCache, setProjection, texture } from "./gl";

type GL = WebGL2RenderingContext;
const NX = 192;
const NY = 128;

/** Kisi yang menutup seluruh bola, termasuk dua tutup kutubnya. */
function mesh(): { v: Float32Array; i: Uint16Array } {
  const v: number[] = [];
  const idx: number[] = [];
  for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) v.push(x / NX, y / NY, 0);
  const w = NX + 1;
  for (let y = 0; y < NY; y++)
    for (let x = 0; x < NX; x++) {
      const a = y * w + x;
      idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  for (const [row, raw, py] of [[0, -32768, -0.3], [NY, 32767, 1.3]] as const) {
    const base = v.length / 3;
    for (let x = 0; x <= NX; x++) v.push(x / NX, py, raw);
    for (let x = 0; x < NX; x++) idx.push(row * w + x, base + x, row * w + x + 1);
  }
  return { v: new Float32Array(v), i: new Uint16Array(idx) };
}

const VERT = `
in vec3 a_pos;
out vec2 v_m;
void main() {
  v_m = a_pos.xy;
  gl_Position = projectTile(a_pos.xy, vec2(0.0, a_pos.z));
}`;

const LATLON = `
const float PI = 3.141592653589793;
vec2 lonlat(vec2 m) { return vec2(m.x * 2.0 * PI - PI, atan(sinh(PI * (1.0 - 2.0 * m.y)))); }
vec3 ball(vec2 p) { float c = cos(p.y); return vec3(sin(p.x) * c, sin(p.y), cos(p.x) * c); }`;

const FIELD = `
uniform highp sampler2D u_grid;
uniform sampler2D u_ramp;
uniform vec4 u_map; // lo, hi, gamma, alpha
in vec2 v_m;
out vec4 color;
${LATLON}
void main() {
  vec2 p = lonlat(v_m);
  ivec2 size = textureSize(u_grid, 0);
  vec2 uv = vec2(p.x / (2.0 * PI) + 0.5, 0.5 - p.y / PI) * vec2(size) - 0.5;
  ivec2 b = ivec2(floor(uv));
  vec2 f = uv - vec2(b);
  float sum = 0.0, w = 0.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    ivec2 q = ivec2((b.x + i + size.x) % size.x, clamp(b.y + j, 0, size.y - 1));
    float v = texelFetch(u_grid, q, 0).r * 255.0;
    float k = (i == 0 ? 1.0 - f.x : f.x) * (j == 0 ? 1.0 - f.y : f.y);
    if (v < 254.5) { sum += v * k; w += k; }
  }
  if (w < 0.02) discard;
  float t = clamp((sum / w - u_map.x) / (u_map.y - u_map.x), 0.0, 1.0);
  t = pow(t, u_map.z);
  float a = u_map.w * smoothstep(0.25, 0.75, w);
  color = vec4(texture(u_ramp, vec2(t, 0.5)).rgb * a, a);
}`;

const SUIT = `
uniform sampler2D u_a, u_b, u_c, u_ramp, u_land;
uniform float u_w[6];
uniform float u_alpha;
in vec2 v_m;
out vec4 color;
${LATLON}
void main() {
  vec2 p = lonlat(v_m);
  vec2 uv = vec2(p.x / (2.0 * PI) + 0.5, 0.5 - p.y / PI);
  // Garis pantainya dari medan jarak, jadi tetap tajam walau nilainya sendiri berupa kisi kasar.
  float shore = texture(u_land, uv).r - 0.5;
  float soft = clamp(fwidth(shore), 0.012, 0.25);
  float land = smoothstep(-soft, soft, shore);
  vec3 sea = vec3(0.043, 0.169, 0.208);
  float sa = u_alpha * 0.9;
  if (land < 0.004) { color = vec4(sea * sa, sa); return; }
  // Hanya sel darat yang dirata-ratakan, supaya nilainya sampai ke tepi pantai.
  ivec2 size = textureSize(u_c, 0);
  vec2 g = uv * vec2(size);
  ivec2 at = ivec2(floor(g));
  vec3 a = vec3(0.0), b = vec3(0.0), c = vec3(0.0);
  float n = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 q = ivec2((at.x + i + size.x) % size.x, clamp(at.y + j, 0, size.y - 1));
    vec3 cc = texelFetch(u_c, q, 0).rgb;
    if (cc.b < 0.5) continue;
    vec2 d = vec2(at + ivec2(i, j)) + 0.5 - g;
    float k = max(0.0, 1.0 - dot(d, d) / 2.25);
    k *= k;
    a += texelFetch(u_a, q, 0).rgb * k;
    b += texelFetch(u_b, q, 0).rgb * k;
    c += cc * k;
    n += k;
  }
  float known = smoothstep(0.002, 0.06, n);
  if (n > 0.0) { a /= n; b /= n; c /= n; }
  float s[6] = float[6](a.r, b.b, b.g, max(a.g, max(a.b, b.r)), c.r, c.g);
  float sum = 0.0, w = 0.0001;
  for (int i = 0; i < 6; i++) { sum += s[i] * u_w[i]; w += u_w[i]; }
  float good = 1.0 - sum / w;
  float t = clamp((good - 0.32) / 0.5, 0.0, 1.0);
  // Darat tanpa data (Greenland, pulau kecil) dibiarkan gelap, bukan diberi nilai karangan.
  vec3 tone = mix(vec3(0.090, 0.137, 0.137), texture(u_ramp, vec2(t, 0.5)).rgb, known);
  vec4 ground = vec4(tone, 1.0) * u_alpha;
  color = mix(vec4(sea, 1.0) * sa, ground, land);
  color.rgb += vec3(0.42, 0.62, 0.62) * (1.0 - smoothstep(0.0, 1.5, abs(shore) / max(fwidth(shore), 0.004))) * 0.34 * u_alpha;
}`;

const NIGHT = `
uniform sampler2D u_lights;
uniform vec3 u_sun;
uniform vec2 u_mix; // kuatnya malam, kuatnya lampu
in vec2 v_m;
out vec4 color;
${LATLON}
void main() {
  vec3 n = ball(lonlat(v_m));
  float d = dot(n, u_sun);
  float dark = smoothstep(0.10, -0.20, d);
  float dusk = exp(-pow((d + 0.02) / 0.09, 2.0));
  float a = dark * u_mix.x;
  vec3 shade = vec3(0.016, 0.040, 0.058) * a;
  float l = v_m.y > 0.0 && v_m.y < 1.0 ? texture(u_lights, v_m).r : 0.0;
  vec3 lamp = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.90, 0.72), l) * pow(l, 1.15) * 1.25;
  color = vec4(shade + lamp * dark * u_mix.y + vec3(0.30, 0.13, 0.05) * dusk * 0.16 * u_mix.x, a);
}`;

const HALO_VERT = `
in vec2 a_pos;
out vec2 v_p;
void main() { v_p = a_pos; gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const HALO = `
uniform mat4 u_inv;
uniform vec3 u_sun;
uniform vec3 u_eye;
uniform vec4 u_tint; // warna, kekuatan
uniform float u_paper; // 1 = latar terang
in vec2 v_p;
out vec4 color;
void main() {
  vec4 q = u_inv * vec4(v_p, 0.5, 1.0);
  vec3 dir = normalize(q.xyz / q.w - u_eye);
  float along = -dot(u_eye, dir);
  vec3 near = u_eye + dir * along;
  float d = length(near);
  vec3 n = near / d;
  float lit = smoothstep(-0.45, 0.55, dot(n, u_sun));
  float outer = d > 1.0 ? exp(-(d - 1.0) * 26.0) : 0.0;
  float inner = d <= 1.0 ? pow(d, 26.0) * 0.55 : 0.0;
  float g = (outer * 0.75 + inner) * mix(0.18, 1.0, lit) * u_tint.a;
  g += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0 * step(0.004, g); // derau halus supaya tidak bergaris
  // Di latar terang cahaya langit digambar sebagai lapisan tipis, bukan cahaya tambahan.
  color = vec4(u_tint.rgb * g, g * mix(0.35, 1.0, u_paper));
}`;

export type FieldLook = { src: string; ramp: string[]; lo: number; hi: number; gamma: number; alpha: number };

abstract class Base implements CustomLayerInterface {
  type = "custom" as const;
  renderingMode = "2d" as const;
  protected map!: MlMap;
  protected gl!: GL;
  protected vao: WebGLVertexArrayObject | null = null;
  protected count = 0;
  constructor(public id: string) {}

  onAdd(map: MlMap, gl: GL) {
    this.map = map;
    this.gl = gl;
    const m = mesh();
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.count = m.i.length;
  }

  protected draw() {
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.STENCIL_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
  }

  abstract render(gl: GL, args: CustomRenderMethodInput): void;
}

type Loaded = { grid: WebGLTexture; ramp: WebGLTexture; look: FieldLook };

/** Bidang data di permukaan bumi, berganti dengan pudar halus. */
export class FieldLayer extends Base {
  private prog = new ProgramCache(VERT, FIELD, ["a_pos"]);
  private suit = new ProgramCache(VERT, SUIT, ["a_pos"]);
  private grids = new Map<string, Promise<WebGLTexture>>();
  private now: Loaded | null = null;
  private old: Loaded | null = null;
  private since = 0;
  private wanted = "";
  get active() {
    return this.wanted !== "";
  }
  private suitTex: { a: WebGLTexture; b: WebGLTexture; c: WebGLTexture; ramp: WebGLTexture; land: WebGLTexture } | null = null;
  weights: number[] | null = null;
  onError: (src: string) => void = () => {};

  private rampTexture(ramp: string[]) {
    const data = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) data.set([...rampAt(ramp, i / 255), 255], i * 4);
    return texture(this.gl, { w: 256, h: 1, data });
  }

  private grid(src: string): Promise<WebGLTexture> {
    let g = this.grids.get(src);
    if (!g) {
      g = bitmap(src).then((b) => {
        const t = texture(this.gl, b, { internal: this.gl.R8, format: this.gl.RED, linear: false });
        b.close();
        return t;
      });
      g.catch(() => this.grids.delete(src));
      this.grids.set(src, g);
    }
    return g;
  }

  async show(look: FieldLook | null) {
    const key = look ? look.src + look.ramp.join() : "";
    if (key === this.wanted) return;
    this.wanted = key;
    if (!look) {
      this.old = this.now;
      this.now = null;
      this.since = performance.now();
      this.map.triggerRepaint();
      return;
    }
    try {
      const grid = await this.grid(look.src);
      if (this.wanted !== key) return;
      this.old = this.now;
      this.now = { grid, ramp: this.rampTexture(look.ramp), look };
      this.since = performance.now();
      this.map.triggerRepaint();
    } catch {
      if (this.wanted === key) {
        this.wanted = "";
        this.onError(look.src);
      }
    }
  }

  async showSuitability(weights: number[] | null, ramp: string[]) {
    this.weights = weights;
    if (weights && !this.suitTex) {
      const [a, b, c, land] = await Promise.all(["siting-a", "siting-b", "siting-c", "land"].map((n) => bitmap(`/data/grid/${n}.png`)));
      const make = (x: ImageBitmap) => texture(this.gl, x);
      this.suitTex = { a: make(a), b: make(b), c: make(c), ramp: this.rampTexture(ramp), land: texture(this.gl, land, { internal: this.gl.R8, format: this.gl.RED, mip: true, repeatX: true }) };
    }
    this.map.triggerRepaint();
  }

  render(gl: GL, args: CustomRenderMethodInput) {
    const z = this.map.getZoom();
    const far = z < 7 ? 1 : Math.max(0, 1 - (z - 7) / 5);
    if (this.weights && this.suitTex) {
      const p = this.suit.get(gl, args);
      gl.useProgram(p.p);
      setProjection(gl, p, args);
      ([["u_a", this.suitTex.a], ["u_b", this.suitTex.b], ["u_c", this.suitTex.c], ["u_ramp", this.suitTex.ramp], ["u_land", this.suitTex.land]] as const).forEach(([n, t], i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.uniform1i(p.u(n), i);
      });
      gl.uniform1fv(p.u("u_w"), new Float32Array(this.weights));
      gl.uniform1f(p.u("u_alpha"), 0.86 * far);
      this.draw();
      return;
    }
    if (!this.now && !this.old) return;
    const k = Math.min(1, (performance.now() - this.since) / 700);
    const e = k * k * (3 - 2 * k);
    for (const [l, mix] of [[this.old, 1 - e], [this.now, e]] as const) {
      if (!l || mix <= 0.001 || far <= 0) continue;
      const p = this.prog.get(gl, args);
      gl.useProgram(p.p);
      setProjection(gl, p, args);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, l.grid);
      gl.uniform1i(p.u("u_grid"), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, l.ramp);
      gl.uniform1i(p.u("u_ramp"), 1);
      gl.uniform4f(p.u("u_map"), l.look.lo, l.look.hi, l.look.gamma, l.look.alpha * mix * far);
      this.draw();
    }
    if (k < 1) this.map.triggerRepaint();
    else this.old = null;
  }
}

/** Bayangan malam yang mengikuti matahari sungguhan, dengan lampu kota di dalamnya. */
export class NightLayer extends Base {
  private prog = new ProgramCache(VERT, NIGHT, ["a_pos"]);
  private lights: WebGLTexture | null = null;
  /** Seberapa gelap sisi malam, 0..1. Diredupkan saat bidang data sedang dibaca. */
  dark = 0.68;
  lamps = 1;
  private d = 0.68;
  private l = 1;

  onAdd(map: MlMap, gl: GL) {
    super.onAdd(map, gl);
    this.lights = texture(gl, { w: 1, h: 1, data: new Uint8Array([0, 0, 0, 255]) });
    bitmap("/data/night.webp")
      .then((b) => {
        this.lights = texture(gl, b, { internal: gl.R8, format: gl.RED, mip: true, repeatX: true });
        b.close();
        map.triggerRepaint();
      })
      .catch(() => {});
  }

  render(gl: GL, args: CustomRenderMethodInput) {
    const z = this.map.getZoom();
    const near = z < 5 ? 1 : Math.max(0, 1 - (z - 5) / 5);
    this.d += (this.dark - this.d) * 0.12;
    this.l += (this.lamps - this.l) * 0.12;
    if (Math.abs(this.dark - this.d) + Math.abs(this.lamps - this.l) > 0.004) this.map.triggerRepaint();
    if (near <= 0) return;
    const p = this.prog.get(gl, args);
    const s = subsolar(new Date());
    gl.useProgram(p.p);
    setProjection(gl, p, args);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.lights);
    gl.uniform1i(p.u("u_lights"), 0);
    gl.uniform3fv(p.u("u_sun"), sphere(s.lat, s.lon));
    gl.uniform2f(p.u("u_mix"), this.d * (0.35 + 0.65 * near), this.l * near);
    this.draw();
  }
}

/** Selubung atmosfer tipis di tepi bola. */
export class HaloLayer implements CustomLayerInterface {
  id = "halo";
  type = "custom" as const;
  renderingMode = "2d" as const;
  paper = false;
  private map!: MlMap;
  private vao: WebGLVertexArrayObject | null = null;
  private prog = new ProgramCache(HALO_VERT, HALO, ["a_pos"]);

  onAdd(map: MlMap, gl: GL) {
    this.map = map;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  render(gl: GL, args: CustomRenderMethodInput) {
    const z = this.map.getZoom();
    const d = args.defaultProjectionData;
    if (z > 6.5 || d.projectionTransition < 0.99) return;
    const inv = invert(d.mainMatrix as unknown as ArrayLike<number>);
    if (!inv) return;
    // Titik mata adalah tempat semua garis pandang bertemu: ambil dari dua sinar yang berbeda.
    const at = (x: number, y: number, zz: number) => {
      const v = [0, 1, 2, 3].map((r) => inv[r] * x + inv[4 + r] * y + inv[8 + r] * zz + inv[12 + r]);
      return [v[0] / v[3], v[1] / v[3], v[2] / v[3]];
    };
    const a0 = at(-0.8, 0, 0.2), a1 = at(-0.8, 0, 0.9), b0 = at(0.8, 0, 0.2), b1 = at(0.8, 0, 0.9);
    const u = a1.map((v, i) => v - a0[i]), w = b1.map((v, i) => v - b0[i]), r = a0.map((v, i) => v - b0[i]);
    const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const A = dot(u, u), B = dot(u, w), C = dot(w, w), D = dot(u, r), E = dot(w, r);
    const den = A * C - B * B;
    if (!den) return;
    const t = (B * E - C * D) / den;
    const eye = a0.map((v, i) => v + u[i] * t);
    const p = this.prog.get(gl, args);
    const s = subsolar(new Date());
    gl.useProgram(p.p);
    gl.uniformMatrix4fv(p.u("u_inv"), false, inv);
    gl.uniform3fv(p.u("u_eye"), eye);
    gl.uniform3fv(p.u("u_sun"), sphere(s.lat, s.lon));
    const fade = Math.min(1, Math.max(0, (6.5 - z) / 2));
    if (this.paper) gl.uniform4f(p.u("u_tint"), 0.72, 0.83, 0.84, 0.62 * fade);
    else gl.uniform4f(p.u("u_tint"), 0.42, 0.68, 0.76, 0.72 * fade);
    gl.uniform1f(p.u("u_paper"), this.paper ? 1 : 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}
