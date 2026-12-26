// lib/doc-tra-loi-bo-sung.js — Đọc tất định câu trả lời khách nối sau `| Bổ sung: ...` và giữ ổn định phân nhóm.
// VÌ SAO (#3080): Khi Cổng / zalo-bot chỉ nối chuỗi bổ sung (không gửi facts[]), động cơ chạy lại từ đầu dễ:
// (a) hỏi lại câu đã trả lời/bác bỏ; (b) bỏ qua trả lời ngắn "Không. Nam" cho câu nhị phân duy nhất vừa hỏi;
// (c) nhảy sang phân nhóm anh em (6404.11 -> 6404.19) dù khách không mâu thuẫn với 6404.11.
// TẤT ĐỊNH: 0 lượt gọi LLM. Cần biết câu vừa hỏi mới đọc được "Có" / "Không": lấy từ bộ nhớ, không còn thì dựng lại (dungLaiLuot).
const crypto = require('crypto');
const { loadSoTay, dong8HieuLuc, danhGiaDong, chotDong8, soTayGates } = require('./so-tay-gates');
const { NHAN_CON_LAI, nhanLuaChon, laDuoi, maCuaLuaChon, boChuThich } = require('./so-tay-cau-hoi');
const { checkPolarity } = require('./subheading-check');
const { chiThemChuDem } = require('./vi-tokens');
const { khoaBenGoi } = require('./fact-key');
const DK = require('./dieu-kien-so');
const T = () => require('./hs-tree.js');

const MAX_TEN_HANG = 4000;
const MAX_CACHE = 512;
const TTL_MS = 30 * 60 * 1000;
const _luotCache = new Map();
const nz = (s) => String(s || '').replace(/\D/g, '');
const escRe = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LA_LOAI_KHAC = (ten) => /^lo[aạ]i\s+kh[aá]c\b/iu.test(String(ten || '').replace(/^[-\s–]+/, '').trim());
const khongDau = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
const chuan = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/(?<!\d)(\d{4})\.(\d{2})\.?(\d{2})(?!\d)/g, '$1$2$3').replace(/\s+/g, ' ').trim();
const gonDuoi = (s) => chuan(s).replace(/[\s.!…]+$/u, '');
const gonCau = (s) => gonDuoi(boChuThich(s));
const RE_PHU_TRUC_TIEP = /(?<![\p{L}\p{M}])(?:không|ko|k|chưa)(?![\p{L}\p{M}])\s*$/iu;
const RE_TUY_CHON = /(?<![\p{L}\p{M}])(?:có|đã|được)\s+hoặc\s+(?:không|ko|k|chưa)(?![\p{L}\p{M}])/giu;
const RE_CO = /^(?:dạ,?\s+)?(?:có|đúng|phải|vâng)(?:\s+rồi)?(?:\s+ạ)?$/u;
// Sau "Không." chỉ được có câu đáp cho câu hỏi khác cùng lượt ("Không. Nam"), không phải lời lưỡng lự hay sửa lại.
const RE_KHONG = /^(?:dạ,?\s+)?(?:không|ko|k)(?:\s+(?:phải|có))?(?:\s+ạ)?(?:\.\s(?!.*(?:không|chưa|nhưng|nhầm|có|đúng|phải|\?)).*)?$/u;

function tachChuoiBoSung(tenHang) {
  const parts = String(tenHang || '').slice(0, MAX_TEN_HANG).split(/\s*\|\s*(?=Bổ\s*sung\s*:|Hỏi\s*:)/iu);
  // `cauGhep`: câu hỏi trong đoạn "Hỏi: … Trả lời: …" (câu của chặng ghép chuỗi, đã trả lời xong ở đó); đoạn "Bổ sung: …" thì null.
  const doan = parts.slice(1).map((s, k) => {
    const truoc = parts.slice(0, k + 1).join(' | ');
    if (!/^Hỏi\s*:/iu.test(s)) return { truoc, chu: s.replace(/^Bổ\s*sung\s*:\s*/iu, '').trim(), ghep: null };
    const idx = s.search(/\bTrả\s*lời\s*:/iu);
    return { truoc, chu: idx >= 0 ? s.slice(idx).replace(/^Trả\s*lời\s*:\s*/iu, '').trim() : '', ghep: s.slice(0, idx >= 0 ? idx : undefined).replace(/^Hỏi\s*:\s*/iu, '').trim() || '?' };
  }).filter((d) => d.chu);
  return { goc: (parts[0] || '').trim(), boSungList: doan.map((d) => d.chu), cauGhep: doan.map((d) => d.ghep), truocDoan: doan.map((d) => d.truoc) };
}
function taoKhoaLuot({ kenhGoi = null, tier = 'standard', tenHang = '' } = {}) {
  const norm = khongDau(String(tenHang || '').slice(0, MAX_TEN_HANG));
  return norm ? `${kenhGoi || 'public'}|${tier || 'standard'}|${norm}` : '';
}
function tomTatPhanHoiLuot(phanHoi) {
  if (!phanHoi || typeof phanHoi !== 'object') return null;
  const rawQs = Array.isArray(phanHoi.nextAction?.questions) ? phanHoi.nextAction.questions : [];
  return {
    hs: nz(phanHoi.results?.[0]?.hs),
    status: phanHoi.status || null,
    questions: rawQs.slice(0, 8).map((q) => ({ khoa: q?.khoa || q?.fact || q?.attribute || null, factKey: q?.factKey || null, loai: q?.loai || null, options: Array.isArray(q?.options) ? q.options.slice(0, 12) : null, cau: String(q?.questionVi || '').slice(0, 600) })),
  };
}
/** Lượt chỉ hỏi được câu không có căn cứ trong sổ: câu AI nêu khi chưa ra mã nào, hay trường khai còn thiếu. Hỏi mãi không hẹp thêm được gì nên phải đếm lượt. */
const laHoiNgoaiSo = (l) => l?.status === 'NEED_FACTS' && l.questions.length > 0 && l.questions.every((q) => q.cau && (q.loai === 'TRUONG_KHAI' || (!l.hs && !q.khoa && !q.loai)));
/** Dấu của trọn hồ sơ khách gửi: gửi lại y nguyên là cùng một lượt hỏi. Không giữ chữ khách. */
const dauHoSo = (than) => crypto.createHash('sha1').update(JSON.stringify(than ?? null) || '').digest('hex');
const TRAN_LUOT_HOI = 4;
/**
 * Đã hỏi đủ số lượt cho tên hàng này bằng câu ngoài sổ chưa: tính các lần bổ sung nối vào tên, và các hồ sơ khác nhau gửi cùng tên trong hạn nhớ. Cố ý không phân
 * biệt khách bổ sung, sửa lại ô cũ hay khách khác trùng tên: đếm dư thì chuyển người xem sớm hơn, đếm sót thì hỏi khách mãi.
 */
