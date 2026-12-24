// lib/tri-thuc/goi-bac.js — Móng v2 khâu 2 (M-87, ADR-0004, ADR-0013): gói luật cho MỘT bậc. Trần 8 KB chỉ áp lên phần tuỳ chọn
// của bậc 4 số trở xuống; bậc gốc ({ goc: true }) và bậc Chương ({ chuong }) đưa trọn theo kho, không trần (cỡ ghi ở kichThuoc).
// Không viết luật mới, chỉ ghép những gì kho đã có:
//   - phaiDoc (M-34): trình tự phải đọc của một nút, theo đúng thứ tự luật;
//   - goiPhanBiet (lib/do-thi): câu phân biệt giữa các nhóm 4 số ứng viên (bậc 4);
//   - loai-tru (cạnh nghĩa M-33): câu chú giải LOẠI TRỪ của Phần/Chương chứa ứng viên và chú giải đích nó trỏ tới (bậc 4);
//   - ho-so-doc (đọc một lần): điểm mơ hồ, điều kiện, giải chồng gắn với các dòng con (bậc 6/8);
//   - cuaVao (khâu 1): đánh dấu câu luật nhắc tới tên hàng để đưa nguyên văn trước;
//   - chu (M-31): nguyên văn theo toạ độ.
// Mỗi bậc chỉ đưa các dòng con TRỰC TIẾP của nút (Quy tắc 6: so từng cấp gạch). Máy không chọn hộ LLM.
// Thứ tự lấp trần: câu loại trừ đã xác định (không bao giờ bỏ mục, chỉ rút chữ) → câu nhắc tên hàng → chú giải đích / hồ sơ
// đọc một lần → phần phải đọc còn lại. Bớt vì trần thì ghi rõ còn bao nhiêu mục — không bớt im lặng.
//
// Công tắc HS_GOI_BAC_DU (mặc định TẮT, áp cả bậc 4 và bậc 6–8): gói "đủ" — chạm một nút kéo ra hết câu phải đọc, nguyên văn, không cắt.
//   - bậc 4: câu loại trừ của Phần/Chương trọn nút + câu dẫn; đoạn chú giải chi tiết RIÊNG của nhóm có cạnh LOAI_SANG vào soatLoaiTru;
//   - bậc 6–8: toàn bộ luaChon, diemMoHo, giaiChong, mọi dieuKien của dòng anh em và nguonDieuKien trọn nguyên văn (0 điều kiện anh em bị cắt);
//   - chú giải mà chữ trong gói dẫn tới ("Chú giải 8 của Chương này"), rút bằng rutDanChieuCau, kèm câu dẫn và mọi mục con,
//     lặp tới khi khép (chuGiaiDanChieu);
//   - chú giải đích và mục phải đọc: trọn nguyên văn hoặc không đưa (ghi số còn lại), không có chữ cắt dở.
//   Phần bắt buộc ở trên không bị trần 8 KB cắt; trần chỉ áp lên phần tuỳ chọn. Tắt = như cũ từng byte.
'use strict';
const path = require('path');
const khoTep = require('../kho-tep');
const gir = require('../gir');
const { phaiDoc } = require('../do-thi/phai-doc');
const { goiPhanBiet } = require('../do-thi/goi-phan-biet');
const { suyBoiCanhNut, rutDanChieuCau, BANG_PHAN_CHUONG } = require('../do-thi/dan-chieu');
const { chu, nap, chaCua, coNguonChu } = require('./ghim-toa-do');
const { cuaVao } = require('./thuc-the');
const LT = require('./loai-tru');
const { hoSoNut, hoSoCapChuong, chuanMaChuong } = require('./ho-so-doc');
const { chuanMaNut, conTrucTiepBieu, danhSachNutBieu, dauHongBieu, datLai: datLaiCayBieu } = require('./bac-bieu');
const {
  coBatBuocVetCg2Pxvi,
  xacDinhLaBoPhan,
  goiBatBuocChuGiai2PhanXVI,
  nhom4TrongPhanXVI,
} = require('./vet-chu-giai-2-phan-xvi');

const TRAN = 8 * 1024;
const DU_PHONG = 2048; // chừa sau phần bắt buộc cho câu nhắc tên hàng và chú giải đích
// Thứ tự ưu tiên khi lấp gói (không phải thứ tự trình bày — trình bày giữ thứ tự luật của phaiDoc).
const UU_TIEN = ['LOAI_TRU_RA', 'LOAI_TRU_VAO', 'PHAN_BIET', 'CHU_GIAI_PHAN_NHOM', 'SEN', 'CHU_GIAI_NHOM', 'WCO',
  'PHAN_BIET_NGHIA', 'NHAC_TOI', 'DUOC_NHAC', 'CHU_GIAI_PHAN', 'CHU_GIAI_PHAN_CHUONG', 'CHU_GIAI_CHUONG'];
// Cỡ chữ câu loại trừ theo từng mức ép (mục thường / mục chạm ứng viên khác hoặc nhắc tên hàng).
// Mức 0 chữ: không còn chữ, chỉ còn đích loại sang ("→ 27.10, 34.03") — mục vẫn ở trong gói, không bỏ.
// Mức cuối cùng (chỉ khi nhiều ứng viên ở nhiều Phần) mọi mục về dạng đích, bỏ câu dẫn.
// Mục thường rút hết về dạng đích rồi mới rút mục ưu tiên (câu chạm ứng viên khác / nhắc tên hàng).
const CAT_LOAI_TRU = [240, 160, 110, 72, 0, 0, 0, 0];
const CAT_LOAI_TRU_UU = [320, 320, 320, 320, 320, 240, 200, 0];
const tenDich = (d) => {
  let m;
  if ((m = /^bieu:(\d{4})(\d*)$/.exec(d))) return m[1].slice(0, 2) + '.' + m[1].slice(2) + (m[2] ? '.' + m[2] : '');
  if ((m = /^chuong:(\d{2})$/.exec(d))) return 'Chương ' + Number(m[1]);
  if ((m = /^phan:([IVX]+)$/.exec(d))) return 'Phần ' + m[1];
  return d;
};
const cat = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const coSo = (x) => (/^(?:bieu:)?(\d{4,10})$/.exec(String(x || '').replace(/[.\s]/g, '')) || [])[1] || null;
const co = (o) => Buffer.byteLength(JSON.stringify(o));
const nutGoc = (id) => String(id || '').split('#')[0];
const goiDu = () => /^(1|on|true)$/i.test(String(process.env.HS_GOI_BAC_DU ?? '').trim());
const goiLienTuong = () => /^(1|on|true)$/i.test(String(process.env.HS_GOI_BAC_LIEN_TUONG ?? '').trim());
const coGoiBac2Chuong = () => /^(1|on|true)$/i.test(String(process.env.HS_GOI_BAC_2_CHUONG ?? '').trim());

const HD_CHON = 'Chọn MỘT dòng trong luaChon bằng câu luật nguyên văn (trích kèm id). Thiếu dữ kiện để phân biệt các dòng cùng cấp thì dừng và hỏi đúng dữ kiện đó. Mục có lienQuan=true là câu luật nhắc tới tên hàng.';
const HD_BAC2 = 'Quy tắc 1 bậc 2 số: chọn MỘT Chương trong luaChon bằng câu luật nguyên văn (trích kèm id). Soat soatLoaiTru, canhTranhChuong, dinhNghiaChuong, uuTienChuong, diemMoHoChuong; thiếu dữ kiện phân ranh giữa các Chương thì dừng hỏi ở bậc 2.';
const HD_BAC4 = ' Quy tắc 1, soát loại trừ TRƯỚC khi chọn: soatLoaiTru là câu chú giải loại trừ của Phần/Chương chứa ứng viên. Hàng thuộc câu nào thì nhóm đó bị loại, đi theo đích của câu. chuGiaiDich là chú giải của Phần/Chương đích (luật kéo hàng vào đích, câu loại trừ ngược lại). Hàng có thể thuộc một đích chưa có chú giải ở đây (chuGiaiDichConLai, ví dụ hàng là bộ phận của máy): gọi lại goi_bac, ungVien thêm một nhóm của đích đó. Vết bậc 4 phải trích ít nhất một câu loại trừ đã soát (kiem_vet đòi). Chưa đủ dữ kiện để biết hàng có rơi vào câu loại trừ không: hỏi khách đúng dữ kiện đó, hoặc chốt kèm giả định ghi rõ khi gần như luôn một nhánh.';
const HD_DU = ' Gói đủ (bậc 4 và bậc 6–8): soatLoaiTru gồm cả đoạn chú giải chi tiết riêng của nhóm loại hàng sang nơi khác (gốc nhom:…); bậc 6–8 giữ đủ 100% diemMoHo, giaiChong, dieuKien của mọi dòng anh em và nguonDieuKien trọn nguyên văn; chuGiaiDanChieu là nguyên văn chú giải mà chữ trong gói dẫn tới (den, tu = câu dẫn tới). lienQuanTrongSoat: id câu ở soatLoaiTru/chuGiaiDich/chuGiaiDanChieu/nguonDieuKien nhắc tới tên hàng. Khi chọn dòng "Loại khác", vết gửi kiem_vet phải trích nguyên văn đủ các dòng anh em bị loại trừ (Quy tắc 6). Mọi chữ luật trong gói là trọn nguyên văn; mục tuỳ chọn không vừa thì chỉ ghi số còn lại.';
const HD_HO_SO = ' diemMoHo: điểm mơ hồ người đọc đã soát giữa các dòng này (câu luật, kết luận, câu hỏi khách). Điểm CHƯA ĐỦ DỮ KIỆN mà mô tả không trả lời được: hỏi khách đúng hoiKhach, hoặc chốt kèm giả định ghi rõ khi gần như luôn một nhánh; không chọn bừa, kể cả “Loại khác” (chỉ đúng khi hàng KHÔNG thỏa điều kiện các dòng anh em). dieuKien ở từng dòng là điều kiện để vào dòng đó (nguyên văn nguồn ở nguonDieuKien).';
const HD_CG2_PXVI = ' Hàng là bộ phận thuộc Phần XVI: bắt buộc rà soát theo batBuocChuGiai2PhanXVI (1(g) -> 2(a) -> 2(b) -> 2(c)) và trích nguyên văn phan:XVI:cg:2:a (kèm 2:b nếu chọn nhóm 2(b) hoặc máy chủ, 2:c nếu chọn 8487/8548) vào vết bước bậc 4.';

function dong(maOrId) {
  const ma = String(maOrId || '').replace(/^bieu:/, '');
  const id = `bieu:${ma}`; const en = chu(`en:${ma}`);
  return { id, chu: chu(id), ...(en ? { en } : {}) };
}

const MAX_DEM_LIEN_QUAN = 64;
const MAX_DEM_GOI_BAC4 = 512;
const _demLienQuan = new Map();
const _demDanChieu = new Map();
const _demGoiBac4 = new Map();
const _demGoiBac2 = new Map();

function saoChepSau(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) {
    const n = v.length;
    const ra = new Array(n);
    for (let i = 0; i < n; i += 1) ra[i] = saoChepSau(v[i]);
    return ra;
  }
  const ra = {};
  for (const k of Object.keys(v)) ra[k] = saoChepSau(v[k]);
  return ra;
}

/** Câu luật liên quan tới mô tả hàng (khâu 1): id câu và id nút, để đưa nguyên văn trước. */
function lienQuan(q) {
  if (!q) return new Set();
  const cum = String(q).normalize('NFC').trim();
  if (!cum) return new Set();
  const batLt = goiLienTuong();
  const khoa = `${batLt ? 1 : 0}\u0000${cum}`;
  const daDem = _demLienQuan.get(khoa);
  if (daDem !== undefined) return new Set(daDem);
  const ids = new Set();
  const r = cuaVao(cum, { gioiHan: 10 });
  for (const e of r.thucThe || []) for (const t of e.thuoc || []) { ids.add(t.cau); ids.add(nutGoc(t.cau)); }
  for (const c of r.cau || []) { ids.add(c.id); ids.add(nutGoc(c.id)); }
  if (batLt) {
    try {
      const lienTuongMod = require('./lien-tuong');
      const { timCau } = require('./chi-muc');
      const { idx } = lienTuongMod.doThi();
      const themKetQua = (ds) => {
        for (const m of ds || []) {
          if (!m || !m.id) continue;
          ids.add(m.id);
          ids.add(nutGoc(m.id));
          const mb = /^bieu:(\d{4,8})(?::td\d+)*$/.exec(m.id);
          if (mb) {
            const digits = mb[1];
            for (const len of [4, 5, 6, 7, 8]) {
              if (len > digits.length) break;
              const pref = `bieu:${digits.slice(0, len)}`;
              if (chu(pref) != null) ids.add(pref);
            }
          }
        }
      };
      const tcHat = [];
      const daTc = new Set();
      for (const c of timCau(cum) || []) {
        const n = nutGoc(c.nut || c.id);
        if (idx.has(n) && !daTc.has(n)) { daTc.add(n); tcHat.push(n); }
      }
      const hatSet = new Set(tcHat);
      for (const c of r.cau || []) { const n = nutGoc(c.id); if (idx.has(n)) hatSet.add(n); }
      for (const e of r.thucThe || []) for (const t of e.thuoc || []) { const n = nutGoc(t.cau); if (idx.has(n)) hatSet.add(n); }
      const hatGiong = [...hatSet];
      if (tcHat.length > 0) themKetQua(lienTuongMod.lienTuong(tcHat, { top: 10, chiBieu: true }));
      if (hatGiong.length > 0) themKetQua(lienTuongMod.lienTuong(hatGiong, { top: 15, chiBieu: false }));
    } catch { /* bỏ qua lỗi đồ thị liên tưởng để không làm hỏng gói */ }
  }
  if (_demLienQuan.size >= MAX_DEM_LIEN_QUAN) _demLienQuan.delete(_demLienQuan.keys().next().value);
  _demLienQuan.set(khoa, [...ids]);
  return ids;
}

/** Đích d (id nút) có chạm nhóm ứng viên k không: chính nhóm, phân nhóm của nó, hoặc Phần/Chương chứa nó. */
function chamUngVien(d, k) {
  const s = String(d || '');
  if (s.startsWith(`bieu:${k}`)) return true;
  const b = /^bieu:(\d{2})$/.exec(s); if (b) return b[1] === k.slice(0, 2);
  const g = LT.gocCua(s);
  return !!g && LT.thuocGoc(k, g);
}

