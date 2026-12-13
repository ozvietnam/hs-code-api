// lib/tri-thuc/kiem-vet.js — Móng v2 khâu 3 (M-87, ADR-0011, ADR-0013): máy kiểm vết của LLM.
// Chỉ kiểm hai điều máy kiểm được, KHÔNG phán nghĩa thay LLM (ADR-0005):
//   1. Câu trích có đúng NGUYÊN VĂN chữ luật của id đã nêu không (ghim toạ độ, M-31).
//   2. Đường đi có liền mạch không: nút chọn bậc sau phải là nút con (mã dài hơn, cùng đầu mã) của nút chọn bậc trước.
//   3. (M-87, ADR-0004 bậc 4) Bước chọn nhóm 4 số có trích ít nhất một câu LOẠI TRỪ quanh nhóm đó không (câu có cạnh LOAI_SANG
//      KHOP ở bảng cạnh nghĩa M-33: chú giải Phần/Chương/nhóm loại ra, hoặc câu nơi khác loại hàng sang nhóm). Máy chỉ kiểm CÓ
//      trích câu đã soát, không xét câu đó có áp cho hàng hay không — việc đó LLM tự đối chiếu. Nhóm không có câu loại trừ nào thì bỏ qua.
//   4. (QT, ADR-0004 Quy tắc 6) Vết không được BỎ QUA bậc: giữa hai bước liền nhau mà còn nút biểu trung gian (5, 6, 7 số hoặc
//      nút tiêu đề quốc gia :tdN) thuộc cây cha thực của Biểu thì vết phải có bước chọn nút đó (BO_QUA_BAC).
//   5. (ADR-0004 Quy tắc 6, Luật đọc 5) Bước ở bậc > 4 chọn nút "Loại khác" (loaiKhac=true, có phamViTru trong bieu.jsonl) phải
//      trích khớp nguyên văn đủ mọi nút anh em bị loại trừ trong phamViTru (THIEU_LOAI_TRU_ANH_EM). Máy chỉ kiểm CÓ trích nguyên
//      văn các dòng anh em đã loại trừ, không phán nghĩa thay LLM.
// Trích sai thì trả lý do + chữ luật gốc (cắt ngắn) để LLM tự trích lại; không tự sửa câu cho LLM.
'use strict';
const { ghim, chu } = require('./ghim-toa-do');
const { tapSoat, loaiTruRa } = require('./loai-tru');
const { nutBiBoQua, laConChauBieu, thongTinNutBieu } = require('./bac-bieu');
const { coBatBuocVetCg2Pxvi, xacDinhLaBoPhan, kiemSoatCg2Pxvi } = require('./vet-chu-giai-2-phan-xvi');

const TRAN = 8 * 1024;
const TOI_DA_TRICH = 60;
const cat = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const maBieu = (id) => (/^bieu:(\d{2,10}(?::td\d+)*)$/.exec(String(id || '')) || [])[1] || null;

