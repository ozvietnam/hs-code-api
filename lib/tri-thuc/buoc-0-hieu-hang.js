'use strict';
/**
 * lib/tri-thuc/buoc-0-hieu-hang.js — Nhóm 0 (Bước 0): Hiểu Bản Chất Hàng Hóa trước Cửa A.
 *
 * Nguyên tắc kiến trúc:
 *   1. KHÔNG bóc tách lại Biểu thuế / Chú giải; chỉ làm sạch đầu vào khách & sàn TMĐT (1688/Taobao).
 *   2. Tải động các mảnh từ điển độc lập tại data/buoc-0/tu-dien/*.jsonl (nhiều chú ong mỗi ong 1 mảnh -> 0 xung đột).
 *   3. Gọi nối tiếp S1 (chuanHoaB0) + chấm 4 nét "Nhắm mắt vẽ hàng" & trần bậc mở dần 0 / 2 / 4 / 8 (ADR-0016).
 *   4. Hàm thuần tất định: 0 LLM, 0 mạng, 0 đọc biến môi trường, không đột biến tham số đầu vào, không chốt mã HS.
 */
const fs = require('node:fs');
const path = require('node:path');
const { chuanHoaB0, TRANG_THAI_B0 } = require('./dinh-danh-b0');
const { extractZhSpecs } = require('../zh-specs');
const { khopModel, tuNguCanh } = require('../xac-minh-nguon');
const { doanChuong } = require('../attribute-frames');

let _congBanChatModule = null;
try {
  // Tận dụng cong-ban-chat-b0 khi PR #2814 đã gộp vào nhánh hiện hành.
  _congBanChatModule = require('./cong-ban-chat-b0');
} catch {
  _congBanChatModule = null;
}

const THU_MUC_GOC = path.resolve(__dirname, '../..');
const TEP_NHIEU_TMDT = path.join(THU_MUC_GOC, 'data/buoc-0/nhieu-tmdt-zh.json');
const THU_MUC_TU_DIEN = path.join(THU_MUC_GOC, 'data/buoc-0/tu-dien');
const TEP_BO_PHAN_ZH = path.join(THU_MUC_GOC, 'data/parts-zh.json');

const TRANG_THAI_BAN_CHAT_B0 = Object.freeze({
  RONG_CA_HAI_BAN_CHAT: 'RONG_CA_HAI_BAN_CHAT',
  DU_DINH_HUONG_2_4_SO: 'DU_DINH_HUONG_2_4_SO',
  DU_MO_TA_CHUAN_HAI_QUAN: 'DU_MO_TA_CHUAN_HAI_QUAN',
});

const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/;
const RE_RONG_KHACH = /(?:^|[\s,;])(?:phụ\s*kiện|linh\s*kiện|hàng\s*mẫu|hàng\s*hóa|vật\s*tư|tiêu\s*hao|phụ\s*tùng|sản\s*phẩm|thiết\s*bị|bộ\s*phận|dụng\s*cụ|máy\s*móc|loại\s*khác|mẫu\s*a\d+|spare\s*parts?|spares?|parts?|accessor(?:y|ies)|samples?|items?|goods|products?|(?:配件|耗材|样品|零件|附件|散件|物料|货物|产品|设备)+)(?=$|[\s,;])/giu;

