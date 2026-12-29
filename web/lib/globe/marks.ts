import type { CustomLayerInterface, CustomRenderMethodInput, Map as MlMap } from "maplibre-gl";
import { mercX, mercY } from "../geo";
import { ProgramCache, setProjection } from "./gl";

type GL = WebGL2RenderingContext;

const SPIRE_VERT = `
in vec2 a_corner;
in vec2 a_at;
in vec2 a_size; // tinggi sekarang, tinggi asal
in vec4 a_color;
in vec4 a_from;
uniform vec4 u_view; // lebar, tinggi, meter per piksel, lebar tiang
uniform float u_morph;
out vec4 v_color;
out vec2 v_c;
void main() {
  float h = mix(a_size.y, a_size.x, u_morph);
  vec4 base = projectTileWithElevation(a_at, 0.0);
  vec4 top = projectTileWithElevation(a_at, h * u_view.z);
  vec2 pb = base.xy / base.w * u_view.xy, pt = top.xy / top.w * u_view.xy;
  vec2 d = pt - pb;
  float len = length(d);
  vec2 dir = len > 0.5 ? d / len : vec2(0.0, 1.0);
  vec2 side = vec2(-dir.y, dir.x);
  vec4 p = mix(base, top, a_corner.y);
  float w = u_view.w * mix(1.0, 0.42, a_corner.y);
  p.xy += side * a_corner.x * w / u_view.xy * p.w;
  gl_Position = h < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : p;
  v_color = mix(a_from, a_color, u_morph);
  v_c = a_corner;
}`;

const SPIRE_FRAG = `
in vec4 v_color;
in vec2 v_c;
uniform float u_fade;
out vec4 color;
void main() {
  float edge = 1.0 - smoothstep(0.55, 1.0, abs(v_c.x));
  float a = v_color.a * u_fade * edge * mix(0.30, 1.0, pow(v_c.y, 0.8));
  vec3 c = mix(v_color.rgb, vec3(1.0), smoothstep(0.86, 1.0, v_c.y) * 0.55);
  color = vec4(c * a, a);
}`;

export type Spire = { lat: number; lon: number; h: number; color: [number, number, number]; alpha: number };

/** Tiang cahaya tipis di setiap kampus. Tingginya tetap terasa sama di semua tingkat zoom. */
export class SpireLayer implements CustomLayerInterface {
  id = "spires";
  type = "custom" as const;
  renderingMode = "2d" as const;
  private map!: MlMap;
  private gl!: GL;
  private prog = new ProgramCache(SPIRE_VERT, SPIRE_FRAG, ["a_corner", "a_at", "a_size", "a_color", "a_from"]);
  private vao: WebGLVertexArrayObject | null = null;
  private buf: WebGLBuffer | null = null;
  private data: Float32Array | null = null;
  private n = 0;
  private since = 0;
  private dirty = false;
  fade = 1;
  /** Pengali tinggi, dipakai cerita pembuka untuk menumbuhkan tiang. */
  grow = 1;

  onAdd(map: MlMap, gl: GL) {
    this.map = map;
    this.gl = gl;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    const S = 12 * 4;
    for (const [loc, size, off] of [[1, 2, 0], [2, 2, 2], [3, 4, 4], [4, 4, 8]] as const) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, S, off * 4);
      gl.vertexAttribDivisor(loc, 1);
    }
    gl.bindVertexArray(null);
    this.dirty = this.data !== null;
  }

  set(spires: Spire[]) {
    const prev = this.data;
    const same = prev && this.n === spires.length;
    const k = this.morph();
    const d = new Float32Array(spires.length * 12);
    spires.forEach((s, i) => {
      const o = i * 12;
      d[o] = mercX(s.lon);
      d[o + 1] = mercY(s.lat);
      d[o + 2] = s.h;
      d.set([s.color[0] / 255, s.color[1] / 255, s.color[2] / 255, s.alpha], o + 4);
      if (same) {
        d[o + 3] = prev[o + 3] + (prev[o + 2] - prev[o + 3]) * k;
        for (let c = 0; c < 4; c++) d[o + 8 + c] = prev[o + 8 + c] + (prev[o + 4 + c] - prev[o + 8 + c]) * k;
      } else {
        d[o + 3] = 0;
        d.set(d.subarray(o + 4, o + 8), o + 8);
      }
    });
    this.data = d;
    this.n = spires.length;
    this.since = performance.now();
    this.dirty = true;
    this.map?.triggerRepaint();
  }

  private morph() {
    const k = Math.min(1, (performance.now() - this.since) / 900);
    return 1 - (1 - k) ** 3;
  }

  render(gl: GL, args: CustomRenderMethodInput) {
    if (!this.n || !this.data) return;
    const z = this.map.getZoom();
    const fade = this.fade * (z < 11.5 ? 1 : Math.max(0, 1 - (z - 11.5) / 1.5));
    if (fade <= 0) return;
    if (this.dirty) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.bufferData(gl.ARRAY_BUFFER, this.data, gl.DYNAMIC_DRAW);
      this.dirty = false;
    }
    const p = this.prog.get(gl, args);
    const c = this.map.getCanvas();
    const lat = this.map.getCenter().lat;
    const mpp = (40075016.7 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** z);
    const k = this.morph();
    gl.useProgram(p.p);
    setProjection(gl, p, args);
    gl.uniform4f(p.u("u_view"), c.clientWidth / 2, c.clientHeight / 2, mpp * this.grow, z < 3 ? 1.5 : z < 6 ? 2 : 2.6);
    gl.uniform1f(p.u("u_morph"), k);
    gl.uniform1f(p.u("u_fade"), fade);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
    gl.bindVertexArray(null);
    if (k < 1) this.map.triggerRepaint();
  }
}