const GOI_Y = {
  KHONG_CO_NUT: 'Id không có trong kho luật. Dùng đúng id trong ngoặc vuông của đoạn luật đã đọc.',
  TRICH_RONG: 'Câu trích rỗng.',
  TACH_DONG: 'Mỗi mục trích một id và một đoạn liền của chính id đó; tách các dòng khác (kể cả dòng [en:...]) thành mục riêng.',
  HOA_THUONG: 'Khác chữ hoa/thường so với luật; chép đúng nguyenVan.',
  KHONG_NGUYEN_VAN: 'Không có đoạn này nguyên văn trong chữ luật của id (sai chữ, diễn giải lại, hoặc nhầm id). Trích lại đúng từng chữ từ chuLuat[id].',
  CHON_KHONG_PHAI_NUT_BIEU: 'chon phải là id nút biểu, ví dụ bieu:3926 hoặc bieu:848180:td6.',
  KHONG_LIEN_MACH: 'Nút chọn không nằm dưới nút chọn ở bậc trước.',
  BO_QUA_BAC: 'Vết bỏ qua nút biểu trung gian (nutBoQua) nằm giữa hai bước liền nhau. Thêm bước chọn cho từng nút đó (chon: bieu:X, trích nguyên văn câu của chính nút X; nút là tiêu đề thì điều kiện của tiêu đề phải được đối chiếu với hàng) rồi mới chọn nút sâu hơn (Quy tắc 6: từng cấp gạch).',
  THIEU_BAC_4: 'Vết phải bắt đầu bằng bước chọn nhóm 4 số (Quy tắc 1, ADR-0004), rồi xuống 6 và 8 số liền mạch. Thêm bước bậc 4 (chon: bieu:XXXX, trích câu nhóm + câu loại trừ đã soát) trước các bước còn lại.',
  THIEU_TRICH_LOAI_TRU: 'Bước chọn nhóm 4 số (Quy tắc 1) phải trích nguyên văn ít nhất một câu loại trừ đã soát quanh nhóm đó (câu trong soatLoaiTru/chuGiaiDich của goi_bac, hoặc câu luật nơi khác loại hàng sang nhóm này), ví dụ các id ở soatLoaiTru.vd. Thêm trích, không cần đổi lựa chọn.',
  THIEU_LOAI_TRU_ANH_EM: 'Bước chọn dòng "Loại khác" (Quy tắc 6) phải trích nguyên văn từng dòng anh em bị loại trừ trong anhEmChuaSoat vào trich[] của bước đó (chữ luật có sẵn ở chuLuat) để chứng minh đã đối chiếu và loại trừ hết các nhánh cụ thể cùng cấp trước khi vào "Loại khác". Thêm trích, không đổi lựa chọn trừ khi hàng thực sự khớp một dòng anh em.',
  THIEU_VET_CG2_PXVI: 'Bước chọn nhóm 4 số Phần XVI đối với bộ phận máy bắt buộc soát Chú giải 2 Phần XVI theo thứ tự 2(a) -> 2(b) -> 2(c) và trích nguyên văn phan:XVI:cg:2:a (kèm phan:XVI:cg:2:b nếu chọn nhóm 2(b) hoặc máy chủ, kèm phan:XVI:cg:2:c nếu chọn 8487/8548) từ chuLuat vào trich[] bước bậc 4.',
};

/** Bước chọn nhóm 4 số: có trích câu loại trừ nào quanh nhóm không (một câu trích ghim được chạm câu có cạnh LOAI_SANG). */
function kiemSoatLoaiTru(ma4, trichVao) {
  const tap = tapSoat(ma4);
  if (!tap.size) return null;
  const cham = (trichVao || []).some((t) => {
    const id = String(t?.id || '').trim();
    const r = ghim(id, String(t?.cau ?? ''));
    if (!r.ok) return false;
    if (id.includes('#')) return tap.has(id);
    return r.cau && r.cau.length ? r.cau.some((c) => tap.has(c)) : tap.has(id); // id nút: đoạn trích phải chạm đúng câu loại trừ
  });
  return cham ? { ok: true } : { ok: false, lyDo: 'THIEU_TRICH_LOAI_TRU', vd: loaiTruRa(ma4).slice(0, 6).map((x) => x.id) };
}

/** Bước chọn dòng "Loại khác" (Quy tắc 6, bậc > 4): kiểm tất định đã trích nguyên văn đủ mọi nút anh em bị loại trừ trong phamViTru chưa. */
function kiemLoaiTruAnhEm(chon, trichDaKiem) {
  const info = thongTinNutBieu(chon);
  if (!info || !info.loaiKhac || !Array.isArray(info.phamViTru) || !info.phamViTru.length) return null;
  const hopLe = info.phamViTru.filter((sId) => chu(sId) != null);
  if (!hopLe.length) return null;
  const daGhim = new Set((trichDaKiem || []).filter((t) => t.ok).map((t) => String(t.id || '').split('#')[0]));
  const thieu = hopLe.filter((sId) => !daGhim.has(sId));
  return thieu.length
    ? { ok: false, lyDo: 'THIEU_LOAI_TRU_ANH_EM', anhEmChuaSoat: thieu }
    : { ok: true, daSoat: hopLe.length };
}