const hetLuotHoi = (lichSuLuot, luotCungTen, hoSoNay) => lichSuLuot.filter(laHoiNgoaiSo).length + (luotCungTen?.hoiNgoaiSo || []).filter((h) => h !== hoSoNay).length >= TRAN_LUOT_HOI;
/**
 * `daHoi`: những câu chọn dòng máy đã hỏi cho chính tên hàng này lúc chưa có câu trả lời, hoặc hỏi hai lượt liền mà ô ấy vẫn gửi kèm: ô còn sót của món trước hay khách sửa tên hàng rồi đáp
 * y như cũ thì máy không phân biệt được, nên hỏi lần thứ hai là lần cuối. `daDap`: dấu các ô câu chọn khách gửi kèm tên hàng này ở lượt đang ghi, thay chứ không cộng dồn.
 */
function ghiNhoLuotHoi(khoa, phanHoi, facts = [], hoSo = '') {
  const tom = khoa && phanHoi?.status ? tomTatPhanHoiLuot(phanHoi) : null; // lượt không hỏi cũng ghi, để phân biệt với lượt đã mất bộ nhớ
  if (!tom) return;
  // Chữ các câu chọn đã hỏi cho tên này, qua mọi lượt: để nhận ra câu trả lời chỉ kèm chữ câu hỏi (factsKhoaGoc).
  tom.cauDaHoi = [...new Map([...(_luotCache.get(khoa)?.cauDaHoi || []), ...tom.questions].filter((q) => nutCuaCau(q.factKey)).map(({ factKey, cau }) => [`${factKey} ${cau}`, { factKey, cau }])).values()].slice(-12);
  facts = factsKhoaGoc(facts, [tom]);
  const truoc = layNhoLuotHoi(khoa);
  const moi = tom.questions.map((q) => q.factKey).filter((k) => nutCuaCau(k) && (!facts.some((f) => khoaFact(f) === k) || (facts.length ? luotTheoMon(khoa, true) : []).some((l) => l.questions.some((q) => q.factKey === k))));
  tom.daHoi = [...new Set([...(truoc?.daHoi || []), ...moi])];
  tom.hoiNgoaiSo = [...new Set([...(truoc?.hoiNgoaiSo || []), ...(laHoiNgoaiSo(tom) ? [hoSo] : [])])].slice(-TRAN_LUOT_HOI);
  tom.daDap = facts.filter((f) => nutCuaCau(khoaFact(f))).flatMap(dauDap);
  if (_luotCache.has(khoa)) _luotCache.delete(khoa);
  _luotCache.set(khoa, { luc: Date.now(), ...tom });
  while (_luotCache.size > MAX_CACHE) { const k = _luotCache.keys().next().value; if (k === undefined) break; _luotCache.delete(k); }
}
const hetHan = (l) => Date.now() - l.luc > TTL_MS;
function layNhoLuotHoi(khoa) {
  const v = khoa ? _luotCache.get(khoa) : null;
  if (!v) return null;
  if (hetHan(v)) return null; // giữ lại `daHoi`: máy từng hỏi câu này cho tên này thì ô khách bấm là của món này, dù đã quá hạn
  return v;
}
const khoaFact = (f) => khoaBenGoi(f?.key || f?.factKey);
const dapCuaFact = (f) => String(f?.valueVi ?? '').normalize('NFC').trim().slice(0, 300); // ô dài nhất máy đưa ra là 251 ký tự
/** Dấu của một câu trả lời, theo khoá và theo chữ câu hỏi gửi kèm (ERP chỉ gửi chữ): chỉ để so bằng nhau, nên bộ nhớ không giữ chữ khách. */
const dauDap = (f) => [khoaFact(f), khongDau(f?.labelVi)].filter(Boolean).map((x) => crypto.createHash('sha1').update(`${x}=${dapCuaFact(f)}`).digest('hex'));
/** Khoá lượt → kênh, và tập chữ của tên hàng (bỏ phần "| Bổ sung: …"). Số và chữ tách nhau ("26x1.95" như "26 x 1.95"); chữ không viết rời theo từ (chữ Trung) thì tách từng chữ. */
const monCuaKhoa = (khoa) => {
  const [kenh, , ...ten] = khoa.split('|');
  return { kenh, chu: new Set(ten.join('|').split(/ ?\| ?(?=(?:bo ?sung|hoi) ?:)/)[0].match(/\p{N}+|\p{Script=Latin}+|\p{L}/gu)) };
};
/**
 * Các lượt còn trong hạn nhớ, cùng kênh, của CÙNG món (`cung`) hay của MÓN KHÁC. Hai tên chung quá nửa số chữ của tên ngắn hơn là cùng món (viết thêm, bớt chữ, sửa lỗi gõ, đổi model);
 * tên không có chữ nào thì không biết là món gì, cũng coi là cùng món (giữ lựa chọn, báo người).
 */
