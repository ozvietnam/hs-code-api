// Chỉ mục nhị phân 48-byte có chuẩn hoá tâm (Mean-Centered Binary Quantization) cho vector e5-small Int8 (384 chiều → 48 byte, giảm 8 lần bộ nhớ)
// kèm lọc thô theo histogram khoảng cách Hamming tuyến tính O(N) rồi chấm lại cosine Int8 chính xác trên nhóm ứng viên.
export const SO_CHIEU_MAC_DINH = 384;

const BANG_DEM_BIT = (() => {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) {
    let n = i; let c = 0;
    while (n) { c += n & 1; n >>>= 1; }
    lut[i] = c;
  }
  return lut;
})();

/** Nén vector Float32/Int8 thành mã nhị phân 1-bit packed bytes (trừ tâm nếu có). */
export function luongTuNhiPhan48(vec, { tam = null, chieu = SO_CHIEU_MAC_DINH } = {}) {
  if (!vec || typeof vec.length !== 'number' || !Number.isInteger(chieu) || chieu <= 0 || (chieu & 7) !== 0 || vec.length !== chieu) {
    throw new Error(`VECTOR_DIM_MISMATCH: cần ${chieu} chiều chia hết cho 8`);
  }
  if (tam && (typeof tam.length !== 'number' || tam.length !== chieu)) {
    throw new Error(`MEAN_DIM_MISMATCH: tâm lệch ${tam.length} / ${chieu}`);
  }
  const soByte = chieu / 8;
  const ra = new Uint8Array(soByte);
  for (let b = 0; b < soByte; b += 1) {
    let byteVal = 0;
    const goc = b * 8;
    for (let bit = 0; bit < 8; bit += 1) {
      const x = vec[goc + bit];
      if (!Number.isFinite(x)) throw new Error('VECTOR_NAN_OR_INF: vector chứa giá trị không hữu hạn');
      const v = tam ? x - tam[goc + bit] : x;
      if (!Number.isFinite(v)) throw new Error('MEAN_NAN_OR_INF: tâm chứa giá trị không hữu hạn');
      if (v >= 0) byteVal |= 1 << bit;
    }
    ra[b] = byteVal;
  }
  return ra;
}

/** Tính khoảng cách Hamming giữa hai vector nhị phân packed bytes. */
export function hamming48(a, offA, b, offB, soByte = SO_CHIEU_MAC_DINH / 8) {
  let d = 0;
  for (let i = 0; i < soByte; i += 1) d += BANG_DEM_BIT[a[offA + i] ^ b[offB + i]];
  return d;
}

/** Dựng chỉ mục nhị phân có trừ tâm từ mảng Int8 [n × chieu]. Tâm chuẩn hoá theo thang [-1..1] khi chia 127 cho truy vấn Float32. */
export function taoChiMucNhiPhan48(int8Buf, n, chieu = SO_CHIEU_MAC_DINH) {
  if (!(int8Buf instanceof Int8Array) || !Number.isInteger(n) || n <= 0 || !Number.isInteger(chieu) || chieu <= 0 || (chieu & 7) !== 0 || int8Buf.length < n * chieu) {
    throw new Error(`INT8_INDEX_INVALID: n=${n}, chieu=${chieu}`);
  }
  const soByte = chieu / 8;
  const tamInt8 = new Float32Array(chieu);
  for (let i = 0; i < n; i += 1) {
    const off = i * chieu;
    for (let j = 0; j < chieu; j += 1) tamInt8[j] += int8Buf[off + j];
  }
  const tamCau = new Float32Array(chieu);
  for (let j = 0; j < chieu; j += 1) {
    tamInt8[j] /= n;
    tamCau[j] = tamInt8[j] / 127;
  }
  const bin = new Uint8Array(n * soByte);
  const tamVec = new Float32Array(chieu);
  for (let i = 0; i < n; i += 1) {
    const off = i * chieu;
    for (let j = 0; j < chieu; j += 1) tamVec[j] = int8Buf[off + j] - tamInt8[j];
    bin.set(luongTuNhiPhan48(tamVec, { chieu }), i * soByte);
  }
  return { n, chieu, soByte, tamCau, bin };
}