/**
 * Bậc 4 — soát loại trừ (Quy tắc 1, ADR-0004): câu loại trừ RA của Phần/Chương chứa từng ứng viên (gom theo gốc, một id một lần),
 * và các Phần/Chương ĐÍCH mà câu loại trừ trỏ tới, xếp hạng: có ứng viên khác bên đó → cửa vào (khâu 1) chạm đích → ranh giới hai chiều.
 */
function chuanBiSoat(ds, lq) {
  const khoi = new Map(); // gốc (phan:VII | chuong:39) → { goc, nhom: [], muc: Map(id → {id, den, uu}) }
  for (const m of ds) {
    for (const x of LT.loaiTruRa(m)) {
      const g = LT.gocCua(x.id);
      if (!khoi.has(g)) khoi.set(g, { goc: g, nhom: [], muc: new Map() });
      const b = khoi.get(g);
      if (!b.nhom.includes(`bieu:${m}`)) b.nhom.push(`bieu:${m}`);
      const cu = b.muc.get(x.id);
      const den = cu ? [...new Set([...cu.den, ...x.den])] : x.den;
      const uu = den.some((d) => ds.some((k) => !LT.thuocGoc(k, g) && chamUngVien(d, k))) || lq.has(x.id) || lq.has(LT.nutCua(x.id));
      b.muc.set(x.id, { id: x.id, den, uu });
    }
  }
  const dungSoat = (muc) => [...khoi.values()].map((b) => {
    const cau = {};
    for (const x of b.muc.values()) {
      const n = (x.uu ? CAT_LOAI_TRU_UU : CAT_LOAI_TRU)[muc];
      const dan = LT.cauDan(x.id);
      if (dan && !(dan in cau) && muc < CAT_LOAI_TRU.length - 1) cau[dan] = cat(chu(dan), Math.max(n, 60));
      cau[x.id] = n ? cat(chu(x.id), n) : '→ ' + x.den.map(tenDich).join(', ');
    }
    return { goc: b.goc, nhom: b.nhom, cau };
  });

  // Đích Phần/Chương của các câu loại trừ.
  const lqGoc = new Map(); // 'phan:XVI' | 'chuong:84' → số nút cửa vào chạm
  for (const id of new Set([...lq].map(LT.nutCua))) {
    const c = suyBoiCanhNut(id);
    for (const g of [c.phan && `phan:${c.phan}`, c.chuong && `chuong:${c.chuong}`].filter(Boolean)) lqGoc.set(g, (lqGoc.get(g) || 0) + 1);
  }
  const dich = new Map();
  for (const b of khoi.values()) {
    for (const x of b.muc.values()) {
      for (const d of x.den) {
        const gd = LT.gocCua(d);
        if (!gd || gd === b.goc) continue;
        if (!dich.has(gd)) {
          const cg = LT.chuGiaiDich(gd, b.nhom[0].slice(5));
          dich.set(gd, {
            den: gd, tu: [], nguoc: cg.nguoc, keo: cg.keo,
            r1: ds.some((k) => LT.thuocGoc(k, gd)) ? 1 : 0, r2: lqGoc.get(gd) || 0,
          });
        }
        if (!dich.get(gd).tu.includes(x.id)) dich.get(gd).tu.push(x.id);
      }
    }
  }
  const xep = [...dich.values()].sort((a, b) => (b.r1 - a.r1) || (b.r2 - a.r2) || ((b.nguoc.length > 0) - (a.nguoc.length > 0)));
  // Chừa chỗ cho chú giải đích hạng đầu (có ứng viên khác bên đó, hoặc cửa vào chạm): câu loại trừ thường rút chữ trước.
  const daSoat = new Set([...khoi.values()].flatMap((b) => [...b.muc.keys()]));
  let uoc = 0;
  for (const t of xep.filter((x, i) => x.r1 || (i === 0 && x.r2))) {
    for (const id of [...t.nguoc, ...t.keo]) if (!daSoat.has(id)) uoc += Buffer.byteLength(cat(chu(id), 260)) + id.length + 8;
  }
  const duPhong = Math.min(3600, Math.max(DU_PHONG, 600 + uoc));
  return { dungSoat, xep, duPhong };
}

/**
 * Lấp chú giải đích theo hạng tới trần. Đích có hạng (có ứng viên, cửa vào chạm, hai chiều) mà không vừa trần thì ghi vào
 * chuGiaiDichConLai; đích không hạng không liệt kê (câu loại trừ đã ghi "→ đích", LLM thêm ứng viên bên đó nếu cần).
 */
function lapChuGiaiDich(ra, xep, daCo, conTrong, du = false, doCo = null, tran = TRAN) {
  const coHang = xep.filter((t) => t.r1 || t.r2 || t.nguoc.length);
  if (!coHang.length) return;
  ra.chuGiaiDich = [];
  ra.chuGiaiDichConLai = coHang.map((t) => t.den);
  let het = false;
  const thu = du ? cayChuGiai().thuTu : null;
  const doChinhXac = doCo || (() => co(ra));
  let coBiet = -1;
  for (const t of coHang) {
    if (het) break;
    const tat = t.r1 || t.r2 ? [...t.nguoc, ...t.keo] : t.nguoc;
    if (du) {
      const ids = tat.filter((id) => {
        const nut = LT.nutCua(id);
        return chu(nut) != null ? !daCo.has(nut) : !daCo.has(id);
      });
      if (!ids.length) { if (tat.length) ra.chuGiaiDichConLai = ra.chuGiaiDichConLai.filter((d) => d !== t.den); continue; }
      const muc = { den: t.den, vi: t.r1 ? 'CO_UNG_VIEN' : t.r2 ? 'CUA_VAO' : 'HAI_CHIEU', tu: t.tu, cau: {} };
      for (const id of ids) {
        const nut = LT.nutCua(id);
        const dsNut = chu(nut) != null ? [...cauDanTren(nut), nut] : [id];
        for (const x of dsNut) {
          if (!daCo.has(x) && !(x in muc.cau) && chu(x) != null) muc.cau[x] = chu(x);
        }
      }
      if (Object.keys(muc.cau).length) {
        muc.cau = Object.fromEntries(Object.entries(muc.cau).sort(([a], [c]) => (thu.get(a) || 0) - (thu.get(c) || 0)));
        ra.chuGiaiDich.push(muc);
      }
      ra.chuGiaiDichConLai = ra.chuGiaiDichConLai.filter((d) => d !== t.den);
      continue;
    }
    const ids = tat.filter((id) => !daCo.has(id));
    if (!ids.length) { if (tat.length) ra.chuGiaiDichConLai = ra.chuGiaiDichConLai.filter((d) => d !== t.den); continue; }
    const muc = { den: t.den, vi: t.r1 ? 'CO_UNG_VIEN' : t.r2 ? 'CUA_VAO' : 'HAI_CHIEU', tu: t.tu, cau: {} };
    if (coBiet >= 0) coBiet += Buffer.byteLength(JSON.stringify(muc)) + 48;
    ra.chuGiaiDich.push(muc);
    ra.chuGiaiDichConLai = ra.chuGiaiDichConLai.filter((d) => d !== t.den);
    let n = 0;
    for (const id of ids) {
      const dan = LT.cauDan(id);
      const moi = [];
      let tangToiDa = 48;
      if (dan && !daCo.has(dan) && !(dan in muc.cau)) {
        const vDan = cat(chu(dan), 200);
        muc.cau[dan] = vDan;
        moi.push(dan);
        tangToiDa += Buffer.byteLength(JSON.stringify(dan)) + Buffer.byteLength(JSON.stringify(vDan)) + 2;
      }
      const vId = cat(chu(id), 260);
      muc.cau[id] = vId;
      moi.push(id);
      tangToiDa += Buffer.byteLength(JSON.stringify(id)) + Buffer.byteLength(JSON.stringify(vId)) + 2;
      if (coBiet >= 0 && coBiet + tangToiDa <= tran) {
        coBiet += tangToiDa;
      } else {
        coBiet = doChinhXac();
        if (coBiet > tran) {
          for (const k of moi) delete muc.cau[k];
          coBiet = -1;
          het = true;
          break;
        }
      }
      n += 1;
    }
    if (!n) {
      ra.chuGiaiDich.pop();
      ra.chuGiaiDichConLai.push(t.den);
      coBiet = -1;
    } else if (n < ids.length) {
      muc.conLai = ids.length - n;
      if (coBiet >= 0) coBiet += 24;
    }
    if (coBiet < 0 || coBiet > tran) {
      coBiet = doChinhXac();
      if (coBiet > tran) {
        if (muc.conLai) delete muc.conLai;
        coBiet = -1;
        het = true;
      }
    }
  }
  if (!ra.chuGiaiDich.length) delete ra.chuGiaiDich;
  if (!ra.chuGiaiDichConLai.length) delete ra.chuGiaiDichConLai;
}

// ─────────────── gói đủ (HS_GOI_BAC_DU) ───────────────
let CAY = null; // nút cha → [nút con] của chú giải (cg, cgpn, ct, kq), theo thứ tự kho
function cayChuGiai() {
  if (CAY) return CAY;
  CAY = { con: new Map(), thuTu: new Map() };
  let i = 0;
  for (const id of nap().van.keys()) {
    CAY.thuTu.set(id, i += 1);
    if (!/:(cg|cgpn|ct|kq):/.test(id)) continue;
    const cha = id.replace(/:[^:]+$/, '');
    if (!CAY.con.has(cha)) CAY.con.set(cha, []);
    CAY.con.get(cha).push(id);
  }
  return CAY;
}
const conChau = (id) => { const ra = []; const di = (x) => { for (const c of cayChuGiai().con.get(x) || []) { ra.push(c); di(c); } }; di(id); return ra; };
/** Câu dẫn của một mục chú giải, từ trên xuống ("1. Phần này không bao gồm:" của mục (e)) — chỉ nút có chữ. */
function cauDanTren(id) {
  const ra = [];
  let x = LT.nutCua(id);
  const daQua = new Set([x]);
  for (;;) {
    const cha = chaCua(x) || x.replace(/:[^:]+$/, '');
    if (!cha || cha === x || daQua.has(cha) || !/:(cg|cgpn|ct|kq):/.test(cha) || chu(cha) == null) break;
    daQua.add(cha);
    ra.unshift(cha); x = cha;
  }
  return ra;
}

/**
 * Bậc 4, gói đủ: câu loại trừ của Phần/Chương chứa ứng viên (cạnh LOAI_SANG) và đoạn chú giải chi tiết riêng của nhóm có cạnh
 * LOAI_SANG — trọn nút, có câu dẫn, nguyên văn, không rút chữ. Thứ tự: theo kho trong từng gốc.
 */
function soatLoaiTruDu(ds) {
  const khoi = new Map();
  const ghi = (goc, m, nut) => {
    if (!khoi.has(goc)) khoi.set(goc, { goc, nhom: [], ids: new Set() });
    const b = khoi.get(goc);
    if (!b.nhom.includes(`bieu:${m}`)) b.nhom.push(`bieu:${m}`);
    for (const id of [...cauDanTren(nut), nut]) if (chu(id) != null) b.ids.add(id);
  };
  for (const m of ds) {
    for (const x of LT.loaiTruRa(m)) ghi(LT.gocCua(x.id), m, LT.nutCua(x.id));
    for (const nut of LT.luatKeoCungGoc(m)) ghi(LT.gocCua(nut), m, nut);
    for (const nut of LT.loaiTruNhom(m)) ghi(`nhom:${m}`, m, nut);
  }
  const thu = cayChuGiai().thuTu;
  return [...khoi.values()].map((b) => ({
    goc: b.goc, nhom: b.nhom,
    cau: Object.fromEntries([...b.ids].sort((a, c) => (thu.get(a) || 0) - (thu.get(c) || 0)).map((id) => [id, chu(id)])),
  }));
}

/** Mọi cặp (id, chữ luật) đang có trong gói — chỉ những chữ trùng nguyên văn kho. */
function chuTrongGoi(ra) {
  const cap = [];
  for (const l of ra.luaChon || []) cap.push([l.id, l.chu]);
  for (const b of [...(ra.soatLoaiTru || []), ...(ra.chuGiaiDich || []), ...(ra.chuGiaiDanChieu || [])]) for (const [id, v] of Object.entries(b.cau || {})) cap.push([id, v]);
  for (const b of ra.phaiDoc || []) for (const m of b.muc || []) if (m.nguyenVan != null) cap.push([m.id, m.nguyenVan]);
  for (const [id, v] of Object.entries(ra.nguonDieuKien || {})) cap.push([id, v]);
  for (const g of ra.giaiChong || []) if (g.theo) cap.push([g.theo, g.chu]);
  for (const m of ra.diemMoHo || []) {
    if (m && m.luat && !Array.isArray(m.luat)) {
      for (const [id, v] of Object.entries(m.luat)) if (typeof v === 'string' && v && v !== '(dòng trong luaChon)') cap.push([id, v]);
    }
  }
  for (const b of [...(ra.dinhNghiaChuong || []), ...(ra.uuTienChuong || []), ...(ra.canhTranhChuong || [])]) {
    for (const [id, v] of Object.entries(b.cau || {})) cap.push([id, v]);
  }
  for (const m of ra.diemMoHoChuong || []) {
    if (m && m.luat && !Array.isArray(m.luat)) {
      for (const [id, v] of Object.entries(m.luat)) if (typeof v === 'string' && v) cap.push([id, v]);
    }
  }
  if (ra.chuGiaiCapChuong) {
    for (const b of [...(ra.chuGiaiCapChuong.phanRanh || []), ...(ra.chuGiaiCapChuong.dinhNghia || []), ...(ra.chuGiaiCapChuong.uuTien || [])]) {
      for (const [id, v] of Object.entries(b.cau || {})) cap.push([id, v]);
    }
  }
  return cap.filter(([id, v]) => typeof v === 'string' && v === chu(id));
}