const luotTheoMon = (khoaLuot, cung) => {
  const nay = monCuaKhoa(khoaLuot);
  return [..._luotCache].filter(([khoa, l]) => {
    if (hetHan(l)) return false;
    const cu = monCuaKhoa(khoa); const it = Math.min(cu.chu.size, nay.chu.size); return cu.kenh === nay.kenh && (!it || [...cu.chu].filter((x) => nay.chu.has(x)).length * 2 > it) === cung;
  }).map(([, l]) => l);
};
/** Nút biểu mà một câu chọn dòng hỏi tới: câu chọn trong các con của nút (4 đến 6 số), hoặc câu có / không về chính nút đó (4 đến 8 số). Câu khác thì null. */
const nutCuaCau = (khoa) => (/^(?:phanNhom6:|chonDong8:)(\d{4,6})$/.exec(khoa) || /^(?:laDong:|la_|cong_dung_)(\d{4,8})$/.exec(khoa))?.[1] || null;
/**
 * Nhãn bên gọi gửi kèm câu trả lời có đúng là chữ của câu máy đã hỏi không. ERP cắt câu ở 60, 80, 160 hoặc 200 ký tự, có khi thêm "…" hay "Cho Oz biết: … ?", có khi bỏ dấu: so chữ và số
 * không dấu, bỏ lời dẫn; bằng nhau, hoặc nhãn từ 50 ký tự là phần đầu của câu. Mọi nơi so facts[].labelVi với câu hỏi đều qua đây.
 */
const gonNhan = (x) => khongDau(boChuThich(x).slice(0, 600).normalize('NFC').replace(/^(?:(?:Em chưa rõ ý này|Cần xác nhận|Cho Oz biết): )+/u, '')).replace(/[^a-z0-9]+/g, ' ').trim();
const cungGon = (n, c) => n !== '' && (c === n || (n.length >= 50 && c.startsWith(n)));
const cungChuCau = (nhan, cau) => cungGon(gonNhan(nhan), gonNhan(cau));
/** facts[] với `key` là khoá câu chọn của máy. ERP còn gửi `gioKhachKhai:<nhãn>`, `khachTuKhai<số>`: tìm câu cùng chữ trong các lượt còn nhớ; không thấy, hay hai câu khác nhau cùng chữ, thì để nguyên. */
const factsKhoaGoc = (facts, nho) => {
  let cau;
  return (Array.isArray(facts) ? facts : []).map((f) => {
    if (nutCuaCau(khoaFact(f))) return f;
    cau ??= [...new Map(nho.flatMap((l) => l?.cauDaHoi || l?.questions || []).map((q) => [`${q.factKey} ${q.cau}`, q])).values()].map((q) => ({ k: q.factKey, c: gonNhan(q.cau) }));
    const n = gonNhan(f?.labelVi); const khoa = new Set(cau.filter((q) => cungGon(n, q.c)).map((q) => q.k));
    return khoa.size === 1 ? { ...f, key: [...khoa][0] } : f;
  });
};
const daHoiTenNay = (khoa, nho) => nho.some((l) => (l?.daHoi || l?.questions?.map((q) => q.factKey))?.includes(khoa));
/** Lượt này có lời đáp mà máy không còn nhớ câu đã hỏi (kết quả như vậy không được lưu đệm). */
const matNhoLuotHoi = ({ facts = [], lichSuLuot = [], cauGhep = [], luotCungTen = null }) => lichSuLuot.some((l, i) => !l && !cauGhep[i])
  || factsKhoaGoc(facts, [...lichSuLuot, luotCungTen]).some((f) => nutCuaCau(khoaFact(f)) && !daHoiTenNay(khoaFact(f), [...lichSuLuot, luotCungTen]));
function _xoaBoNhoChoTest() { _luotCache.clear(); }