const FLOW_VERT = `
in vec2 a_corner;
in vec4 a_seg;
in vec3 a_d; // jarak awal, jarak akhir, fase
uniform vec3 u_view; // lebar, tinggi, tebal
out float v_d;
out float v_side;
out float v_phase;
void main() {
  vec4 a = projectTile(a_seg.xy), b = projectTile(a_seg.zw);
  vec2 pa = a.xy / a.w * u_view.xy, pb = b.xy / b.w * u_view.xy;
  vec2 dir = pb - pa;
  float l = length(dir);
  dir = l > 0.001 ? dir / l : vec2(1.0, 0.0);
  vec4 p = mix(a, b, a_corner.y);
  p.xy += vec2(-dir.y, dir.x) * a_corner.x * u_view.z / u_view.xy * p.w;
  gl_Position = p;
  v_d = mix(a_d.x, a_d.y, a_corner.y);
  v_side = a_corner.x;
  v_phase = a_d.z;
}`;

const FLOW_FRAG = `
in float v_d;
in float v_side;
in float v_phase;
uniform float u_time;
uniform float u_fade;
uniform vec3 u_color;
out vec4 color;
void main() {
  float x = fract(v_d / 3200.0 - u_time * 0.085 + v_phase);
  float pulse = pow(x, 22.0);
  float a = (0.10 + pulse) * u_fade * (1.0 - smoothstep(0.3, 1.0, abs(v_side)));
  color = vec4(u_color * a, a * 0.8);
}`;

/** Denyut cahaya yang berjalan di sepanjang kabel laut. */
export class FlowLayer implements CustomLayerInterface {
  id = "flows";
  type = "custom" as const;
  renderingMode = "2d" as const;
  private map!: MlMap;
  private prog = new ProgramCache(FLOW_VERT, FLOW_FRAG, ["a_corner", "a_seg", "a_d"]);
  private vao: WebGLVertexArrayObject | null = null;
  private buf: WebGLBuffer | null = null;
  private data: Float32Array | null = null;
  private dirty = false;
  private f = 0;
  visible = false;
  still = false;

  onAdd(map: MlMap, gl: GL) {
    this.map = map;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    for (const [loc, size, off] of [[1, 4, 0], [2, 3, 16]] as const) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 28, off);
      gl.vertexAttribDivisor(loc, 1);
    }
    gl.bindVertexArray(null);
  }

  set(lines: [number, number][][]) {
    const out: number[] = [];
    lines.forEach((l, n) => {
      let d = 0;
      const phase = (n * 0.618034) % 1;
      for (let i = 1; i < l.length; i++) {
        const [x0, y0] = l[i - 1], [x1, y1] = l[i];
        if (Math.abs(x1 - x0) > 180) continue;
        const len = Math.hypot((x1 - x0) * Math.cos(((y0 + y1) / 2) * (Math.PI / 180)), y1 - y0) * 111;
        const parts = Math.max(1, Math.ceil(Math.abs(x1 - x0) / 4));
        for (let k = 0; k < parts; k++) {
          const a = k / parts, b = (k + 1) / parts;
          out.push(mercX(x0 + (x1 - x0) * a), mercY(y0 + (y1 - y0) * a), mercX(x0 + (x1 - x0) * b), mercY(y0 + (y1 - y0) * b), d + len * a, d + len * b, phase);
        }
        d += len;
      }
    });
    this.data = new Float32Array(out);
    this.dirty = true;
    this.map?.triggerRepaint();
  }

  render(gl: GL, args: CustomRenderMethodInput) {
    this.f += ((this.visible ? 1 : 0) - this.f) * 0.1;
    if (!this.data || this.f < 0.01) {
      if (this.visible) this.map.triggerRepaint();
      return;
    }
    if (this.dirty) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.bufferData(gl.ARRAY_BUFFER, this.data, gl.STATIC_DRAW);
      this.dirty = false;
    }
    const p = this.prog.get(gl, args);
    const c = this.map.getCanvas();
    gl.useProgram(p.p);
    setProjection(gl, p, args);
    gl.uniform3f(p.u("u_view"), c.clientWidth / 2, c.clientHeight / 2, 1.8);
    gl.uniform1f(p.u("u_time"), this.still ? 0.4 : (performance.now() / 1000) % 4000);
    gl.uniform1f(p.u("u_fade"), this.f);
    gl.uniform3f(p.u("u_color"), 0.78, 0.95, 0.96);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.data.length / 7);
    gl.bindVertexArray(null);
    if (!this.still || this.f < 0.99) this.map.triggerRepaint();
  }
}