/** Chẩn đoán một câu trích không ghim được: chỉ nêu dạng lỗi máy thấy được, không đoán ý. */
function chanDoan(id, cau, r) {
  if (r.lyDo !== 'KHONG_NGUYEN_VAN') return { kieu: r.lyDo };
  if (/\n|\[(?:en|bieu|nhom|chuong|sen|wco):/u.test(cau)) return { kieu: 'TACH_DONG' };
  const goc = chu(id) || '';
  const q = String(cau).normalize('NFC').trim().replace(/[\s.…;:,]+$/u, '');
  const vt = goc.toLocaleLowerCase('vi').indexOf(q.toLocaleLowerCase('vi'));
  if (q && vt >= 0) return { kieu: 'HOA_THUONG', nguyenVan: goc.slice(vt, vt + q.length) };
  return { kieu: 'KHONG_NGUYEN_VAN' };
}

function kiemTrich(t) {
  const id = String(t?.id || '').trim(); const cau = String(t?.cau ?? '');
  const r = ghim(id, cau);
  if (r.ok) return { id, ok: true, tu: r.tu, den: r.den, ...(r.lop ? { lop: r.lop } : {}) };
  return { id, ok: false, lyDo: r.lyDo, ...chanDoan(id, cau, r) };
}

/**
 * Kiểm vết. Đầu vào: { trich?: [{id,cau}], vet?: [{bac?, chon, trich?: [{id,cau}]}] }.
 * Trả { dat, tong, sai, trich[], vet[], huongDan, kichThuoc } — dat = mọi trích ghim được và đường đi liền mạch.
 */
function kiemVet(dauVao = {}, tuyChon = {}) {
  const loi = [];
  const vetVao = Array.isArray(dauVao.vet) ? dauVao.vet : [];
  const trichRoi = Array.isArray(dauVao.trich) ? dauVao.trich : [];
  const tongTrich = trichRoi.length + vetVao.reduce((n, v) => n + (Array.isArray(v?.trich) ? v.trich.length : 0), 0);
  if (!tongTrich && !vetVao.length) loi.push('Cần trich[] hoặc vet[].');
  if (tongTrich > TOI_DA_TRICH) loi.push(`Tối đa ${TOI_DA_TRICH} câu trích mỗi lượt.`);
  if (loi.length) return { loi };

  const tatTuongMinh = dauVao?.laBoPhan === false || tuyChon?.laBoPhan === false;
  const canKiemCg2 = !tatTuongMinh && (
    dauVao?.laBoPhan === true
    || tuyChon?.laBoPhan === true
    || (coBatBuocVetCg2Pxvi() && xacDinhLaBoPhan(dauVao, tuyChon?.b0 || dauVao?.b0))
  );
  const mayChuCg2 = tuyChon?.mayChu || dauVao?.mayChu || dauVao?.duKien?.mayChu || null;
  const chonTheoMayChu = Boolean(tuyChon?.chonTheoMayChu || dauVao?.chonTheoMayChu);

  const trich = trichRoi.map(kiemTrich);
  let truoc = null;
  const vet = vetVao.map((v, i) => {
    const chon = String(v?.chon || '').trim();
    const m = maBieu(chon);
    const buoc = { buoc: i + 1, bac: v?.bac ?? null, chon, trich: (v?.trich || []).map(kiemTrich) };
    if (!m) buoc.duongDi = { ok: false, lyDo: 'CHON_KHONG_PHAI_NUT_BIEU' };
    else if (i === 0 && !/^\d{4}$/.test(m)) buoc.duongDi = { ok: false, lyDo: 'THIEU_BAC_4' }; // ADR-0004: Quy tắc 1 chọn nhóm 4 số trước, vết phải bắt đầu ở bậc 4
    else if (chu(chon) == null) buoc.duongDi = { ok: false, lyDo: 'KHONG_CO_NUT' };
    else if (truoc && !laConChauBieu(truoc, m)) buoc.duongDi = { ok: false, lyDo: 'KHONG_LIEN_MACH', nutTruoc: `bieu:${truoc}` };
    else {
      const boQua = truoc ? nutBiBoQua(truoc, m) : [];
      buoc.duongDi = boQua.length ? { ok: false, lyDo: 'BO_QUA_BAC', nutBoQua: boQua } : { ok: true };
    }
    if (i === 0 && /^\d{4}$/.test(m) && buoc.duongDi.ok) {
      const s = kiemSoatLoaiTru(m, v?.trich);
      if (s) buoc.soatLoaiTru = s;
      if (canKiemCg2) {
        const sCg2 = kiemSoatCg2Pxvi(m, v?.trich, { vet: vetVao, mayChu: mayChuCg2, chonTheoMayChu });
        if (sCg2) buoc.soatChuGiai2PhanXVI = sCg2;
      }
    }
    if (i > 0 && buoc.duongDi.ok) { const sAe = kiemLoaiTruAnhEm(chon, buoc.trich); if (sAe) buoc.soatLoaiTruAnhEm = sAe; }
    if (m) truoc = m;
    return buoc;
  });

  const tatCa = [...trich, ...vet.flatMap((b) => b.trich)];
  const hong = tatCa.filter((t) => !t.ok);
  const saiDuong = vet.filter((b) => !b.duongDi.ok);
  const thieuSoat = vet.filter((b) => b.soatLoaiTru && !b.soatLoaiTru.ok);
  const thieuAnhEm = vet.filter((b) => b.soatLoaiTruAnhEm && !b.soatLoaiTruAnhEm.ok);
  const thieuCg2 = vet.filter((b) => b.soatChuGiai2PhanXVI && !b.soatChuGiai2PhanXVI.ok);
  const sai = hong.length + saiDuong.length + thieuSoat.length + thieuAnhEm.length + thieuCg2.length;
  const kieu = new Set([
    ...hong.map((t) => t.kieu),
    ...saiDuong.map((b) => b.duongDi.lyDo),
    ...thieuSoat.map((b) => b.soatLoaiTru.lyDo),
    ...thieuAnhEm.map((b) => b.soatLoaiTruAnhEm.lyDo),
    ...thieuCg2.map((b) => b.soatChuGiai2PhanXVI.lyDo),
  ]);
  const chuLuat = {};
  for (const t of hong) if (t.kieu === 'KHONG_NGUYEN_VAN' && !(t.id in chuLuat)) chuLuat[t.id] = cat(chu(t.id), 320);
  for (const b of thieuAnhEm) {
    for (const sId of b.soatLoaiTruAnhEm.anhEmChuaSoat) {
      if (!(sId in chuLuat) && chu(sId) != null) chuLuat[sId] = cat(chu(sId), 240);
    }
  }
  for (const b of thieuCg2) {
    for (const cId of b.soatChuGiai2PhanXVI.thieu) {
      if (!(cId in chuLuat) && chu(cId) != null) chuLuat[cId] = cat(chu(cId), 600);
    }
  }
  const ra = {
    dat: sai === 0, tong: tatCa.length, sai, trich, vet,
    ...(kieu.size ? { goiY: Object.fromEntries([...kieu].map((k) => [k, GOI_Y[k] || k])) } : {}),
    ...(Object.keys(chuLuat).length ? { chuLuat } : {}),
    huongDan: sai === 0
      ? 'Mọi câu trích khớp nguyên văn, đường đi liền mạch, bước chọn nhóm có trích câu loại trừ đã soát, bước chọn dòng Loại khác đã trích đủ dòng anh em bị loại trừ. Máy không xét nghĩa: việc câu trích có đủ căn cứ cho lựa chọn hay không vẫn do LLM tự đối chiếu.'
      : 'Sửa đúng các mục ok=false theo goiY[kieu] rồi gửi lại; không đổi lựa chọn chỉ vì máy báo sai trích.',
  };
  // trần 8 KB: bỏ mục đạt khỏi danh sách (giữ số đếm), rồi cắt chữ luật, rồi bớt chữ luật (ghi id bị bớt)
  const co = () => Buffer.byteLength(JSON.stringify(ra));
  if (co() > TRAN) { ra.trich = ra.trich.filter((t) => !t.ok); for (const b of ra.vet) b.trich = b.trich.filter((t) => !t.ok); ra.daBotMucDat = true; }
  if (co() > TRAN && ra.chuLuat) for (const k of Object.keys(ra.chuLuat)) ra.chuLuat[k] = cat(ra.chuLuat[k], 120);
  while (co() > TRAN && ra.chuLuat && Object.keys(ra.chuLuat).length) {
    const k = Object.keys(ra.chuLuat).pop(); delete ra.chuLuat[k]; (ra.chuLuatThieu ||= []).push(k);
  }
  ra.kichThuoc = co();
  return ra;
}

module.exports = { kiemVet, kiemTrich, nutBiBoQua, GOI_Y, TRAN, TOI_DA_TRICH };