function dong8CuaPn6(pn6) {
  const t = T(); const n = t.nodeOf(pn6);
  if (!n) return { n8: 1, phang: true, dong: [] };
  const dong = [];
  const di = (id, sau) => {
    const x = t.nodeOf(id); if (!x || sau > 6) return;
    if (/^\d{8}$/.test(String(x.id)) && !(x.children || []).length) { dong.push({ hs: x.id, tenVi: String(x.tenVi || '').trim(), loaiKhacTran: DK.laLoaiKhacTranTen({ tenVi: x.tenVi }), sau }); return; }
    for (const c of x.children || []) di(c, sau + 1);
  };
  for (const c of n.children || []) di(c, 0);
  return dong.length ? { n8: dong.length, phang: dong.every((d) => d.sau === 0), dong } : { n8: 1, phang: true, dong: [] };
}
function khopMenhDe(menhDe, cum) {
  const m = String(menhDe || '').slice(0, 600).normalize('NFC').replace(/\s+/g, ' ').trim();
  const p = String(cum || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!m || !p) return null;
  const re = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escRe(p).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{M}\\p{N}])`, 'giu');
  let kq = null; // vừa bác vừa nhắc ("không phải X tươi mà là X khô") không phải lời bác
  for (const hit of m.matchAll(re)) {
    const cleanBefore = (m.slice(Math.max(0, hit.index - 160), hit.index).split(/[.;:!\n()—–]|,(?!\d)\s*/u).pop() || '').replace(RE_TUY_CHON, ' ');
    if (!DK.RE_PHU_DINH_VE.test(cleanBefore) && !RE_PHU_TRUC_TIEP.test(cleanBefore)) return 'KHANG_DINH';
    kq = 'PHU_DINH';
  }
  return kq;
}
/**
 * Có lời bổ sung nào bác món gọi bằng các cụm `cum` không ("hàng là quạt gió chứ không phải két nước"); cùng lời mà nhắc lại món ấy bằng tên khác thì không phải lời bác.
 * Một giá trị của bảng gộp cả món anh em ("nút nhấn", "nút dừng khẩn cấp"), nên chỉ tính lời bác đúng cách gọi có trong tên hàng `ten`; tên không có cách gọi nào (điều bảng tự giả định) thì
 * tính mọi cách gọi.
 */
function khachBac(cum, boSungList = [], ten = '') {
  const trongTen = cum.filter((c) => khopMenhDe(ten, c) !== null); const goi = trongTen.length ? trongTen : cum;
  return boSungList.some((s) => goi.some((c) => khopMenhDe(s, c) === 'PHU_DINH') && !cum.some((c) => khopMenhDe(s, c) === 'KHANG_DINH'));
}
/** Mỗi dòng (và nút 7 số): nhãn đúng như gửi khách (dòng "Loại khác" để trống), và mã, cụm chữ để đọc lời bác hoặc lời nhắc tới dòng đó. */
function rutCumDong(pn6) {
  const soTay = loadSoTay(pn6.slice(0, 4));
  const { dongCungPn6 } = soTay ? dong8HieuLuc(soTay, pn6) : { dongCungPn6: [] };
  const nut = (soTay?.dieuKienNut || []).filter((n) => /^\d{7}$/.test(String(n?.id || '').trim()) && String(n.id).startsWith(pn6));
  const treeInfo = dong8CuaPn6(pn6);
  const tenCha = chuan(String(T().nodeOf(pn6)?.tenVi || '').replace(/^[-\s–]+/, ''));
  const bang = new Map();
  const them = (ma, raw) => { const s = chuan(raw).replace(/^[-\s–]+/, ''); if (s.length >= 4 && !LA_LOAI_KHAC(s) && s !== tenCha) bang.get(ma).cum.add(s); };
  for (const ma of [...treeInfo.dong.map((d) => d.hs), ...nut.map((n) => String(n.id).trim())]) {
    const ten = nhanLuaChon(T().nodeOf(ma)?.tenVi);
    const coTen = Boolean(ten) && !LA_LOAI_KHAC(ten);
    bang.set(ma, { nhan: coTen ? gonCau(ten) : '', cum: new Set(coTen && chuan(ten) !== tenCha ? [ma, chuan(ten)] : [ma]) });
    if (!coTen) continue;
    for (const ve of ten.replace(/^(?:lo[aạ]i\s+có|lo[aạ]i|giày,?\s*dép\s+(?:có|dùng\s+trong))\s+/iu, '').split(/[,;]|\bhoặc\b|\bcác\s+loại\s+tương\s+tự\b/iu)) them(ma, ve);
  }
  for (const d of [...dongCungPn6.map((x) => ({ ...x, ma: x.hs })), ...nut.map((x) => ({ ...x, ma: String(x.id).trim() }))]) {
    if (!bang.get(d.ma)?.nhan) continue;
    for (const c of (d.dieuKienSo || []).flatMap((x) => (Array.isArray(x.phuongAn) ? x.phuongAn.flat() : [x]))) if (c?.chieu !== 'PHAI_KHONG') for (const v of [c?.value].flat()) if (typeof v === 'string') them(d.ma, v);
    for (const m of DK.layMucTenKhac(d.ma)) if (nz(m.hs) === d.ma && m.loai !== 'TRAI_NGHIA') for (const cum of [...(m.cum || []), ...(m.dongNghia || [])]) them(d.ma, cum);
  }
  return { bang, treeInfo };
}
/** Cả câu là "Có" hoặc "Không" (kể cả "vâng ạ", "không phải", "Không. Nam"); không phải thì null. Giữ số trong ngoặc: "(1) không (2) có" là đáp hai câu, không phải "không có". */
const traLoiCoKhong = (s) => { const c = gonDuoi(s); return RE_CO.test(c) ? 'Có' : RE_KHONG.test(c) ? 'Không' : null; };
/** Câu đã gửi ngay trước một đoạn mà bộ nhớ không còn: bộ câu hỏi theo sổ tay là tất định, lần gọi nào cũng mang trọn mô tả cùng các đoạn, nên chạy lại trên
 *  phần đứng trước (`truoc`), coi như lượt đó cũng dừng ở `pn6`. Lượt đã ra mã 8 số thì không có câu hỏi; câu do AI viết thì không dựng lại được. */
function dungLaiLuot(truoc, pn6, lichSuLuot, rawAttrs, traLoiDong) {
  const chot = chotDong8TuTraLoi({ pn6, productText: truoc, traLoiDong }) || chotDong8({ hs: pn6, productText: truoc });
  return ['CHOT', 'LOAI_KHAC'].includes(chot?.ketQua) ? null : tomTatPhanHoiLuot(require('./hoi-theo-so-tay').apDung({ status: 'NEED_FACTS', results: [{ hs: pn6, duKien: true }], nextAction: { type: 'ASK_USER', questions: [] } }, { rawAttrs: { ...rawAttrs, tenHang: truoc }, lichSuLuot }));
}
/** Dòng mà câu có / không duy nhất của lượt trước hỏi tới và khách chưa đáp; không biết chắc (kể cả khi hai dòng trùng tên) thì null. */
function dongDangHoi(luot, pn6, bang, daTraLoi) {
  const coKhong = (luot?.questions || []).map((q) => {
    const m = /^(?:la|cong_dung)_(\d{7,8})$/.exec(String(q.khoa || '')) || /^laDong:(\d{7,8})$/.exec(String(q.factKey || ''));
    return m ? m[1] : (q.options || []).includes('Có') && (q.options || []).includes('Không') ? '' : null;
  }).filter((x) => x !== null);
  const nhan = bang.get(coKhong[0])?.nhan;
  return coKhong.length === 1 && coKhong[0].startsWith(pn6) && !daTraLoi.has(`la_${coKhong[0]}`) && !(nhan && [...bang].some(([k, d]) => k !== coKhong[0] && d.nhan === nhan)) ? coKhong[0] : null;
}
/**
 * QUY TẮC DUY NHẤT (#3080): máy chỉ kết luận từ NGUYÊN câu trả lời, không so từng vế.
 *  A. Cả câu (bỏ chữ đệm) là đúng một nhãn, đúng một mã 8 số, hoặc "Có" / "Không" cho câu biết chắc hỏi dòng nào → kết luận.
 *  B. Lượt sau thắng lượt trước: nhắc hay chọn dòng khác thì rút lời xác nhận cũ; nhắc lại dòng đã bác thì rút lời bác.
 *  C. Riêng lời bác được đọc trong câu ("không phải giày đấu vật"); nó không bao giờ thành lời xác nhận cho một dòng có tên.
 * Còn lại để AI đọc trên toàn mô tả. Câu nào còn được hỏi lại: boCauDaHoi (lib/tri-thuc/noi-ghep-chuoi.js), chạy cuối cùng.
 */
function docTraLoiBoSung({ tenHang = '', top6 = '', lichSuLuot = [], rawAttrs = {} } = {}) {
  const { goc, boSungList, cauGhep, truocDoan } = tachChuoiBoSung(tenHang);
  const lich = boSungList.map((_, i) => lichSuLuot[i] || null); let soDungLai = 0;
  const pn6 = nz(top6).slice(0, 6);
  const traLoiDong = new Map();
  const khoaDaTraLoi = new Set();
  if (!boSungList.length || pn6.length !== 6) return { goc, boSungList, traLoiDong, khoaDaTraLoi };
  const { bang, treeInfo } = rutCumDong(pn6);
  const boDong = (k) => { traLoiDong.delete(k); for (const t of ['la_', 'cong_dung_', 'laDong:']) khoaDaTraLoi.delete(`${t}${k}`); };
  const ghiDong = (ma, ketQua, trich) => {
    if (ketQua !== 'KHONG') for (const [k, v] of [...traLoiDong]) if (v.tuNutCha === ma || (v.ketQua === 'CO' && !k.startsWith(ma) && !ma.startsWith(k)) || (k === ma && v.ketQua === 'KHONG')) boDong(k);
    if (ketQua !== 'NHAC' || traLoiDong.get(ma)?.ketQua !== 'CO') traLoiDong.set(ma, { ketQua, trich });
    for (const t of ['la_', 'cong_dung_', 'laDong:']) khoaDaTraLoi.add(`${t}${ma}`);
    if (ma.length === 7 && ketQua === 'KHONG') for (const d of treeInfo.dong) if (d.hs.startsWith(ma) && !traLoiDong.has(d.hs)) { ghiDong(d.hs, 'KHONG', trich); traLoiDong.get(d.hs).tuNutCha = ma; }
  };
  boSungList.forEach((seg, i) => {
    const chu = chuan(seg);
    const cau = gonCau(chu).replace(/^(?:mã\s+)?(?:hs\s+)?(?=\d{8}(?!\d))/u, '');
    const coKhong = traLoiCoKhong(chu); const chonConLai = chiThemChuDem(cau, chuan(NHAN_CON_LAI));
    if (!lich[i] && !cauGhep[i] && (coKhong || chonConLai) && (soDungLai += 1) <= 8) lich[i] = dungLaiLuot(truocDoan[i], pn6, lich.slice(0, i), rawAttrs, traLoiDong);
    // Lượt trước đã thôi hỏi mà chưa ra mã 8 số: "Không" là đáp câu gần nhất còn bỏ ngỏ (vẫn nằm trong missing). "Có", "đúng rồi" thì không: máy vừa mời
    // xác nhận mã 6 số, khách gật với mã đó chứ không phải với dòng 8 số đã hỏi từ trước.
    const luot = coKhong !== 'Có' && lichSuLuot[i] && !lich[i].questions?.length && nz(lich[i].hs).length < 8 ? lichSuLuot.slice(0, i).findLast((l) => l?.questions?.length) : lich[i];
    const dangHoi = cauGhep[i] ? null : dongDangHoi(luot, pn6, bang, khoaDaTraLoi);
    const khop = [...bang].filter(([, d]) => chiThemChuDem(cau, d.nhan));
    const chon = khop.filter(([, d]) => !khop.some(([, x]) => x.nhan.length > d.nhan.length)); // hai dòng trùng nhãn thì không biết chọn dòng nào
    const ma = treeInfo.dong.find((d) => chiThemChuDem(cau, d.hs))?.hs;
    const conLai = ma ? !bang.get(ma).nhan : chonConLai && luot?.questions?.some((q) => q?.khoa === `chon_dong_${pn6}` && q.options?.includes(NHAN_CON_LAI));
    if (treeInfo.phang && conLai) {
      const con = maCuaLuaChon(pn6, NHAN_CON_LAI); // "Loại khác" có thể là tiêu đề, bên dưới vẫn có dòng có tên (9849.18)
      for (const [k, d] of bang) if (k.length === 8 && d.nhan && !con.includes(k)) ghiDong(k, 'KHONG', seg); // chọn "Loại khác": không phải dòng có tên nào khác
    } else if (ma || chon.length === 1) ghiDong(ma || chon[0][0], 'CO', seg);
    else if (dangHoi && coKhong) ghiDong(dangHoi, coKhong === 'Có' ? 'CO' : 'KHONG', seg);
    // Máy không hỏi câu nào mà khách nói "không phải": khách bác dòng đang được ghi là khách xác nhận.
    else if (coKhong === 'Không' && !luot?.questions?.length && !cauGhep[i] && [...traLoiDong.values()].some((v) => v.ketQua === 'CO')) [...traLoiDong].filter(([, v]) => v.ketQua === 'CO').forEach(([k]) => ghiDong(k, 'KHONG', seg));
    else {
      const hoiLai = /\?|(?:không|à|hả|nhỉ)(?:\s+ạ)?$/u.test(cau); // "không phải X à?" là câu hỏi, chưa phải lời bác
      const doc = [...bang].map(([k, d]) => { const kq = [...d.cum].map((c) => khopMenhDe(chu, c)).filter(Boolean); return [k, !kq.length ? null : hoiLai || kq.includes('KHANG_DINH') ? 'NHAC' : 'KHONG']; }).filter(([, kq]) => kq);
      if (!doc.length) return;
      for (const [k, kq] of doc.sort((x, y) => y[0].length - x[0].length)) ghiDong(k, kq, seg);
    }
    khoaDaTraLoi.add(`chon_dong_${pn6}`);
  });
  return { goc, boSungList, traLoiDong, khoaDaTraLoi };
}
/** Những ô khách đã đáp (facts[]) cho chính món này: câu chọn thì về khoá gốc, bỏ ô để trống và ô câu chọn còn sót của món khác. Mọi nơi cần biết khách bấm ô nào đều lấy ở đây. */
function oKhachDap({ khoaLuot = '', facts, lichSuLuot, luotCungTen = null } = {}) {
  const nho = [...(lichSuLuot || []), luotCungTen, _luotCache.get(khoaLuot), ...(facts?.length ? luotTheoMon(khoaLuot, true) : [])]; let cuaMonKhac;
  const cuaMonNay = (f) => daHoiTenNay(khoaFact(f), nho) || !dauDap(f).some((d) => (cuaMonKhac ??= new Set(luotTheoMon(khoaLuot, false).flatMap((l) => l.daDap))).has(d));
  return factsKhoaGoc(facts, nho).filter((f) => dapCuaFact(f) && cuaMonNay(f));
}
/**
 * Khách đã chọn gì: nguồn duy nhất, chỉ từ câu máy đã hỏi và ô khách bấm (facts[]) hoặc gõ đúng nhãn. Lựa chọn còn hiệu lực qua mọi lượt sau; trả lời lại
 * cùng câu thì lấy lần sau. facts[] chỉ bỏ khi bộ nhớ thấy đúng câu trả lời đó đã đi kèm một tên hàng khác; không rõ của tên nào thì giữ.
 * Mỗi phần tử: `nut` nút biểu của câu (`chon`: câu chọn trong các con của nút, không thì câu có / không về chính nút), `la` các mã hợp với ô đã chọn (`cam`: các mã khách đáp "Không"), `noi` lời kể lại, `sau` những lời khách kể thêm về sau (không phải một ô).
 */
function luaChonCuaKhach({ khoaLuot = '', facts, boSungList = [], lichSuLuot, luotCungTen = null } = {}) {
  const nho = [...(lichSuLuot || []), luotCungTen]; const theoCau = new Map(); const keThem = [];
  // `ds`: các cặp [câu, ô] mà lời đáp khớp. Khớp hai câu cùng lượt ("Loại khác") thì không biết đáp câu nào: mã hợp với một câu là được.
  const ghi = (ds, luot) => {
    const cs = ds.map(([q, dap]) => {
      const nut = nutCuaCau(q.factKey) || ''; const chon = /^(?:phanNhom6|chonDong8):/.test(q.factKey);
      const ten = chon ? dap : ['Có', 'Không'].includes(dap) ? nhanLuaChon(T().nodeOf(nut)?.tenVi) : ''; // câu có / không chỉ nêu tên nút; "Chưa rõ" không phải một lựa chọn
      const la = nut && ten ? maCuaLuaChon(chon ? nut : nut.slice(0, 4), ten, q.options) : [];
      return la.length ? { nut, chon, luot, ...(dap === 'Không' ? { cam: la, noi: `không phải "${ten}"` } : { la, noi: `"${ten}"` }) } : null;
    });
    if (cs.every(Boolean)) theoCau.set(`${cs[0].chon} ${cs[0].nut}`, cs.length > 1 ? { ...cs[0], la: cs.flatMap((c) => c.la) } : cs[0]);
  };
  for (const f of oKhachDap({ khoaLuot, facts, lichSuLuot, luotCungTen })) {
    const khoa = khoaFact(f); const dap = dapCuaFact(f);
    if (!nutCuaCau(khoa)) continue;
    ghi([[nho.flatMap((l) => l?.questions || []).findLast((q) => q.factKey === khoa) || { factKey: khoa }, traLoiCoKhong(dap) || dap]], -1);
  }
  boSungList.forEach((dap, i) => {
    const cau = gonCau(dap); const coKhong = traLoiCoKhong(dap);
    const oKhop = (q) => (coKhong ? q.options?.find((o) => o === coKhong) : q.options?.filter((o) => chiThemChuDem(cau, gonCau(o))).sort((a, b) => b.length - a.length)[0]);
    const khop = (l) => (l?.questions || []).map((q) => [q, oKhop(q)]).filter(([, o]) => o);
    // Không khớp câu vừa hỏi thì tìm ở câu hỏi trước đó: khách gõ lại nhãn khác của câu cũ. "Có", "Loại khác" câu nào cũng có, nên chỉ đọc cho câu vừa hỏi.
    const ds = [lichSuLuot?.[i], ...(coKhong || cau.startsWith('loại khác') ? [] : (lichSuLuot || []).slice(0, i).reverse())].map(khop).find((x) => x.length) || [];
    if (!ds.length) keThem.push([i, dap]); else if (ds.length === 1 || !coKhong) ghi(ds, i);
  });
  return [...theoCau.values()].map((c) => ({ ...c, sau: keThem.filter(([i]) => i > c.luot).map(([, dap]) => dap) }));
}
/** Trong `cau`, các câu có / không mà điều khách đã chọn đã trả lời: ô đã chọn nằm trọn trong nút được hỏi, hoặc nằm trọn ngoài nút đó. */
function cauDaRo(cau, luaChon = []) {
  return (cau || []).filter((q) => {
    const nut = /^(?:laDong:|la_)(\d{4,8}(?:~r\d+)?)$/.exec(q?.factKey || q?.khoa || '')?.[1]; const duoi = nut ? laDuoi(nut) : [];
    return duoi.length > 0 && luaChon.some((c) => c.la && [0, c.la.length].includes(c.la.filter((m) => duoi.includes(m)).length));
  });
}
/** Các nút từ gốc xuống mã, theo lớp tầng như câu chọn: ô "Van đường ống nước" (tiêu đề không mã số) cũng nằm trên đường. */
const duongXuong = (id) => (id ? [...duongXuong(T().chaTang(id)), T().nodeOf(id)] : []);
/** Chốt cuối: mã `hs` trái một lựa chọn của khách thì trả lời báo kèm mã đối ứng, không đổi mã. Khách kể thêm mà gọi đúng tên dòng của mã này thì không coi là trái. */
function traiLuaChon(hs, luaChon = []) {
  const ma = nz(hs);
  if (ma.length < 6) return null;
  const hop = (c, nut) => laDuoi(nut).some((m) => (c.la ? c.la.includes(m) : !c.cam.includes(m)));
  // Khách gọi tên ô chứa mã này: tên ô không bị phủ định và đứng cuối một vế, sau nó chỉ còn chữ đệm ("à nhầm, hàng dùng cho xe môtô nhé"). Còn chữ khác theo sau thì là so sánh, hỏi giá.
  // Chỉ xét tên của chính ô đó (nút đầu tiên từ gốc xuống nằm ngoài lựa chọn), không xét các dòng dưới nó: tên dòng thường là đặc tính mà ô đã chọn cũng có ("đã nhồi đệm").
  // Tên ô là cả tên, hoặc vế đầu tiên từ hai chữ trở lên; chữ đã có sẵn trong tên ô khách chọn thì không phân biệt được.
  const goi = (s, v) => { const cuoi = s.indexOf(v) + v.length; return cuoi >= v.length && chiThemChuDem(v + s.slice(cuoi).split(/[,;.]/u)[0], v) && khopMenhDe(s.slice(0, cuoi), v) === 'KHANG_DINH'; };
  const goiTen = (c) => {
    const ten = chuan(nhanLuaChon(duongXuong(ma).find((n) => nz(n?.id).length >= 4 && n.tenVi && !hop(c, n.id))?.tenVi));
    const khac = [ten, ...ten.split(/[,;()]/u)].map((v) => v.trim().replace(/^loại\s+(?!khác)/u, '')).filter((v) => v && !(c.la && chuan(c.noi).includes(v)));
    return [khac[0], khac[1]?.includes(' ') ? khac[1] : ''].some((v) => v && c.sau.some((s) => goi(chuan(s), v)));
  };
  const trai = luaChon.find((c) => !hop(c, ma) && !goiTen(c));
  if (!trai) return null;
  const con = (trai.la || []).filter((m) => luaChon.every((c) => hop(c, m)));
  const doiUng = [con, [...new Set(con.map((m) => m.slice(0, 6)))]].find((ds) => ds.length && ds.length <= 3);
  return `Cần người xem: mã ${ma} không theo điều khách đã chọn${doiUng ? `, theo đó là ${doiUng.join(' hoặc ')}` : ''}. Khách chọn: ${trai.noi}.`;
}
function dongConLaiCuaPn6({ pn6, productText = '', traLoiDong = new Map(), treeInfo = null } = {}) {
  const s6 = nz(pn6).slice(0, 6);
  const info = treeInfo || dong8CuaPn6(s6);
  if (!info.phang || info.n8 < 2) return { phang: info.phang, conSong: [], loaiKhac: [], coTen: [], daLoai: 0 };
  const soTay = loadSoTay(s6.slice(0, 4));
  const { dongCungPn6 } = soTay ? dong8HieuLuc(soTay, s6) : { dongCungPn6: [] };
  const byHs = new Map(dongCungPn6.map((d) => [d.hs, d]));
  const loaiKhac = []; const coTen = []; const conSong = [];
  for (const d of info.dong) {
    if (d.loaiKhacTran || LA_LOAI_KHAC(d.tenVi)) { loaiKhac.push(d); continue; }
    coTen.push(d);
    const kqDong = traLoiDong?.get(d.hs)?.ketQua;
    if (kqDong === 'KHONG') continue;
    if (!kqDong && traLoiDong?.get(d.hs.slice(0, 7))?.ketQua === 'KHONG') continue;
    try { if (kqDong !== 'NHAC' && byHs.has(d.hs) && danhGiaDong(byHs.get(d.hs), productText).trangThai === 'TRAI') continue; } catch { /* giữ */ }
    conSong.push(d);
  }
  return { phang: true, conSong, loaiKhac, coTen, daLoai: coTen.length - conSong.length };
}
function chotDong8TuTraLoi({ pn6, productText = '', traLoiDong } = {}) {
  const s6 = nz(pn6).slice(0, 6);
  if (s6.length !== 6 || !traLoiDong?.size) return null;
  const info = dong8CuaPn6(s6);
  const { conSong, loaiKhac, coTen } = dongConLaiCuaPn6({ pn6: s6, productText, traLoiDong, treeInfo: info });
  const dsCo = conSong.filter((d) => traLoiDong.get(d.hs)?.ketQua === 'CO');
  if (dsCo.length === 1 && !loaiKhac.some((lk) => lk.hs === dsCo[0].hs)) {
    const d = dsCo[0];
    return { checked: true, ketQua: 'CHOT', hs: d.hs, tuHs: s6, dieuKien: [], traNguon: [{ nguon: `tax.${d.hs}`, trich: d.tenVi }], tomTatLyDo: `khách xác nhận ${d.hs}` };
  }
  if (info.phang && loaiKhac.length === 1 && coTen.length >= 1 && conSong.length === 0) {
    const lk = loaiKhac[0];
    return { checked: true, ketQua: 'LOAI_KHAC', hs: lk.hs, tuHs: s6, dieuKien: [], traNguon: [{ nguon: `tax.${lk.hs}`, trich: lk.tenVi }], tomTatLyDo: `loại trừ ${coTen.map((d) => `${d.hs.slice(0, 4)}.${d.hs.slice(4, 6)}.${d.hs.slice(6, 8)}`).join(', ')} từ trả lời khách` };
  }
  return null;
}
function giuPhanNhomLuotTruoc({ lichSuLuot = [], curHs = '', productText = '', boSungList = [], xuong6 = null, luaChon = [] } = {}) {
  const ma = nz(curHs);
  const cu = boSungList.length && ma.length >= 6 ? [...lichSuLuot].reverse().find((x) => x && x.status === 'NEED_FACTS' && x.hs.length >= 6) : null;
  const prev6 = cu ? cu.hs.slice(0, 6) : '';
  const cur6 = ma.slice(0, 6);
  if (!prev6 || prev6 === cur6 || prev6.slice(0, 4) !== cur6.slice(0, 4) || traiLuaChon(prev6, luaChon)) return null;
  try {
    if (!checkPolarity(prev6, productText).ok || (soTayGates({ hs: prev6, productText })?.challenges?.length || 0) > 0) return null;
    if (typeof xuong6 === 'function') {
      const x6 = xuong6(prev6.slice(0, 4), productText, loadSoTay);
      if ((x6?.loai || []).some((o) => o.hs6 === prev6) || (x6?.trangThai === 'CHOT' && x6.chot && x6.chot !== prev6)) return null;
    }
    const boSungText = boSungList.join('. ');
    const tenPrev = String(T().nodeOf(prev6)?.tenVi || '').replace(/^[-\s–]+/, '').replace(/[:：]+$/, '');
    const cumPrev = [];
    const themCum = (c) => { const t = String(c || '').trim(); if (t.length >= 4 && t.split(/\s+/).length >= 2 && !LA_LOAI_KHAC(t) && !cumPrev.includes(t)) cumPrev.push(t); };
    for (const ve of tenPrev.split(';')) {
      const mCap = /^giày,\s*dép\s+(.+)$/iu.exec(ve.trim());
      if (mCap) { themCum(`giày ${mCap[1]}`); themCum(`dép ${mCap[1]}`); continue; }
      for (const p of ve.split(/,|\bhoặc\b|\bvà các loại\b/iu)) themCum(p);
    }
    for (const tc of loadSoTay(prev6.slice(0, 4))?.tieuChi6 || []) if (tc.hs6 === prev6 && Array.isArray(tc.value)) for (const v of tc.value) if (typeof v === 'string') themCum(v);
    for (const md of boSungText.split(/[.;,\n]+/)) if (cumPrev.some((c) => khopMenhDe(md, c) === 'PHU_DINH')) return null;
    const cdBoSung = chotDong8({ hs: cur6, productText: boSungText });
    return cdBoSung?.checked && cdBoSung.ketQua === 'CHOT' ? null : { prevHs6: prev6, tuHs: ma };
  } catch { return null; }
}
module.exports = {
  tachChuoiBoSung, taoKhoaLuot, tomTatPhanHoiLuot, ghiNhoLuotHoi, layNhoLuotHoi, _xoaBoNhoChoTest,
  traLoiCoKhong, docTraLoiBoSung, luaChonCuaKhach, cauDaRo, traiLuaChon, matNhoLuotHoi, dongConLaiCuaPn6, chotDong8TuTraLoi, giuPhanNhomLuotTruoc, khopMenhDe, khachBac,
  dauHoSo, hetLuotHoi, cungChuCau, khoaFact, oKhachDap,
};