// Chất liệu kỹ thuật & công nghiệp phổ biến (mở rộng trên 1688/Taobao, ưu tiên cụm dài trước).
const CHAT_LIEU_MO_RONG_ZH_VI = [
  ['316L不锈钢', 'thép không gỉ 316L'],
  ['316不锈钢', 'thép không gỉ 316'],
  ['304不锈钢', 'thép không gỉ 304'],
  ['聚四氟乙烯', 'nhựa PTFE'],
  ['铁氟龙', 'nhựa PTFE'],
  ['热塑性聚氨酯', 'nhựa TPU'],
  ['丁腈橡胶', 'cao su NBR'],
  ['硅氟橡胶', 'cao su fluorosilicone'],
  ['有机玻璃', 'nhựa acrylic PMMA'],
  ['聚甲醛', 'nhựa POM'],
  ['工程塑料', 'nhựa kỹ thuật'],
  ['铝合金', 'hợp kim nhôm'],
  ['锌合金', 'hợp kim kẽm'],
  ['不锈钢', 'thép không gỉ'],
  ['氟橡胶', 'cao su FKM'],
  ['三元乙丙', 'cao su EPDM'],
  ['聚氨酯', 'nhựa PU'],
  ['亚克力', 'nhựa acrylic PMMA'],
  ['聚丙烯', 'nhựa PP'],
  ['聚乙烯', 'nhựa PE'],
  ['聚氯乙烯', 'nhựa PVC'],
  ['聚碳酸酯', 'nhựa PC'],
  ['铸铁', 'gang đúc'],
  ['球墨铸铁', 'gang cầu'],
  ['铸钢', 'thép đúc'],
  ['碳钢', 'thép cacbon'],
  ['黄铜', 'đồng thau'],
  ['紫铜', 'đồng đỏ'],
  ['赛钢', 'nhựa POM'],
  ['硅胶', 'cao su silicone'],
  ['橡胶', 'cao su'],
  ['丁腈', 'cao su NBR'],
  ['尼龙', 'nhựa nylon PA'],
  ['塑料', 'nhựa'],
  ['塑胶', 'nhựa'],
  ['陶瓷', 'gốm sứ'],
  ['玻璃', 'thủy tinh'],
  ['木材', 'gỗ'],
  ['铜', 'đồng'],
  ['铝', 'nhôm'],
  ['铁', 'sắt'],
  ['钢', 'thép'],
];

const CHAT_LIEU_KY_THUAT_LATIN = [
  { re: /\b(?:PTFE|TEFLON)\b/iu, vi: 'nhựa PTFE' },
  { re: /\b(?:POM|ACETAL|DELRIN)\b/iu, vi: 'nhựa POM' },
  { re: /\b(?:PMMA|ACRYLIC)\b/iu, vi: 'nhựa acrylic PMMA' },
  { re: /\bTPU\b/iu, vi: 'nhựa TPU' },
  { re: /\b(?:NBR|BUNA-N)\b/iu, vi: 'cao su NBR' },
  { re: /\b(?:FKM|VITON)\b/iu, vi: 'cao su FKM' },
  { re: /\bEPDM\b/iu, vi: 'cao su EPDM' },
  { re: /\b(?:HDPE|LDPE|PE)\b/iu, vi: 'nhựa PE' },
  { re: /\b(?:UPVC|CPVC|PVC)\b/iu, vi: 'nhựa PVC' },
  { re: /\b(?:PA66|PA6|NYLON)\b/iu, vi: 'nhựa nylon PA' },
  { re: /\b(?:PP|POLYPROPYLENE)\b/iu, vi: 'nhựa PP' },
  { re: /\b(?:ABS)\b/iu, vi: 'nhựa ABS' },
  { re: /\b(?:INOX\s*316L?|SUS\s*316L?|316L?)\b/iu, vi: 'thép không gỉ 316' },
  { re: /\b(?:INOX\s*304|SUS\s*304|304)\b/iu, vi: 'thép không gỉ 304' },
  { re: /\bPU\b/iu, vi: 'nhựa PU' },
];

const BO_NGU_VO_THAN_ZH = new Set(['外壳', '壳体', '阀体', '机身', '主体', '泵体', '箱体']);