/** Mọi id luật (có chữ trong kho) mà gói đang mang, kèm khối chứa nó — kể cả mục phaiDoc chỉ có cauDau. */
function idTrongGoi(ra) {
  const o = new Map();
  const ghi = (id, cho) => { if (chu(id) != null && !o.has(id)) o.set(id, cho); };
  for (const l of ra.luaChon || []) ghi(l.id, { khoi: 'luaChon' });
  for (const k of ['soatLoaiTru', 'chuGiaiDich', 'chuGiaiDanChieu']) {
    for (const b of ra[k] || []) for (const id of Object.keys(b.cau || {})) ghi(id, { khoi: k, goc: b.goc, nhom: b.nhom, den: b.den, vi: b.vi, tu: b.tu });
  }
  for (const b of ra.phaiDoc || []) for (const m of b.muc || []) ghi(m.id, { khoi: 'phaiDoc', buoc: b.buoc });
  for (const id of Object.keys(ra.nguonDieuKien || {})) ghi(id, { khoi: 'nguonDieuKien' });
  for (const g of ra.giaiChong || []) if (g.theo) ghi(g.theo, { khoi: 'giaiChong' });
  for (const m of ra.diemMoHo || []) {
    if (m && m.luat && !Array.isArray(m.luat)) {
      for (const [id, v] of Object.entries(m.luat)) if (typeof v === 'string' && v && v !== '(dòng trong luaChon)') ghi(id, { khoi: 'diemMoHo' });
    }
  }
  if (ra.chuGiaiCapChuong) {
    for (const k of ['phanRanh', 'dinhNghia', 'uuTien']) {
      for (const b of ra.chuGiaiCapChuong[k] || []) for (const id of Object.keys(b.cau || {})) ghi(id, { khoi: 'chuGiaiCapChuong', nhomCon: k });
    }
  }
  return o;
}
/** id có trọn nguyên văn trong tập `tron`; câu "X#n" tính là có khi nút X có trọn chữ và chứa câu đó. */
const coTronVan = (tron, id) => {
  if (tron.has(id)) return true;
  const g = nutGoc(id);
  return g !== id && tron.has(g) && String(chu(g)).includes(String(chu(id)).trim());
};

/**
 * Gói đủ là SIÊU TẬP của gói hiện hành: id luật nào gói hiện hành (công tắc TẮT) đang cho LLM đọc mà gói đủ chưa mang trọn
 * nguyên văn thì đưa vào đúng khối của nó, trọn nút (câu "X#n" → nút X). Phần này bắt buộc: không bị trần cắt, cỡ ghi ở kichThuoc.
 */
function buGoiCu(ra, giu, buoc, viTri, lq) {
  const tron = new Set(chuTrongGoi(ra).map(([id]) => id));
  const thu = cayChuGiai().thuTu;
  const xep = (cau) => Object.fromEntries(Object.entries(cau).sort(([a], [c]) => (thu.get(a) || 0) - (thu.get(c) || 0)));
  const sua = new Set();
  for (const [id, cho] of giu) {
    if (coTronVan(tron, id)) continue;
    const g = nutGoc(id);
    const dua = g !== id && chu(g) != null ? g : id;
    if (cho.khoi === 'phaiDoc' && buoc.has(cho.buoc)) {
      const b = buoc.get(cho.buoc);
      b.muc.push({ id: dua, ...(lq.has(dua) ? { lienQuan: true } : {}), nguyenVan: chu(dua) });
      if (b.tong < b.muc.length) b.tong = b.muc.length;
      b.muc.sort((a, c) => (viTri.get(a.id) ?? 1e9) - (viTri.get(c.id) ?? 1e9));
    } else if (cho.khoi === 'soatLoaiTru' || cho.khoi === 'chuGiaiDich' || cho.khoi === 'chuGiaiDanChieu') {
      ra[cho.khoi] ||= [];
      const khop = (b) => (cho.khoi === 'soatLoaiTru' ? b.goc === cho.goc : b.den === cho.den);
      let b = ra[cho.khoi].find(khop);
      if (!b) {
        b = cho.khoi === 'soatLoaiTru' ? { goc: cho.goc, nhom: cho.nhom, cau: {} }
          : cho.khoi === 'chuGiaiDich' ? { den: cho.den, vi: cho.vi, tu: cho.tu, cau: {} } : { den: cho.den, tu: cho.tu || [], cau: {} };
        ra[cho.khoi].push(b);
      }
      b.cau[dua] = chu(dua); sua.add(b);
      if (cho.khoi === 'chuGiaiDich') {
        if (b.conLai) { b.conLai -= 1; if (b.conLai <= 0) delete b.conLai; }
        if (ra.chuGiaiDichConLai) { ra.chuGiaiDichConLai = ra.chuGiaiDichConLai.filter((d) => d !== cho.den); if (!ra.chuGiaiDichConLai.length) delete ra.chuGiaiDichConLai; }
      }
    } else {
      (ra.nguonDieuKien ||= {})[dua] = chu(dua);
    }
    tron.add(dua);
  }
  for (const b of sua) b.cau = xep(b.cau);
}

function danChieuCua(id, v) {
  if (v === chu(id)) {
    let canh = _demDanChieu.get(id);
    if (canh === undefined) {
      canh = rutDanChieuCau(v, { id, nutId: LT.nutCua(id) }).canh;
      _demDanChieu.set(id, canh);
    }
    return canh;
  }
  return rutDanChieuCau(v, { id, nutId: LT.nutCua(id) }).canh;
}

/**
 * Dẫn chiếu khép kín: chữ luật nào trong gói nhắc "Chú giải N …" thì đưa nguyên văn chú giải đó, câu dẫn của nó và mọi mục con;
 * lặp trên chữ mới đưa vào tới khi không còn dẫn chiếu thiếu (trần 8 vòng; còn thiếu thì ghi danChieuConLai, không im lặng).
 */
function moRongDanChieu(ra) {
  const daQuet = new Set();
  for (let vong = 0; vong < 8; vong += 1) {
    const cap = chuTrongGoi(ra);
    const coSan = new Set(cap.map(([id]) => id));
    const them = [];
    for (const [id, v] of cap) {
      if (daQuet.has(id)) continue;
      daQuet.add(id);
      for (const e of danChieuCua(id, v)) {
        if (e.dang !== 'chu_giai' || chu(e.den) == null) continue;
        const can = [...cauDanTren(e.den), e.den, ...conChau(e.den)].filter((x) => chu(x) != null && !coSan.has(x));
        if (can.length) them.push({ den: e.den, tu: id, can });
      }
    }
    if (!them.length) { delete ra.danChieuConLai; return; }
    ra.chuGiaiDanChieu ||= [];
    for (const t of them) {
      let b = ra.chuGiaiDanChieu.find((x) => x.den === t.den);
      if (!b) { b = { den: t.den, tu: [], cau: {} }; ra.chuGiaiDanChieu.push(b); }
      if (!b.tu.includes(t.tu)) b.tu.push(t.tu);
      for (const x of t.can) if (!coSan.has(x)) { b.cau[x] = chu(x); coSan.add(x); }
    }
    ra.chuGiaiDanChieu = ra.chuGiaiDanChieu.filter((b) => Object.keys(b.cau).length);
    ra.danChieuConLai = them.map((t) => t.den);
  }
}

/** Điểm mơ hồ dạng ngắn (câu hỏi, id câu luật, kết luận, câu hỏi khách) và dạng đủ (thêm nguyên văn câu luật, cách chốt). */
function moHo(m, trongGoi, du) {
  const pb = m.phanBien || {}; const ch = m.chotNguoiDoc || {};
  const ketLuan = ch.ketLuanCuoi || pb.ketLuan || null;
  const hoi = ch.cauHoiKhach || pb.cauHoiKhach || '';
  const luatIds = [...new Set((m.canCuNguoiDoc || []).map((c) => c.idCau).filter(Boolean))].slice(0, du ? 5 : 6);
  const luat = du
    ? Object.fromEntries(luatIds.map((id) => [id, trongGoi.has(nutGoc(id)) ? '(dòng trong luaChon)' : cat(chu(id) ?? '', 160)]))
    : luatIds;
  return {
    id: m.id, van: cat(m.cauHoi, du ? 260 : 160), luat, ketLuan,
    ...(du || /CHỐT/.test(ketLuan || '') ? { cachChot: cat(pb.cachChot, du ? 300 : 180) } : {}),
    ...(/CHƯA ĐỦ/.test(ketLuan || '') && hoi ? { hoiKhach: cat(hoi, du ? 300 : 200) } : {}),
  };
}

const MO_TA_MO = { NGHIA_THUONG: 'nghĩa thường, luật không định nghĩa', DINH_NGHIA_LUAT: 'định nghĩa', MO_TA_HUONG_DAN: 'mô tả', NGUONG: 'ngưỡng' };
function dieuKienNgan(d) {
  const nguon = [].concat(d.moNguon || []).slice(0, 2);
  const mo = MO_TA_MO[d.mo];
  // nguồn là một dòng biểu (ví dụ "Của hàng hóa thuộc phân nhóm 8479.89.10"): kèm nguyên văn dòng đó, LLM không phải đoán dòng ấy là gì
  const ke = nguon.map((id) => (/^bieu:/.test(id) && chu(id) ? `${id} “${cat(chu(id), 140)}”` : id));
  return cat(d.cauHoi, 120) + (mo ? ` [${mo}${ke.length ? ': ' + ke.join(', ') : ''}]` : '');
}

function dieuKienDu(d) {
  const nguon = [].concat(d.moNguon || []);
  const mo = MO_TA_MO[d.mo];
  const ke = nguon.map((id) => (/^bieu:/.test(id) && chu(id) ? `${id} “${chu(id)}”` : id));
  return String(d.cauHoi || '') + (mo ? ` [${mo}${ke.length ? ': ' + ke.join(', ') : ''}]` : '');
}

function moHoDu(m, trongGoi) {
  const pb = m.phanBien || {}; const ch = m.chotNguoiDoc || {};
  const ketLuan = ch.ketLuanCuoi || pb.ketLuan || null;
  const hoi = ch.cauHoiKhach || pb.cauHoiKhach || '';
  const luatIds = [...new Set((m.canCuNguoiDoc || []).map((c) => c.idCau).filter(Boolean))];
  const luat = Object.fromEntries(luatIds.map((id) => [id, trongGoi.has(nutGoc(id)) ? '(dòng trong luaChon)' : (chu(id) ?? '')]));
  return {
    id: m.id, van: String(m.cauHoi || ''), luat, ketLuan,
    ...(pb.cachChot ? { cachChot: String(pb.cachChot) } : {}),
    ...(/CHƯA ĐỦ/.test(ketLuan || '') && hoi ? { hoiKhach: String(hoi) } : {}),
  };
}

/** Bậc 6/8 gói đủ (HS_GOI_BAC_DU): đưa trọn 100% diemMoHo, giaiChong, dieuKien mọi dòng anh em và nguonDieuKien nguyên văn (không cắt). */
function lapHoSoDu(ra, hs, lq) {
  if (!hs.moHo.length && !hs.giaiChong.length && !hs.dieuKien.size) return;
  ra.huongDan += HD_HO_SO;
  const demEn = new Map(); for (const l of ra.luaChon) if (l.en) demEn.set(l.en, (demEn.get(l.en) || 0) + 1);
  for (const l of ra.luaChon) if (l.en && demEn.get(l.en) > 1) delete l.en;
  const trongLuaChon = new Set(ra.luaChon.map((l) => l.id));
  const chamTen = (m) => (m.canCuNguoiDoc || []).some((c) => lq.has(c.idCau) || lq.has(nutGoc(c.idCau)));
  const xep = [...hs.moHo].sort((a, b) => chamTen(b) - chamTen(a));
  if (xep.length) ra.diemMoHo = xep.map((m) => moHoDu(m, trongLuaChon));
  if (hs.giaiChong.length) {
    ra.giaiChong = hs.giaiChong.map((g) => ({ cap: g.cap, theo: g.nguon, chu: chu(g.nguon) ?? g.trich }));
  }
  const nguon = [];
  for (const l of ra.luaChon) {
    const dsDk = hs.dieuKien.get(l.id) || [];
    if (!dsDk.length) continue;
    l.dieuKien = dsDk.map((d) => {
      for (const id of [].concat(d.moNguon || [])) if (!/^bieu:/.test(id) && !nguon.includes(id)) nguon.push(id);
      return dieuKienDu(d);
    });
  }
  for (const id of nguon) {
    const c = chu(id); if (c == null) continue;
    (ra.nguonDieuKien ||= {})[id] = c;
  }
}

