// lib/tri-thuc/cua-vao-cong.js — Móng v2 khâu 1 (M-87): đóng gói cửa vào cho Cổng / LLM của khách.
// Hướng A (thực thể + câu luật nhắc tên) → gói gọn ≤ 8 KB, có nguyên văn câu luật (đọc theo toạ độ M-31).
// Không kết luận thay LLM: trả mã đã chốt CHỈ khi thực thể có chot (hai hướng khớp, trích đã ghim), kèm điều kiện luật để LLM tự đối chiếu với mô tả.
'use strict';
const { cuaVaoMoRong, NAM_TRONG_CAU } = require('./thuc-the');
const { chu } = require('./ghim-toa-do');
const { nutBiBoQua, thongTinNutBieu } = require('./bac-bieu');

const TRAN = 8 * 1024;
const cat = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const laObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const KHOA_CAU_HOI_CU = 'question' + 'Vi';

function loaiBoQuestionVi(val) {
  if (Array.isArray(val)) return val.map(loaiBoQuestionVi);
  if (!val || typeof val !== 'object') return val;
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    out[k === KHOA_CAU_HOI_CU ? 'noiDung' : k] = loaiBoQuestionVi(v);
  }
  return out;
}

function rutMa4TuNut(s) {
  const m = /^(?:bieu|nhom|pn|sen|wco):(\d{4})/.exec(String(s || '').trim());
  return m ? m[1] : null;
}

function rutToiDa6Nhom(thucThe, cau) {
  const ds = [];
  const thay = new Set();
  const them = (ma4) => {
    if (!ma4 || !/^\d{4}$/.test(ma4) || thay.has(ma4) || ds.length >= 6) return;
    thay.add(ma4);
    ds.push(ma4);
  };
  for (const e of thucThe) {
    if (e.chot?.ma) them(String(e.chot.ma).replace(/\D/g, '').slice(0, 4));
    for (const t of e.thuoc || []) them(rutMa4TuNut(t.nut));
  }
  for (const c of cau) them(rutMa4TuNut(c.nut));
  return ds;
}