const RE_CHAT_LIEU_VI = /(?:nhựa|cao\s*su|thép(?:\s*không\s*gỉ)?|inox|gang(?:\s*đúc|\s*cầu)?|đồng(?:\s*thau|\s*đỏ)?|nhôm|hợp\s*kim|kẽm|kim\s*loại|gỗ|thủy\s*tinh|gốm|sứ|giấy|vải|da|silicone|nylon|ptfe|pom|tpu|nbr|fkm|epdm|pvc|pp|pe|abs|pmma|hóa\s*chất|dung\s*dịch)/iu;
const RE_DANG_KICH_THUOC_VI = /(?:\b\d+(?:[.,]\d+)?\s*(?:x|\*)\s*\d+(?:[.,]\d+)?|\b\d+(?:[.,]\d+)?\s*(?:mm|cm|dm|m|lít|l|ml|kg|g|dn\s*\d+|pn\s*\d+|g\s*\d+\/\d+|φ\s*\d+|đường\s*kính|dài|rộng|dày|kích\s*thước|cỡ|tấm|ống|cuộn|can|thùng|bình|chai|hộp|túi|bộ|vòng|trục|dạng\s*lỏng|dạng\s*bột|dạng\s*hạt|dạng\s*thanh|dạng\s*tấm))/iu;
const RE_CONG_DUNG_VI = /(?:dùng\s+(?:để|cho|trong)|phục\s*vụ|chống\s*trượt|giảm\s*chấn|bịt\s*kín|làm\s*kín|tẩy\s*rửa|cấp\s*nước|bơm\s*nước|đo\s*nhiệt|điều\s*khiển|đóng\s*cắt|bảo\s*vệ|cách\s*điện|cách\s*nhiệt|truyền\s*động|lọc|kết\s*nối|chứa|đựng|đóng\s*gói|bôi\s*trơn|gạt\s*mực|chiếu\s*sáng|cảm\s*biến|biến\s*đổi|chỉnh\s*lưu|chặt|rửa|nướng|thanh\s*trùng|tiệt\s*trùng)/iu;
const RE_NGUYEN_LY_VI = /(?:ly\s*tâm|trục\s*vít|trục\s*ngang|một\s*chiều|xoay\s*chiều|khí\s*nén|thủy\s*lực|điện\s*từ|quang\s*điện|cảm\s*ứng|siêu\s*âm|nhiệt\s*điện|kỹ\s*thuật\s*số|tương\s*tự|đóng\s*ngắt|chống\s*quá\s*tải|giảm\s*áp|điều\s*áp|màng|bánh\s*răng|piston|bước|servo|tự\s*động|bằng\s*tay|ép\s*đùn|chưa\s*gia\s*cố|nguồn\s*xung|pid|rs485|ac\s*\d+v|dc\s*\d+v|\b\d+\s*(?:v|w|kw|a|hz)\b)/iu;
const RE_BO_PHAN_ROI = /(?:bo\s*mạch|bảng\s*mạch|màng\s*bơm|màng\s*cao\s*su|vòng\s*đệm|gioăng|phớt|thanh\s*gạt|lưỡi\s*gạt|cuộn\s*hút|cuộn\s*dây|bánh\s*răng|khớp\s*nối|con\s*trượt|ổ\s*bi|vòng\s*bi|đầu\s*dò|mô-đun|module|linh\s*kiện|bộ\s*phận|thay\s*thế)/iu;

let _cache = null;

function docJsonAnToan(tep, macDinh) {
  try {
    return JSON.parse(fs.readFileSync(tep, 'utf8'));
  } catch {
    return macDinh;
  }
}

function datLaiBoNhoDemBuoc0() {
  _cache = null;
}

/**
 * Nạp toàn bộ từ điển Bước 0 từ data/buoc-0/tu-dien/*.jsonl và danh sách nhiễu TMĐT.
 * Không ghi tệp, không gọi LLM, sắp theo độ dài cụm gốc giảm dần để khớp chuẩn nhất.
 */