/** Bậc 6/8 — hồ sơ đọc một lần của các dòng con: điểm mơ hồ (ngắn) → giải chồng → điều kiện từng dòng → nâng điểm mơ hồ lên dạng đủ. */
function lapHoSo(ra, hs, lq, conTrong, doCo = null, tran = TRAN) {
  if (!hs.moHo.length && !hs.giaiChong.length && !hs.dieuKien.size) return;
  ra.huongDan += HD_HO_SO;
  // tên tiếng Anh lặp ở nhiều dòng anh em không phân biệt được dòng nào: bớt trước (phần phụ)
  const demEn = new Map(); for (const l of ra.luaChon) if (l.en) demEn.set(l.en, (demEn.get(l.en) || 0) + 1);
  for (const l of ra.luaChon) if (l.en && demEn.get(l.en) > 1) delete l.en;
  const trongGoi = new Set([...ra.luaChon.map((l) => l.id), ...(ra.duongDan || [])]);
  const chamTen = (m) => (m.canCuNguoiDoc || []).some((c) => lq.has(c.idCau) || lq.has(nutGoc(c.idCau)));
  const xep = [...hs.moHo].sort((a, b) => chamTen(b) - chamTen(a));
  const doChinhXac = doCo || (() => co(ra));
  let coBiet = -1;
  const kiem = (tangToiDa) => {
    if (coBiet >= 0 && coBiet + tangToiDa <= tran) {
      coBiet += tangToiDa;
      return true;
    }
    coBiet = doChinhXac();
    return coBiet <= tran;
  };
  if (xep.length) { ra.diemMoHo = []; ra.diemMoHoConLai = xep.map((m) => m.id); }
  const vao = [];
  for (const m of xep) {
    const item = moHo(m, trongGoi, false);
    ra.diemMoHo.push(item);
    ra.diemMoHoConLai = ra.diemMoHoConLai.filter((x) => x !== m.id);
    if (!kiem(Buffer.byteLength(JSON.stringify(item)) + 48)) {
      ra.diemMoHo.pop();
      ra.diemMoHoConLai.push(m.id);
      coBiet = -1;
    } else {
      vao.push(m);
    }
  }
  if (hs.giaiChong.length) {
    ra.giaiChong = [];
    if (coBiet >= 0) coBiet += 48;
    for (const g of hs.giaiChong) {
      const item = { cap: g.cap, theo: g.nguon, chu: cat(chu(g.nguon) ?? g.trich, 180) };
      ra.giaiChong.push(item);
      if (!kiem(Buffer.byteLength(JSON.stringify(item)) + 48)) { ra.giaiChong.pop(); coBiet = -1; break; }
    }
    if (!ra.giaiChong.length) { delete ra.giaiChong; coBiet = -1; }
  }
  let thieuDk = 0;
  const nguon = []; // câu luật (không phải dòng biểu) mà điều kiện đã đưa dẫn tới — đưa nguyên văn một lần
  for (const l of ra.luaChon) {
    for (const d of hs.dieuKien.get(l.id) || []) {
      const dkStr = dieuKienNgan(d);
      (l.dieuKien ||= []).push(dkStr);
      if (!kiem(Buffer.byteLength(JSON.stringify(dkStr)) + 48)) { l.dieuKien.pop(); coBiet = -1; thieuDk += 1; continue; }
      for (const id of [].concat(d.moNguon || []).slice(0, 2)) if (!/^bieu:/.test(id) && !nguon.includes(id)) nguon.push(id);
    }
    if (l.dieuKien && !l.dieuKien.length) { delete l.dieuKien; coBiet = -1; }
  }
  if (thieuDk) { ra.dieuKienConLai = thieuDk; if (!kiem(48)) { delete ra.dieuKienConLai; coBiet = -1; } }
  // nguyên văn nguồn của điều kiện (ví dụ chú giải chi tiết nêu "đồ phụ trợ may mặc" gồm những gì): LLM không phải đoán phạm vi dòng
  for (const id of nguon) {
    const c = chu(id); if (!c) continue;
    const val = cat(c, 220);
    (ra.nguonDieuKien ||= {})[id] = val;
    if (!kiem(Buffer.byteLength(JSON.stringify(id)) + Buffer.byteLength(JSON.stringify(val)) + 48)) { delete ra.nguonDieuKien[id]; coBiet = -1; break; }
  }
  if (ra.nguonDieuKien && !Object.keys(ra.nguonDieuKien).length) { delete ra.nguonDieuKien; coBiet = -1; }
  vao.forEach((m, i) => {
    const cu = ra.diemMoHo[i];
    const moi = moHo(m, trongGoi, true);
    ra.diemMoHo[i] = moi;
    if (!kiem(Buffer.byteLength(JSON.stringify(moi)) + 48)) { ra.diemMoHo[i] = cu; coBiet = -1; }
  });
  if (ra.diemMoHo && !ra.diemMoHo.length) delete ra.diemMoHo;
  if (ra.diemMoHoConLai && !ra.diemMoHoConLai.length) delete ra.diemMoHoConLai;
}

/** Chuẩn bị dữ liệu cấp chương đã chuẩn hoá (toạ độ nguyên văn từ ghim-toa-do) cho các chương ứng viên. */
function chuanBiDuLieuCapChuong(dsChuong, lq) {
  const tapChuong = new Set(dsChuong);
  const chamLq = (ids) => (ids || []).some((id) => lq.has(id) || lq.has(nutGoc(id)) || lq.has(LT.nutCua(id)));
  const canhTranh = [];
  const gopCanhTranh = new Map();
  const dinhNghia = [];
  const uuTien = [];
  const diemMoHo = [];
  const khoiLoaiTru = new Map();

  for (const cc of dsChuong) {
    const hs = hoSoCapChuong(cc);
    if (!hs) continue;

    for (const lt of hs.loaiTru) {
      const chonDich = lt.chuongDich.some((d) => d !== cc && tapChuong.has(d));
      for (const id of lt.canCuIds) {
        if (chu(id) == null) continue;
        const goc = LT.gocCua(id) || `chuong:${cc}`;
        if (!khoiLoaiTru.has(goc)) khoiLoaiTru.set(goc, { goc, chuong: [], muc: new Map() });
        const b = khoiLoaiTru.get(goc);
        if (!b.chuong.includes(`chuong:${cc}`)) b.chuong.push(`chuong:${cc}`);
        const uu = chonDich || chamLq([id]);
        const cu = b.muc.get(id);
        if (!cu) b.muc.set(id, { id, uu, den: [...lt.chuongDich] });
        else {
          if (uu) cu.uu = true;
          for (const d of lt.chuongDich) if (!cu.den.includes(d)) cu.den.push(d);
        }
      }
    }

    for (const ct of hs.canhTranh) {
      for (const den of ct.chuongDich) {
        if (den === cc || !tapChuong.has(den)) continue;
        const khoa = `${cc}->${den}`;
        if (!gopCanhTranh.has(khoa)) gopCanhTranh.set(khoa, { tu: cc, den, ids: [], da: new Set() });
        const g = gopCanhTranh.get(khoa);
        for (const id of ct.canCuIds) {
          if (chu(id) != null && !g.da.has(id)) {
            g.da.add(id);
            g.ids.push(id);
          }
        }
      }
    }

    for (const dn of hs.dinhNghia) {
      const ids = dn.canCuIds.filter((id) => chu(id) != null);
      if (ids.length) dinhNghia.push({ chuong: cc, thuatNgu: dn.thuatNgu, ids, uu: chamLq(ids) });
    }

    for (const ut of hs.uuTien) {
      const ids = ut.canCuIds.filter((id) => chu(id) != null);
      if (ids.length) uuTien.push({ chuong: cc, thuTu: ut.thuTu, ids, uu: chamLq(ids) });
    }

    for (const mh of hs.diemMoHo) {
      const ids = mh.canCuIds.filter((id) => chu(id) != null);
      diemMoHo.push({ ...mh, chuong: cc, ids, uu: chamLq(ids) });
    }
  }

  for (const g of gopCanhTranh.values()) {
    if (g.ids.length) canhTranh.push({ tu: g.tu, den: g.den, ids: g.ids, uu: chamLq(g.ids) });
  }
  canhTranh.sort((a, b) => Number(b.uu) - Number(a.uu));
  dinhNghia.sort((a, b) => Number(b.uu) - Number(a.uu));
  uuTien.sort((a, b) => (Number(b.uu) - Number(a.uu)) || ((a.thuTu ?? 999) - (b.thuTu ?? 999)));
  diemMoHo.sort((a, b) => Number(b.uu) - Number(a.uu));

  return { khoiLoaiTru, canhTranh, dinhNghia, uuTien, diemMoHo };
}

/** Dựng object cau { [id]: text } chỉ từ ghim-toa-do chu(id), có hoặc không rút ngắn theo cờ du. */
function taoBangCau(ids, du, gioiHanChu = 200) {
  const cau = {};
  for (const id of ids) {
    const txt = chu(id);
    if (txt == null) continue;
    cau[id] = du ? txt : cat(txt, gioiHanChu);
  }
  return cau;
}

// ─────────────── bậc gốc và bậc Chương (đi luật từ trên cùng) ───────────────
// Hai bậc này đưa trọn theo kho: không lọc theo tên hàng, không xếp hạng, không trần cỡ. Mọi chữ trong gói là nguyên văn của
// một nút kho (id ghi kèm). Đọc kho lỗi, thiếu tệp hay thiếu chữ thì trả { loi, loiKho: true } hoặc ném lỗi, không trả gói thiếu.
const HD_GOC = 'Bậc gốc: đọc quyTacTongQuat (nguyên văn 6 Quy tắc tổng quát) trước. Giữ MỌI Chương mà tên có thể bao trùm hàng (bỏ sót Chương đúng là lỗi nặng nhất; được giữ nhiều Chương). Chương có hai tên khác nhau trong kho thì chu là chữ Biểu (nút idChu), tenTheoChuGiai là chữ tệp chú giải: xét cả hai. Với TỪNG Chương giữ lại, gọi goiBac({ chuong: "<chương 2 số>", du: true }) để đọc trọn chú giải Phần, chú giải Chương và tên mọi nhóm của Chương đó. chuongNgoaiPhan là Chương đứng ngoài 21 Phần: cách áp dụng nằm trong chú giải của chính Chương đó, đọc bằng goiBac({ chuong, du: true }). Chưa biết hàng là gì thì dừng ở đây và hỏi.';
const HD_NHOM_TRONG_CHUONG = 'Nhóm trong Chương: đọc chuGiaiPhan và chuGiaiChuong TRƯỚC; câu loại trừ đưa hàng sang Chương khác thì đọc thêm Chương đó bằng goiBac({ chuong: "<chương>", du: true }). Chú giải nhắc tới phân chương thì dải nhóm của từng phân chương ghi ở phanChuong (tu đến den). Rồi giữ các nhóm mà lời văn bao trùm hàng. Gom nhóm giữ lại của mọi Chương, gọi goiBac({ ungVien: [nhóm 4 số], q, du: true }) để soát loại trừ và phân biệt: mỗi lần tối đa 5 nhóm (nhóm gửi thừa không được xét, ghi ở ungVienBiBo); nhiều hơn thì chia nhiều lần, rồi so các nhóm còn đứng vững với nhau ở lần cuối.';
const HD_CHUONG_NGOAI_PHAN = 'Chương này đứng ngoài 21 Phần của Danh mục. Cách áp dụng nằm trong chuGiaiChuong của chính Chương này: đọc trọn chuGiaiChuong (gói chưa kèm thì gọi goiBac({ chuong, du: true })) TRƯỚC khi dùng bất kỳ nhóm nào ở luaChon.';
const LAY_DU_CHUONG = 'Gói này chưa kèm chú giải (số nút ghi ở chuGiaiConLai): gọi goiBac({ chuong, du: true }) để lấy trọn nguyên văn.';
const GHI_CHU_KHAI_QUAT = 'Chú giải tổng quát của Phần và Chương (lớp hướng dẫn, không phải luật) không nằm trong gói; số nút ghi ở khaiQuatConLai. Lấy trọn bằng goiBac({ chuong, kemHuongDan: true }), tức GET /api/goi-bac?chuong=<chương>&huongDan=1.';
const GHI_CHU_KEM_HUONG_DAN = 'khaiQuatPhan và khaiQuatChuong là chú giải tổng quát của Phần và Chương (lớp hướng dẫn, không phải luật), nguyên văn, đúng thứ tự kho, gồm cả nút dưới phân chương.';
const LOI_CHUONG = 'chuong phải là mã chương 2 số (ví dụ "38", "chuong:38" hoặc "bieu:38"). Bộ chọn hiện có: goc, chuong, ungVien, nut.';
const LOI_GOC = 'goc chỉ nhận true. Bộ chọn hiện có: goc (true: mọi Chương), chuong (mã chương 2 số), ungVien (danh sách nhóm 4 số), nut (mã HS 4–8 số).';
const ID_QUY_TAC_1 = 'gir:1';
const GOC_LUAT = path.join(__dirname, '..', '..', 'data', 'luat-goc');
let _luatCapChuong = null;
let _daiPhanChuong = null;

const loiKho = (cau) => ({ loi: [cau], loiKho: true });
const laChu = (s) => typeof s === 'string' && s.trim() !== '';
/** Mục nào thiếu chữ thì cả gói là lỗi (nêu tối đa 5 id): không bao giờ trả gói có chữ rỗng. */
function loiThieuChu(dsMuc) {
  const thieu = dsMuc.filter((x) => !laChu(x.chu)).map((x) => x.idChu || x.id);
  if (!thieu.length) return null;
  return loiKho(`Nguồn chữ thiếu nguyên văn của ${thieu.length} nút: ${thieu.slice(0, 5).join(', ')}${thieu.length > 5 ? ', …' : ''}.`);
}
/** Đọc một tệp của kho luật gốc qua lib/kho-tep.js (đĩa hoặc nguồn cắm thay đĩa). Lỗi đọc để nổi lên, không nuốt. */
const docKhoLuat = (tep) => khoTep.docTep(`luat-goc/${tep}`, path.join(GOC_LUAT, tep), { toanCuc: true });

/**
 * Chương (nút bieu:<2 số>) và nhóm (nút bieu:<4 số>) có trong Biểu, theo thứ tự Biểu, lấy trong một lượt duyệt cây.
 * Biểu là nguồn sự thật: bảng Phần, Chương chỉ dùng để xếp chỗ.
 */
function chuongVaNhomTrongBieu() {
  const chuong = [];
  const nhom = new Set();
  for (const id of danhSachNutBieu()) {
    if (id.length === 7 && /^bieu:\d{2}$/.test(id)) chuong.push(id.slice(5));
    else if (id.length === 9 && /^bieu:\d{4}$/.test(id)) nhom.add(id.slice(5));
  }
  return { chuong, nhom };
}
/** Bỏ dấu câu và khoảng trắng ở cuối chuỗi bằng vòng lặp (tuyến tính; regex "[…]+$" chạy bậc hai trên chuỗi dài). */
const DUOI_TEN = new Set([' ', '.', ',', ';', ':']);
const catDuoiTen = (s) => { let n = s.length; while (n > 0 && DUOI_TEN.has(s[n - 1])) n -= 1; return s.slice(0, n); };
/** Tên Chương để so: bỏ tiền tố "Chương NN:" hoặc "CHƯƠNG NN -", hoa thường, khoảng trắng thừa và dấu câu cuối. */
const tenDeSo = (s) => catDuoiTen(String(s).replace(/^\s*chương\s+\d{1,2}\s*[:\-–—]\s*/iu, '').replace(/\s+/g, ' ').trim()).toLowerCase();

// Dạng id của kho ở hai tệp phan.jsonl, chuong.jsonl (phan:<số La Mã> hoặc chuong:<2 số>, có thể kèm ":…") và hai lớp của kho.
const RE_ID_PHAN_CHUONG = /^(phan:[IVXL]+|chuong:\d{2})(:|$)/;
const LOP_KHO = new Set(['LUAT', 'HUONG_DAN']);
/** Bản ghi hợp lệ của phan.jsonl, chuong.jsonl: là đối tượng, id là chuỗi đúng dạng của kho, lop đúng là LUAT hoặc HUONG_DAN. */
const laBanGhiKho = (o) => Boolean(o) && typeof o === 'object' && typeof o.id === 'string' && RE_ID_PHAN_CHUONG.test(o.id) && LOP_KHO.has(o.lop);