// Hướng E (ADR-0013, M-87 khâu 2): dấu hiệu câu khách gọi hàng bằng mã model / thương hiệu / chữ nước ngoài.
// Chỉ để NHẮC LLM định danh hàng trước (công cụ dinh_danh_hang của Cổng, backend /api/identify) — lib không gọi mạng, không đoán bản chất.
const RE_KICH_THUOC = /^[~±]?\d+(?:[.,]\d+)?(?:\s*[x×*]\s*\d+(?:[.,]\d+)?)*\s*(?:mm|cm|dm|m|km|mg|g|kg|t|ml|l|v|kv|w|kw|hz|khz|mah|a|ma|bar|psi|inch|in|ft|pcs|cái|chiếc|%)?$/iu;
function dauHieuLa(q) {
  const ra = [];
  for (const tu of String(q || '').normalize('NFC').split(/[\s,;:()\[\]"“”]+/u).map((x) => x.replace(/^[.\-/]+|[.\-/]+$/g, '')).filter(Boolean)) {
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(tu)) { ra.push(tu); continue; } // chữ Trung/Nhật/Hàn
    if (RE_KICH_THUOC.test(tu)) continue; // kích thước, khối lượng, điện áp: không phải mã model
    if (/\p{L}/u.test(tu) && /\d/.test(tu)) { ra.push(tu); continue; } // mã model chữ lẫn số: ZP-905-08EU, T7034
    if (/^[A-Z][A-Z0-9-]+$/.test(tu)) { ra.push(tu); continue; } // viết tắt / thương hiệu in hoa không dấu: SMC, ESD
    if (/^[A-Za-z]+$/.test(tu) && /[fjwz]/i.test(tu)) ra.push(tu); // chữ Latinh có f/j/w/z (chữ Việt không có)
  }
  return [...new Set(ra)].slice(0, 6);
}

/**
 * Quy tắc 6 (ADR-0004): nút biểu trung gian mà vết chốt của thực thể ĐÃ BỎ QUA (từ bước 1 tới chot.ma) không được im lặng.
 * Nút tiêu đề có tên (vd "Các sản phẩm dùng cho công nghiệp") → điều kiện của nó thành giả định nguyên văn; nút "Loại khác" →
 * giả định một câu ngắn, không liệt kê anh em (trỏ goi_bac). Chỉ đọc kho luật + cây biểu, không đoán nghĩa hàng.
 */
function boQuaBacCua(chot) {
  const ds = ((chot && chot.vet) || []).map((v) => String(v?.chon || '').replace(/^bieu:/, '')).filter((x) => /^\d{4,10}(?::td\d+)*$/.test(x));
  if (chot && /^\d{4,10}(?::td\d+)*$/.test(String(chot.ma || '')) && ds[ds.length - 1] !== String(chot.ma)) ds.push(String(chot.ma));
  const nut = [];
  for (let i = 1; i < ds.length; i++) for (const id of nutBiBoQua(ds[i - 1], ds[i])) if (!nut.includes(id)) nut.push(id);
  const bo = (s) => String(s ?? '').normalize('NFC').replace(/^[\s-]+/u, '').replace(/[\s:]+$/u, '');
  const giaDinh = [];
  for (const id of nut) {
    const ten = bo(chu(id));
    if (!ten) continue;
    if (!/^lo[aạ]i kh[aá]c$/iu.test(ten)) { giaDinh.push(ten); continue; }
    const chaId = thongTinNutBieu(id)?.cha;
    const cha = chaId ? chaId.slice(5) : id.slice(5, -1); // mã cha dạng 3926.90 hoặc 8481.80:td6 (nút "Loại khác" loại trừ MỌI anh em: không liệt kê, bảo LLM đọc đủ bằng goi_bac)
    const chaHien = cha.length > 4 && cha[4] !== ':' ? `${cha.slice(0, 4)}.${cha.slice(4)}` : cha;
    giaDinh.push(`Không thuộc dòng nào khác cùng cấp với "${ten}" dưới ${chaHien} (đọc đủ anh em bằng goi_bac ${id})`);
  }
  return { nut, giaDinh };
}

async function timTriThuc(q, {
  gioiHan = 5,
  dai = 320,
  kiemCongB0 = false,
  kemCanhLoaiTru = false,
  kemPheu7Kenh = false,
  thongTinB0 = null,
  ...truyen
} = {}) {
  let kqCongB0 = null;
  let congBanChatB0 = null;
  if (kiemCongB0) {
    const { danhGiaDuBanChatB0 } = require('./cong-ban-chat-b0');
    kqCongB0 = danhGiaDuBanChatB0(laObj(thongTinB0) ? { moTaKhach: q, ...thongTinB0 } : q);
    const b0Sach = loaiBoQuestionVi(kqCongB0);
    congBanChatB0 = {
      trangThaiBanChat: b0Sach.trangThaiBanChat,
      tranBacChoPhep: b0Sach.tranBacChoPhep,
      choPhepTimUngVien: b0Sach.choPhepTimUngVien,
      veDuocSanPham: b0Sach.veDuocSanPham,
      bonNetHinhDung: b0Sach.bonNetHinhDung,
      cauHoiMoCua4So: b0Sach.cauHoiMoCua4So,
      goiYBoSungMoTaHaiQuan: b0Sach.goiYBoSungMoTaHaiQuan,
      cauTruyVanCuaA: b0Sach.cauTruyVanCuaA,
    };
    if (congBanChatB0.choPhepTimUngVien === false || congBanChatB0.tranBacChoPhep === 0) {
      const hoiDau = congBanChatB0.cauHoiMoCua4So?.[0]?.noiDung
        || 'Mặt hàng này là sản phẩm gì (chất liệu, hình thái, công dụng, cách làm việc)?';
      const raDung = {
        cheDo: 'tri_thuc',
        cum: [],
        thucThe: [],
        cau: [],
        congBanChatB0,
        huongDan: `Dừng tại Bước 0 (cổng bản chất ${congBanChatB0.trangThaiBanChat}, trần bậc 0): chưa đủ bản chất vật chất và công dụng để tìm ứng viên. HỎI KHÁCH làm rõ trước: "${hoiDau}"`,
      };
      if (Buffer.byteLength(JSON.stringify(raDung)) > TRAN) {
        delete raDung.congBanChatB0.goiYBoSungMoTaHaiQuan;
        if (Buffer.byteLength(JSON.stringify(raDung)) > TRAN) {
          raDung.congBanChatB0 = {
            trangThaiBanChat: congBanChatB0.trangThaiBanChat,
            tranBacChoPhep: congBanChatB0.tranBacChoPhep,
            choPhepTimUngVien: congBanChatB0.choPhepTimUngVien,
            veDuocSanPham: congBanChatB0.veDuocSanPham,
            bonNetHinhDung: congBanChatB0.bonNetHinhDung,
          };
        }
        if (Buffer.byteLength(JSON.stringify(raDung)) > TRAN) raDung.huongDan = cat(raDung.huongDan, 600);
      }
      raDung.kichThuoc = Buffer.byteLength(JSON.stringify(raDung));
      return raDung;
    }
  }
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
  // OZV-2524: xét r.thucThe (tới 20 thực thể, khớp phạm vi với trungHan) để thực thể trái mã ở hạng 6–20 không lọt qua.
  // Top 5 giữ quy tắc cũ; từ hạng 6 trở đi chỉ tính khi khop có TRUNG hoặc NAM_TRONG_CAU — không để mục CHUA_CUM dài hơn
  // ở hạng sau (vd "Dây Curoa dẹt" cho "Dây Curoa") phá vỡ ca khớp TRUNG hợp lệ.
  const topGiu = Math.max(thucThe.length, 5);
  const maKhac = new Set(
    (r.thucThe || [])
      .slice(0, Math.max(thucThe.length, 20))
      .filter((e, i) => e.chot && e.timBang !== 'nghia'
        && (i < topGiu || (e.khop || []).some((k) => k.kieuKhop === 'TRUNG' || k.kieuKhop === NAM_TRONG_CAU)))
      .map((e) => e.chot.ma),
  );
  let ketLuan = null;
  // QT 01/12 (#2589) — QUYỀN KẾT LUẬN theo nguồn của tên khớp (khop[0], khớp mạnh nhất của thực thể):
  //   - chữ luật (tên chính / tên khác lớp LUAT, HUONG_DAN): như cũ (TRUNG hoặc CHUA_CUM);
  //   - tên thị trường hai mô hình mạnh đồng thuận (tên chính, nguon "thi-truong:"): chỉ khi TRÙNG hẳn tên ("Dây đai" chỉ là
  //     phần của "Dây đai răng": hai mô hình giải tên dài kèm mô tả, còn chính "Dây đai" thì cả hai dừng hỏi);
  //   - tên do MỘT mô hình đề xuất (tên khác BO_TRO: Gemma, MiniMax, đọc một lần…): KHÔNG BAO GIỜ tự kết luận (mô hình yếu cấm
  //     sáng tạo tên). "Vòng đệm nhựa" chỉ khớp tên Gemma của 39.26 mục (8) -> không kết luận; hai mô hình mạnh không đồng thuận.
  // LUẬT THỨ TỰ (thay luật b của #2588): kết luận từ thực thể chốt HỢP LỆ đầu tiên khi MỌI thực thể xếp trên nó không trái mã đó:
  // là thực thể NÚT của đúng dòng được chốt, hoặc có chot.ma trùng mã (dù khớp qua tên không đủ quyền kết luận). maKhac (mọi thực
  // thể có chốt, kể cả không hợp lệ) vẫn phải chỉ một mã. "móng tay giả": 39.26 mục (16) đứng đầu qua tên Gemma (không đủ quyền,
  // cùng mã 39269099) -> kết luận lấy từ tên thị trường đồng thuận "Móng tay giả".
  const raw = (e) => (r.thucThe || [])[thucThe.indexOf(e)];
  const duQuyenKetLuan = (e) => {
    const x = raw(e); const k = x?.khop?.[0];
    if (!k) return false;
    if (k.laTenChinh && /^thi-truong:/.test(x.nguon || '')) return k.kieuKhop === 'TRUNG';
    return k.lop !== 'BO_TRO';
  };
  const coChotKL = coChot.filter(duQuyenKetLuan);
  const iChot = coChotKL.length ? thucThe.indexOf(coChotKL[0]) : -1;
  // M-88 (QT 01/12, từ điển Ch.84/85): MỘT tên trùng hẳn câu khách có ở NHIỀU mục từ điển (nhiều chương: 39 ↔ 84 ↔ 85) với kết quả
  // khác nhau thì không mục nào tự kết luận. Kết quả của một thực thể trùng hẳn = mã chốt, hoặc HỎI KHÁCH (tên cần hỏi). Xét CẢ danh
  // sách (r.thucThe, tới 20), không chỉ 5 thực thể trả ra và không chỉ thực thể xếp trên: giữa các tên thị trường cùng chữ, thứ tự
  // chỉ là thứ tự id (t39 < t84 < t85), không phải thứ tự luật. "Quạt cầm tay": danh sách Ch.39 chốt 39269020 (quạt nhựa), danh sách
  // Ch.84 phải hỏi (có động cơ hay không) -> không kết luận, hỏi khách.
  const trungHan = (r.thucThe || []).filter((x) => (x.khop || []).some((k) => k.kieuKhop === 'TRUNG'));
  const ketQuaTrung = new Set(trungHan.filter((x) => x.chot || x.hoiKhach).map((x) => (x.chot ? x.chot.ma : 'HOI_KHACH')));
  const khongTraiMa = (x) => {
    const ma = coChotKL[0].chot.ma; const dong = `bieu:${ma}`;
    if (!x) return false;
    if (x.chot) return x.chot.ma === ma;
    return x.nguon === dong && (x.thuoc || []).length > 0 && x.thuoc.every((t) => t.nut === dong);
  };
  if (iChot >= 0 && (r.thucThe || []).slice(0, iChot).every(khongTraiMa) && maKhac.size === 1
    && [...ketQuaTrung].every((k) => k === coChotKL[0].chot.ma)) {
    const e = coChotKL[0];
    // Giả định = điều kiện của chính thực thể kết luận, rồi điều kiện của các thực thể CÙNG MÃ xếp trên nó (ví dụ "bằng plastic"
    // của 33.04 mục (c) trên 39.26 mục (16) khi kết luận lấy từ tên thị trường "Móng tay giả").
    const cungMaTren = (r.thucThe || []).slice(0, iChot).filter((x) => x.chot && x.chot.ma === e.chot.ma);
    const bq = boQuaBacCua(raw(e).chot);
    const giaDinh = [...new Set([...[e, ...cungMaTren].flatMap((x) => (x.thuoc || []).map((t) => t.dieuKien)).filter(Boolean), ...bq.giaDinh])];
    ketLuan = {
      ma: e.chot.ma, thucThe: e.ten, cap: e.chot.cap, canCu: e.chot.canCu, giaDinh, ...(bq.nut.length ? { boQuaBac: bq.nut } : {}), daKiemVet: true,
      huongDan: giaDinh.length
        ? `Đủ căn cứ: dùng mã ${e.chot.ma}, nói rõ với khách giả định ${giaDinh.map((g) => `"${g}"`).join(', ')}. Chỉ hỏi lại khi mô tả nói rõ khác giả định. Không cần gọi thêm công cụ.`
        : `Đủ căn cứ: dùng mã ${e.chot.ma} kèm canCu. Không cần gọi thêm công cụ.`,
    };
  }
  if (congBanChatB0 && congBanChatB0.tranBacChoPhep > 0 && congBanChatB0.tranBacChoPhep < 8) {
    ketLuan = null;
  }
  const cau = (r.cau || []).slice(0, 10).map((c) => ({ id: c.id, nut: c.nut, lop: c.lop, kieuKhop: c.kieuKhop, ...(c.cumKhop ? { cumKhop: c.cumKhop } : {}), nguyenVan: cat(c.chu || chu(c.id), dai) }));
  const coTheTheNghia = thucThe.some((e) => e.timBang === 'nghia');
  // Thực thể KHỚP CHỮ (khớp trọn tên, không phải tên nằm trong câu) đã có mã chốt (thực thể nghĩa không bao giờ tính vào đây).
  const coChotChu = thucThe.some((e) => e.chot && e.timBang !== 'nghia' && e.kieuKhop !== NAM_TRONG_CAU);
  const coTrongCau = thucThe.some((e) => e.kieuKhop === NAM_TRONG_CAU);
  const coCumCon = cau.some((c) => c.kieuKhop === 'CUM_CON');
  // M-88 (QT 01/12): tên thị trường mà các mô hình mạnh đã giải ra "phải HỎI KHÁCH" (TEN_THI_TRUONG_CAN_HOI, có hoiKhach).
  // Chưa có kết luận và thực thể ĐẦU TIÊN trùng hẳn câu khách là tên đó → bảo LLM hỏi khách đúng câu hỏi (kèm nút ứng viên),
  // không kết luận mã. Tên đó chỉ nằm trong câu (NAM_TRONG_CAU) hoặc chứa câu khách (CHUA_CUM) thì không áp dụng.
  // Xét cả danh sách (không chỉ 5 thực thể trả ra): thực thể nút khớp CHUA_CUM có thể chiếm hết 5 chỗ đầu ("Bồn tắm").
  // M-88 (QT 01/12): khi tìm thực thể trùng hẳn ĐẦU TIÊN, bỏ qua hai loại không có quyền quyết thay câu hỏi của các mô hình mạnh:
  //   - thực thể chỉ trùng hẳn qua tên khác BO_TRO do MỘT mô hình đề xuất (Gemma, đọc một lần): "Máy cưa xích" là tên khác của dòng
  //     8467.81.00, còn hai mô hình mạnh cùng nói phải hỏi (chạy điện hay không) -> hỏi;
  //   - tên thị trường CÓ CHỐT mà không kết luận được (bị thực thể trái mã chặn, hoặc cùng chữ với tên cần hỏi ở chương khác):
  //     "Băng tải" (Ch.39 chốt 39269053, Ch.84 phải hỏi) -> hỏi.
  //   Tên lấy từ CHỮ LUẬT (tên chính, tên khác LUAT/HUONG_DAN) trùng hẳn đứng trước thì vẫn như cũ: không hỏi, đi từ nút luật.
  const chiTrungQuaBoTro = (x) => (x.khop || []).filter((k) => k.kieuKhop === 'TRUNG').every((k) => k.lop === 'BO_TRO' && !k.laTenChinh);
  const laTenThiTruongChot = (x) => !!x.chot && /^thi-truong:/.test(x.nguon || '');
  const trungDau = trungHan.filter((x) => !chiTrungQuaBoTro(x) && !laTenThiTruongChot(x))[0];
  const tHoi = !ketLuan && trungDau?.hoiKhach ? trungDau : null;
  const hoiKhach = tHoi ? {
    thucThe: tHoi.ten, bac: tHoi.hoiKhach.bac, cauHoi: tHoi.hoiKhach.cauHoi, thieu: tHoi.hoiKhach.thieu,
    ungVien: [...new Set((tHoi.thuoc || []).map((t) => t.nut))],
  } : null;
  // Hướng E: không kết luận, không câu hỏi khách, cửa vào không ra thực thể mà câu khách có mã model / thương hiệu / chữ
  // nước ngoài → nhắc định danh hàng trước. Thứ tự huongDan: ketLuan → hoiKhach → hướng E → các nhánh cũ (nối sau).
  const la = !ketLuan && !hoiKhach && !thucThe.length ? dauHieuLa(q) : [];
  let huongDan;
  if (ketLuan) huongDan = ketLuan.huongDan;
  else if (hoiKhach) {
    huongDan = `Chưa đủ dữ kiện để chọn mã ở bậc ${hoiKhach.bac} số cho "${hoiKhach.thucThe}": HỎI KHÁCH đúng câu sau rồi mới chọn mã — `
      + hoiKhach.cauHoi.map((q) => `"${q}"`).join(' ')
      + (hoiKhach.thieu.length ? ` (còn thiếu: ${hoiKhach.thieu.join('; ')})` : '')
      + `. Ứng viên: ${hoiKhach.ungVien.join(', ')}. KHÔNG kết luận mã khi khách chưa trả lời.`
      + ' Câu hỏi này lập từ TÊN hàng; nếu mô tả/thông số khách gửi đã trả lời câu hỏi (ví dụ đã nêu chất liệu, công dụng)'
      + ' thì KHÔNG hỏi lại — đi tiếp từ các nhóm ứng viên theo Quy tắc 1, dùng goi_bac.';
  }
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
  if (la.length) {
    huongDan = `Câu khách có mã model/thương hiệu/chữ nước ngoài (${la.join(', ')}) mà cửa vào chưa ra thực thể: nếu bộ công cụ có dinh_danh_hang (định danh hàng), gọi nó trước để lấy bản chất, công dụng, vật liệu và tên đồng nghĩa, rồi gọi lại cửa vào bằng tên bản chất. Không đoán bản chất hàng từ mã model. ${huongDan}`;
  }
  if (congBanChatB0 && congBanChatB0.tranBacChoPhep > 0 && congBanChatB0.tranBacChoPhep < 8) {
    const nhacB0 = (congBanChatB0.cauHoiMoCua4So || []).map((c) => c.noiDung).filter(Boolean).join(' ');
    huongDan += ` Cổng bản chất Bước 0 đang giới hạn ở trần bậc ${congBanChatB0.tranBacChoPhep} (${congBanChatB0.trangThaiBanChat}): bổ sung dữ kiện để vượt trần bậc ${congBanChatB0.tranBacChoPhep}${nhacB0 ? ` — ${nhacB0}` : ''}.`;
  }
  const canhBaoLoaiTru = [];
  if (kemCanhLoaiTru) {
    const { loaiTruRa, loaiTruNhom } = require('./loai-tru');
    for (const nhom of rutToiDa6Nhom(thucThe, cau)) {
      const raCanh = loaiTruRa(nhom).slice(0, 3).map((x) => ({
        id: x.id,
        den: x.den,
        trich: cat(chu(x.id), 180),
      }));
      const nhomDoan = loaiTruNhom(nhom).slice(0, 2).map((id) => ({
        id,
        trich: cat(chu(id), 180),
      }));
      if (raCanh.length || nhomDoan.length) {
        canhBaoLoaiTru.push({ nhom, loaiTruRa: raCanh, loaiTruNhom: nhomDoan });
      }
    }
    if (canhBaoLoaiTru.length && !ketLuan) {
      huongDan += ` Soát cạnh LOAI_SANG theo Quy tắc 1 trong canhBaoLoaiTru (${canhBaoLoaiTru.map((x) => x.nhom).join(', ')}) trước khi chọn nhóm.`;
    }
  }
  let ungVienPheu7Kenh = null;
  if (kemPheu7Kenh && !ketLuan) {
    const { hopNhatUngVien4So } = require('./hop-nhat-ung-vien');
    const pheu = await hopNhatUngVien4So({
      truyVan: q,
      ketQuaCongB0: kqCongB0 || undefined,
      gioiHanNhom: 16,
    });
    ungVienPheu7Kenh = {
      dsMaNhom4: (pheu?.ungVien4So || []).map((x) => x.ma4),
      soNhom4UngVien: pheu?.thongKe?.tongNhom || 0,
      soNhomMoRongDoThi: pheu?.thongKe?.soDichLoaiTru || 0,
    };
  }
  const ra = {
    cheDo: 'tri_thuc', cum: r.cum, ...(ketLuan ? { ketLuan } : {}), ...(hoiKhach ? { hoiKhach } : {}), thucThe, cau, huongDan,
    ...(la.length ? { dinhDanh: { congCu: 'dinh_danh_hang', dauHieu: la } } : {}),
    ...(congBanChatB0 ? { congBanChatB0 } : {}),
    ...(canhBaoLoaiTru.length ? { canhBaoLoaiTru } : {}),
    ...(ungVienPheu7Kenh ? { ungVienPheu7Kenh } : {}),
  };
  // trần 8 KB: bớt cảnh báo loại trừ, xóa phễu 7 kênh, trim cổng B0, bớt câu, rồi bớt thực thể
  while (Buffer.byteLength(JSON.stringify(ra)) > TRAN && Array.isArray(ra.canhBaoLoaiTru) && ra.canhBaoLoaiTru.length) ra.canhBaoLoaiTru.pop();
  if (Array.isArray(ra.canhBaoLoaiTru) && !ra.canhBaoLoaiTru.length) delete ra.canhBaoLoaiTru;
  if (Buffer.byteLength(JSON.stringify(ra)) > TRAN && ra.ungVienPheu7Kenh) delete ra.ungVienPheu7Kenh;
  if (Buffer.byteLength(JSON.stringify(ra)) > TRAN && ra.congBanChatB0) {
    delete ra.congBanChatB0.goiYBoSungMoTaHaiQuan;
    if (Buffer.byteLength(JSON.stringify(ra)) > TRAN) {
      ra.congBanChatB0 = {
        trangThaiBanChat: ra.congBanChatB0.trangThaiBanChat,
        tranBacChoPhep: ra.congBanChatB0.tranBacChoPhep,
        choPhepTimUngVien: ra.congBanChatB0.choPhepTimUngVien,
        veDuocSanPham: ra.congBanChatB0.veDuocSanPham,
        bonNetHinhDung: ra.congBanChatB0.bonNetHinhDung,
        ...(ra.congBanChatB0.cauTruyVanCuaA != null ? { cauTruyVanCuaA: ra.congBanChatB0.cauTruyVanCuaA } : {}),
      };
    }
  }
  while (Buffer.byteLength(JSON.stringify(ra)) > TRAN && ra.cau.length) ra.cau.pop();
  while (Buffer.byteLength(JSON.stringify(ra)) > TRAN && ra.thucThe.length > 1) ra.thucThe.pop(); // ketLuan không bao giờ bị bớt
  if ((kiemCongB0 || kemCanhLoaiTru || kemPheu7Kenh) && Buffer.byteLength(JSON.stringify(ra)) > TRAN) {
    if (!ra.ketLuan && ra.thucThe.length) ra.thucThe.pop();
    if (Buffer.byteLength(JSON.stringify(ra)) > TRAN && ra.huongDan.length > 400) ra.huongDan = cat(ra.huongDan, 400);
  }
  ra.kichThuoc = Buffer.byteLength(JSON.stringify(ra));
  return ra;
}
module.exports = { timTriThuc, dauHieuLa, TRAN };
