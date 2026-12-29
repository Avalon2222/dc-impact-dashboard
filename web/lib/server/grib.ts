/** Pembaca GRIB2 seperlunya: grid lintang-bujur dengan kompresi 5.0 dan 5.3 (dipakai NOAA GFS). */
export type Field = { ni: number; nj: number; values: Float32Array };

export function decodeGrib(buf: Uint8Array): Field {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (v.getUint32(0) !== 0x47524942 || buf[7] !== 2) throw new Error("bukan GRIB2");
  const s16 = (p: number) => (v.getUint8(p) & 128 ? -(v.getUint16(p) & 0x7fff) : v.getUint16(p));
  let ni = 0, nj = 0, p = 16, d5 = 0, d7 = 0;
  while (p < buf.length - 4 && v.getUint32(p) !== 0x37373737) {
    const len = v.getUint32(p), no = buf[p + 4];
    if (no === 3) {
      if (v.getUint16(p + 12) !== 0) throw new Error("grid tidak dikenal");
      ni = v.getUint32(p + 30);
      nj = v.getUint32(p + 34);
    } else if (no === 5) d5 = p;
    else if (no === 6 && buf[p + 5] !== 255) throw new Error("bitmap tidak didukung");
    else if (no === 7) d7 = p + 5;
    p += len;
  }
  const n = v.getUint32(d5 + 5), tpl = v.getUint16(d5 + 9);
  const ref = v.getFloat32(d5 + 11), bin = 2 ** s16(d5 + 15), dec = 10 ** -s16(d5 + 17), bits = buf[d5 + 19];
  if (n !== ni * nj) throw new Error("jumlah titik tidak cocok");

  let bit = d7 * 8;
  const read = (count: number) => {
    let out = 0, left = count;
    while (left > 0) {
      const off = bit & 7, take = Math.min(8 - off, left);
      out = out * 2 ** take + ((buf[bit >> 3] >> (8 - off - take)) & ((1 << take) - 1));
      bit += take;
      left -= take;
    }
    return out;
  };
  const align = () => {
    bit = (bit + 7) & ~7;
  };
  const values = new Float32Array(n);
  const real = (x: number) => (ref + x * bin) * dec;
  if (tpl === 0) {
    for (let i = 0; i < n; i++) values[i] = real(read(bits));
    return { ni, nj, values };
  }
  if (tpl !== 3 && tpl !== 2) throw new Error(`kompresi 5.${tpl} tidak didukung`);
  if (buf[d5 + 22] !== 0) throw new Error("nilai kosong tidak didukung");

  const ng = v.getUint32(d5 + 31), wRef = buf[d5 + 35], wBits = buf[d5 + 36];
  const lRef = v.getUint32(d5 + 37), lInc = buf[d5 + 41], lLast = v.getUint32(d5 + 42), lBits = buf[d5 + 46];
  const order = tpl === 3 ? buf[d5 + 47] : 0, extra = tpl === 3 ? buf[d5 + 48] : 0;
  const signed = () => {
    const neg = read(1), m = read(extra * 8 - 1);
    return neg ? -m : m;
  };
  const first: number[] = [];
  let min = 0;
  if (order) {
    for (let i = 0; i < order; i++) first.push(signed());
    min = signed();
  }
  const list = (count: number, b: number) => {
    const a = new Float64Array(count);
    if (b) for (let i = 0; i < count; i++) a[i] = read(b);
    align();
    return a;
  };
  const refs = list(ng, bits), widths = list(ng, wBits), lens = list(ng, lBits);
  const x = new Float64Array(n);
  let k = 0;
  for (let g = 0; g < ng; g++) {
    const w = widths[g] + wRef;
    const l = g === ng - 1 ? lLast : lens[g] * lInc + lRef;
    for (let i = 0; i < l; i++) x[k++] = refs[g] + (w ? read(w) : 0);
  }
  if (k !== n) throw new Error("isi kelompok tidak lengkap");
  if (order === 1) {
    x[0] = first[0];
    for (let i = 1; i < n; i++) x[i] += min + x[i - 1];
  } else if (order === 2) {
    x[0] = first[0];
    x[1] = first[1];
    for (let i = 2; i < n; i++) x[i] += min + 2 * x[i - 1] - x[i - 2];
  }
  for (let i = 0; i < n; i++) values[i] = real(x[i]);
  return { ni, nj, values };
}