/**
 * Nút của từng Phần, Chương trong phan.jsonl và chuong.jsonl, giữ thứ tự trong kho, không lọc theo tên hàng: lớp LUẬT chia
 * thành chú giải, chú giải phân nhóm, tên phân chương; mọi lớp khác (chú giải tổng quát) vào khaiQuat. Kèm ghiChu của bản ghi.
 * Chỉ lưu đệm khi đã đọc trọn cả hai tệp; dòng hỏng cũng là lỗi đọc. goc ghi các bản ghi gốc (phan:<P>, chuong:<cc>) đã thấy,
 * để tệp rỗng hay cụt trước một Chương bị bắt ở bậc Chương thay vì thành gói không có chú giải.
 * Dòng đọc được mà không phải bản ghi hợp lệ của kho (xem laBanGhiKho) thì không vào gói và được đếm ở hong theo từng tệp: hai bậc
 * trên cùng dùng số đếm này để báo lỗi kho (loiBanGhiHong), không lặng lẽ bỏ bản ghi hay xếp nhầm lớp.
 */
function luatCapChuong() {
  if (_luatCapChuong) return _luatCapChuong;
  const nhom = new Map();
  const ghiChu = new Map();
  const goc = new Set();
  const hong = [];
  for (const tep of ['phan.jsonl', 'chuong.jsonl']) {
    let soHong = 0;
    for (const dong of docKhoLuat(tep).split('\n')) {
      if (!dong.trim()) continue;
      const o = JSON.parse(dong);
      if (!laBanGhiKho(o)) { soHong += 1; continue; }
      const id = o.id;
      if (o && o.ghiChu != null) ghiChu.set(id, o.ghiChu);
      const m = RE_ID_PHAN_CHUONG.exec(id);
      if (!m[2]) { goc.add(id); continue; }
      if (!nhom.has(m[1])) nhom.set(m[1], { chuGiai: [], chuGiaiPhanNhom: [], phanChuong: [], khaiQuat: [] });
      const k = nhom.get(m[1]);
      if (o.lop !== 'LUAT') { k.khaiQuat.push(id); continue; }
      if (o.loai === 'CHU_GIAI_PHAN_NHOM') k.chuGiaiPhanNhom.push(id);
      else if (o.loai === 'TEN') k.phanChuong.push(id);
      else k.chuGiai.push(id);
    }
    if (soHong) hong.push({ tep, soHong });
  }
  _luatCapChuong = { nhom, ghiChu, goc, hong };
  return _luatCapChuong;
}
const RONG_LUAT = { chuGiai: [], chuGiaiPhanNhom: [], phanChuong: [], khaiQuat: [] };

/**
 * phan.jsonl, chuong.jsonl có bản ghi không hợp lệ: không biết bản ghi đó là chú giải của Phần, Chương nào và thuộc lớp nào, nên bậc gốc
 * và mọi gói bậc Chương đều báo lỗi kho, cùng cách tệp Biểu có dòng hỏng (loiBieuHong). Dòng sai cú pháp JSON vẫn là lỗi đọc như trước.
 */
function loiBanGhiHong() {
  const { hong } = luatCapChuong();
  if (!hong.length) return null;
  return loiKho(`${hong.map((h) => `${h.tep} hỏng: ${h.soHong} bản ghi không hợp lệ`).join('; ')} (không phải bản ghi, id không đúng dạng của kho, hoặc lop không phải LUAT, HUONG_DAN).`);
}

/** Dải nhóm 4 số (tu, den) của từng phân chương, theo data/luat-goc/phan-chuong-nhom.json. Chỉ đọc khi Chương có phân chương. */
function daiPhanChuong() {
  if (_daiPhanChuong) return _daiPhanChuong;
  const bang = JSON.parse(docKhoLuat('phan-chuong-nhom.json'));
  const ra = new Map();
  for (const r of (bang && Array.isArray(bang.muc) ? bang.muc : [])) if (r && r.id) ra.set(String(r.id), { tu: String(r.tu ?? ''), den: String(r.den ?? '') });
  _daiPhanChuong = ra;
  return ra;
}

/**
 * Quy tắc tổng quát lớp LUẬT (13 nút của gir.jsonl), nguyên văn, đúng thứ tự kho, lấy qua lib/gir.js (nguồn duy nhất cho trích dẫn
 * Quy tắc tổng quát). Trả { ds, quyTac1 } hoặc { loi }.
 */
function docQuyTacTongQuat() {
  let kq;
  try { kq = gir.traNguyenVanGir({ includeExplanatory: false }); } catch (e) {
    if (e && (e.code === 'ENOENT' || /^Không tìm thấy tệp luật gốc GIR/.test(String(e.message)))) return loiKho('Kho luật gốc thiếu tệp gir.jsonl (Quy tắc tổng quát).');
    throw e;
  }
  const ds = (kq && Array.isArray(kq.items) ? kq.items : []).filter((n) => n && n.lop === 'LUAT').map((n) => ({
    id: n.id,
    chu: typeof n.nguyenVan === 'string' ? n.nguyenVan.normalize('NFC') : null,
    ...(n.ghiChu != null ? { ghiChu: n.ghiChu } : {}),
  }));
  // Đủ đúng 13 nút Quy tắc theo danh sách của lib/gir.js, đúng thứ tự luật: thiếu, thừa hay lệch thứ tự đều là lỗi kho.
  const ids = ds.map((x) => x.id);
  const thieuQt = gir.GIR_ID_QUY_TAC.filter((id) => !ids.includes(id));
  if (thieuQt.length) return loiKho(`Kho luật gốc thiếu Quy tắc tổng quát (${thieuQt.join(', ')}).`);
  if (ids.length !== gir.GIR_ID_QUY_TAC.length || ids.some((id, i) => id !== gir.GIR_ID_QUY_TAC[i])) return loiKho(`Kho luật gốc có Quy tắc tổng quát lệch danh sách ${gir.GIR_ID_QUY_TAC.length} nút (thừa nút hoặc sai thứ tự): ${ids.join(', ')}.`);
  const quyTac1 = ds.find((x) => x.id === ID_QUY_TAC_1);
  return loiThieuChu(ds) || { ds, quyTac1 };
}

// ── Biểu có đủ không: hai bậc trên cùng lấy danh sách Chương và nhóm từ cây Biểu, nên tự soát cây đó với hai nguồn khác của kho. ──
let _nhomCoChuGiai = null;
const keToiDa5 = (ds) => `${ds.slice(0, 5).join(', ')}${ds.length > 5 ? ', …' : ''}`;

/**
 * Nhóm 4 số có chú giải chi tiết (nút nhom:<4 số>:…) trong kho đã nạp, gom theo Chương. Id lấy từ nap() của ghim-toa-do, không đọc
 * lại tệp; dựng lại khi kho được nạp lại. Kho không có trên đĩa (não không đĩa, chữ lấy qua nguồn cắm) thì trả null: không soát được.
 */
function nhomCoChuGiai() {
  let kho;
  try { kho = nap(); } catch (e) {
    if (e && e.code === 'ENOENT') return null;
    throw e;
  }
  if (_nhomCoChuGiai && _nhomCoChuGiai.kho === kho) return _nhomCoChuGiai;
  const theoChuong = new Map();
  const tatCa = [];
  const da = new Set();
  for (const id of kho.van.keys()) {
    if (!id.startsWith('nhom:') || !(id.length === 9 || id[9] === ':')) continue;
    const m = id.slice(5, 9);
    if (da.has(m) || !/^\d{4}$/.test(m)) continue;
    da.add(m);
    tatCa.push(m);
    const cc = m.slice(0, 2);
    if (!theoChuong.has(cc)) theoChuong.set(cc, []);
    theoChuong.get(cc).push(m);
  }
  _nhomCoChuGiai = { kho, theoChuong, tatCa };
  return _nhomCoChuGiai;
}
/** nhom.jsonl có trong kho không, hỏi qua lib/kho-tep.js (đĩa hoặc nguồn cắm thay đĩa). Hỏi mỗi lần gọi, không lưu kết quả. */
const coTepNhom = () => khoTep.coTep('luat-goc/nhom.jsonl', path.join(GOC_LUAT, 'nhom.jsonl'), { toanCuc: true });

/**
 * Biểu đủ nhóm: nhóm 4 số nào có chú giải chi tiết trong kho thì phải có trong Biểu (cc = một Chương; không truyền = mọi Chương).
 * Thiếu là Biểu cụt hoặc có dòng hỏng: lỗi kho. Chương 98 không có chú giải chi tiết nên mất nhóm của riêng Chương 98 không bắt được ở đây;
 * dòng hỏng thì loiBieuHong bắt, còn tệp cụt đúng ranh giới dòng bên trong Chương 98 thì chưa có gì bắt.
 */
function loiBieuThieuNhom(tapNhomBieu, cc) {
  const coCg = nhomCoChuGiai();
  if (!coCg) return null;
  // Não không đĩa mà thư mục kho vẫn có trên đĩa (chỉ còn gir.jsonl), chữ lấy qua nguồn cắm: kho chữ nạp từ đĩa không mang chú giải nhóm
  // nào, danh sách để đối chiếu không có. Cũng như khi cả thư mục kho vắng trên đĩa: không soát chéo được, không báo lỗi oan.
  if (!coCg.tatCa.length && coNguonChu()) return null;
  // Kho có trên đĩa mà nhom.jsonl không có (đĩa hoặc nguồn cắm báo không có), hoặc kho đã nạp không mang chú giải nhóm nào: phép soát
  // chéo này không chạy được. Đó là lỗi kho, không lặng lẽ coi như Biểu đủ nhóm.
  if (!coTepNhom() || !coCg.tatCa.length) return loiKho('Kho luật gốc thiếu tệp nhom.jsonl hoặc tệp không có chú giải nhóm nào: không soát được Biểu có đủ nhóm 4 số hay không.');
  const thieu = (cc ? (coCg.theoChuong.get(cc) || []) : coCg.tatCa).filter((m) => !tapNhomBieu.has(m));
  if (!thieu.length) return null;
  return loiKho(`Biểu thiếu ${thieu.length} nhóm có chú giải trong kho: ${keToiDa5(thieu)} (bieu.jsonl cụt hoặc có dòng hỏng).`);
}

/**
 * Biểu đủ Chương: tập Chương của Biểu phải bằng đúng tập bản ghi gốc chuong:<2 số> của chuong.jsonl. Lệch bên nào cũng là lỗi kho
 * (Biểu cụt hay có dòng Chương hỏng, hoặc chuong.jsonl cụt).
 */
function loiLechChuong(coTrongBieu, goc) {
  const tapBieu = new Set(coTrongBieu);
  const bieuThieu = [...goc].filter((id) => /^chuong:\d{2}$/.test(id)).map((id) => id.slice(7)).filter((cc) => !tapBieu.has(cc));
  const khoThieu = coTrongBieu.filter((cc) => !goc.has(`chuong:${cc}`));
  if (!bieuThieu.length && !khoThieu.length) return null;
  return loiKho(`Kho luật lệch danh sách Chương: ${[
    ...(bieuThieu.length ? [`Biểu thiếu Chương ${keToiDa5(bieuThieu)} (bieu.jsonl cụt hoặc có dòng hỏng)`] : []),
    ...(khoThieu.length ? [`chuong.jsonl thiếu bản ghi gốc của Chương ${keToiDa5(khoThieu)}`] : []),
  ].join('; ')}.`);
}

/**
 * Tệp Biểu có dấu hỏng: có dòng không đọc được, hoặc có nút mà cha không còn trong tệp. Không biết dòng mất thuộc Chương nào, nên
 * bậc gốc và mọi gói bậc Chương đều báo lỗi kho, cùng cách chuong.jsonl và phan.jsonl coi một dòng hỏng là lỗi đọc. Nhờ vậy tệp
 * cụt giữa một dòng ở đuôi (rơi vào Chương 98, Chương không có chú giải chi tiết để đối chiếu) cũng bị bắt.
 */
function loiBieuHong() {
  const h = dauHongBieu();
  if (!h || (!h.dongHong && !h.chaLac.length)) return null;
  return loiKho(`bieu.jsonl hỏng: ${[
    ...(h.dongHong ? [`${h.dongHong} dòng không đọc được`] : []),
    ...(h.chaLac.length ? [`${h.chaLac.length} nút có cha không còn trong tệp (${keToiDa5(h.chaLac)})`] : []),
  ].join('; ')}.`);
}

/** Một Chương trong gói: chu là chữ Biểu (nút idChu); tên trong tệp chú giải khác chữ Biểu thì kèm tenTheoChuGiai nguyên văn. */
function mucChuong(cc, ghiChu) {
  const chuBieu = chu(`bieu:${cc}`);
  const chuCg = chu(`chuong:${cc}`);
  return {
    id: `chuong:${cc}`,
    ma: cc,
    chu: chuBieu,
    idChu: `bieu:${cc}`,
    ...(laChu(chuBieu) && laChu(chuCg) && tenDeSo(chuBieu) !== tenDeSo(chuCg) ? { tenTheoChuGiai: chuCg } : {}),
    ...(ghiChu.has(`chuong:${cc}`) ? { ghiChu: ghiChu.get(`chuong:${cc}`) } : {}),
  };
}
/**
 * Tên Chương trong tệp chú giải (nguyên văn của bản ghi gốc chuong:<cc>), dạng mục để soát chữ. mucChuong so tên này với chữ Biểu để
 * quyết định có kèm tenTheoChuGiai hay không; tên thiếu hay rỗng thì không biết hai tên có khác nhau không, nên là lỗi kho ở bậc gốc
 * và ở bậc Chương đó, không trả gói thiếu tenTheoChuGiai.
 */
const tenGocChuong = (cc) => ({ id: `chuong:${cc}`, chu: chu(`chuong:${cc}`) });

/** Hai bậc mới không bao giờ ném ENOENT trần: thiếu tệp kho (kể cả chế độ không đĩa chưa cắm nguồn) thì trả { loi }. Lỗi đọc khác vẫn nổi lên. */
function bacTuKho(dung) {
  try { return dung(); } catch (e) {
    if (!e || e.code !== 'ENOENT') throw e;
    // Chỉ nêu tên tệp trần, không chép lời lỗi gốc: lấy e.path (lỗi của fs), không có thì đoạn trong nháy đơn (lỗi thiếu tệp do
    // lib/kho-tep.js dựng); đổi gạch chéo ngược thành "/" trước khi cắt để đường dẫn kiểu Windows cũng chỉ còn tên tệp.
    const duong = typeof e.path === 'string' && e.path ? e.path : (/'([^']+)'/.exec(String(e.message)) || [])[1];
    const tep = String(duong || '').split('\\').join('/');
    return loiKho(`Kho luật gốc thiếu tệp${tep ? ` ${path.basename(tep)}` : ''}.`);
  }
}

