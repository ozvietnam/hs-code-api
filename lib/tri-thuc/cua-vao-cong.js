// lib/tri-thuc/cua-vao-cong.js — Móng v2 khâu 1 (M-87): đóng gói cửa vào cho Cổng / LLM của khách.
// Hướng A (thực thể + câu luật nhắc tên) → gói gọn ≤ 8 KB, có nguyên văn câu luật (đọc theo toạ độ M-31).
// Không kết luận thay LLM: trả mã đã chốt CHỈ khi thực thể có chot (hai hướng khớp, trích đã ghim), kèm điều kiện luật để LLM tự đối chiếu với mô tả.
'use strict';
const { cuaVaoMoRong, NAM_TRONG_CAU } = require('./thuc-the');
const { chu } = require('./ghim-toa-do');

const TRAN = 8 * 1024;
const cat = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };

async function timTriThuc(q, { gioiHan = 5, dai = 320, ...truyen } = {}) {
  const r = await cuaVaoMoRong(String(q || '').normalize('NFC').trim(), { gioiHan: 20, ...truyen });
  const thucThe = (r.thucThe || []).slice(0, gioiHan).map((e) => ({
    id: e.id, ten: e.ten, lopKhop: e.lopKhop, vaCham: !!e.vaCham,
    // M-87: chỉ ghi khi thực thể CHỈ khớp vì tên của nó nằm trong câu khách (kiểu cũ giữ nguyên từng byte).
    ...(e.kieuKhop === NAM_TRONG_CAU ? { kieuKhop: NAM_TRONG_CAU, tenKhop: e.khop[0].ten } : {}),
    timBang: e.timBang, diem: e.diem,
    // dinhNghia chỉ có khi cờ bật (e.timBang mới tồn tại) → cờ tắt vẫn khớp từng byte với trước.
    dinhNghia: e.timBang ? (e.dinhNghia || []) : undefined,
    canhBao: e.vaCham ? 'Tên khác bổ trợ trùng tên luật của hàng khác — đọc câu luật trước khi dùng.' : undefined,
    thuoc: (e.thuoc || []).map((t) => ({ nut: t.nut, cau: t.cau, dieuKien: t.dieuKien || null, nguyenVan: cat(chu(t.cau), dai) })),
    chot: e.chot ? { ma: e.chot.ma, cap: e.chot.cap, kiemCheo: e.chot.kiemCheo,
      canCu: (e.chot.vet || []).flatMap((v) => (v.trich || []).map((t) => ({ bac: v.bac, id: t.id, cau: cat(t.cau, dai) }))) } : null,
  }));
  // Đường 1 lượt (CEO 30/11): thực thể đứng đầu có mã chốt (đi đủ 4→6→8, trích đã ghim, hai hướng khớp), không va chạm,
  // và không thực thể nào khác trong kết quả chốt mã khác → trả KẾT LUẬN ngay, LLM khách không phải gọi thêm.
  // Điều kiện luật (dieuKien) trở thành GIẢ ĐỊNH ghi rõ với khách (quyết định CEO 24/11: gần như luôn một nhóm thì chốt kèm giả định).
  // LUẬT CỨNG M-88: thực thể tìm bằng NGHĨA (timBang='nghia') CHỈ LÀ CỬA VÀO — không bao giờ được chốt mã.
  // LUẬT CỨNG M-87: thực thể chỉ khớp vì TÊN NẰM TRONG câu khách (kieuKhop NAM_TRONG_CAU) cũng không bao giờ được chốt:
  // "dũa móng tay giả" chứa "móng tay giả" mà không phải móng tay giả. Nó vẫn tính vào maKhac (mã khác thì không chốt ai).
  const coChot = thucThe.filter((e) => e.chot && !e.vaCham && e.timBang !== 'nghia' && e.kieuKhop !== NAM_TRONG_CAU);
  const maKhac = new Set(thucThe.filter((e) => e.chot && e.timBang !== 'nghia').map((e) => e.chot.ma));
  let ketLuan = null;
  // QT 01/12 (#2588, hướng b): thực thể NÚT (nguon = dòng 8 số, tên = đường cha của dòng) xếp trước thực thể chú giải vì tên
  // lớp LUAT. Thực thể có chốt đầu tiên vẫn kết luận khi MỌI thực thể đứng trước nó là thực thể nút của ĐÚNG dòng được chốt
  // (thuoc[].nut === "bieu:"+chot.ma). Thực thể khác đứng trước (nút của dòng khác, chú giải chưa chốt) thì không kết luận.
  // M-88 từ điển tên thị trường: thực thể chỉ khớp qua tên KHÔNG phải chữ luật (tên khác BO_TRO, tên thị trường nguon
  // "thi-truong:") thì phải TRÙNG HẲN tên mới được kết luận. "Dây đai" chỉ là phần của "Dây đai răng": hai mô hình đã giải tên
  // dài kèm mô tả của nó, còn chính "Dây đai" thì cả hai dừng hỏi. Khớp kiểu này vẫn tính vào maKhac.
  const khopDuKetLuan = (e) => {
    const x = (r.thucThe || [])[thucThe.indexOf(e)]; const k = x?.khop?.[0];
    if (!k) return true;
    const ngoaiLuat = k.lop === 'BO_TRO' || (k.laTenChinh && /^thi-truong:/.test(x.nguon || ''));
    return !ngoaiLuat || k.kieuKhop === 'TRUNG';
  };
  const coChotKL = coChot.filter(khopDuKetLuan);
  const iChot = coChotKL.length ? thucThe.indexOf(coChotKL[0]) : -1;
  const laNutDongChot = (x) => {
    const dong = `bieu:${coChotKL[0].chot.ma}`;
    return !!x && !x.chot && x.nguon === dong && (x.thuoc || []).length > 0 && x.thuoc.every((t) => t.nut === dong);
  };
  if (iChot >= 0 && (r.thucThe || []).slice(0, iChot).every(laNutDongChot) && maKhac.size === 1) {
    const e = coChotKL[0];
    const giaDinh = [...new Set((e.thuoc || []).map((t) => t.dieuKien).filter(Boolean))];
    ketLuan = {
      ma: e.chot.ma, thucThe: e.ten, cap: e.chot.cap, canCu: e.chot.canCu, giaDinh, daKiemVet: true,
      huongDan: giaDinh.length
        ? `Đủ căn cứ: dùng mã ${e.chot.ma}, nói rõ với khách giả định ${giaDinh.map((g) => `"${g}"`).join(', ')}. Chỉ hỏi lại khi mô tả nói rõ khác giả định. Không cần gọi thêm công cụ.`
        : `Đủ căn cứ: dùng mã ${e.chot.ma} kèm canCu. Không cần gọi thêm công cụ.`,
    };
  }
  const cau = (r.cau || []).slice(0, 10).map((c) => ({ id: c.id, nut: c.nut, lop: c.lop, kieuKhop: c.kieuKhop, ...(c.cumKhop ? { cumKhop: c.cumKhop } : {}), nguyenVan: cat(c.chu || chu(c.id), dai) }));
  const coTheTheNghia = thucThe.some((e) => e.timBang === 'nghia');
  // Thực thể KHỚP CHỮ (khớp trọn tên, không phải tên nằm trong câu) đã có mã chốt (thực thể nghĩa không bao giờ tính vào đây).
  const coChotChu = thucThe.some((e) => e.chot && e.timBang !== 'nghia' && e.kieuKhop !== NAM_TRONG_CAU);
  const coTrongCau = thucThe.some((e) => e.kieuKhop === NAM_TRONG_CAU);
  const coCumCon = cau.some((c) => c.kieuKhop === 'CUM_CON');
  let huongDan;
  if (ketLuan) huongDan = ketLuan.huongDan;
  else if (!coTrongCau && !coCumCon) {
    huongDan = coTheTheNghia
      ? `Có thực thể tìm bằng NGHĨA — chỉ là CỬA VÀO, không dùng để chốt mã: đọc câu luật nguyên văn (dinhNghia/thuoc.cau) và đối chiếu điều kiện với mô tả hàng.${coChotChu ? ' Thực thể KHỚP CHỮ đã chốt mã: đối chiếu điều kiện (dieuKien) với mô tả hàng; khớp thì dùng mã kèm canCu.' : ''}`
      : coChotChu
        ? 'Có thực thể đã chốt mã: đối chiếu điều kiện (dieuKien) với mô tả hàng; khớp thì dùng mã kèm canCu, không khớp thì đi từng bậc từ nút trong thuoc.'
        : 'Chưa có mã chốt: đi từng bậc 4 → 6 → 8 từ các nút trong thuoc/cau, đọc dòng cùng cấp, chọn theo câu luật nguyên văn.';
  } else {
    // M-87: cửa vào khớp một PHẦN câu khách — chỉ là câu luật/thực thể ứng viên, LLM tự xác định bản chất hàng.
    const phan = [];
    if (coTheTheNghia) phan.push('Có thực thể tìm bằng NGHĨA — chỉ là CỬA VÀO, không dùng để chốt mã.');
    if (coChotChu) phan.push('Thực thể khớp trọn tên đã chốt mã: đối chiếu điều kiện (dieuKien) với mô tả hàng; khớp thì dùng mã kèm canCu.');
    if (coTrongCau) phan.push('Thực thể có kieuKhop NAM_TRONG_CAU chỉ là TÊN (tenKhop) NẰM TRONG câu mô tả, chưa chắc hàng LÀ thực thể đó (ví dụ "dũa móng tay giả" chứa "móng tay giả" nhưng là dụng cụ dũa): trước hết xác định bản chất hàng từ mô tả; chỉ khi hàng đúng là thực thể đó mới đối chiếu dieuKien và dùng chot kèm canCu.');
    if (coCumCon) phan.push('Câu luật có kieuKhop CUM_CON chỉ nhắc một cụm con (cumKhop) của mô tả, không phải cả tên hàng: đọc nguyên văn để tìm nhóm ứng viên theo Quy tắc 1 (soát chú giải loại trừ), không coi là kết luận.');
    if (!coChotChu) phan.push('Chưa có mã chốt khớp trọn tên hàng: đi từng bậc 4 → 6 → 8 từ các nút trong thuoc/cau, đọc dòng cùng cấp, chọn theo câu luật nguyên văn.');
    huongDan = phan.join(' ');
  }
  const ra = {
    cheDo: 'tri_thuc', cum: r.cum, ...(ketLuan ? { ketLuan } : {}), thucThe, cau, huongDan,
  };
  // trần 8 KB: bớt câu, rồi bớt thực thể
  while (Buffer.byteLength(JSON.stringify(ra)) > TRAN && ra.cau.length) ra.cau.pop();
  while (Buffer.byteLength(JSON.stringify(ra)) > TRAN && ra.thucThe.length > 1) ra.thucThe.pop(); // ketLuan không bao giờ bị bớt
  ra.kichThuoc = Buffer.byteLength(JSON.stringify(ra));
  return ra;
}
module.exports = { timTriThuc, TRAN };