function napTuDienBuoc0() {
  if (_cache) return _cache;

  const nhieu = docJsonAnToan(TEP_NHIEU_TMDT, { cumNhieu: [], kyTuTrangTri: [] });
  const cumNhieu = [...new Set((nhieu.cumNhieu || []).map((x) => String(x || '').normalize('NFC').trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length || a.localeCompare(b));
  const kyTuTrangTri = [...new Set((nhieu.kyTuTrangTri || []).map((x) => String(x || '').trim()).filter(Boolean))];

  const boPhanRaw = docJsonAnToan(TEP_BO_PHAN_ZH, { parts: {} });
  const boPhanZh = new Map();
  for (const [k, v] of Object.entries(boPhanRaw.parts || {})) {
    if (k && v?.vi) boPhanZh.set(k.normalize('NFC'), String(v.vi).trim());
  }

  const muc = [];
  const cumKhopIndex = [];

  if (fs.existsSync(THU_MUC_TU_DIEN)) {
    const teps = fs.readdirSync(THU_MUC_TU_DIEN).filter((f) => f.endsWith('.jsonl')).sort();
    for (const f of teps) {
      const lines = fs.readFileSync(path.join(THU_MUC_TU_DIEN, f), 'utf8').split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const obj = JSON.parse(line);
        muc.push(obj);
        for (const cum of obj.cumGoc || []) {
          const chuan = String(cum || '').normalize('NFC').trim();
          if (!chuan) continue;
          cumKhopIndex.push({
            cum: chuan,
            cumBoKhoangTrang: chuan.replace(/\s+/g, ''),
            laTiengTrung: CJK_RE.test(chuan),
            muc: obj,
          });
        }
      }
    }
  }

  cumKhopIndex.sort((a, b) => b.cumBoKhoangTrang.length - a.cumBoKhoangTrang.length || a.cum.localeCompare(b.cum));

  _cache = {
    cumNhieu,
    kyTuTrangTri,
    boPhanZh,
    muc,
    cumKhopIndex,
  };
  return _cache;
}

const chuoiSach = (v) => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Rửa cụm rao bán / tiếp thị 1688, Taobao, Pinduoduo nhưng bảo toàn toàn bộ chất liệu, thông số, model.
 */
function ruaNhieuTmdt(chuoi) {
  const goc = chuoiSach(chuoi);
  if (!goc) return { chuoiSach: '', nhieuDaCat: [] };

  const { cumNhieu, kyTuTrangTri } = napTuDienBuoc0();
  let hienTai = goc;
  const nhieuDaCat = [];

  for (const kt of kyTuTrangTri) {
    if (hienTai.includes(kt)) {
      nhieuDaCat.push(kt);
      hienTai = hienTai.split(kt).join(' ');
    }
  }

  for (const cum of cumNhieu) {
    if (!hienTai.includes(cum)) continue;
    const re = new RegExp(escapeRegex(cum), 'g');
    hienTai = hienTai.replace(re, ' ');
    nhieuDaCat.push(cum);
  }

  hienTai = hienTai
    .replace(/[\[\]|/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    chuoiSach: hienTai,
    nhieuDaCat: [...new Set(nhieuDaCat)],
  };
}

function timMucTuDienBuoc0(chuoiDaRua, dinhDanhSan) {
  const { cumKhopIndex } = napTuDienBuoc0();
  const nguon = chuoiSach([
    chuoiDaRua,
    dinhDanhSan?.xacMinh?.tenChinh,
    dinhDanhSan?.frame?.truong?.nguyenLyHoatDong,
  ].filter(Boolean).join(' '));
  if (!nguon) return null;

  const khongKhoang = nguon.replace(/\s+/g, '');
  const thuong = nguon.toLowerCase();

  for (const item of cumKhopIndex) {
    if (item.laTiengTrung) {
      if (khongKhoang.includes(item.cumBoKhoangTrang)) return item;
    } else {
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(item.cum.toLowerCase())}(?![\\p{L}\\p{N}])`, 'u');
      if (re.test(thuong)) return item;
    }
  }
  return null;
}

function rutChatLieuMoRong(chuoi, thuocTinhS1 = {}) {
  const danhSach = [];
  const them = (v) => {
    const s = String(v || '').trim();
    if (s && !danhSach.some((x) => x.toLowerCase() === s.toLowerCase())) danhSach.push(s);
  };

  if (thuocTinhS1.material) {
    const matSach = String(thuocTinhS1.material).replace(/\s*\([^)]*\)\s*/g, '').trim();
    if (matSach) them(matSach);
  }

  const nguonKhongKhoang = String(chuoi || '').normalize('NFC').replace(/\s+/g, '');
  for (const [zh, vi] of CHAT_LIEU_MO_RONG_ZH_VI) {
    if (nguonKhongKhoang.includes(zh)) {
      const daCoBaoHam = danhSach.some((x) => x.includes(vi));
      if (!daCoBaoHam) them(vi);
    }
  }

  for (const { re, vi } of CHAT_LIEU_KY_THUAT_LATIN) {
    if (re.test(chuoi || '')) {
      const daCoBaoHam = danhSach.some((x) => x.includes(vi));
      if (!daCoBaoHam) them(vi);
    }
  }

  return danhSach;
}

function kiemTraVoThanHayBoPhanRoi(chuoiDaRua, mucKhop) {
  if (mucKhop?.muc?.laBoPhan === true) return { laBoPhanRoi: true, boNguVoThanVi: null };

  const khongKhoang = String(chuoiDaRua || '').replace(/\s+/g, '');
  for (const bn of BO_NGU_VO_THAN_ZH) {
    if (!khongKhoang.includes(bn)) continue;
    // Nếu có tên sản phẩm chính (vd 直流电机 ... 铝合金外壳 hoặc 电磁阀 黄铜阀体), đó là chất liệu vỏ/thân.
    for (const [zh, vi] of CHAT_LIEU_MO_RONG_ZH_VI) {
      if (khongKhoang.includes(`${zh}${bn}`)) {
        const tienTo = bn === '外壳' || bn === '壳体' ? 'vỏ' : 'thân';
        return { laBoPhanRoi: false, boNguVoThanVi: `${tienTo} ${vi}` };
      }
    }
  }

  if (mucKhop && RE_BO_PHAN_ROI.test(mucKhop.muc.tenBanChatVi)) {
    return { laBoPhanRoi: true, boNguVoThanVi: null };
  }
  return { laBoPhanRoi: false, boNguVoThanVi: null };
}

function rutThongSoKyThuatGiuLai(chuoiDaRua) {
  const s = chuoiSach(chuoiDaRua);
  if (!s) return [];
  const kq = [];
  const regexes = [
    /\b(?:AC|DC)?\s*\d+(?:[.,]\d+)?\s*(?:V|kV|W|kW|A|mA|Hz|kHz)\b/giu,
    /\b(?:DN|PN)\s*\d+\b/giu,
    /\b\d+(?:[.,]\d+)?(?:\s*[x×*]\s*\d+(?:[.,]\d+)?){1,2}\s*(?:mm|cm|dm|m)\b/giu,
    /\b\d+(?:[.,]\d+)?\s*(?:mm|cm|m|L|ml|kg|g|bar|MPa|psi|°C|℃|度|点)\b/giu,
    /\b[A-Z]{2,}[A-Z0-9-]*\d+[A-Z0-9-]*\b/g,
  ];
  for (const re of regexes) {
    for (const m of s.matchAll(re)) {
      const token = m[0].replace(/度$/, ' độ').replace(/点$/, ' điểm').trim();
      if (token && !kq.includes(token)) kq.push(token);
    }
  }
  return kq.slice(0, 6);
}

function kiemTraChiLaChuRong(chuoiDaRua, thongSo, thuocTinh, mucKhop) {
  if (mucKhop) return false;
  if ((thuocTinh.modelNumber || thuocTinh.model || '').trim()) return false;
  if ((thuocTinh.cas || '').trim() && (thuocTinh.tenHoaHoc || '').trim()) return false;
  if (thongSo.length > 0) return false;

  const conLai = chuoiSach(chuoiDaRua).replace(RE_RONG_KHACH, ' ').replace(/\s+/g, ' ').trim();
  return !conLai || conLai.length <= 2;
}

function khoiPhucCauTruyVanDongCoBiKhoa(tenBanChatVi) {
  const s = String(tenBanChatVi || '');
  if (!/động\s*cơ/iu.test(s)) return null;
  if (/động\s*cơ\s*bước/iu.test(s)) return 'động cơ bước';
  if (/động\s*cơ\s*servo/iu.test(s)) return 'động cơ servo';
  if (/động\s*cơ\s*điện\s*một\s*chiều|động\s*cơ\s*một\s*chiều/iu.test(s)) return 'động cơ điện một chiều';
  if (/động\s*cơ\s*điện\s*xoay\s*chiều|động\s*cơ\s*xoay\s*chiều/iu.test(s)) return 'động cơ điện xoay chiều';
  if (/động\s*cơ\s*điện/iu.test(s)) return 'động cơ điện';
  return null;
}

function danhGiaBonNet({
  tenBanChatVi,
  moTaSach,
  thuocTinh,
  chatLieuList,
  thongSo,
  mucKhop,
  rongHoanToan,
}) {
  if (rongHoanToan) {
    return {
      chatLieu: false,
      dangTonTaiKichThuoc: false,
      congDung: false,
      cachLamViec: false,
    };
  }
  const tongHop = `${tenBanChatVi || ''} ${moTaSach || ''} ${thuocTinh.material || ''} ${thuocTinh.dimensions || ''} ${thuocTinh.machineFunction || ''}`;
  const goiY = mucKhop?.muc?.goiY4Net || {};

  const chatLieu =
    chatLieuList.length > 0 ||
    Boolean(thuocTinh.material) ||
    RE_CHAT_LIEU_VI.test(tongHop);

  const dangTonTaiKichThuoc =
    Boolean(thuocTinh.dimensions || thuocTinh.physicalForm || thuocTinh.packaging) ||
    thongSo.some((t) => /(?:mm|cm|m|L|ml|kg|g|DN|PN|x)/i.test(t)) ||
    RE_DANG_KICH_THUOC_VI.test(tongHop);

  const congDung =
    Boolean(goiY.congDung) ||
    Boolean(thuocTinh.usage || thuocTinh.application) ||
    RE_CONG_DUNG_VI.test(tongHop) ||
    Boolean(mucKhop?.muc?.tenBanChatVi);

  const cachLamViec =
    Boolean(goiY.cachLamViec) ||
    Boolean(thuocTinh.machineFunction || thuocTinh.voltage || thuocTinh.power) ||
    RE_NGUYEN_LY_VI.test(tongHop);

  return {
    chatLieu,
    dangTonTaiKichThuoc,
    congDung,
    cachLamViec,
  };
}

/**
 * Điều phối Bước 0 toàn diện: Rửa nhiễu TMĐT -> Đối chiếu từ điển miền -> Nối S1 -> Chấm 4 nét (ADR-0016).
 *
 * @param {object|string} dauVao
 * @returns {object}
 */
function hieuHangBuoc0(dauVao) {
  const input = typeof dauVao === 'string'
    ? { moTaKhach: dauVao }
    : (dauVao && typeof dauVao === 'object' ? { ...dauVao } : {});

  const moTaGoc = chuoiSach(input.moTaKhach || input.tenSanTmdt || '');
  const { chuoiSach: chuoiDaRua, nhieuDaCat } = ruaNhieuTmdt(moTaGoc);

  // Tận dụng S1 (chuanHoaB0) trên chuỗi đã rửa nhiễu TMĐT
  const dauVaoChoS1 = {
    ...input,
    moTaKhach: chuoiDaRua,
  };
  const kqS1 = chuanHoaB0(dauVaoChoS1);

  // Phanh cứng nếu S1 phát hiện mâu thuẫn giữa tên khách và bằng chứng model
  if (kqS1.trangThaiB0 === TRANG_THAI_B0.MAU_THUAN_TEN_VA_MODEL) {
    return {
      moTaGoc,
      chuoiDaRua,
      nhieuDaCat,
      tenBanChatVi: kqS1.tenBanChatVi,
      trangThaiB0: kqS1.trangThaiB0,
      trangThaiBanChat: TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT,
      bonNetHinhDung: {
        chatLieu: false,
        dangTonTaiKichThuoc: false,
        congDung: false,
        cachLamViec: false,
      },
      veDuocSanPham: false,
      tranBacChoPhep: 0,
      choPhepTimUngVien: false,
      cauTruyVanCuaA: null,
      mauThuan: kqS1.mauThuan,
      thieuDuKienB0: kqS1.thieuDuKienB0,
      goiYBoSungMoTaHaiQuan: kqS1.thieuDuKienB0,
      thuocTinhDaXacMinh: kqS1.thuocTinhDaXacMinh,
      khopTuDienBuoc0: null,
      laBoPhanRoi: false,
      chuongDuDoan: doanChuong(chuoiDaRua).map((x) => x.chuong).slice(0, 3),
      khongChotMaHsTaiB0: true,
    };
  }

  // Bổ sung extractZhSpecs trên chuỗi đã rửa để giữ đủ V/W/mm/chất liệu từ 1688
  const thongSoZhThem = CJK_RE.test(chuoiDaRua) ? extractZhSpecs(chuoiDaRua) : {};
  const thuocTinh = { ...kqS1.thuocTinhDaXacMinh };
  if (thongSoZhThem.material && !thuocTinh.material) thuocTinh.material = thongSoZhThem.material;
  if (thongSoZhThem.voltage && !thuocTinh.voltage) thuocTinh.voltage = thongSoZhThem.voltage;
  if (thongSoZhThem.power && !thuocTinh.power) thuocTinh.power = thongSoZhThem.power;
  if (thongSoZhThem.dimensions && !thuocTinh.dimensions) thuocTinh.dimensions = thongSoZhThem.dimensions;

  const mucKhop = timMucTuDienBuoc0(chuoiDaRua, input.dinhDanhSan);
  const { laBoPhanRoi, boNguVoThanVi } = kiemTraVoThanHayBoPhanRoi(chuoiDaRua, mucKhop);
  const chatLieuList = rutChatLieuMoRong(chuoiDaRua, thuocTinh);
  if (!thuocTinh.material && chatLieuList.length > 0) {
    thuocTinh.material = chatLieuList.join(', ');
  }

  const thongSoKyThuat = rutThongSoKyThuatGiuLai(chuoiDaRua);
  const chiLaChuRong = kiemTraChiLaChuRong(chuoiDaRua, thongSoKyThuat, thuocTinh, mucKhop);

  // Hợp nhất tenBanChatVi và cauTruyVanCuaA
  let tenBanChatVi = kqS1.tenBanChatVi || '';
  let cauTruyVanCuaA = kqS1.cauTruyVanCuaA || null;

  // 1. Nếu S1 khóa cauTruyVanCuaA chỉ vì thiếu W của động cơ (nút thắt cổ chai ADR-0016), mở khóa ngay
  if (!cauTruyVanCuaA && tenBanChatVi && !CJK_RE.test(tenBanChatVi)) {
    const cuaADongCo = khoiPhucCauTruyVanDongCoBiKhoa(tenBanChatVi);
    if (cuaADongCo) {
      cauTruyVanCuaA = cuaADongCo;
    }
  }

  // 2. Nếu có mục từ điển Bước 0 chuẩn hơn hoặc S1 bị câm do chữ Hán ngoài 28 từ cứng
  const s1BiCamHoacChuaDich =
    !tenBanChatVi ||
    CJK_RE.test(tenBanChatVi) ||
    !cauTruyVanCuaA ||
    (mucKhop && (!tenBanChatVi.includes(mucKhop.muc.tenBanChatVi) || mucKhop.muc.tenBanChatVi.length > tenBanChatVi.length));

  if (mucKhop && s1BiCamHoacChuaDich) {
    const boNgu = [
      boNguVoThanVi || (chatLieuList[0] && !mucKhop.muc.tenBanChatVi.includes(chatLieuList[0]) ? chatLieuList[0] : ''),
      ...thongSoKyThuat.slice(0, 2),
    ].filter(Boolean);
    tenBanChatVi = [mucKhop.muc.tenBanChatVi, ...boNgu].join(' ').replace(/\s+/g, ' ').trim();
    cauTruyVanCuaA = mucKhop.muc.cauTruyVanCuaA;
  }

  // 3. Trường hợp đề bài tiếng Việt hợp lệ nhưng chưa có trong từ điển mảnh và S1 đã nhận dạng tên sạch
  if (!chiLaChuRong && !cauTruyVanCuaA && tenBanChatVi && !CJK_RE.test(tenBanChatVi)) {
    cauTruyVanCuaA = tenBanChatVi;
  }

  // Nếu thực chất chỉ là chuỗi rỗng nghĩa ("phụ kiện", "linh kiện", "配件 耗材"...) -> chặn trắng ở Bước 0
  if (chiLaChuRong) {
    cauTruyVanCuaA = null;
  }

  // Cho phép sử dụng S1b nếu cong-ban-chat-b0.js đã được gộp sẵn trên nhánh
  let kqS1b = null;
  if (_congBanChatModule && typeof _congBanChatModule.danhGiaDuBanChatB0 === 'function') {
    kqS1b = _congBanChatModule.danhGiaDuBanChatB0({
      moTaKhach: tenBanChatVi || chuoiDaRua,
      dinhDanhSan: input.dinhDanhSan,
      ketQuaB0: {
        tenBanChatVi,
        trangThaiB0: cauTruyVanCuaA ? TRANG_THAI_B0.DU_DINH_DANH : kqS1.trangThaiB0,
        thuocTinhDaXacMinh: thuocTinh,
        cauTruyVanCuaA,
      },
    });
  }

  const bonNetHinhDung = danhGiaBonNet({
    tenBanChatVi,
    moTaSach: chuoiDaRua,
    thuocTinh,
    chatLieuList,
    thongSo: thongSoKyThuat,
    mucKhop,
    rongHoanToan: chiLaChuRong,
  });

  const coVatChat = bonNetHinhDung.chatLieu || bonNetHinhDung.dangTonTaiKichThuoc;
  const coChucNang = bonNetHinhDung.congDung || bonNetHinhDung.cachLamViec;
  const coModel = Boolean((thuocTinh.modelNumber || thuocTinh.model || '').trim())
    && Boolean(khopModel(thuocTinh.modelNumber || thuocTinh.model || '', [chuoiDaRua, tenBanChatVi], tuNguCanh({ tenHang: tenBanChatVi || chuoiDaRua })));

  let trangThaiBanChat;
  let tranTuBonNet = 0;

  if (chiLaChuRong || (!coVatChat && !coChucNang && !cauTruyVanCuaA)) {
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT;
    tranTuBonNet = 0;
  } else if (laBoPhanRoi) {
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.DU_DINH_HUONG_2_4_SO;
    tranTuBonNet = 4;
  } else if (coVatChat && coChucNang) {
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.DU_MO_TA_CHUAN_HAI_QUAN;
    tranTuBonNet = 8;
  } else {
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.DU_DINH_HUONG_2_4_SO;
    const du4 = coModel
      || (bonNetHinhDung.chatLieu && bonNetHinhDung.dangTonTaiKichThuoc)
      || (bonNetHinhDung.congDung && bonNetHinhDung.cachLamViec)
      || Boolean(mucKhop);
    tranTuBonNet = du4 ? 4 : 2;
  }

  let tranBacChoPhep = tranTuBonNet;
  if (kqS1b) {
    if (chiLaChuRong) {
      trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT;
      tranBacChoPhep = 0;
    } else if (laBoPhanRoi) {
      trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.DU_DINH_HUONG_2_4_SO;
      tranBacChoPhep = Math.min(4, Math.max(kqS1b.tranBacChoPhep || 0, tranTuBonNet));
    } else {
      tranBacChoPhep = Math.max(kqS1b.tranBacChoPhep || 0, tranTuBonNet);
      trangThaiBanChat = tranBacChoPhep >= 8
        ? TRANG_THAI_BAN_CHAT_B0.DU_MO_TA_CHUAN_HAI_QUAN
        : (tranBacChoPhep > 0 ? TRANG_THAI_BAN_CHAT_B0.DU_DINH_HUONG_2_4_SO : TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT);
    }
  }

  const choPhepTimUngVien = tranBacChoPhep > 0 && Boolean(cauTruyVanCuaA);
  if (!choPhepTimUngVien) {
    cauTruyVanCuaA = null;
    tranBacChoPhep = 0;
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT;
  }

  const veDuocSanPham = Boolean(
    bonNetHinhDung.chatLieu &&
    bonNetHinhDung.dangTonTaiKichThuoc &&
    bonNetHinhDung.congDung &&
    bonNetHinhDung.cachLamViec
  );

  const goiYBoSungMoTaHaiQuan = [];
  if (!bonNetHinhDung.chatLieu) goiYBoSungMoTaHaiQuan.push('Nên bổ sung chất liệu cấu thành chính của hàng hóa cho tờ khai hải quan.');
  if (!bonNetHinhDung.dangTonTaiKichThuoc) goiYBoSungMoTaHaiQuan.push('Nên bổ sung dạng tồn tại và kích thước / dung tích cơ bản.');
  if (laBoPhanRoi) goiYBoSungMoTaHaiQuan.push('Bộ phận/linh kiện rời: cần xác nhận máy chủ mà bộ phận này lắp riêng hoặc đa dụng.');
  if (/động\s*cơ/iu.test(tenBanChatVi) && !thuocTinh.power) {
    goiYBoSungMoTaHaiQuan.push('Công suất W/kW sẽ hỏi tiếp khi phân tầng 6-8 số, không chặn tra nhóm 85.01.');
  }

  return {
    moTaGoc,
    chuoiDaRua,
    nhieuDaCat,
    tenBanChatVi,
    trangThaiB0: choPhepTimUngVien ? TRANG_THAI_B0.DU_DINH_DANH : TRANG_THAI_B0.THIEU_DU_KIEN_B0,
    trangThaiBanChat,
    bonNetHinhDung,
    veDuocSanPham,
    tranBacChoPhep,
    choPhepTimUngVien,
    cauTruyVanCuaA,
    mauThuan: kqS1.mauThuan || [],
    thieuDuKienB0: choPhepTimUngVien ? [] : kqS1.thieuDuKienB0,
    goiYBoSungMoTaHaiQuan,
    thuocTinhDaXacMinh: thuocTinh,
    khopTuDienBuoc0: mucKhop
      ? {
          id: mucKhop.muc.id,
          mien: mucKhop.muc.mien,
          cumKhop: mucKhop.cum,
          nhomChucNang: mucKhop.muc.nhomChucNang,
          nhom4DoiChieu: mucKhop.muc.nhom4DoiChieu,
        }
      : null,
    laBoPhanRoi,
    chuongDuDoan: doanChuong(`${tenBanChatVi} ${chuoiDaRua}`).map((x) => x.chuong).slice(0, 3),
    khongChotMaHsTaiB0: true,
  };
}

module.exports = {
  hieuHangBuoc0,
  ruaNhieuTmdt,
  napTuDienBuoc0,
  datLaiBoNhoDemBuoc0,
  TRANG_THAI_BAN_CHAT_B0,
};