/**
 * Bậc gốc: mọi Phần và mọi Chương có trong Biểu, nguyên văn tên, kèm nguyên văn Quy tắc tổng quát. Không lọc, không xếp hạng:
 * người đi luật tự chọn Chương ứng viên. Dựng lại mỗi lần gọi (không lưu đệm), nên đổi nguồn chữ là gói đổi theo.
 */
function dungGoiGoc() {
  const { chuong: coTrongBieu, nhom: nhomBieu } = chuongVaNhomTrongBieu();
  if (!coTrongBieu.length) return loiKho('Kho luật không đọc được Biểu: không có Chương nào.');
  const qt = docQuyTacTongQuat();
  if (qt.loi) return qt;
  const { ghiChu, goc } = luatCapChuong();
  const loiBanGhi = loiBanGhiHong();
  if (loiBanGhi) return loiBanGhi;
  // Biểu thiếu Chương hay thiếu nhóm thì không trả gói trông như đủ: soát mỗi lần gọi, không lưu kết quả soát.
  const loiBieu = loiLechChuong(coTrongBieu, goc) || loiBieuThieuNhom(nhomBieu) || loiBieuHong();
  if (loiBieu) return loiBieu;
  const tapBieu = new Set(coTrongBieu);
  const daXep = new Set();
  const muc = (cc) => { daXep.add(cc); return mucChuong(cc, ghiChu); };
  const luaChon = BANG_PHAN_CHUONG.map(([p, ds]) => ({
    id: `phan:${p}`,
    chu: chu(`phan:${p}`),
    ...(ghiChu.has(`phan:${p}`) ? { ghiChu: ghiChu.get(`phan:${p}`) } : {}),
    chuong: ds.filter((cc) => tapBieu.has(cc)).map(muc),
  }));
  const chuongNgoaiPhan = coTrongBieu.filter((cc) => !daXep.has(cc)).map(muc);
  const thieu = loiThieuChu([...luaChon, ...luaChon.flatMap((p) => p.chuong), ...chuongNgoaiPhan]);
  if (thieu) return thieu;
  const thieuTenGoc = loiThieuChu(coTrongBieu.map(tenGocChuong));
  if (thieuTenGoc) return thieuTenGoc;
  const ra = {
    cheDo: 'goi_bac',
    bac: 'gốc',
    nut: null,
    luaChon,
    chuongNgoaiPhan,
    quyTac: qt.quyTac1.chu,
    quyTacId: ID_QUY_TAC_1,
    quyTacTongQuat: qt.ds,
    huongDan: HD_GOC,
  };
  ra.kichThuoc = 0;
  ra.kichThuoc = co(ra);
  ra.kichThuoc = co(ra);
  return ra;
}

/**
 * Bậc Chương: mọi nhóm 4 số của MỘT Chương (nguyên văn tên nhóm trong Biểu) và, khi du = true, trọn chú giải lớp LUẬT của
 * Phần và Chương đó lấy thẳng từ kho, kèm dải nhóm của từng phân chương. kemHuongDan = true thì kèm thêm lớp hướng dẫn.
 * Đủ theo cấu trúc: không rút gọn, không lọc theo tên hàng, không trần cỡ.
 */
function dungGoiNhomTrongChuong(cc, batDu, kemHuongDan) {
  const con = conTrucTiepBieu(cc).filter((id) => /^bieu:\d{4}$/.test(id));
  if (!con.length) {
    // Biểu không có nhóm nào của Chương. chuong.jsonl có bản ghi gốc của Chương này thì đó là Biểu thiếu (lỗi kho), không phải lỗi đầu vào.
    if (luatCapChuong().goc.has(`chuong:${cc}`)) return loiKho(`Biểu không có nhóm nào của Chương ${cc} dù chuong.jsonl có Chương này (bieu.jsonl thiếu, cụt hoặc có dòng hỏng).`);
    // Kho có bản ghi không hợp lệ thì không biết bản ghi gốc của Chương này có nằm trong số đó không: cũng là lỗi kho, không phải lỗi đầu vào.
    return loiBanGhiHong() || { loi: ['Chương không có trong Biểu.'] };
  }
  const qt = docQuyTacTongQuat();
  if (qt.loi) return qt;
  const phan = (BANG_PHAN_CHUONG.find(([, ds]) => ds.includes(cc)) || [])[0] || null;
  const kho = luatCapChuong();
  const loiBanGhi = loiBanGhiHong();
  if (loiBanGhi) return loiBanGhi;
  const thieuGoc = [`chuong:${cc}`, ...(phan ? [`phan:${phan}`] : [])].filter((id) => !kho.goc.has(id));
  if (thieuGoc.length) return loiKho(`Kho luật thiếu bản ghi gốc ${thieuGoc.join(', ')} trong phan.jsonl hoặc chuong.jsonl (tệp rỗng hoặc cụt).`);
  const loiNhom = loiBieuThieuNhom(new Set(con.map((id) => id.slice(5))), cc) || loiBieuHong();
  if (loiNhom) return loiNhom;
  const lp = (phan && kho.nhom.get(`phan:${phan}`)) || RONG_LUAT;
  const lc = kho.nhom.get(`chuong:${cc}`) || RONG_LUAT;
  const ghiChuCua = (id) => (kho.ghiChu.has(id) ? { ghiChu: kho.ghiChu.get(id) } : {});
  const bang = (ids) => ids.map((id) => ({ id, chu: chu(id), ...ghiChuCua(id) }));
  const ra = {
    cheDo: 'goi_bac',
    bac: 'nhóm trong chương',
    nut: `chuong:${cc}`,
    duongDan: [...(phan ? [`phan:${phan}`] : []), `chuong:${cc}`],
    ...(phan ? { phan: { id: `phan:${phan}`, chu: chu(`phan:${phan}`), ...ghiChuCua(`phan:${phan}`) } } : {}),
    chuong: mucChuong(cc, kho.ghiChu),
    luaChon: con.map((id) => ({ id, ma: id.slice(5), chu: chu(id) })),
    quyTac: qt.quyTac1.chu,
    quyTacId: ID_QUY_TAC_1,
    huongDan: phan ? HD_NHOM_TRONG_CHUONG : HD_CHUONG_NGOAI_PHAN,
  };
  const coChu = [...(ra.phan ? [ra.phan] : []), ra.chuong, ...ra.luaChon];
  coChu.push(tenGocChuong(cc));
  if (batDu) {
    ra.chuGiaiPhan = bang(lp.chuGiai);
    ra.chuGiaiChuong = bang(lc.chuGiai);
    ra.chuGiaiPhanNhom = bang([...lp.chuGiaiPhanNhom, ...lc.chuGiaiPhanNhom]);
    coChu.push(...ra.chuGiaiPhan, ...ra.chuGiaiChuong, ...ra.chuGiaiPhanNhom);
    if (lc.phanChuong.length) {
      const dai = daiPhanChuong();
      const laNhomCuaChuong = (m) => /^\d{4}$/.test(m) && m.startsWith(cc);
      const daiCua = (id) => { const d = dai.get(id); return d && laNhomCuaChuong(d.tu) && laNhomCuaChuong(d.den) && d.tu <= d.den ? d : null; };
      const thieuDai = lc.phanChuong.filter((id) => !daiCua(id));
      if (thieuDai.length) return loiKho(`Kho luật thiếu dải nhóm của phân chương: ${thieuDai.slice(0, 5).join(', ')}.`);
      ra.phanChuong = lc.phanChuong.map((id) => ({ id, chu: chu(id), tu: daiCua(id).tu, den: daiCua(id).den, ...ghiChuCua(id) }));
      // Các dải phải tăng dần và mỗi nhóm của Chương theo Biểu nằm trong đúng một dải; sai thì bảng dải hỏng, không trả gói.
      const daiLui = ra.phanChuong.filter((pc, i) => i > 0 && !(ra.phanChuong[i - 1].den < pc.tu)).map((pc) => pc.id);
      const nhomLac = ra.luaChon.map((x) => x.ma).filter((m) => ra.phanChuong.filter((pc) => pc.tu <= m && m <= pc.den).length !== 1);
      if (daiLui.length || nhomLac.length) {
        return loiKho(`Kho luật có dải nhóm của phân chương không khớp Biểu ở Chương ${cc}: ${[
          ...(daiLui.length ? [`dải không tăng dần tại ${keToiDa5(daiLui)}`] : []),
          ...(nhomLac.length ? [`nhóm không nằm trong đúng một dải: ${keToiDa5(nhomLac)}`] : []),
        ].join('; ')}.`);
      }
      coChu.push(...ra.phanChuong);
    }
  } else {
    ra.chuGiaiConLai = { phan: lp.chuGiai.length, chuong: lc.chuGiai.length, phanNhom: lp.chuGiaiPhanNhom.length + lc.chuGiaiPhanNhom.length, phanChuong: lc.phanChuong.length };
    ra.layDu = LAY_DU_CHUONG;
  }
  if (kemHuongDan) {
    ra.khaiQuatPhan = bang(lp.khaiQuat);
    ra.khaiQuatChuong = bang(lc.khaiQuat);
    coChu.push(...ra.khaiQuatPhan, ...ra.khaiQuatChuong);
    ra.ghiChu = GHI_CHU_KEM_HUONG_DAN;
  } else {
    ra.khaiQuatConLai = { phan: lp.khaiQuat.length, chuong: lc.khaiQuat.length };
    ra.ghiChu = GHI_CHU_KHAI_QUAT;
  }
  const thieu = loiThieuChu(coChu);
  if (thieu) return thieu;
  ra.kichThuoc = 0;
  ra.kichThuoc = co(ra);
  ra.kichThuoc = co(ra);
  return ra;
}

