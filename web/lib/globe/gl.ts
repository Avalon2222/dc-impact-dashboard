import type { CustomRenderMethodInput } from "maplibre-gl";

type GL = WebGL2RenderingContext;
type Pixels = { w: number; h: number; data: Uint8Array };

export type Program = { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null };

function shader(gl: GL, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
  return s;
}

/** Satu program per bentuk proyeksi (bola atau datar), karena potongan GLSL-nya datang dari MapLibre. */
export class ProgramCache {
  private all = new Map<string, Program>();
  constructor(private vert: string, private frag: string, private attribs: string[]) {}

  get(gl: GL, args: CustomRenderMethodInput): Program {
    const key = args.shaderData.variantName;
    const hit = this.all.get(key);
    if (hit) return hit;
    const vs = `#version 300 es\n${args.shaderData.vertexShaderPrelude}\n${args.shaderData.define}\n${this.vert}`;
    const p = gl.createProgram()!;
    gl.attachShader(p, shader(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, shader(gl, gl.FRAGMENT_SHADER, `#version 300 es\nprecision highp float;\n${this.frag}`));
    this.attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    const memo = new Map<string, WebGLUniformLocation | null>();
    const prog: Program = {
      p,
      u: (n) => {
        if (!memo.has(n)) memo.set(n, gl.getUniformLocation(p, n));
        return memo.get(n)!;
      },
    };
    this.all.set(key, prog);
    return prog;
  }

  clear() {
    this.all.clear();
  }
}

/** Isi semua uniform proyeksi yang dibutuhkan `projectTile`. */
export function setProjection(gl: GL, { u }: Program, args: CustomRenderMethodInput) {
  const d = args.defaultProjectionData;
  gl.uniformMatrix4fv(u("u_projection_matrix"), false, d.mainMatrix as unknown as Float32Array);
  gl.uniformMatrix4fv(u("u_projection_fallback_matrix"), false, d.fallbackMatrix as unknown as Float32Array);
  gl.uniform4fv(u("u_projection_tile_mercator_coords"), d.tileMercatorCoords);
  gl.uniform4fv(u("u_projection_clipping_plane"), d.clippingPlane);
  gl.uniform4fv(u("u_projection_tile_origin"), d.tileOrigin);
  gl.uniform2fv(u("u_projection_tile_origin_position"), d.tileOriginPosition);
  gl.uniform1f(u("u_projection_transition"), d.projectionTransition);
}

export function texture(gl: GL, src: ImageBitmap | Pixels, opt: { format?: number; internal?: number; linear?: boolean; mip?: boolean; repeatX?: boolean } = {}): WebGLTexture {
  const t = gl.createTexture()!;
  const internal = opt.internal ?? gl.RGBA8;
  const format = opt.format ?? gl.RGBA;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  if ("data" in src) gl.texImage2D(gl.TEXTURE_2D, 0, internal, src.w, src.h, 0, format, gl.UNSIGNED_BYTE, src.data);
  else gl.texImage2D(gl.TEXTURE_2D, 0, internal, format, gl.UNSIGNED_BYTE, src);
  const f = opt.linear === false ? gl.NEAREST : gl.LINEAR;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, opt.mip ? gl.LINEAR_MIPMAP_LINEAR : f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, opt.repeatX ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (opt.mip) gl.generateMipmap(gl.TEXTURE_2D);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  return t;
}

export async function bitmap(url: string, signal?: AbortSignal): Promise<ImageBitmap> {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return createImageBitmap(await r.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
}

/** Kebalikan matriks 4×4 (urutan kolom), dihitung dengan ketelitian ganda. */
export function invert(m: ArrayLike<number>): Float32Array | null {
  const a = Array.from(m);
  const b = new Array<number>(16);
  const s0 = a[0] * a[5] - a[4] * a[1], s1 = a[0] * a[6] - a[4] * a[2], s2 = a[0] * a[7] - a[4] * a[3];
  const s3 = a[1] * a[6] - a[5] * a[2], s4 = a[1] * a[7] - a[5] * a[3], s5 = a[2] * a[7] - a[6] * a[3];
  const c5 = a[10] * a[15] - a[14] * a[11], c4 = a[9] * a[15] - a[13] * a[11], c3 = a[9] * a[14] - a[13] * a[10];
  const c2 = a[8] * a[15] - a[12] * a[11], c1 = a[8] * a[14] - a[12] * a[10], c0 = a[8] * a[13] - a[12] * a[9];
  const det = s0 * c5 - s1 * c4 + s2 * c3 + s3 * c2 - s4 * c1 + s5 * c0;
  if (!det || !Number.isFinite(det)) return null;
  const d = 1 / det;
  b[0] = (a[5] * c5 - a[6] * c4 + a[7] * c3) * d;
  b[1] = (-a[1] * c5 + a[2] * c4 - a[3] * c3) * d;
  b[2] = (a[13] * s5 - a[14] * s4 + a[15] * s3) * d;
  b[3] = (-a[9] * s5 + a[10] * s4 - a[11] * s3) * d;
  b[4] = (-a[4] * c5 + a[6] * c2 - a[7] * c1) * d;
  b[5] = (a[0] * c5 - a[2] * c2 + a[3] * c1) * d;
  b[6] = (-a[12] * s5 + a[14] * s2 - a[15] * s1) * d;
  b[7] = (a[8] * s5 - a[10] * s2 + a[11] * s1) * d;
  b[8] = (a[4] * c4 - a[5] * c2 + a[7] * c0) * d;
  b[9] = (-a[0] * c4 + a[1] * c2 - a[3] * c0) * d;
  b[10] = (a[12] * s4 - a[13] * s2 + a[15] * s0) * d;
  b[11] = (-a[8] * s4 + a[9] * s2 - a[11] * s0) * d;
  b[12] = (-a[4] * c3 + a[5] * c1 - a[6] * c0) * d;
  b[13] = (a[0] * c3 - a[1] * c1 + a[2] * c0) * d;
  b[14] = (-a[12] * s3 + a[13] * s1 - a[14] * s0) * d;
  b[15] = (a[8] * s3 - a[9] * s1 + a[10] * s0) * d;
  return new Float32Array(b);
}