/**
 * Tìm k phán quyết gần nhất theo lọc 2 tầng: Hamming histogram tuyến tính lấy tối đa poolK ứng viên → chấm lại cosine Int8 chính xác.
 * Fail-closed khi qVec null/NaN/sai chiều/bằng 0 hoặc k <= 0.
 */
export function timNhiPhan48(chiMuc, int8Buf, ds, qVec, { k = 20, poolK = 1000, boQua = null } = {}) {
  const kk = Math.floor(Number(k));
  if (!(kk > 0) || !chiMuc || typeof chiMuc !== 'object' || !(int8Buf instanceof Int8Array) || !Array.isArray(ds)) return [];
  const { n, chieu, soByte, tamCau, bin } = chiMuc;
  if (
    !Number.isInteger(n) || n <= 0 ||
    !Number.isInteger(chieu) || chieu <= 0 || (chieu & 7) !== 0 ||
    !Number.isInteger(soByte) || soByte !== chieu / 8 ||
    !(bin instanceof Uint8Array) || bin.length < n * soByte ||
    !tamCau || typeof tamCau.length !== 'number' || tamCau.length !== chieu ||
    int8Buf.length < n * chieu ||
    ds.length !== n ||
    !qVec || typeof qVec.length !== 'number' || qVec.length !== chieu
  ) return [];

  let qNorm = 0;
  for (let j = 0; j < chieu; j += 1) {
    const v = qVec[j];
    if (!Number.isFinite(v) || !Number.isFinite(tamCau[j])) return [];
    qNorm += v * v;
  }
  qNorm = Math.sqrt(qNorm);
  if (!(qNorm > 0)) return [];

  const qBin = luongTuNhiPhan48(qVec, { tam: tamCau, chieu });
  const gioiHanPool = Math.max(kk, Math.min(n, Math.floor(Number(poolK) || 1000)));
  const distArr = new Uint16Array(n);
  const hist = new Uint32Array(chieu + 1);
  const SKIP = chieu + 1;

  for (let i = 0; i < n; i += 1) {
    if (boQua && boQua.has(ds[i].so)) { distArr[i] = SKIP; continue; }
    const d = hamming48(qBin, 0, bin, i * soByte, soByte);
    distArr[i] = d;
    hist[d] += 1;
  }

  let tong = 0;
  let nguong = chieu;
  for (let d = 0; d <= chieu; d += 1) {
    tong += hist[d];
    if (tong >= gioiHanPool) { nguong = d; break; }
  }
  const soDuoiNguong = tong - hist[nguong];
  let conTaiNguong = Math.max(0, gioiHanPool - soDuoiNguong);

  const top = [];
  for (let i = 0; i < n; i += 1) {
    const d = distArr[i];
    if (d > nguong) continue;
    if (d === nguong) {
      if (conTaiNguong <= 0) continue;
      conTaiNguong -= 1;
    }
    let dot = 0;
    const off = i * chieu;
    for (let j = 0; j < chieu; j += 1) dot += qVec[j] * int8Buf[off + j];
    const diem = Math.round((dot / (127 * qNorm)) * 10000) / 10000;
    if (top.length < kk) {
      top.push([diem, i]);
      if (top.length === kk) top.sort((a, b) => a[0] - b[0]);
      continue;
    }
    if (diem <= top[0][0]) continue;
    top[0] = [diem, i];
    for (let a = 0; a + 1 < top.length && top[a][0] > top[a + 1][0]; a += 1) {
      const t = top[a]; top[a] = top[a + 1]; top[a + 1] = t;
    }
  }
  return top.sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([diem, i]) => ({ ...ds[i], diem }));
}