/** Dựng gói Bậc 2 số ({ ungVienChuong: ['72', '73', ...], q?, du? }). */
function dungGoiBac2({ ungVienChuong, q, du, batLt, lq, batDu }) {
  const dsChuong = [];
  const daCh = new Set();
  for (const raw of ungVienChuong || []) {
    const cc = chuanMaChuong(raw);
    if (!cc || daCh.has(cc)) continue;
    if (chu(`chuong:${cc}`) == null && chu(`bieu:${cc}`) == null) continue;
    daCh.add(cc);
    dsChuong.push(cc);
    if (dsChuong.length >= 8) break;
  }
  if (!dsChuong.length) return { loi: ['Cần ungVienChuong (danh sách tối đa 8 mã chương 2 số hợp lệ).'] };

  const khoaLq = [...lq].sort().join('\u0001');
  const khoaBac2 = `${batLt ? 1 : 0}\u0000${batDu ? 1 : 0}\u0000${dsChuong.join(',')}\u0000${khoaLq}`;
  const daDem = _demGoiBac2.get(khoaBac2);
  if (daDem !== undefined) return saoChepSau(daDem);

  const luaChon = dsChuong.map((cc) => {
    const id = `chuong:${cc}`;
    const ten = chu(id) || chu(`bieu:${cc}`);
    const muc = { id, ma: cc, chu: ten };
    if (batLt && (lq.has(id) || lq.has(`bieu:${cc}`))) muc.lienQuan = true;
    return muc;
  });

  const dl = chuanBiDuLieuCapChuong(dsChuong, lq);
  const ra = {
    cheDo: 'goi_bac',
    bac: '2 số',
    nut: null,
    luaChon,
    quyTac: 'Quy tắc 1 bậc 2 số: phân định Chương theo nội dung Phần/Chương, chú giải loại trừ, định nghĩa thuật ngữ và ranh giới giữa các Chương ứng viên.',
    huongDan: HD_BAC2 + (batDu ? ' Gói đủ bậc 2 giữ trọn nguyên văn không cắt.' : ''),
    layDu: 'Mục có conLai: gọi goiBac({ ungVienChuong, q, du: true }) để lấy đủ nguyên văn.',
  };

  if (batDu) {
    ra.soatLoaiTru = [];
    for (const b of dl.khoiLoaiTru.values()) {
      const ids = new Set();
      for (const x of b.muc.values()) {
        const nut = LT.nutCua(x.id);
        for (const d of [...cauDanTren(nut), x.id]) if (chu(d) != null) ids.add(d);
      }
      if (ids.size) ra.soatLoaiTru.push({ goc: b.goc, chuong: b.chuong, cau: taoBangCau([...ids], true) });
    }
    if (dl.canhTranh.length) {
      ra.canhTranhChuong = dl.canhTranh.map((x) => ({ tu: x.tu, den: x.den, cau: taoBangCau(x.ids, true) }));
    }
    if (dl.dinhNghia.length) {
      ra.dinhNghiaChuong = dl.dinhNghia.map((x) => ({ chuong: x.chuong, thuatNgu: x.thuatNgu, cau: taoBangCau(x.ids, true) }));
    }
    if (dl.uuTien.length) {
      ra.uuTienChuong = dl.uuTien.map((x) => ({
        chuong: x.chuong, ...(x.thuTu != null ? { thuTu: x.thuTu } : {}), cau: taoBangCau(x.ids, true),
      }));
    }
    if (dl.diemMoHo.length) {
      ra.diemMoHoChuong = dl.diemMoHo.map((m) => ({
        id: m.id,
        chuong: m.chuong,
        van: m.cauHoi,
        luat: taoBangCau(m.ids, true),
        ...(m.ketLuan ? { ketLuan: m.ketLuan } : {}),
        ...(m.hoiKhach ? { hoiKhach: m.hoiKhach } : {}),
      }));
    }
    moRongDanChieu(ra);
    ra.kichThuoc = 0;
    ra.kichThuoc = co(ra);
    ra.kichThuoc = co(ra);
    if (_demGoiBac2.size >= MAX_DEM_GOI_BAC4) _demGoiBac2.delete(_demGoiBac2.keys().next().value);
    _demGoiBac2.set(khoaBac2, ra);
    return saoChepSau(ra);
  }

  // du = false: tôn trọng trần <= 8.192 byte, ưu tiên câu chạm lienQuan(q) & ranh giới giữa các chương ứng viên, ghi rõ conLai.
  const conKhoiSau = dl.canhTranh.length || dl.dinhNghia.length || dl.uuTien.length || dl.diemMoHo.length;
  const tranSoat = conKhoiSau ? Math.max(3600, TRAN - 3800) : TRAN - 80;
  ra.soatLoaiTru = [];
  let boSoat = 0;
  for (const b of dl.khoiLoaiTru.values()) {
    const mucXep = [...b.muc.values()].sort((a, c) => Number(c.uu) - Number(a.uu));
    const block = { goc: b.goc, chuong: b.chuong, cau: {} };
    ra.soatLoaiTru.push(block);
    if (co(ra) > tranSoat) {
      ra.soatLoaiTru.pop();
      boSoat += mucXep.length;
      continue;
    }
    let daThem = 0;
    for (const x of mucXep) {
      const dan = LT.cauDan(x.id);
      const moi = [];
      if (dan && !(dan in block.cau) && chu(dan) != null) {
        block.cau[dan] = cat(chu(dan), 100);
        moi.push(dan);
      }
      block.cau[x.id] = cat(chu(x.id), x.uu ? 200 : 120);
      moi.push(x.id);
      if (co(ra) > tranSoat) {
        for (const k of moi) delete block.cau[k];
        break;
      }
      daThem += 1;
    }
    if (!daThem) {
      ra.soatLoaiTru.pop();
      boSoat += mucXep.length;
    } else if (daThem < mucXep.length) {
      block.conLai = mucXep.length - daThem;
    }
  }
  if (boSoat > 0) ra.soatLoaiTruConLai = boSoat;
  if (!ra.soatLoaiTru.length) delete ra.soatLoaiTru;

  const lapMang = (ds, tenTruong, tenConLai, tranKhoi, taoMuc) => {
    if (!ds.length) return;
    ra[tenTruong] = [];
    let them = 0;
    for (const x of ds) {
      const muc = taoMuc(x);
      ra[tenTruong].push(muc);
      if (co(ra) > tranKhoi) {
        ra[tenTruong].pop();
        break;
      }
      them += 1;
    }
    if (!ra[tenTruong].length) delete ra[tenTruong];
    if (them < ds.length) ra[tenConLai] = ds.length - them;
  };

  const tranCanhTranh = (dl.dinhNghia.length || dl.uuTien.length || dl.diemMoHo.length) ? TRAN - 1800 : TRAN - 80;
  const tranDinhNghia = (dl.uuTien.length || dl.diemMoHo.length) ? TRAN - 1100 : TRAN - 80;
  const tranUuTien = dl.diemMoHo.length ? TRAN - 550 : TRAN - 80;

  lapMang(dl.canhTranh, 'canhTranhChuong', 'canhTranhChuongConLai', tranCanhTranh, (x) => ({
    tu: x.tu, den: x.den, cau: taoBangCau(x.ids.slice(0, 3), false, 180),
  }));
  lapMang(dl.dinhNghia, 'dinhNghiaChuong', 'dinhNghiaChuongConLai', tranDinhNghia, (x) => ({
    chuong: x.chuong, thuatNgu: cat(x.thuatNgu, 80), cau: taoBangCau(x.ids.slice(0, 2), false, 180),
  }));
  lapMang(dl.uuTien, 'uuTienChuong', 'uuTienChuongConLai', tranUuTien, (x) => ({
    chuong: x.chuong, ...(x.thuTu != null ? { thuTu: x.thuTu } : {}), cau: taoBangCau(x.ids.slice(0, 2), false, 180),
  }));
  lapMang(dl.diemMoHo, 'diemMoHoChuong', 'diemMoHoChuongConLai', TRAN - 80, (m) => ({
    id: m.id,
    chuong: m.chuong,
    van: cat(m.cauHoi, 180),
    luat: taoBangCau(m.ids.slice(0, 2), false, 160),
    ...(m.ketLuan ? { ketLuan: m.ketLuan } : {}),
    ...(m.hoiKhach ? { hoiKhach: cat(m.hoiKhach, 180) } : {}),
  }));

  ra.kichThuoc = 1000;
  if (co(ra) > TRAN) {
    for (const l of ra.luaChon) l.chu = cat(l.chu, 120);
  }
  for (const [k, kCl] of [
    ['diemMoHoChuong', 'diemMoHoChuongConLai'],
    ['uuTienChuong', 'uuTienChuongConLai'],
    ['dinhNghiaChuong', 'dinhNghiaChuongConLai'],
    ['canhTranhChuong', 'canhTranhChuongConLai'],
  ]) {
    while (co(ra) > TRAN && Array.isArray(ra[k]) && ra[k].length) {
      ra[k].pop();
      ra[kCl] = (ra[kCl] || 0) + 1;
    }
    if (Array.isArray(ra[k]) && !ra[k].length) delete ra[k];
  }
  while (co(ra) > TRAN && Array.isArray(ra.soatLoaiTru) && ra.soatLoaiTru.length) {
    const popped = ra.soatLoaiTru.pop();
    const nCau = Object.keys(popped.cau || {}).length + (popped.conLai || 0);
    ra.soatLoaiTruConLai = (ra.soatLoaiTruConLai || 0) + nCau;
  }
  if (Array.isArray(ra.soatLoaiTru) && !ra.soatLoaiTru.length) delete ra.soatLoaiTru;

  ra.kichThuoc = co(ra);
  ra.kichThuoc = co(ra);
  if (_demGoiBac2.size >= MAX_DEM_GOI_BAC4) _demGoiBac2.delete(_demGoiBac2.keys().next().value);
  _demGoiBac2.set(khoaBac2, ra);
  return saoChepSau(ra);
}

/** Đính khối chuGiaiCapChuong (định nghĩa / ưu tiên / phân ranh giữa các chương trong ungVien) vào gói Bậc 4. */
function lapChuGiaiCapChuong(ra, ds, lq, du, doCo, tran) {
  const dsChuong = [...new Set(ds.map((m) => m.slice(0, 2)))];
  if (!dsChuong.length) return;
  const dl = chuanBiDuLieuCapChuong(dsChuong, lq);
  if (!dl.canhTranh.length && !dl.dinhNghia.length && !dl.uuTien.length) return;

  if (du) {
    ra.chuGiaiCapChuong = {
      chuong: dsChuong,
      ...(dl.canhTranh.length ? { phanRanh: dl.canhTranh.map((x) => ({ tu: x.tu, den: x.den, cau: taoBangCau(x.ids, true) })) } : {}),
      ...(dl.dinhNghia.length ? { dinhNghia: dl.dinhNghia.map((x) => ({ chuong: x.chuong, thuatNgu: x.thuatNgu, cau: taoBangCau(x.ids, true) })) } : {}),
      ...(dl.uuTien.length ? { uuTien: dl.uuTien.map((x) => ({ chuong: x.chuong, ...(x.thuTu != null ? { thuTu: x.thuTu } : {}), cau: taoBangCau(x.ids, true) })) } : {}),
    };
    return;
  }

  const khoi = { chuong: dsChuong, phanRanh: [], dinhNghia: [], uuTien: [] };
  const tongMuc = dl.canhTranh.length + dl.dinhNghia.length + dl.uuTien.length;
  ra.chuGiaiCapChuong = khoi;
  if (doCo() > tran) {
    delete ra.chuGiaiCapChuong;
    return;
  }
  let daDua = 0;
  const themMuc = (ten, dsMuc, taoMuc) => {
    for (const x of dsMuc) {
      const m = taoMuc(x);
      khoi[ten].push(m);
      if (doCo() > tran) {
        khoi[ten].pop();
        return false;
      }
      daDua += 1;
    }
    return true;
  };
  themMuc('phanRanh', dl.canhTranh, (x) => ({ tu: x.tu, den: x.den, cau: taoBangCau(x.ids.slice(0, 2), false, 180) }));
  themMuc('dinhNghia', dl.dinhNghia, (x) => ({ chuong: x.chuong, thuatNgu: cat(x.thuatNgu, 80), cau: taoBangCau(x.ids.slice(0, 2), false, 170) }));
  themMuc('uuTien', dl.uuTien, (x) => ({ chuong: x.chuong, ...(x.thuTu != null ? { thuTu: x.thuTu } : {}), cau: taoBangCau(x.ids.slice(0, 2), false, 170) }));

  if (!khoi.phanRanh.length) delete khoi.phanRanh;
  if (!khoi.dinhNghia.length) delete khoi.dinhNghia;
  if (!khoi.uuTien.length) delete khoi.uuTien;
  const con = tongMuc - daDua;
  if (con > 0) {
    khoi.conLai = con;
    if (doCo() > tran) delete khoi.conLai;
  }
}

/**
 * Gói luật cho một bậc.
 * - { nut, q? }: chọn giữa các dòng con trực tiếp của nut (4 → 6, 6 → 7/8, …), kèm hồ sơ đọc một lần của các dòng con.
 * - { ungVien: ['3926','3304'], q? } không có nut: bậc 4, chọn giữa các nhóm ứng viên (Quy tắc 1, soát loại trừ).
 * - { ungVienChuong: ['72','73'], q? } không có nut: bậc 2, chọn giữa các Chương ứng viên.
 * - { chuong: '38', du?, kemHuongDan? } không có bộ chọn nào ở trên: bậc Chương, mọi nhóm 4 số của Chương và trọn chú giải Phần, Chương.
 * - { goc: true } không có bộ chọn nào khác: bậc gốc, mọi Phần, mọi Chương của Biểu và nguyên văn Quy tắc tổng quát.
 */
function goiBac(dauVao = {}) {
  const { nut, q, ungVien, ungVienChuong, du } = dauVao || {};
  // Hai bậc trên cùng có bộ chọn riêng và chỉ mở khi KHÔNG có bộ chọn cũ nào (mảng rỗng coi như không có):
  // nut thắng ungVienChuong thắng ungVien thắng chuong thắng goc. Có bộ chọn cũ thì đi đúng đường cũ, từng byte.
  const coMang = (x) => Array.isArray(x) && x.length > 0;
  if (dauVao && typeof dauVao === 'object' && !nut && !coMang(ungVienChuong) && !coMang(ungVien)) {
    const { chuong, goc } = dauVao;
    if (chuong !== undefined && chuong !== null && chuong !== '') {
      const m = typeof chuong === 'string' ? /^(?:chuong:|bieu:)?(\d{2})$/.exec(chuong.trim()) : null;
      if (!m) return { loi: [LOI_CHUONG] };
      // du chỉ bật khi đúng là true; để trống thì theo cờ như các bậc khác.
      return bacTuKho(() => dungGoiNhomTrongChuong(m[1], du === undefined ? goiDu() : du === true, dauVao.kemHuongDan === true));
    }
    if (goc === true) return bacTuKho(dungGoiGoc);
    if (goc !== undefined && goc !== null && goc !== false) return { loi: [LOI_GOC] };
  }
  const batLt = goiLienTuong();
  const lq = lienQuan(q);
  const batDu = du === undefined ? goiDu() : Boolean(du);
  const batCg2 = coBatBuocVetCg2Pxvi() && xacDinhLaBoPhan(dauVao);
  const batBac2Chuong = coGoiBac2Chuong();
  const danhDauLuaChon = (dsDong) => (batLt ? dsDong.map((l) => (lq.has(l.id) ? { ...l, lienQuan: true } : l)) : dsDong);
  if (!nut && Array.isArray(ungVienChuong)) {
    return dungGoiBac2({ ungVienChuong, q, du, batLt, lq, batDu });
  }
  if (!nut) {
    const dsGui = [...new Set((ungVien || []).map(coSo).filter(Boolean).map((m) => m.slice(0, 4)))];
    const ds = dsGui.slice(0, 5);
    // Gửi quá 5 nhóm: nhóm thừa không được xét, ghi ở ungVienBiBo (chỉ có khi có nhóm bị bỏ; từ 5 nhóm trở xuống gói như cũ từng byte).
    const kemBiBo = (goi) => (dsGui.length > 5 ? { ...goi, ungVienBiBo: dsGui.slice(5) } : goi);
    if (!ds.length) return { loi: ['Cần nut (mã hoặc bieu:<mã>) hoặc ungVien (danh sách nhóm 4 số).'] };
    if (ds.some((m) => chu(`bieu:${m}`) == null)) return { loi: ['Có nhóm ứng viên không tồn tại trong Biểu.'] };
    const coPxvi = batCg2 && ds.some(nhom4TrongPhanXVI);
    const khoaLq = [...lq].sort().join('\u0001');
    const khoaChung = `${batLt ? 1 : 0}\u0000${coPxvi ? 1 : 0}\u0000${batBac2Chuong ? 1 : 0}\u0000`;
    const khoaSau = `\u0000${ds.join(',')}\u0000${khoaLq}`;
    const khoaBac4 = `${khoaChung}${batDu ? 1 : 0}${khoaSau}`;
    const daDemBac4 = _demGoiBac4.get(khoaBac4);
    if (daDemBac4 !== undefined) return kemBiBo(saoChepSau(daDemBac4));
    const khoiCg2 = coPxvi ? goiBatBuocChuGiai2PhanXVI() : null;
    const pb = ds.length > 1 ? goiPhanBiet(ds, { tran: 3000 }) : { muc: [] };
    const soat = chuanBiSoat(ds, lq);
    const dsPhaiDoc = ds.map((m) => phaiDoc(m)).filter(Boolean);
    const luaChonGoc = danhDauLuaChon(ds.map(dong));
    const phanBietGoc = pb.muc.map((m) => ({ id: m.id, cap: m.cap, noiDung: m.noiDung, trich: m.trich }));
    const soatMemo = new Array(CAT_LOAI_TRU.length);
    const bytesMemo = new Array(CAT_LOAI_TRU.length);
    const laySoat = (i) => (soatMemo[i] ??= soat.dungSoat(i));
    const bytesSoat = (i) => (bytesMemo[i] ??= Buffer.byteLength(JSON.stringify(laySoat(i))));
    const goiCu = () => dungGoi({
      bac: '4 số', nut: null, luaChon: luaChonGoc.map((l) => ({ ...l })),
      phanBiet: [...phanBietGoc],
      ...(khoiCg2 ? { batBuocChuGiai2PhanXVI: saoChepSau(khoiCg2) } : {}),
      quyTac: 'Quy tắc 1: theo lời văn nhóm và chú giải Phần/Chương; soát loại trừ trước khi chọn. Phân biệt giữa các nhóm ứng viên ở phanBiet.',
      huongDan: HD_CHON + HD_BAC4 + (khoiCg2 ? HD_CG2_PXVI : ''),
    }, dsPhaiDoc, lq, ['LOAI_TRU_RA', 'LOAI_TRU_VAO', 'PHAN_BIET', 'CHU_GIAI_NHOM'], {
      ep: (ra, vua, trinhBay) => {
        // chừa chỗ cho chú giải đích hạng đầu; không vừa thì chỉ chừa tối thiểu (mục ưu tiên giữ chữ hơn chú giải đích)
        if (ra.soatLoaiTru === undefined) {
          if (trinhBay) trinhBay();
          const coKhongSoat = co(ra);
          for (const duPhong of [soat.duPhong, 800]) {
            const han = TRAN - duPhong;
            for (let i = 0; i < CAT_LOAI_TRU.length; i += 1) {
              if (coKhongSoat + 15 + bytesSoat(i) <= han) {
                ra.soatLoaiTru = laySoat(i);
                return;
              }
            }
          }
          ra.soatLoaiTru = laySoat(CAT_LOAI_TRU.length - 1);
        } else {
          for (const duPhong of [soat.duPhong, 800]) {
            for (let i = 0; i < CAT_LOAI_TRU.length; i += 1) {
              ra.soatLoaiTru = laySoat(i);
              if (vua(duPhong)) return;
            }
          }
        }
        // nhiều ứng viên ở nhiều Phần: câu loại trừ ở dạng gọn nhất vẫn chưa vừa → bớt câu phân biệt từ cuối (ghi số còn lại)
        let bot = 0;
        while (!vua(0) && ra.phanBiet.length) { ra.phanBiet.pop(); bot += 1; ra.phanBietConLai = bot; }
      },
      them: (ra, conTrong, daCo, doCo, tran) => {
        if (!batBac2Chuong) {
          lapChuGiaiDich(ra, soat.xep, daCo, conTrong, false, doCo, tran);
          return;
        }
        const duTruChuong = 1200;
        const tranDich = doCo() + duTruChuong < tran ? tran - duTruChuong : tran;
        lapChuGiaiDich(ra, soat.xep, daCo, conTrong, false, doCo, tranDich);
        lapChuGiaiCapChuong(ra, ds, lq, false, doCo, tran);
      },
    });
    let kq;
    if (batDu) {
      const soatDu = soatLoaiTruDu(ds);
      const cuSan = _demGoiBac4.get(`${khoaChung}0${khoaSau}`);
      const giu = idTrongGoi(cuSan !== undefined ? cuSan : goiCu()); // gói đủ phải mang mọi id luật gói hiện hành đang mang (siêu tập, trọn nguyên văn)
      kq = dungGoi({
        bac: '4 số', nut: null, luaChon: luaChonGoc.map((l) => ({ ...l })),
        phanBiet: [...phanBietGoc],
        ...(khoiCg2 ? { batBuocChuGiai2PhanXVI: saoChepSau(khoiCg2) } : {}),
        quyTac: 'Quy tắc 1: theo lời văn nhóm và chú giải Phần/Chương; soát loại trừ trước khi chọn. Phân biệt giữa các nhóm ứng viên ở phanBiet.',
        huongDan: HD_CHON + HD_BAC4 + HD_DU + (khoiCg2 ? HD_CG2_PXVI : ''),
      }, dsPhaiDoc, lq, ['LOAI_TRU_RA', 'LOAI_TRU_VAO', 'PHAN_BIET', 'CHU_GIAI_NHOM'], {
        du: true, giu,
        ep: (ra) => {
          ra.soatLoaiTru = soatDu;
          if (batBac2Chuong) lapChuGiaiCapChuong(ra, ds, lq, true);
        },
        them: (ra, conTrong, daCo, doCo, tran) => lapChuGiaiDich(ra, soat.xep, daCo, conTrong, true, doCo, tran),
      });
    } else {
      kq = goiCu();
    }
    if (_demGoiBac4.size >= MAX_DEM_GOI_BAC4) _demGoiBac4.delete(_demGoiBac4.keys().next().value);
    _demGoiBac4.set(khoaBac4, kq);
    return kemBiBo(saoChepSau(kq));
  }
  const ma = chuanMaNut(nut);
  if (!ma) return { loi: ['nut phải là mã HS 4–8 số (kể cả nút :tdN) hoặc bieu:<mã>.'] };
  const nutId = `bieu:${ma}`;
  if (chu(nutId) == null) return { loi: [`Không có nút ${nutId} trong Biểu.`] };
  const pd = ma.includes(':') ? phaiDoc(nutId) : phaiDoc(ma);
  if (!pd) return { loi: [`phaiDoc không dựng được cho ${ma}.`] };
  const capDuoi = pd.capDuoi || [];
  const taoCon = () => danhDauLuaChon(capDuoi.map((c) => dong(c.id || c.ma)));
  const hs = hoSoNut(nutId, capDuoi.map((c) => c.id || `bieu:${c.ma}`));
  const goiCu = () => dungGoi({
    bac: `dưới ${ma}`, nut: nutId, duongDan: (pd.duongDanBieu || []).map((d) => d.id || d),
    luaChon: taoCon(), quyTac: pd.quyTac,
    ...(capDuoi.length ? {} : { la: true }),
  }, [pd], lq, UU_TIEN, capDuoi.length ? { them: (ra, conTrong, _daCo, doCo, tran) => lapHoSo(ra, hs, lq, conTrong, doCo, tran) } : {});
  if (batDu) {
    const giu = idTrongGoi(goiCu());
    return dungGoi({
      bac: `dưới ${ma}`, nut: nutId, duongDan: (pd.duongDanBieu || []).map((d) => d.id || d),
      luaChon: taoCon(), quyTac: pd.quyTac,
      ...(capDuoi.length ? { huongDan: HD_CHON + HD_DU } : { la: true }),
    }, [pd], lq, UU_TIEN, {
      du: true, giu,
      ...(capDuoi.length ? { ep: (ra) => lapHoSoDu(ra, hs, lq) } : {}),
    });
  }
  return goiCu();
}

/**
 * Lấp gói theo ưu tiên tới trần; trình bày theo thứ tự luật.
 * Bước phải đọc chưa lấp mục nào không trình bày rỗng: gom vào phaiDocConLai { BUOC: số mục } (vẫn ghi đủ số, không bớt im lặng).
 */
function dungGoi(dau, dsPhaiDoc, lq, uuTien, { ep, them, du = false, giu = null } = {}) {
  const ra = {
    cheDo: 'goi_bac', ...dau, phaiDoc: [], phaiDocConLai: undefined,
    huongDan: dau.la
      ? 'Nút lá: đã tới dòng 8 số, không còn bậc dưới. Đối chiếu lại điều kiện của các bậc đã đi rồi chốt.'
      : (dau.huongDan || HD_CHON),
    layDu: 'Mục chỉ có cauDau, phần conLai và phaiDocConLai: lấy đủ bằng GET /api/dataset?resource=phai_doc&id=<id>&dayDu=1.',
  };
  // gom các bước cùng tên từ nhiều phaiDoc (bậc 4 có nhiều nhóm ứng viên), bỏ trùng id
  const theoBuoc = new Map(); const thuTu = [];
  for (const pd of dsPhaiDoc) for (const b of pd.trinhTu || []) {
    if (b.buoc === 'TEN') continue;
    if (!theoBuoc.has(b.buoc)) { theoBuoc.set(b.buoc, { buoc: b.buoc, muc: [], da: new Set() }); thuTu.push(b.buoc); }
    const g = theoBuoc.get(b.buoc);
    for (const m of b.muc || []) if (!g.da.has(m.id)) { g.da.add(m.id); g.muc.push(m); }
  }
  const buoc = new Map(thuTu.map((t) => [t, { buoc: t, tong: theoBuoc.get(t).muc.length, muc: [] }]));
  const viTri = new Map(); // thứ tự luật của mục trong từng bước (để mục bù từ gói cũ đứng đúng chỗ)
  for (const [, g] of theoBuoc) g.muc.forEach((m, i) => { if (!viTri.has(m.id)) viTri.set(m.id, i); });
  // Trình bày lại phaiDoc / phaiDocConLai từ trạng thái các bước — gọi trước mọi phép đo trần.
  const trinhBay = () => {
    const conLai = {};
    ra.phaiDoc = [];
    for (const t of thuTu) {
      const b = buoc.get(t); const con = b.tong - b.muc.length;
      if (con > 0) b.conLai = con; else delete b.conLai;
      if (b.muc.length) ra.phaiDoc.push(b); else if (con > 0) conLai[t] = con;
    }
    ra.phaiDocConLai = Object.keys(conLai).length ? conLai : undefined;
  };
  let tran = TRAN; // gói đủ: phần bắt buộc không bị trần cắt, trần chỉ áp lên phần tuỳ chọn
  const doCo = () => { trinhBay(); return co(ra); };
  const conTrong = () => doCo() <= tran;
  if (!du && !conTrong()) { for (const l of ra.luaChon) l.chu = cat(l.chu, 160); }
  // 1. Phần bắt buộc (câu loại trừ đã xác định): không bỏ mục nào, chỉ rút chữ tới khi chừa đủ chỗ cho phần sau.
  if (ep) ep(ra, (duPhong = DU_PHONG) => { trinhBay(); return co(ra) <= TRAN - duPhong; }, trinhBay);
  if (du) { moRongDanChieu(ra); trinhBay(); tran = Math.max(TRAN, co(ra) + DU_PHONG); }
  const daDua = new Set(); // một id chỉ đưa một lần trong cả gói
  for (const k of [...(ra.soatLoaiTru || []), ...(ra.chuGiaiDanChieu || [])].flatMap((b) => Object.keys(b.cau))) { daDua.add(k); daDua.add(nutGoc(k)); }
  for (const k of Object.keys(ra.nguonDieuKien || {})) daDua.add(k);
  if (du) { // gói đủ: mục phải đọc đã có trọn chữ ở phần bắt buộc thì không đếm vào số còn lại
    for (const [t, g] of theoBuoc) { g.muc = g.muc.filter((m) => !daDua.has(m.id)); buoc.get(t).tong = g.muc.length; }
  }
  const lap = (dsBuoc, chiLienQuan) => {
    let coBiet = -1;
    let daDay = false;
    for (const t of dsBuoc) {
      const g = theoBuoc.get(t); if (!g) continue;
      const dich = buoc.get(t);
      for (const m of g.muc) {
        const laLq = lq.has(m.id) || lq.has(nutGoc(m.id));
        if (chiLienQuan && !laLq) continue;
        if (daDua.has(m.id)) continue;
        if (du && chu(m.id) == null) continue; // gói đủ: không có nguyên văn thì không đưa mảnh, để ở số còn lại
        const muc = du ? { id: m.id, ...(laLq ? { lienQuan: true } : {}), nguyenVan: chu(m.id) } : laLq ? { id: m.id, lienQuan: true, nguyenVan: cat(chu(m.id) ?? m.cauDau, 600) } : { id: m.id, cauDau: cat(m.cauDau, 200) };
        if (coBiet < 0) { trinhBay(); coBiet = co(ra); }
        const tangToiDa = Buffer.byteLength(JSON.stringify(muc)) + 96;
        dich.muc.push(muc); daDua.add(m.id);
        if (coBiet + tangToiDa <= tran) {
          coBiet += tangToiDa;
          daDay = true;
        } else {
          trinhBay();
          coBiet = co(ra);
          if (coBiet > tran) { dich.muc.pop(); daDua.delete(m.id); trinhBay(); return false; }
          daDay = true;
        }
      }
    }
    if (daDay) trinhBay();
    return true;
  };
  lap(thuTu, true); // 2. câu nhắc tên hàng trước, ở mọi bước
  if (them) them(ra, conTrong, daDua, doCo, tran); // 3. chú giải đích (bậc 4) / hồ sơ đọc một lần (bậc 6/8)
  for (const k of (ra.chuGiaiDich || []).flatMap((b) => Object.keys(b.cau))) { daDua.add(k); daDua.add(nutGoc(k)); }
  lap(uuTien.filter((t) => theoBuoc.has(t)), false); // 4. phần phải đọc còn lại
  // còn vượt trần: bớt mục không liên quan ở bước ưu tiên thấp nhất
  let vuot = !conTrong();
  if (vuot) {
    for (const t of [...uuTien].reverse()) {
      if (!vuot) break;
      const b = buoc.get(t); if (!b) continue;
      while (vuot && b.muc.some((m) => !m.lienQuan)) {
        b.muc.splice(b.muc.map((m) => !m.lienQuan).lastIndexOf(true), 1);
        vuot = !conTrong();
      }
    }
  }
  if (!du && ep && vuot) ep(ra, () => conTrong(), trinhBay); // chốt chặn cuối: rút thêm chữ câu loại trừ, vẫn không bỏ mục
  if (du && giu) { trinhBay(); buGoiCu(ra, giu, buoc, viTri, lq); trinhBay(); } // siêu tập của gói hiện hành (bắt buộc, vượt trần được)
  if (du) moRongDanChieu(ra); // dẫn chiếu của chữ tuỳ chọn vừa đưa (bắt buộc, có thể vượt trần — ghi ở kichThuoc)
  if (du) { // câu nhắc tên hàng nằm trong phần bắt buộc / chú giải đích / nguồn điều kiện: ghi id để LLM thấy (phaiDoc đã có cờ lienQuan riêng)
    const lqKhac = [
      ...[...(ra.soatLoaiTru || []), ...(ra.chuGiaiDich || []), ...(ra.chuGiaiDanChieu || [])].flatMap((b) => Object.keys(b.cau)),
      ...Object.keys(ra.nguonDieuKien || {}),
    ].filter((id) => lq.has(id));
    if (lqKhac.length) ra.lienQuanTrongSoat = [...new Set(lqKhac)];
  }
  if (!du && ra.diemMoHo && !conTrong()) { // hồ sơ đọc một lần là phần thêm: bớt từ cuối, ghi id còn lại (gói đủ giữ trọn)
    ra.diemMoHoConLai ||= [];
    while (!conTrong() && ra.diemMoHo.length) ra.diemMoHoConLai.unshift(ra.diemMoHo.pop().id);
    if (!ra.diemMoHo.length) delete ra.diemMoHo;
  }
  trinhBay();
  if (ra.phaiDocConLai === undefined) delete ra.phaiDocConLai;
  ra.kichThuoc = co(ra);
  return ra;
}

function datLaiGoiBac() {
  _luatCapChuong = null;
  _daiPhanChuong = null;
  _nhomCoChuGiai = null;
  datLaiCayBieu(); // cây Biểu là đầu vào của bậc gốc và bậc Chương: đặt lại cùng lúc
  _demLienQuan.clear();
  _demDanChieu.clear();
  _demGoiBac4.clear();
  _demGoiBac2.clear();
  CAY = null;
}

module.exports = { goiBac, TRAN, datLaiGoiBac, coGoiBac2Chuong };
