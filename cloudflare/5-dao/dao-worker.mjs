// cloudflare/5-dao/dao-worker.mjs — Worker ban sao cho tung Dao (tk1..tk10) doc truc tiep tu Cloudflare D1.
// Thuan Web Standard ES Module: 0 thu vien ngoai, 0 fs, 0 lo khoa bi mat.

const encoder = new TextEncoder();
const RE_CJK = /[\u3400-\u9fff\uf900-\ufaff]/;
const CO_LO_SQL_TOI_DA = 80; // Gioi han an toan duoi tran 100 bind params cua Cloudflare D1

const RE_PHI_HANG_HOA = /(?:优惠券|优惠卷|代金券|礼品卡|团购券|电子券|抵用券|代下单|到店堂食|打包自提|(?<![\p{L}\p{N}])(?:phiếu\s*ưu\s*đãi|e-?voucher|voucher|coupon|gift\s*card|mã\s*giảm\s*giá|dịch\s*vụ)(?![\p{L}\p{N}]))/iu;
const RE_HANG_HOA_THUC_CHUA_PHIEU = /(?:máy\s*in|giấy\s*in|mực\s*in|hộp\s*đựng|túi\s*đựng|bao\s*đựng|kệ\s*đựng|phôi\s*thẻ|thẻ\s*nhựa\s*trắng|打印机|印刷机|收纳盒|包装盒|卡套)/iu;
const RE_RONG_KHACH = /(?:^|[\s,;])(?:phụ\s*kiện|linh\s*kiện|hàng\s*mẫu|hàng\s*hóa|vật\s*tư|tiêu\s*hao|phụ\s*tùng|sản\s*phẩm|thiết\s*bị|bộ\s*phận|dụng\s*cụ|máy\s*móc|loại\s*khác|mẫu\s*a\d+|spare\s*parts?|spares?|parts?|accessor(?:y|ies)|samples?|items?|goods|products?|(?:配件|耗材|样品|零件|附件|散件|物料|货物|产品|设备)+)(?=$|[\s,;])/giu;
const RE_CHI_LA_NHAN_MODEL = /\b(?:model|mã\s*hàng|mã\s*sp|type|sku|p\/n)\s*[:#=-]?\s*[A-Za-z0-9._\-]+/giu;
const RE_BO_NGU_DAY_CHUYEN_SAU = /^(?:的)?(?:生产线用?|专用|设备用|配件|维修|用(?![于來来]))/;
const RE_BO_NGU_LATIN_SAU = /^\s*(?:production\s*line|spare\s*parts?|accessories|repair|专用|生产线用?|设备用|配件|维修|用(?![于來来]))/iu;
const RE_HOA_CHAT_BE_MAT = /(?:抛光|修复|去污|清洁|清洗|除锈|划痕|研磨|打磨|上光|镀晶|kem\s*đánh\s*bóng|chất\s*đánh\s*bóng|tẩy\s*rửa|đánh\s*bóng|tẩy\s*gỉ|xóa\s*xước)/iu;
const RE_VAT_LIEU_BE_MAT = /(?:玻璃|钢化玻璃|瓷砖|陶瓷|金属)/;
const RE_LOP_DAN_BAO_VE = /(?:保护膜|贴膜|钢化膜|手机膜|镜头膜|miếng\s*dán|tấm\s*dán\s*màn\s*hình)/iu;
const RE_VAI_BOC_DA = /(?:面料|皮革|人造革|PU皮|皮套|沙发套|座套|vải\s*[\p{L}\s]{0,15}bọc|giả\s*da\s*[\p{L}\s]{0,15}bọc|bọc\s*sofa|bọc\s*ghế)/iu;
const RE_NOI_DUNG_TRONG_BAO_BI = /(?:可口可乐|可乐|汽水|啤酒|红酒|白酒|饮料|矿泉水|果汁|酱油|醋|试剂|氯化钠|(?<![\p{L}\p{N}])(?:coca(?:-?cola)?|pepsi|nước\s*ngọt|nước\s*suối|nước\s*ép|bia|rượu(?:\s*vang)?|nước\s*tương|giấm|thuốc\s*thử|dung\s*dịch\s*muối)(?![\p{L}\p{N}]))/iu;
const RE_BAO_BI_RONG_RO = /(?:空瓶|空罐|空盒|空桶|(?<![\p{L}\p{N}])(?:chai\s*rỗng|vỏ\s*chai|lọ\s*rỗng|hũ\s*rỗng|lon\s*rỗng|thùng\s*rỗng|empty\s*bottle)(?![\p{L}\p{N}]))/iu;
const NHOM_BAO_BI_RONG = new Set(['7010', '3923', '7310', '7612', '4819']);
const RE_THONG_SO_PHI_MODEL = /\b(?:AC|DC)?\s*\d+(?:[.,]\d+)?\s*(?:V|kV|W|kW|A|mA|Hz|kHz|mm|cm|dm|m|L|ml|kg|g|bar|MPa|psi)\b|\b(?:DN|PN)\s*\d+\b|\b\d+(?:[.,]\d+)?\s*(?:sợi|cái|chiếc|miếng|tờ|tấm|viên|hạt|cuộn)\s*\/\s*(?:kg|g|gam|tấn|lít|lit|hộp|thùng|bao|túi|bộ|cuộn)\b/iu;

const TU_DUNG_CHI_MUC = new Set([
  'bằng', 'dùng', 'cho', 'trong', 'để', 'của', 'và', 'hoặc', 'các', 'loại',
  'những', 'có', 'không', 'với', 'từ', 'đến', 'trên', 'dưới', 'làm', 'khi',
  'như', 'một', 'công', 'suất', 'kích', 'thước', 'nhóm', 'chương', 'phần',
  'khác', 'gắn', 'sản', 'phẩm', 'thiết', 'bị', 'thường',
  'bang', 'dung', 'de', 'cua', 'va', 'hoac', 'cac', 'loai',
  'nhung', 'co', 'khong', 'voi', 'tu', 'den', 'tren', 'duoi', 'lam', 'khi',
  'nhu', 'mot', 'cong', 'suat', 'kich', 'thuoc', 'nhom', 'chuong', 'phan',
  'khac', 'gan', 'san', 'pham', 'thiet', 'bi', 'thuong',
  'none', 'null', 'for', 'and', 'with', 'the', 'other', 'of', 'in', 'to', 'from', 'not',
]);

const RE_RANH_GIOI_MENH_DE = /[,;|/\n()[\]{}]+|\s[-–—]\s/u;
const RE_TOKEN_CHI_MUC = /[\p{L}\p{N}\u3400-\u9fff]+/gu;
const RE_KICH_THUOC_DON_VI_CM = /^\d+(?:[.,x×*]\d+)*(?:mm|cm|dm|m|km|mg|g|kg|t|ml|l|w|kw|mw|v|kv|vac|vdc|a|ma|mah|hz|khz|mhz|ghz|bar|mpa|kpa|psi|rpm|pcs|inch|in|ft)$/iu;
const RE_PHAN_TRAM_SO_CM = /^\d+(?:[.,]\d+)*x\d+(?:[.,]\d+)*$/iu;

function laTokenRacChiMuc(tok) {
  if (!tok || tok.length < 2) return true;
  if (TU_DUNG_CHI_MUC.has(tok)) return true;
  if (RE_KICH_THUOC_DON_VI_CM.test(tok) || RE_PHAN_TRAM_SO_CM.test(tok)) return true;
  return false;
}

function phanHoiJson(duLieu, { status = 200, headers = {} } = {}) {
  const h = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'private, no-store',
    vary: 'Authorization, Origin',
    ...headers,
  });
  return new Response(JSON.stringify(duLieu), { status, headers: h });
}

async function soSanhHangThoiGian(a, b) {
  const sA = String(a ?? '');
  const sB = String(b ?? '');
  if (!sA || !sB) return false;
  const key = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const [sigA, sigB] = await Promise.all([
    crypto.subtle.sign('HMAC', key, encoder.encode(sA)),
    crypto.subtle.sign('HMAC', key, encoder.encode(sB)),
  ]);
  const arrA = new Uint8Array(sigA);
  const arrB = new Uint8Array(sigB);
  let diff = arrA.length ^ arrB.length;
  for (let i = 0; i < arrA.length; i += 1) {
    diff |= arrA[i] ^ arrB[i];
  }
  return diff === 0;
}

async function xacThucDao(request, env) {
  const expected = String(env?.DAO_BEARER_TOKEN || '').trim();
  if (!expected) {
    return String(env?.DAO_CHO_PHEP_KHONG_KHOA || '') === '1';
  }
  const auth = String(request.headers.get('authorization') || '');
  const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
  if (!m) return false;
  return soSanhHangThoiGian(m[1].trim(), expected);
}

function boDauTiengViet(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (c) => (c === 'đ' ? 'd' : 'D'));
}

function chuanLatin(s) {
  return boDauTiengViet(String(s ?? '').normalize('NFC'))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function chuanGiuDau(s) {
  return String(s ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function coDauTiengViet(s) {
  const t = String(s ?? '');
  return /[\u0300-\u036f]/.test(t.normalize('NFD')) || /[đĐ]/.test(t);
}

const chuanKhoaTdc = (v) => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
const thoatRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function chuaCumAnToanTdc(vanBanChuanHoa, cumChuanHoa) {
  if (!vanBanChuanHoa || !cumChuanHoa) return false;
  if (!vanBanChuanHoa.includes(cumChuanHoa)) return false;
  if (RE_CJK.test(cumChuanHoa)) return true;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${thoatRegex(cumChuanHoa)}(?![\\p{L}\\p{N}])`, 'iu');
  return re.test(vanBanChuanHoa);
}

function tachTuChiMuc(s, { choPhepCum3 = false, themKhongDau = false } = {}) {
  const goc = String(s ?? '').normalize('NFC').trim();
  if (!goc) return [];
  const out = [];
  const seen = new Set();
  const them = (t) => {
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  };

  const coDauGoc = coDauTiengViet(goc);
  const laChuTrungGoc = RE_CJK.test(goc);
  const batKhongDau = themKhongDau || (!coDauGoc && !laChuTrungGoc);

  for (const manhRaw of goc.split(RE_RANH_GIOI_MENH_DE)) {
    const manh = manhRaw.normalize('NFC').toLowerCase().trim();
    if (!manh) continue;
    const raw = (manh.match(RE_TOKEN_CHI_MUC) || []).filter((t) => !laTokenRacChiMuc(t));
    if (!raw.length) continue;

    const latinSeq = [];
    const xaCumLatin = () => {
      for (let i = 0; i < latinSeq.length; i += 1) {
        const u = latinSeq[i];
        them(u);
        if (i + 1 < latinSeq.length) {
          const bg = `${u} ${latinSeq[i + 1]}`;
          them(bg);
          if (batKhongDau) {
            const bg0 = boDauTiengViet(bg);
            if (!themKhongDau || bg0 !== bg) them(`kd:${bg0}`);
          }
        }
        if (choPhepCum3 && i < 6 && i + 2 < latinSeq.length) {
          them(`${u} ${latinSeq[i + 1]} ${latinSeq[i + 2]}`);
        }
      }
      latinSeq.length = 0;
    };

    for (const tu of raw) {
      if (RE_CJK.test(tu)) {
        xaCumLatin();
        them(tu);
        for (let j = 0; j < tu.length - 1; j += 1) them(tu.slice(j, j + 2));
      } else {
        latinSeq.push(tu);
      }
    }
    xaCumLatin();
  }
  return out;
}

function rutTapKhoaNeoTuVanBan(vanBan) {
  const goc = String(vanBan ?? '').normalize('NFC').trim();
  const tap = new Set();
  if (!goc) return [];
  const latin = chuanLatin(goc);
  if (latin) {
    for (const tk of latin.split(/\s+/).filter(Boolean)) {
      tap.add(`la:${tk}`);
    }
  }
  if (RE_CJK.test(goc)) {
    const hanSach = goc.replace(/\s+/g, '');
    for (let i = 0; i < hanSach.length; i += 1) {
      if (!RE_CJK.test(hanSach[i])) continue;
      tap.add(`zh:${hanSach[i]}`);
      if (i + 1 < hanSach.length && RE_CJK.test(hanSach[i + 1])) {
        tap.add(`zh:${hanSach.slice(i, i + 2)}`);
      }
    }
  }
  return [...tap];
}

function docSoTuChuoi(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v ?? '').normalize('NFC').replace(/,/g, '.').trim();
  const m = /-?\d+(?:\.\d+)?/.exec(s);
  return m ? Number(m[0]) : null;
}

function kiemTraMotDieuKien(dk, giaTriVao) {
  if (giaTriVao === undefined || giaTriVao === null || String(giaTriVao).trim() === '') {
    return 'THIEU';
  }
  const op = dk?.toanTu || 'eq';
  if (op === 'present') return 'DAT';

  if (op === 'gt' || op === 'gte' || op === 'lt' || op === 'lte') {
    const thuc = docSoTuChuoi(giaTriVao);
    const chuan = docSoTuChuoi(dk.giaTri);
    if (thuc === null || chuan === null) return 'LECH';
    if (op === 'gt') return thuc > chuan ? 'DAT' : 'LECH';
    if (op === 'gte') return thuc >= chuan ? 'DAT' : 'LECH';
    if (op === 'lt') return thuc < chuan ? 'DAT' : 'LECH';
    return thuc <= chuan ? 'DAT' : 'LECH';
  }

  const sVao = chuanKhoaTdc(giaTriVao);
  if (op === 'in' || op === 'not_in') {
    const tap = Array.isArray(dk.giaTri) ? dk.giaTri.map(chuanKhoaTdc) : [chuanKhoaTdc(dk.giaTri)];
    const co = tap.includes(sVao);
    return (op === 'in' ? co : !co) ? 'DAT' : 'LECH';
  }

  const sChuan = chuanKhoaTdc(dk.giaTri);
  if (op === 'neq') return sVao !== sChuan ? 'DAT' : 'LECH';
  return sVao === sChuan ? 'DAT' : 'LECH';
}

function rutThuocTinhDonViTuTen(tenSach) {
  const out = {};
  const s = String(tenSach ?? '');
  if (!s || !/\d/.test(s)) return out;
  const mPower = /(?<![\p{L}\p{N}])(\d+(?:[.,]\d+)?)\s*(kw|w)(?![\p{L}\p{N}])/iu.exec(s);
  if (mPower) {
    const num = Number(mPower[1].replace(',', '.'));
    if (Number.isFinite(num)) {
      out.powerW = mPower[2].toLowerCase() === 'kw' ? num * 1000 : num;
    }
  }
  const mVolt = /(?<![\p{L}\p{N}])(?:dc|ac)?\s*(\d+(?:[.,]\d+)?)\s*(kv|v|vac|vdc)(?![\p{L}\p{N}])/iu.exec(s);
  if (mVolt) {
    const num = Number(mVolt[1].replace(',', '.'));
    if (Number.isFinite(num)) {
      out.voltageV = mVolt[2].toLowerCase() === 'kv' ? num * 1000 : num;
    }
  }
  const mPipe = /(?<![\p{L}\p{N}/])(?:(?:ren|phi)\s+(G?\d{1,2}\/\d{1,2}(?:\s*(?:inch|mm))?)|(DN\s*\d{1,4}|G\d{1,2}\/\d{1,2}(?:\s*(?:inch|mm))?|\d{1,2}\/\d{1,2}\s*(?:inch|mm)))(?!\/\d)(?![\p{L}\p{N}])/iu.exec(s);
  if (mPipe) out.pipeDiameter = (mPipe[1] || mPipe[2]).trim();
  return out;
}

function coBiLoaiTruNguCanhBuoc0({ dl, nguon, vanBanBoKhoangTrang, tenThuong, cum, viTri, doDai }) {
  for (const lt of dl.cumLoaiTru || []) {
    const ltSach = String(lt ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!ltSach) continue;
    if (RE_CJK.test(ltSach)) {
      if (vanBanBoKhoangTrang.includes(ltSach.replace(/\s+/g, ''))) return true;
    } else if (tenThuong.includes(ltSach.toLowerCase())) {
      return true;
    }
  }

  if (viTri >= 0) {
    if (RE_CJK.test(cum)) {
      const phanSau = vanBanBoKhoangTrang.slice(viTri + doDai);
      if (RE_BO_NGU_DAY_CHUYEN_SAU.test(phanSau)) return true;
    } else {
      const phanSau = tenThuong.slice(viTri + doDai);
      if (RE_BO_NGU_LATIN_SAU.test(phanSau)) return true;
    }
  }

  const ncn = String(dl.nhomChucNang || '');
  const laMienHoaChat = dl.mien === 'hoa-chat-28-38' || /^(?:HOA_CHAT|CHAT_|TAY_RUA|DUNG_MOI|KEO_|SON_|MA_TIT)/.test(ncn);
  if (!laMienHoaChat && RE_HOA_CHAT_BE_MAT.test(nguon) && RE_VAT_LIEU_BE_MAT.test(cum.replace(/\s+/g, ''))) {
    return true;
  }

  if (RE_LOP_DAN_BAO_VE.test(nguon)) {
    const moTaMuc = `${cum} ${dl.tenBanChatVi || ''}`;
    if (!/(?:保护膜|贴膜|钢化膜|薄膜|màng|miếng\s*dán|tấm\s*dán)/iu.test(moTaMuc)) {
      return true;
    }
  }

  const nhom4 = dl.nhom4DoiChieu || [];
  if (RE_VAI_BOC_DA.test(nguon)) {
    if (nhom4.some((h) => /^940[1-4]$/.test(String(h))) || /^(?:GHE_|NOI_THAT)/.test(ncn)) {
      return true;
    }
  }

  if (RE_NOI_DUNG_TRONG_BAO_BI.test(nguon) && !RE_BAO_BI_RONG_RO.test(nguon)) {
    if (nhom4.some((h) => NHOM_BAO_BI_RONG.has(String(h)))) {
      return true;
    }
  }

  return false;
}

function timKhopBuoc0GiuDau(dl, { nguon, vanBanBoKhoangTrang, tenThuong }) {
  let doDaiTotNhat = 0;
  for (const cum of dl.cumKhop || []) {
    const s = String(cum ?? '').normalize('NFC').trim();
    if (!s) continue;
    if (RE_CJK.test(s)) {
      const cumSach = s.replace(/\s+/g, '');
      if (!cumSach) continue;
      let pos = 0;
      while (pos <= vanBanBoKhoangTrang.length) {
        const idx = vanBanBoKhoangTrang.indexOf(cumSach, pos);
        if (idx === -1) break;
        if (!coBiLoaiTruNguCanhBuoc0({
          dl,
          nguon,
          vanBanBoKhoangTrang,
          tenThuong,
          cum: s,
          viTri: idx,
          doDai: cumSach.length,
        })) {
          if (cumSach.length > doDaiTotNhat) doDaiTotNhat = cumSach.length;
          break;
        }
        pos = idx + cumSach.length;
      }
    } else {
      const cumThuong = s.toLowerCase();
      if (!tenThuong.includes(cumThuong)) continue;
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${thoatRegex(cumThuong)}(?![\\p{L}\\p{N}])`, 'u');
      const m = re.exec(tenThuong);
      if (m && !coBiLoaiTruNguCanhBuoc0({
        dl,
        nguon,
        vanBanBoKhoangTrang,
        tenThuong,
        cum: s,
        viTri: m.index,
        doDai: m[0].length,
      })) {
        if (cumThuong.length > doDaiTotNhat) doDaiTotNhat = cumThuong.length;
      }
    }
  }
  return doDaiTotNhat;
}

export function laChuoiRongNghia(tenSach) {
  if (RE_THONG_SO_PHI_MODEL.test(tenSach)) return false;
  const conLai = String(tenSach ?? '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(RE_CHI_LA_NHAN_MODEL, ' ')
    .replace(RE_RONG_KHACH, ' ')
    .replace(/(?:^|[\s,;])(?:hàng|đơn(?:\s*hàng)?|mã\s*đơn)(?=$|[\s,;])/giu, ' ')
    .replace(/\bOZ-\d{4}-\d+\b/gi, ' ')
    .replace(/(?<![A-Za-z0-9._-])(?=[A-Za-z0-9._-]*\d)(?=[A-Za-z0-9._-]*[A-Za-z])[A-Za-z0-9._-]{2,}(?![A-Za-z0-9._-])/g, ' ')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return !conLai || conLai.length <= 2 || /^\d+(?:\s+\d+)*$/.test(conLai);
}

function lamSachTruyVanCuaACoBan(tenSach) {
  if (!tenSach || RE_CJK.test(tenSach)) return null;
  if (laChuoiRongNghia(tenSach)) return null;
  let s = tenSach.toLowerCase();
  s = s
    .replace(/\b(?:dc|ac)?\s*\d+(?:[.,]\d+)?\s*(?:v|vac|vdc|kv|w|kw|mw|hz|khz|a|ma|bar|mpa|kpa|psi|rpm|mm|cm|dm|m|kg|g|ml|l|ip\d+)\b/giu, ' ')
    .replace(/\b(?:dn|pn)\s*\d+\b/giu, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:sợi|cái|chiếc|miếng|tờ|tấm|viên|hạt|cuộn)\s*\/\s*(?:kg|g|gam|tấn|lít|lit|hộp|thùng|bao|túi|bộ|cuộn)\b/giu, ' ');
  s = s.replace(/\s+(?:làm\s+)?bằng\s+(?:nhựa|plastic|thép(?:\s+không\s+gỉ)?|inox|nhôm|đồng|sắt|hợp\s+kim|cao\s+su|silicone|thủy\s+tinh|gỗ|giấy|vải)\b.*$/iu, '');
  s = s.replace(/\s+/g, ' ').trim();
  if (laChuoiRongNghia(s) || !/\p{L}{2,}/u.test(s)) return null;
  return s.length >= 3 ? s : tenSach.toLowerCase();
}

function docJsonAnToan(s, macDinh) {
  try {
    return JSON.parse(String(s ?? ''));
  } catch {
    return macDinh;
  }
}

async function truyVanTheoDanhSachKhoa(db, truocIn, sauIn, dsKhoa, coLo = CO_LO_SQL_TOI_DA) {
  const duyNhat = [...new Set((dsKhoa || []).map((x) => String(x || '')).filter(Boolean))];
  if (!duyNhat.length) return [];
  const ketQua = [];
  for (let i = 0; i < duyNhat.length; i += coLo) {
    const khuc = duyNhat.slice(i, i + coLo);
    const hoiCham = khuc.map(() => '?').join(', ');
    const sql = `${truocIn} (${hoiCham}) ${sauIn}`;
    const res = await db.prepare(sql).bind(...khuc).all();
    if (Array.isArray(res?.results)) ketQua.push(...res.results);
  }
  return ketQua;
}

async function docMetaD1(db) {
  if (!db) return {};
  try {
    const res = await db.prepare('SELECT khoa, gia_tri FROM meta_pack').all();
    const out = {};
    for (const r of res?.results || []) {
      if (r?.khoa) out[r.khoa] = r.gia_tri;
    }
    return out;
  } catch {
    return {};
  }
}

const laObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

const MAX_EVIDENCE_DEPTH_CF = 3;
const MAX_EVIDENCE_ITEMS_CF = 40;
const MAX_EVIDENCE_CHARS_CF = 2000;
const MAX_KHOA_NEO_EVIDENCE_CF = 60;
const RE_PHAN_TRAM_ASCII_CF = new RegExp('\\u0025', 'g');
const KHOA_SIEU_DU_LIEU_CF = new Set([
  'url', 'href', 'link', 'source', 'sourceurl', 'source_url',
  'verified', 'confidence', 'score', 'id', 'maluot', 'ma_luot',
  'timestamp', 'createdat', 'created_at', 'updatedat', 'updated_at',
  'origin', 'xuatxu', 'xuat_xu', 'hs', 'hscode', 'hs_code', 'mahs', 'ma_hs',
  'evidence', 'nguon',
]);
const KHOA_ENTRY_VAL_CF = ['valueVi', 'value', 'text', 'quote', 'trich', 'fact'];
const KHOA_ENTRY_ALL_CF = new Set(['key', 'label', 'attribute', 'valuevi', 'value', 'text', 'quote', 'trich', 'fact']);
const RE_LOAI_SIEU_DU_LIEU_CF = /^(?:web|ocr|pdf|image|img|photo|api|manual|user|customer|catalog|text|note|fact|evidence|spec|link|url|site|file|doc|document|sheet|erp|system|auto)$/i;
const CHAT_LIEU_NHANH_CJK_CF = [
  ['热塑性聚氨酯', 'nhựa tpu'],
  ['聚氨酯', 'nhựa pu'],
  ['不锈钢', 'thép không gỉ'],
  ['铝合金', 'hợp kim nhôm'],
  ['硅胶', 'silicone'],
  ['丁腈橡胶', 'cao su nbr'],
];
const RE_MENH_DE_MAY_CHU_CF = /(?:dùng\s+cho|lắp\s+cho|phụ\s+tùng\s+(?:cho|của)|linh\s+kiện\s+(?:cho|của)|sử\s+dụng\s+cho|\b(?:used\s+|suitable\s+|compatible\s+)?for\s+(?:[\p{L}\p{N}-]+\s+){0,3}(?:machines?|valves?|pumps?|motors?|cars?|trucks?|compressors?|engines?)\b)(?:[^,.;\n]|\.(?=\d)){0,80}/giu;
const RE_CHAT_LIEU_EV_CF = /(?<![\p{L}\p{N}])(?:nhựa|plastic|tpu|pu|pvc|pp|pe|hdpe|ldpe|abs|pc|pom|ptfe|teflon|pmma|acrylic|pet|pa66?|nylon|eva|peek|silicone|epoxy|composite|cao\s*su|rubber|nbr|epdm|fkm|viton|latex|thép(?:\s*không\s*gỉ)?|inox(?:\s*\d+)?|sus\s*\d+|gang|sắt|đồng(?:\s*thau|\s*đỏ)?|nhôm|hợp\s*kim|kẽm|kim\s*loại|thủy\s*tinh|gốm(?:\s*sứ)?|sứ|gỗ|giấy|carton|vải|cotton|polyester|da\s*(?:thật|nhân\s*tạo|tổng\s*hợp)|hóa\s*chất|dung\s*dịch|axit|steel|stainless|aluminum|aluminium|brass|copper|alloy|glass|wood|paper|fabric)(?![\p{L}\p{N}])/iu;
const RE_BAN_CHAT_EV_CF = /(?<![\p{L}\p{N}])(?:dùng\s*để|cột|buộc|bọc|ốp|lưng|điện\s*thoại|bơm|van|động\s*cơ|máy|cảm\s*biến|biến\s*tần|rơ\s*le|aptomat|xi\s*lanh|lọc|gioăng|phớt|vòng\s*đệm|tấm|phiến|màng|cuộn|ống|dây|cáp|sợi|hộp|túi|khay|khung|nắp|vỏ|bo\s*mạch|pcb|bu\s*lông|ốc|vít|lò\s*xo|bánh\s*răng|vòng\s*bi|làm\s*kín|chống\s*trượt|cách\s*điện|cách\s*nhiệt|truyền\s*động|đóng\s*gói|tẩy\s*rửa|đánh\s*bóng|chiếu\s*sáng|ly\s*tâm|trục\s*vít|một\s*chiều|xoay\s*chiều|khí\s*nén|thủy\s*lực|điện\s*từ|quang\s*điện|servo|bước|piston|pump|valve|motor|sensor|filter|gasket|seal|case|cover|band|sheet|film|pipe|tube|cable|wire)(?![\p{L}\p{N}])/iu;

const RE_TIEN_TO_NHAN_EV_CF = /^(?:tên\s*(?:gốc|hàng|sp|sản\s*phẩm|khai\s*báo)|thông\s*số(?:\s*kỹ\s*thuật)?|mô\s*tả(?:\s*hàng(?:\s*hóa)?)?|ghi\s*chú|chú\s*thích|nguồn|xuất\s*xứ|chất\s*liệu|vật\s*liệu|công\s*dụng|quy\s*cách|kích\s*thước|điện\s*áp|công\s*suất|tần\s*số|nhãn\s*hiệu|thương\s*hiệu|url|link|specs?|specifications?|description|desc|notes?|source|origin|product(?:\s*name)?|name)\s*[:：\-]\s*/iu;
const RE_CHI_LA_NHAN_EV_CF = /^(?:tên\s*(?:gốc|hàng|sp|sản\s*phẩm|khai\s*báo)|thông\s*số(?:\s*kỹ\s*thuật)?|mô\s*tả(?:\s*hàng(?:\s*hóa)?)?|ghi\s*chú|chú\s*thích|nguồn|xuất\s*xứ|chất\s*liệu|vật\s*liệu|công\s*dụng|quy\s*cách|kích\s*thước|điện\s*áp|công\s*suất|tần\s*số|nhãn\s*hiệu|thương\s*hiệu|url|link|specs?|specifications?|description|desc|notes?|source|origin|product(?:\s*name)?|name)\s*[:：\-]?$/iu;

function tachCacDoanEvidenceSachCf(vanBanHoacMang) {
  const nguon = Array.isArray(vanBanHoacMang) ? vanBanHoacMang : [vanBanHoacMang];
  const ketQua = [];
  for (const muc of nguon) {
    if (typeof muc !== 'string' || !muc.trim()) continue;
    for (const thoBanDau of muc.split(/[;\n|]+/)) {
      const cacMau = thoBanDau.split(/(?=(?:^|\s)(?:tên\s*(?:gốc|hàng|sp|sản\s*phẩm|khai\s*báo)|thông\s*số(?:\s*kỹ\s*thuật)?|mô\s*tả(?:\s*hàng(?:\s*hóa)?)?|ghi\s*chú|chú\s*thích|chất\s*liệu|vật\s*liệu|công\s*dụng|quy\s*cách|kích\s*thước|điện\s*áp|công\s*suất|url|link|specs?|specifications?|description|desc|product(?:\s*name)?|name)\s*[:：])/iu);
      for (const tho of cacMau) {
        let s = tho.replace(/https?:\/\/\S+/gi, ' ').replace(/\s+/g, ' ').trim();
        for (let vong = 0; vong < 3 && s; vong += 1) {
          const sau = s.replace(RE_TIEN_TO_NHAN_EV_CF, '').trim();
          if (sau === s) break;
          s = sau;
        }
        if (!s || RE_CHI_LA_NHAN_EV_CF.test(s)) continue;
        ketQua.push(s);
      }
    }
  }
  return ketQua;
}

function lamSachPhanTramCf(v) {
  return String(v ?? '')
    .normalize('NFC')
    .replace(RE_PHAN_TRAM_ASCII_CF, ' phần trăm')
    .replace(/\s+/g, ' ')
    .trim();
}

function dichNhanhChatLieuCjkCf(s) {
  let kq = String(s ?? '');
  if (!kq || !RE_CJK.test(kq)) return kq;
  for (const [zh, vi] of CHAT_LIEU_NHANH_CJK_CF) {
    if (kq.includes(zh)) {
      kq = kq.split(zh).join(` ${vi} `);
    }
  }
  return kq
    .replace(/(?<![\p{L}\p{N}])(tpu|pu|nbr)(?:\s+\1)+(?![\p{L}\p{N}])/giu, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s+/g, ' ')
    .trim();
}

function laChuoiBoQuaEvidenceCf(s) {
  if (!s) return true;
  if (/^(?:true|false|null|undefined)$/i.test(s)) return true;
  if (/^[+-]?\d+(?:[.,]\d+)?$/.test(s)) return true;
  if (/^https?:\/\/\S+$/i.test(s)) return true;
  return false;
}

function dinhDangSoCoIchCf(khoa, num) {
  const k = String(khoa ?? '').trim();
  if (!k || typeof num !== 'number' || !Number.isFinite(num)) return '';
  if (/^power_?w$/i.test(k)) return `${num}W`;
  if (/^power_?kw$/i.test(k)) return `${num}kW`;
  if (/^voltage_?v$/i.test(k)) return `${num}V`;
  if (/^(?:weight|khoiLuong)_?kg$/i.test(k)) return `${num}kg`;
  if (/^(?:length|width|height|diameter|thickness)_?mm$/i.test(k)) return `${num}mm`;
  return `${k} ${num}`;
}

function daDayEvidenceCf(state) {
  return state.chuoi.length >= MAX_EVIDENCE_ITEMS_CF
    || state.tongDoDai + (state.chuoi.length > 0 ? 2 : 0) >= MAX_EVIDENCE_CHARS_CF;
}

function themChuoiEvidenceCf(state, rawStr) {
  if (daDayEvidenceCf(state) || typeof rawStr !== 'string') return;
  if (/[\r\n]/.test(rawStr)) {
    for (const dong of rawStr.split(/\r?\n+/)) {
      if (daDayEvidenceCf(state)) break;
      themChuoiEvidenceCf(state, dong);
    }
    return;
  }
  let rawTrim = rawStr.trim();
  if (!rawTrim || /^https?:\/\/\S+$/i.test(rawTrim)) return;
  if (/https?:\/\/\S+/i.test(rawTrim)) {
    rawTrim = rawTrim.replace(/https?:\/\/\S+/gi, ' ').trim();
    if (!rawTrim) return;
  }
  const sach = dichNhanhChatLieuCjkCf(lamSachPhanTramCf(rawTrim));
  if (laChuoiBoQuaEvidenceCf(sach) || state.daThay.has(sach)) return;
  const sep = state.chuoi.length > 0 ? 2 : 0;
  const conLai = MAX_EVIDENCE_CHARS_CF - state.tongDoDai - sep;
  if (conLai <= 0) return;
  const muc = sach.length > conLai ? sach.slice(0, conLai).trim() : sach;
  if (!muc || state.daThay.has(muc)) return;
  state.daThay.add(sach);
  state.daThay.add(muc);
  state.chuoi.push(muc);
  state.tongDoDai += sep + muc.length;
}

function thuThapManhEvidenceCf(node, state, depth = 0, tuyChon = {}) {
  if (daDayEvidenceCf(state) || node == null || typeof node === 'boolean' || typeof node === 'number') return;
  if (typeof node === 'string') {
    themChuoiEvidenceCf(state, node);
    return;
  }
  if (depth >= MAX_EVIDENCE_DEPTH_CF) return;
  if (Array.isArray(node)) {
    if (state.daDuyet.has(node)) return;
    state.daDuyet.add(node);
    for (let i = 0; i < node.length; i += 1) {
      if (daDayEvidenceCf(state)) break;
      thuThapManhEvidenceCf(node[i], state, depth + 1, tuyChon);
    }
    return;
  }
  if (!laObj(node)) return;
  if (state.daDuyet.has(node)) return;
  state.daDuyet.add(node);

  const khoaRaw = [node.key, node.attribute, node.label].find((x) => typeof x === 'string' && x.trim()) || null;
  const khoaLower = khoaRaw ? khoaRaw.trim().toLowerCase() : '';
  const boQuaEntry = Boolean(khoaLower && KHOA_SIEU_DU_LIEU_CF.has(khoaLower));

  if (!boQuaEntry) {
    for (const ek of KHOA_ENTRY_VAL_CF) {
      if (daDayEvidenceCf(state)) break;
      if (!Object.prototype.hasOwnProperty.call(node, ek)) continue;
      const evVal = node[ek];
      if (evVal == null || typeof evVal === 'boolean') continue;
      if (typeof evVal === 'string') {
        const trimmed = evVal.trim();
        if (!trimmed) continue;
        if (khoaLower === 'type' && RE_LOAI_SIEU_DU_LIEU_CF.test(trimmed)) continue;
        themChuoiEvidenceCf(state, trimmed);
      } else if (typeof evVal === 'number' && Number.isFinite(evVal) && khoaRaw) {
        const fmt = dinhDangSoCoIchCf(khoaRaw, evVal);
        if (fmt) themChuoiEvidenceCf(state, fmt);
      } else if (Array.isArray(evVal) || laObj(evVal)) {
        thuThapManhEvidenceCf(evVal, state, depth + 1, tuyChon);
      }
    }
  }

  for (const k of Object.keys(node)) {
    if (daDayEvidenceCf(state)) break;
    const kLower = k.toLowerCase();
    if (KHOA_SIEU_DU_LIEU_CF.has(kLower) || KHOA_ENTRY_ALL_CF.has(kLower)) continue;
    const v = node[k];
    if (v == null || typeof v === 'boolean') continue;
    if (kLower === 'type' && typeof v === 'string' && RE_LOAI_SIEU_DU_LIEU_CF.test(v.trim())) continue;
    if (typeof v === 'string') {
      themChuoiEvidenceCf(state, v);
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      if (tuyChon.choPhepSoTheoKhoa) {
        const fmt = dinhDangSoCoIchCf(k, v);
        if (fmt) themChuoiEvidenceCf(state, fmt);
      }
    } else if (Array.isArray(v) || laObj(v)) {
      thuThapManhEvidenceCf(v, state, depth + 1, tuyChon);
    }
  }
}

export function trichChuoiEvidenceCf(raw) {
  const state = { chuoi: [], daThay: new Set(), daDuyet: new WeakSet(), tongDoDai: 0 };
  thuThapManhEvidenceCf(raw, state, 0);
  return state.chuoi;
}

export function gopVanBanEvidenceCf(body) {
  if (!laObj(body)) return '';
  const state = { chuoi: [], daThay: new Set(), daDuyet: new WeakSet(), tongDoDai: 0 };
  if (body.evidence !== undefined) {
    thuThapManhEvidenceCf(body.evidence, state, 0);
  }
  if (laObj(body.attributes)) {
    if (body.attributes.evidence !== undefined) {
      thuThapManhEvidenceCf(body.attributes.evidence, state, 0);
    }
    for (const k of Object.keys(body.attributes)) {
      if (daDayEvidenceCf(state)) break;
      const kLower = k.toLowerCase();
      if (KHOA_SIEU_DU_LIEU_CF.has(kLower)) continue;
      const v = body.attributes[k];
      if (v == null || typeof v === 'boolean') continue;
      if (kLower === 'type' && typeof v === 'string' && RE_LOAI_SIEU_DU_LIEU_CF.test(v.trim())) continue;
      if (typeof v === 'string') {
        themChuoiEvidenceCf(state, v);
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        const fmt = dinhDangSoCoIchCf(k, v);
        if (fmt) themChuoiEvidenceCf(state, fmt);
      } else if (Array.isArray(v) || laObj(v)) {
        thuThapManhEvidenceCf(v, state, 1, { choPhepSoTheoKhoa: true });
      }
    }
  }
  if (laObj(body.thuocTinh) && body.thuocTinh.evidence !== undefined) {
    thuThapManhEvidenceCf(body.thuocTinh.evidence, state, 0);
  }
  if (Array.isArray(body.facts)) {
    thuThapManhEvidenceCf(body.facts, state, 0, { choPhepSoTheoKhoa: true });
  }
  return state.chuoi.join('; ');
}

function catMenhDeMayChuCf(vanBan) {
  return String(vanBan ?? '')
    .replace(RE_MENH_DE_MAY_CHU_CF, ' ')
    .replace(/\s*[,;]\s*[,;]+\s*/g, '; ')
    .replace(/^[\s,;.|/:-]+|[\s,;.|/:-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function catGonRanhGioiTuCf(s, maxLen = 60) {
  const sach = String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!sach) return '';
  if (sach.length <= maxLen) return sach;
  const veDau = sach.split(/[;|\n]+/)[0].trim();
  if (veDau.length >= 4 && veDau.length <= maxLen) return veDau;
  const khuc = sach.slice(0, maxLen + 1);
  const idx = khuc.lastIndexOf(' ');
  const kq = idx >= 6 ? khuc.slice(0, idx).trim() : sach.slice(0, maxLen).trim();
  return kq.replace(/[,;:|/-]+$/, '').trim();
}

function rutThuocTinhPhangTuAttributesCf(attributes) {
  const out = Object.create(null);
  if (!laObj(attributes)) return out;
  for (const [k, v] of Object.entries(attributes)) {
    if (KHOA_SIEU_DU_LIEU_CF.has(k.toLowerCase())) continue;
    if (typeof v === 'string' && v.trim() !== '') {
      out[k] = lamSachPhanTramCf(v);
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = v;
    }
  }
  return out;
}

function rutThuocTinhTuFactsCf(facts) {
  if (laObj(facts)) {
    const outObj = Object.create(null);
    for (const [k, v] of Object.entries(facts)) outObj[k] = v;
    return outObj;
  }
  if (!Array.isArray(facts)) return Object.create(null);
  const state = { chuoi: [], daThay: new Set(), daDuyet: new WeakSet(), tongDoDai: 0 };
  thuThapManhEvidenceCf(facts, state, 0, { choPhepSoTheoKhoa: true });
  const vanBanSach = state.chuoi.length ? catMenhDeMayChuCf(state.chuoi.join('; ')) : '';
  const out = Object.assign(Object.create(null), vanBanSach ? rutThuocTinhDonViTuTen(vanBanSach) : {});
  const gioiHan = Math.min(facts.length, MAX_EVIDENCE_ITEMS_CF);
  for (let i = 0; i < gioiHan; i += 1) {
    const item = facts[i];
    if (!laObj(item)) continue;
    const k = [item.key, item.attribute, item.label].find((x) => typeof x === 'string' && x.trim());
    if (k) {
      const kTrim = k.trim();
      if (!KHOA_SIEU_DU_LIEU_CF.has(kTrim.toLowerCase())) {
        const val = [item.valueVi, item.value, item.text, item.quote, item.fact].find((x) => (
          (typeof x === 'string' && x.trim() !== '') || (typeof x === 'number' && Number.isFinite(x))
        ));
        if (val !== undefined) {
          out[kTrim] = typeof val === 'string' ? lamSachPhanTramCf(val) : val;
        }
      }
      continue;
    }
    for (const [fk, fv] of Object.entries(item)) {
      const fkLower = fk.toLowerCase();
      if (KHOA_SIEU_DU_LIEU_CF.has(fkLower) || KHOA_ENTRY_ALL_CF.has(fkLower)) continue;
      if (typeof fv === 'number' && Number.isFinite(fv)) {
        out[fk] = fv;
      } else if (typeof fv === 'string' && fv.trim() !== '') {
        out[fk] = lamSachPhanTramCf(fv);
      }
    }
  }
  return out;
}

function lamSachManhChoTruyVanPhuCf(manh) {
  return String(manh ?? '')
    .normalize('NFC')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[\u3400-\u9fff\uf900-\ufaff]+/g, ' ')
    .replace(RE_CHI_LA_NHAN_MODEL, ' ')
    .replace(/\bOZ-\d{4}-\d+\b/gi, ' ')
    .replace(/[()[\]{}]+/g, ' ')
    .replace(/^\s*[:;,.|-]+\s*|\s*[:;,.|-]+\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/(?<![\p{L}\p{N}])([\p{L}\p{N}]+(?:\s+[\p{L}\p{N}]+)?)(?:\s+\1)+(?![\p{L}\p{N}])/giu, '$1');
}

function taoCauTruyVanPhuTuEvidenceCf(evidenceSach, { tenSach, cauTruyVanCuaA } = {}) {
  if (!evidenceSach) return null;
  const tenLower = String(tenSach ?? '').trim().toLowerCase();
  const cuaALower = String(cauTruyVanCuaA ?? '').trim().toLowerCase();
  const rawManh = tachCacDoanEvidenceSachCf(evidenceSach);
  const uuTien = [];
  const phu = [];

  for (const m of rawManh) {
    const sach = lamSachManhChoTruyVanPhuCf(m);
    if (!sach || sach.length < 3 || laChuoiRongNghia(sach)) continue;
    const coChatLieu = RE_CHAT_LIEU_EV_CF.test(sach);
    const coBanChat = RE_BAN_CHAT_EV_CF.test(sach);
    if (!coChatLieu && !coBanChat) continue;
    if (coChatLieu) uuTien.push(sach);
    else phu.push(sach);
  }

  const gom = [...uuTien, ...phu];
  if (!gom.length) return null;

  const chon = [];
  for (const item of gom) {
    if (chon.some((x) => x === item || x.includes(item))) continue;
    let thay = false;
    for (let i = 0; i < chon.length; i += 1) {
      if (item.includes(chon[i])) {
        chon[i] = item;
        thay = true;
        break;
      }
    }
    if (!thay) chon.push(item);
  }

  const ghep = chon.join(' ').replace(/\s+/g, ' ').trim();
  const kq = catGonRanhGioiTuCf(ghep, 60);
  if (!kq || kq.length < 3 || laChuoiRongNghia(kq)) return null;
  if (kq === tenLower || (cuaALower && kq === cuaALower)) return null;
  return kq;
}

function cuuCauTruyVanCuaATuEvidenceCf(evidenceSach) {
  if (!evidenceSach) return null;
  const rawManh = tachCacDoanEvidenceSachCf(evidenceSach);
  for (const m of rawManh) {
    const sach = String(m ?? '')
      .replace(/[\u3400-\u9fff\uf900-\ufaff]+/g, ' ')
      .replace(/^\s*[:;,.|-]+\s*|\s*[:;,.|-]+\s*$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!sach || laChuoiRongNghia(sach)) continue;
    const cuaA = lamSachTruyVanCuaACoBan(sach);
    if (cuaA && !laChuoiRongNghia(cuaA)) {
      const gon = catGonRanhGioiTuCf(cuaA, 60);
      if (gon && gon.length >= 3 && !laChuoiRongNghia(gon)) return gon;
    }
  }
  const boCjk = rawManh.join(' ').replace(/[\u3400-\u9fff\uf900-\ufaff]+/g, ' ').replace(/\s+/g, ' ').trim();
  const cuaATong = lamSachTruyVanCuaACoBan(boCjk);
  if (!cuaATong || laChuoiRongNghia(cuaATong)) return null;
  const gon = catGonRanhGioiTuCf(cuaATong, 60);
  return (gon && gon.length >= 3 && !laChuoiRongNghia(gon)) ? gon : null;
}

function coBiCamBoiCumLoaiTruTrenTen(dl, { vanBanBoKhoangTrang, tenThuong }) {
  for (const lt of dl.cumLoaiTru || []) {
    const ltSach = String(lt ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!ltSach) continue;
    if (RE_CJK.test(ltSach)) {
      if (vanBanBoKhoangTrang.includes(ltSach.replace(/\s+/g, ''))) return true;
    } else if (tenThuong.includes(ltSach.toLowerCase())) {
      return true;
    }
  }
  return false;
}

async function xuLyBuoc0(db, body) {
  const tenSach = String(body?.ten ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (tenSach.length < 2) {
    return { status: 400, duLieu: { ok: false, loi: 'Thieu mo ta ten hang >= 2 ky tu' } };
  }

  // Chan phi hang hoa ngay dau chuoi (voucher, coupon, dich vu)
  if (RE_PHI_HANG_HOA.test(tenSach) && !RE_HANG_HOA_THUC_CHUA_PHIEU.test(tenSach)) {
    return {
      status: 200,
      duLieu: { ok: true, cuaTatTrung: false, laPhiHangHoa: true, cauTruyVanCuaA: null, ungVien: [] },
    };
  }

  const evidenceText = gopVanBanEvidenceCf(body);
  const coEvidence = evidenceText.length > 0;
  const evidenceSach = coEvidence ? catMenhDeMayChuCf(evidenceText) : '';
  const laTenRong = laChuoiRongNghia(tenSach);

  const tapKhoaNeoTen = rutTapKhoaNeoTuVanBan(tenSach);
  let tapKhoaNeo = tapKhoaNeoTen;
  if (evidenceSach) {
    const daCoNeo = new Set(tapKhoaNeoTen);
    const neoBoSung = [];
    for (const k of rutTapKhoaNeoTuVanBan(evidenceSach)) {
      if (!daCoNeo.has(k)) {
        daCoNeo.add(k);
        neoBoSung.push(k);
        if (neoBoSung.length >= MAX_KHOA_NEO_EVIDENCE_CF) break;
      }
    }
    if (neoBoSung.length) tapKhoaNeo = [...tapKhoaNeoTen, ...neoBoSung];
  }

  const [neoRows, metaRowNguCanh] = await Promise.all([
    truyVanTheoDanhSachKhoa(db, 'SELECT khoa, muc_ids_json FROM d1_neo_cum WHERE khoa IN', '', tapKhoaNeo),
    db.prepare("SELECT gia_tri FROM meta_pack WHERE khoa = 'numericTermContext'").first(),
  ]);

  const mucIdSet = new Set();
  for (const r of neoRows) {
    for (const id of docJsonAnToan(r.muc_ids_json, [])) {
      if (id) mucIdSet.add(id);
    }
  }

  const mucRows = await truyVanTheoDanhSachKhoa(db, 'SELECT id, nguon, du_lieu_json FROM d1_muc_tra WHERE id IN', '', [...mucIdSet]);
  const vanBanBoKhoangTrang = tenSach.replace(/\s+/g, '');
  const tenThuong = tenSach.toLowerCase();
  const moTaNorm = chuanKhoaTdc(tenSach);

  const vanBanLatin = chuanLatin(tenSach);
  const vanBanLatinCoVien = vanBanLatin ? ` ${vanBanLatin} ` : ' ';
  const cauCoDau = coDauTiengViet(tenSach);
  const vanBanGiuDau = chuanGiuDau(tenSach);
  const vanBanGiuDauCoVien = vanBanGiuDau ? ` ${vanBanGiuDau} ` : ' ';

  const evBoKhoangTrang = evidenceSach ? evidenceSach.replace(/\s+/g, '') : '';
  const evThuong = evidenceSach ? evidenceSach.toLowerCase() : '';
  const evLatin = evidenceSach ? chuanLatin(evidenceSach) : '';
  const evLatinCoVien = evLatin ? ` ${evLatin} ` : ' ';
  const evCoDau = evidenceSach ? coDauTiengViet(evidenceSach) : false;
  const evGiuDau = evidenceSach ? chuanGiuDau(evidenceSach) : '';
  const evGiuDauCoVien = evGiuDau ? ` ${evGiuDau} ` : ' ';

  const rawNguCanhSo = docJsonAnToan(metaRowNguCanh?.gia_tri, []);
  const coTuNguCanhSo = Array.isArray(rawNguCanhSo) && rawNguCanhSo.some((w) => {
    const wl = chuanLatin(w);
    return wl && vanBanLatinCoVien.includes(` ${wl} `);
  });
  const coTuNguCanhSoEv = Boolean(evidenceSach) && Array.isArray(rawNguCanhSo) && rawNguCanhSo.some((w) => {
    const wl = chuanLatin(w);
    return wl && (vanBanLatinCoVien.includes(` ${wl} `) || evLatinCoVien.includes(` ${wl} `));
  });

  const thuocTinhCuaTat = Object.assign(
    Object.create(null),
    evidenceSach ? rutThuocTinhDonViTuTen(evidenceSach) : {},
    rutThuocTinhDonViTuTen(tenSach),
    rutThuocTinhPhangTuAttributesCf(body?.attributes),
    laObj(body?.thuocTinh) ? body.thuocTinh : {},
    rutThuocTinhTuFactsCf(body?.facts),
    laObj(body?.thuocTinhDaXacMinh) ? body.thuocTinhDaXacMinh : {}
  );

  const ungVienCuaTat = [];
  let buoc0TotNhat = null;
  let cumZhTotNhat = null;
  let buoc0EvidenceTotNhat = null;
  let cumZhEvidenceTotNhat = null;
  const ungVien = [];
  const ungVienEv = [];
  const daThemUv = new Set();
  const daThemUvEv = new Set();

  for (const r of mucRows) {
    const dl = docJsonAnToan(r.du_lieu_json, {});

    if (r.nguon === 'cua_tat' && dl.maHs) {
      const khoaMucNorm = chuanKhoaTdc(dl.khoaChuan || '');
      if (khoaMucNorm && khoaMucNorm === moTaNorm) {
        ungVienCuaTat.push({ dl, diem: 10000 + moTaNorm.length });
        continue;
      }
      let doDai = 0;
      for (const cum of dl.cumKhop || []) {
        const cumNorm = chuanKhoaTdc(cum);
        if (cumNorm.length >= 2 && chuaCumAnToanTdc(moTaNorm, cumNorm) && cumNorm.length > doDai) {
          doDai = cumNorm.length;
        }
      }
      if (doDai > 0) ungVienCuaTat.push({ dl, diem: doDai });
      continue;
    }

    if (r.nguon === 'buoc0_tu_dien') {
      const doDai = timKhopBuoc0GiuDau(dl, { nguon: tenSach, vanBanBoKhoangTrang, tenThuong });
      if (doDai > 0 && (!buoc0TotNhat || doDai > buoc0TotNhat.doDai)) {
        buoc0TotNhat = { doDai, dl };
      }
      if (evidenceSach && (laTenRong || !coBiCamBoiCumLoaiTruTrenTen(dl, { vanBanBoKhoangTrang, tenThuong }))) {
        const doDaiEv = timKhopBuoc0GiuDau(dl, {
          nguon: evidenceSach,
          vanBanBoKhoangTrang: evBoKhoangTrang,
          tenThuong: evThuong,
        });
        if (doDaiEv > 0 && (!buoc0EvidenceTotNhat || doDaiEv > buoc0EvidenceTotNhat.doDai)) {
          buoc0EvidenceTotNhat = { doDai: doDaiEv, dl };
        }
      }
      continue;
    }

    if (r.nguon === 'cum_zh_s1') {
      const doDai = timKhopBuoc0GiuDau(dl, { nguon: tenSach, vanBanBoKhoangTrang, tenThuong });
      if (doDai > 0 && (!cumZhTotNhat || doDai > cumZhTotNhat.doDai)) {
        cumZhTotNhat = { doDai, dl };
      }
      if (evidenceSach) {
        const doDaiEv = timKhopBuoc0GiuDau(dl, {
          nguon: evidenceSach,
          vanBanBoKhoangTrang: evBoKhoangTrang,
          tenThuong: evThuong,
        });
        if (doDaiEv > 0 && (!cumZhEvidenceTotNhat || doDaiEv > cumZhEvidenceTotNhat.doDai)) {
          cumZhEvidenceTotNhat = { doDai: doDaiEv, dl };
        }
      }
      continue;
    }

    if (r.nguon === 'thuong_mai') {
      const coCumKhop = (dl.cumKhop || []).some((cum) => {
        const s = String(cum ?? '').normalize('NFC').trim();
        if (!s) return false;
        if (RE_CJK.test(s)) {
          return vanBanBoKhoangTrang.includes(s.replace(/\s+/g, ''));
        }
        const cumFold = chuanLatin(s);
        if (!cumFold || !vanBanLatinCoVien.includes(` ${cumFold} `)) return false;
        if (/^\d+$/.test(cumFold) && !coTuNguCanhSo) return false;
        if (cauCoDau) {
          const cumGiuDau = chuanGiuDau(s);
          if (!cumGiuDau || !vanBanGiuDauCoVien.includes(` ${cumGiuDau} `)) return false;
        }
        return true;
      });
      if (coCumKhop) {
        const biCam = (dl.cumLoaiTru || []).some((ex) => {
          const exFold = chuanLatin(ex);
          return exFold && vanBanLatinCoVien.includes(` ${exFold} `);
        });
        if (!biCam) {
          for (const ma4 of dl.dsMa4 || []) {
            const k = `${ma4}:K_THUONG_MAI`;
            if (!daThemUv.has(k)) {
              daThemUv.add(k);
              ungVien.push({ ma4, kenh: 'K_THUONG_MAI', diem: 5 });
            }
          }
        }
        continue;
      }
      if (evidenceSach) {
        const coCumKhopEv = (dl.cumKhop || []).some((cum) => {
          const s = String(cum ?? '').normalize('NFC').trim();
          if (!s) return false;
          if (RE_CJK.test(s)) {
            return evBoKhoangTrang.includes(s.replace(/\s+/g, ''));
          }
          const cumFold = chuanLatin(s);
          if (!cumFold || !evLatinCoVien.includes(` ${cumFold} `)) return false;
          if (/^\d+$/.test(cumFold) && !coTuNguCanhSoEv) return false;
          if (evCoDau) {
            const cumGiuDau = chuanGiuDau(s);
            if (!cumGiuDau || !evGiuDauCoVien.includes(` ${cumGiuDau} `)) return false;
          }
          return true;
        });
        if (!coCumKhopEv) continue;
        const biCamEv = (dl.cumLoaiTru || []).some((ex) => {
          const exFold = chuanLatin(ex);
          return exFold && (vanBanLatinCoVien.includes(` ${exFold} `) || evLatinCoVien.includes(` ${exFold} `));
        });
        if (biCamEv) continue;
        for (const ma4 of dl.dsMa4 || []) {
          const k = `${ma4}:K_THUONG_MAI`;
          if (!daThemUv.has(k) && !daThemUvEv.has(k)) {
            daThemUvEv.add(k);
            ungVienEv.push({ ma4, kenh: 'K_THUONG_MAI', diem: laTenRong ? 5 : 4 });
          }
        }
      }
      continue;
    }

    if (r.nguon === 'de_nham') {
      const coCumKhop = (dl.cumKhop || []).some((cum) => {
        const cumFold = chuanLatin(cum);
        return cumFold.length >= 3 && vanBanLatinCoVien.includes(` ${cumFold} `);
      });
      if (coCumKhop) {
        for (const ma4 of dl.dsMa4 || []) {
          const k = `${ma4}:K_DE_NHAM`;
          if (!daThemUv.has(k)) {
            daThemUv.add(k);
            ungVien.push({ ma4, kenh: 'K_DE_NHAM', diem: 4 });
          }
        }
        continue;
      }
      if (evidenceSach) {
        const coCumKhopEv = (dl.cumKhop || []).some((cum) => {
          const cumFold = chuanLatin(cum);
          return cumFold.length >= 3 && evLatinCoVien.includes(` ${cumFold} `);
        });
        if (!coCumKhopEv) continue;
        for (const ma4 of dl.dsMa4 || []) {
          const k = `${ma4}:K_DE_NHAM`;
          if (!daThemUv.has(k) && !daThemUvEv.has(k)) {
            daThemUvEv.add(k);
            ungVienEv.push({ ma4, kenh: 'K_DE_NHAM', diem: laTenRong ? 4 : 3 });
          }
        }
      }
    }
  }

  for (const uvEv of ungVienEv) {
    const k = `${uvEv.ma4}:${uvEv.kenh}`;
    if (!daThemUv.has(k)) {
      daThemUv.add(k);
      ungVien.push(uvEv);
    }
  }

  // Kiem cua tat theo dung thu tu uu tien + loai tru + dieuKienBatBuoc
  ungVienCuaTat.sort((a, b) => b.diem - a.diem);
  for (const item of ungVienCuaTat) {
    const dl = item.dl;
    if (!dl.laBoPhan) {
      const khoaMucNorm = chuanKhoaTdc(dl.khoaChuan || '');
      const biChan = (dl.cumLoaiTru || []).some((lt) => {
        const ltNorm = chuanKhoaTdc(lt);
        return ltNorm && !chuaCumAnToanTdc(khoaMucNorm, ltNorm) && chuaCumAnToanTdc(moTaNorm, ltNorm);
      });
      if (biChan) continue;
    }
    let duDieuKien = true;
    for (const dk of Array.isArray(dl.dieuKienBatBuoc) ? dl.dieuKienBatBuoc : []) {
      const khoaDk = typeof dk?.khoa === 'string' ? dk.khoa : '';
      const giaTriDk = khoaDk && Object.prototype.hasOwnProperty.call(thuocTinhCuaTat, khoaDk)
        ? thuocTinhCuaTat[khoaDk]
        : undefined;
      const kqDk = kiemTraMotDieuKien(dk, giaTriDk);
      if (kqDk !== 'DAT') {
        duDieuKien = false;
        break;
      }
    }
    if (duDieuKien) {
      return {
        status: 200,
        duLieu: { ok: true, cuaTatTrung: true, maHs: dl.maHs, ungVien: [] },
      };
    }
  }

  let cauTruyVanCuaA = buoc0TotNhat?.dl?.cauTruyVanCuaA
    || cumZhTotNhat?.dl?.cauTruyVanCuaA
    || lamSachTruyVanCuaACoBan(tenSach);

  if (!cauTruyVanCuaA && laTenRong && evidenceSach) {
    const rawCuu = buoc0EvidenceTotNhat?.dl?.cauTruyVanCuaA
      || cumZhEvidenceTotNhat?.dl?.cauTruyVanCuaA
      || cuuCauTruyVanCuaATuEvidenceCf(evidenceSach);
    if (rawCuu) {
      const gon = catGonRanhGioiTuCf(rawCuu, 60);
      if (gon && gon.length >= 3 && !laChuoiRongNghia(gon)) {
        cauTruyVanCuaA = gon;
      }
    }
  }

  let cauTruyVanPhu = null;
  if (evidenceSach && (!laTenRong || cauTruyVanCuaA)) {
    cauTruyVanPhu = taoCauTruyVanPhuTuEvidenceCf(evidenceSach, { tenSach, cauTruyVanCuaA });
  }

  return {
    status: 200,
    duLieu: {
      ok: true,
      cuaTatTrung: false,
      cauTruyVanCuaA,
      ...(cauTruyVanPhu ? { cauTruyVanPhu } : {}),
      ungVien,
    },
  };
}

async function xuLyChiMuc(db, body) {
  const queries = Array.isArray(body?.dsTruyVan) ? body.dsTruyVan : [body?.dsTruyVan];
  const tanSuat = new Map();
  for (const rawQ of queries) {
    for (const tk of tachTuChiMuc(rawQ, { choPhepCum3: true })) {
      tanSuat.set(tk, (tanSuat.get(tk) || 0) + 1);
    }
  }
  const rows = await truyVanTheoDanhSachKhoa(db, 'SELECT khoa, muc_json FROM d2_chi_muc WHERE khoa IN', '', [...tanSuat.keys()]);
  const diemTheoKenh = new Map();
  for (const r of rows) {
    const heSo = tanSuat.get(r.khoa) || 1;
    const dsMuc = docJsonAnToan(r.muc_json, []);
    if (!Array.isArray(dsMuc)) continue; // dòng túi hồ sơ chữ ('hs:…') không phải danh sách mục
    for (const hit of dsMuc) {
      const ma4 = Array.isArray(hit) ? hit[0] : hit?.ma4;
      const kenh = Array.isArray(hit) ? hit[1] : hit?.kenh;
      const w = Number(Array.isArray(hit) ? hit[2] : hit?.w) || 0;
      if (!ma4 || !kenh) continue;
      if (!diemTheoKenh.has(kenh)) diemTheoKenh.set(kenh, new Map());
      const m = diemTheoKenh.get(kenh);
      m.set(ma4, (m.get(ma4) || 0) + w * heSo);
    }
  }
  const ungVien = [];
  for (const [kenh, m] of diemTheoKenh.entries()) {
    const topKenh = [...m.entries()]
      .map(([ma4, diem]) => ({ ma4, kenh, diem }))
      .sort((a, b) => (b.diem - a.diem) || a.ma4.localeCompare(b.ma4))
      .slice(0, 15);
    for (let idx = 0; idx < topKenh.length; idx += 1) {
      ungVien.push({ ...topKenh[idx], hang: idx + 1 });
    }
  }
  return { status: 200, duLieu: { ok: true, ungVien } };
}

// Túi hồ sơ chữ (#3122, lib/cloudflare/ho-so-chu-cf.js): Đạo 2 chỉ trả túi theo khoá; não (Cửa) tự tính túi cần đọc và tự chấm
// BM25 bằng taoHoSoChuTuGoi, nên ở đây không có logic chấm nào. Khoá chỉ nhận đúng dạng 'hs:meta' | 'hs:c:<n>' | 'hs:n:<n>'.
const RE_KHOA_TUI_HO_SO = /^hs:(?:meta|[cn]:\d{1,6})$/;
const TRAN_KHOA_TUI_HO_SO = 2000;
async function xuLyHoSoTui(db, body) {
  if (!Array.isArray(body?.khoa)) {
    return { status: 400, duLieu: { ok: false, loi: 'Truong khoa phai la mang' } };
  }
  const dsKhoa = [...new Set(body.khoa.filter((k) => typeof k === 'string' && RE_KHOA_TUI_HO_SO.test(k)))];
  if (dsKhoa.length > TRAN_KHOA_TUI_HO_SO) {
    return { status: 400, duLieu: { ok: false, loi: `Qua ${TRAN_KHOA_TUI_HO_SO} khoa tui mot lan goi` } };
  }
  const rows = await truyVanTheoDanhSachKhoa(db, 'SELECT khoa, muc_json FROM d2_chi_muc WHERE khoa IN', '', dsKhoa);
  const tui = {};
  for (const r of rows) {
    const o = docJsonAnToan(r.muc_json, null);
    if (o && typeof o === 'object' && !Array.isArray(o)) tui[r.khoa] = o;
  }
  return { status: 200, duLieu: { ok: true, soKhoa: dsKhoa.length, tui } };
}

async function xuLyDoThi(db, body) {
  const queries = Array.isArray(body?.dsTruyVan) ? body.dsTruyVan : [body?.dsTruyVan];
  const tanSuat = new Map();
  const tapTu = new Set();
  for (const q of queries) {
    for (const tk of tachTuChiMuc(q)) {
      tapTu.add(tk);
      tanSuat.set(tk, (tanSuat.get(tk) || 0) + 1);
    }
  }
  const rows = await truyVanTheoDanhSachKhoa(db, 'SELECT khoa, cau_json, loai_sang_json FROM d3_chi_muc WHERE khoa IN', '', [...tanSuat.keys()]);
  const diemCau = new Map();
  for (const r of rows) {
    const heSo = tanSuat.get(r.khoa) || 1;
    for (const c of docJsonAnToan(r.cau_json, [])) {
      const ma4 = Array.isArray(c) ? c[0] : c?.ma4;
      const w = Number(Array.isArray(c) ? c[1] : c?.w) || 0;
      if (!ma4) continue;
      diemCau.set(ma4, (diemCau.get(ma4) || 0) + w * heSo);
    }
  }
  const dsCau = [...diemCau.entries()]
    .map(([ma4, diem]) => ({ ma4, kenh: 'K_CAU_LUAT', diem }))
    .sort((a, b) => (b.diem - a.diem) || a.ma4.localeCompare(b.ma4))
    .slice(0, 15)
    .map((x, idx) => ({ ...x, hang: idx + 1 }));

  const hatGiong = new Set(dsCau.slice(0, 8).map((x) => x.ma4));
  const tongCapLs = new Map();
  for (const r of rows) {
    for (const e of docJsonAnToan(r.loai_sang_json, [])) {
      const [gocMa4, dichMa4, w] = e || [];
      if (!dichMa4) continue;
      if (gocMa4 && !hatGiong.has(gocMa4)) continue;
      const capKey = `${gocMa4 || ''}\u0000${dichMa4}`;
      tongCapLs.set(capKey, (tongCapLs.get(capKey) || 0) + (Number(w) || 0));
    }
  }
  const nguongLs = tapTu.size >= 3 ? 3 : 1;
  const loaiTruDiem = new Map();
  for (const [capKey, w] of tongCapLs.entries()) {
    if (w < nguongLs) continue;
    const dichMa4 = capKey.split('\u0000')[1];
    loaiTruDiem.set(dichMa4, (loaiTruDiem.get(dichMa4) || 0) + w);
  }
  const dsLoaiTru = [...loaiTruDiem.entries()]
    .map(([ma4, diem]) => ({ ma4, kenh: 'K_LOAI_TRU_DO_THI', diem }))
    .sort((a, b) => (b.diem - a.diem) || a.ma4.localeCompare(b.ma4))
    .slice(0, 6)
    .map((x, idx) => ({ ...x, hang: idx + 1 }));

  return { status: 200, duLieu: { ok: true, ungVien: [...dsCau, ...dsLoaiTru] } };
}

async function xuLyGoi(db, body) {
  if (body?.dsNhom4 !== undefined && body?.dsNhom4 !== null && !Array.isArray(body.dsNhom4)) {
    return { status: 400, duLieu: { ok: false, loi: 'Truong dsNhom4 phai la mang' } };
  }
  if (body?.khoa !== undefined && body?.khoa !== null && typeof body.khoa !== 'string' && !Array.isArray(body.khoa)) {
    return { status: 400, duLieu: { ok: false, loi: 'Truong khoa phai la chuoi hoac mang' } };
  }

  const dsKhoa = [];
  if (Array.isArray(body?.khoa)) {
    for (const k of body.khoa) {
      if (typeof k === 'string' && k.trim()) dsKhoa.push(k.trim());
    }
  } else if (typeof body?.khoa === 'string' && body.khoa.trim()) {
    dsKhoa.push(body.khoa.trim());
  }
  for (const n4 of body?.dsNhom4 || []) {
    const s = String(n4 ?? '').trim();
    if (/^\d{4}$/.test(s)) dsKhoa.push(`bieu:${s}`);
  }
  const dsDuyNhat = [...new Set(dsKhoa)];
  if (!dsDuyNhat.length) {
    return { status: 200, duLieu: { ok: true, goiLuat: [] } };
  }
  const rows = await truyVanTheoDanhSachKhoa(
    db,
    'SELECT khoa, phan, noi_dung FROM d4_goi WHERE khoa IN',
    'ORDER BY khoa ASC, phan ASC',
    dsDuyNhat,
  );
  const ghep = new Map();
  for (const r of rows) {
    if (!ghep.has(r.khoa)) ghep.set(r.khoa, []);
    ghep.get(r.khoa).push(String(r.noi_dung || ''));
  }
  const goiLuat = [];
  for (const k of dsDuyNhat) {
    const manh = ghep.get(k);
    if (manh) goiLuat.push({ khoa: k, noiDung: manh.join('') });
  }
  return { status: 200, duLieu: { ok: true, goiLuat } };
}

async function xuLyGoiNhom(db, body) {
  const n4 = String(body?.n4 ?? '').replace(/\D/g, '').slice(0, 4);
  if (!/^\d{4}$/.test(n4)) {
    return { status: 400, duLieu: { ok: false, loi: 'Thieu ma nhom 4 so hop le (n4)' } };
  }
  const row = await db.prepare('SELECT n4, so_cau, lien_quan_json FROM d4_goi_nhom WHERE n4 = ?').bind(n4).first();
  if (!row) {
    return { status: 200, duLieu: { ok: true, n4, soCau: 0, lienQuan: [] } };
  }
  return {
    status: 200,
    duLieu: {
      ok: true,
      n4: row.n4,
      soCau: Number(row.so_cau) || 0,
      lienQuan: docJsonAnToan(row.lien_quan_json, []),
    },
  };
}

const MOC_CHUYEN_GIAO_2027_MS = Date.parse('2026-12-31T17:00:00.000Z');
const ACFTA_PARTY_CODES = ['BN', 'KH', 'ID', 'LA', 'MY', 'MM', 'PH', 'SG', 'TH', 'VN', 'CN'];
const KY_TU_PHAN_TRAM_DAO = String.fromCharCode(37);

function phanTichPhanDoanAcfta(text) {
  const m = String(text).trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:\(\s*-\s*([A-Z,\s]+)\))?$/);
  if (!m) return null;
  const rate = Number(m[1].replace(',', '.'));
  if (!Number.isFinite(rate)) return null;
  const excludedCountries = m[2]
    ? m[2].split(',').map((c) => c.trim()).filter(Boolean)
    : [];
  return { rate, excludedCountries };
}

function phanTichAcftaDao5(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  if (text === '*') {
    return { raw: text, available: false, rate: null, excludedCountries: [], segments: [], needsReview: false };
  }
  const parts = text.split('/');
  const segments = parts.map(phanTichPhanDoanAcfta);
  if (segments.some((s) => s === null)) {
    return { raw: text, available: null, rate: null, excludedCountries: [], segments: [], needsReview: true };
  }
  const excludedCountries = [...new Set(segments.flatMap((s) => s.excludedCountries))];
  const sameRate = segments.every((s) => s.rate === segments[0].rate);
  const sameExcl = segments.every(
    (s) => s.excludedCountries.join(',') === segments[0].excludedCountries.join(','),
  );
  const single = segments.length === 1 || (sameRate && sameExcl);
  return {
    raw: text,
    available: true,
    rate: single ? segments[0].rate : null,
    excludedCountries,
    segments,
    needsReview: !single,
  };
}

function ganCanhBaoCaoHonMfn(result, mfn) {
  const raw = String(mfn ?? '').trim();
  if (mfn === null || raw === '' || !/^\d+(?:[.,]\d+)?$/.test(raw)) return result;
  const m = Number(raw.replace(',', '.'));
  if (!Number.isFinite(m)) return result;
  if (result.rate !== null && result.rate > m) {
    return {
      ...result,
      higherThanMfn: true,
      noteVi: `ACFTA ${result.rate}${KY_TU_PHAN_TRAM_DAO} CAO HƠN MFN ${m}${KY_TU_PHAN_TRAM_DAO} — nên khai MFN, không dùng C/O mẫu E.`,
    };
  }
  return result;
}

function tinhAcftaChoXuatXuDao5(raw, origin = 'CN', mfn = null) {
  const code = String(origin || '').trim().toUpperCase();
  const parsed = phanTichAcftaDao5(raw);
  if (!parsed) return null;

  if (!ACFTA_PARTY_CODES.includes(code)) {
    return { origin: code, eligible: false, rate: null, noteVi: `${code} không phải thành viên ACFTA — áp MFN hoặc FTA khác.` };
  }
  if (parsed.available === false) {
    return { origin: code, eligible: false, rate: null, noteVi: 'Dòng hàng không có ưu đãi ACFTA ("*") — áp MFN.' };
  }
  if (parsed.needsReview) {
    const allExcluded = parsed.segments.length > 0
      && parsed.segments.every((s) => s.excludedCountries.includes(code));
    const noneExcluded = parsed.segments.every((s) => !s.excludedCountries.includes(code));
    const rates = new Set(parsed.segments.map((s) => s.rate));
    if (noneExcluded && rates.size === 1) {
      return ganCanhBaoCaoHonMfn({
        origin: code,
        eligible: true,
        rate: parsed.segments[0].rate,
        noteVi: `ACFTA ${parsed.segments[0].rate}${KY_TU_PHAN_TRAM_DAO} khi có C/O mẫu E hợp lệ.`,
      }, mfn);
    }
    if (allExcluded) {
      return { origin: code, eligible: false, rate: null, noteVi: `${code} bị loại trừ khỏi ưu đãi ACFTA ở mọi dòng con — áp MFN.` };
    }
    return {
      origin: code,
      eligible: null,
      rate: null,
      noteVi: `Biểu gốc có nhiều mức ACFTA cho mã này ("${parsed.raw}") — tra dòng 10 số trong Nghị định biểu thuế ACFTA trước khi khai.`,
    };
  }
  if (parsed.excludedCountries.includes(code)) {
    return {
      origin: code,
      eligible: false,
      rate: null,
      noteVi: `Hàng xuất xứ ${code} KHÔNG được hưởng mức ACFTA ${parsed.rate}${KY_TU_PHAN_TRAM_DAO} ("${parsed.raw}") — áp MFN.`,
    };
  }
  return ganCanhBaoCaoHonMfn({
    origin: code,
    eligible: true,
    rate: parsed.rate,
    noteVi: `ACFTA ${parsed.rate}${KY_TU_PHAN_TRAM_DAO} khi có C/O mẫu E hợp lệ.`,
  }, mfn);
}

export function chieuThueDao5TheoThoiDiem(banGhi, { nowMs = Date.now(), origin = null } = {}) {
  if (!banGhi || typeof banGhi !== 'object') return banGhi;
  const kq = { ...banGhi };
  const ms = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const effOrigin = origin ? String(origin).trim().toUpperCase() : null;

  if (ms >= MOC_CHUYEN_GIAO_2027_MS) {
    if (kq.vatReduction && kq.vatReduction.validUntil === '2026-12-31' && kq.vatReduction.reduced === true) {
      kq.vatRate = '10';
      kq.vatReduced = false;
      kq.vatReduction = {
        ...kq.vatReduction,
        rate: '10',
        alternateRate: kq.vatReduction.rate ?? kq.vatReduction.alternateRate ?? '8',
        reduced: false,
        eligible: false,
        severity: 'warning',
        noteVi: `Chính sách giảm GTGT theo 174/2025/NĐ-CP đã hết hạn ngày 31/12/2026; áp 10${KY_TU_PHAN_TRAM_DAO}.`,
      };
    }
    // Dòng biểu nhiều mức (reduced null): chỉ mức 8 hết hạn, các mức còn lại giữ nguyên; rate là mức cao nhất, hoặc null khi có "*".
    if (kq.vatReduction && kq.vatReduction.validUntil === '2026-12-31' && kq.vatReduction.reduced === null) {
      const conLai = String(kq.taxVat ?? '').split('/').filter((x) => x !== '8');
      if (kq.vatReduction.rate === null) kq.vatRate = conLai.join('/');
      kq.vatReduction = {
        ...kq.vatReduction,
        severity: 'warning',
        noteVi: `Còn các mức ${conLai.map((x) => (x === '*' ? 'không chịu thuế' : `${x}${KY_TU_PHAN_TRAM_DAO}`)).join(', ')}, tuỳ mặt hàng cụ thể, đối chiếu trước khi khai: mức giảm 8${KY_TU_PHAN_TRAM_DAO} theo 174/2025/NĐ-CP đã hết hạn ngày 31/12/2026.`,
      };
    }
    // Dòng biểu nhiều mức (reduced null): chỉ mức 8 hết hạn, các mức còn lại giữ nguyên; rate là mức cao nhất, hoặc null khi có "*".
    if (kq.vatReduction && kq.vatReduction.validUntil === '2026-12-31' && kq.vatReduction.reduced === null) {
      const conLai = String(kq.taxVat ?? '').split('/').filter((x) => x !== '8');
      if (kq.vatReduction.rate === null) kq.vatRate = conLai.join('/');
      kq.vatReduction = {
        ...kq.vatReduction,
        severity: 'warning',
        noteVi: `Còn các mức ${conLai.map((x) => (x === '*' ? 'không chịu thuế' : `${x}${KY_TU_PHAN_TRAM_DAO}`)).join(', ')}, tuỳ mặt hàng cụ thể, đối chiếu trước khi khai: mức giảm 8${KY_TU_PHAN_TRAM_DAO} theo 174/2025/NĐ-CP đã hết hạn ngày 2026-12-31.`,
      };
    }
    if (kq.mfnTemporary && kq.mfnTemporary.validUntil === '2026-12-31') {
      delete kq.mfnTemporary;
      kq.mfnTemporaryNote = {
        status: 'HET_HAN',
        validUntil: '2026-12-31',
        baseRate: banGhi.taxNkPreferential ?? null,
        rate: null,
        lastPeriodTo: '2026-12-31',
      };
    }
  }

  if (effOrigin && effOrigin !== 'CN') {
    const rawAcfta = kq.taxAcfta ?? kq.acfta?.raw;
    if (rawAcfta !== undefined && rawAcfta !== null && String(rawAcfta).trim() !== '') {
      const parsed = phanTichAcftaDao5(rawAcfta);
      const forOrigin = tinhAcftaChoXuatXuDao5(rawAcfta, effOrigin, kq.taxNkPreferential ?? null);
      if (parsed && forOrigin) {
        kq.acfta = {
          ...(kq.acfta || parsed),
          forOrigin,
          ...(forOrigin.eligible ? { mauCO: 'E' } : {}),
        };
        if (!forOrigin.eligible && kq.acfta.mauCO && parsed.available === false) {
          delete kq.acfta.mauCO;
        }
      }
    }
  }

  return kq;
}

async function xuLyThue(db, body, env) {
  const maHs = String(body?.maHs ?? '').replace(/\D/g, '');
  if (!maHs) {
    return { status: 400, duLieu: { ok: false, loi: 'Thieu maHs' } };
  }
  const rawNow = body?.nowMs ?? env?.__NOW_MS;
  const nowMs = (rawNow !== null && rawNow !== undefined && Number.isFinite(Number(rawNow)))
    ? Number(rawNow)
    : Date.now();
  const effOrigin = String(body?.origin || body?.xuatXu || 'CN').trim().toUpperCase() || 'CN';

  let row = await db.prepare('SELECT hs_code, du_lieu_json FROM d5_thue WHERE hs_code = ?').bind(maHs).first();
  if (!row && maHs.length === 6) {
    row = await db.prepare('SELECT hs_code, du_lieu_json FROM d5_thue WHERE hs_code = ?').bind(`${maHs}00`).first();
  }
  if (row) {
    const parsed = docJsonAnToan(row.du_lieu_json, null);
    return {
      status: 200,
      duLieu: {
        ok: true,
        thue: parsed ? chieuThueDao5TheoThoiDiem(parsed, { nowMs, origin: effOrigin }) : null,
      },
    };
  }

  if (maHs.length === 6) {
    const stmt = db
      .prepare('SELECT hs_code, du_lieu_json FROM d5_thue WHERE hs_code >= ? AND hs_code <= ? ORDER BY hs_code ASC')
      .bind(`${maHs}00`, `${maHs}99`);
    let rows = [];
    if (stmt && typeof stmt.all === 'function') {
      const res = await stmt.all();
      rows = Array.isArray(res?.results) ? res.results : [];
    } else if (stmt && typeof stmt.first === 'function') {
      const firstRow = await stmt.first();
      if (firstRow) rows = [firstRow];
    }
    if (rows.length > 0) {
      const relatedHsCodes = rows
        .map((r) => docJsonAnToan(r.du_lieu_json, null))
        .filter(Boolean)
        .map((r) => chieuThueDao5TheoThoiDiem(r, { nowMs, origin: effOrigin }));
      if (relatedHsCodes.length > 0) {
        return {
          status: 200,
          duLieu: {
            ok: true,
            thue: {
              found: false,
              isSubheading: true,
              subheading: maHs,
              origin: effOrigin,
              totalSubcodes: relatedHsCodes.length,
              relatedHsCodes,
            },
          },
        };
      }
    }
  }

  return {
    status: 200,
    duLieu: {
      ok: true,
      thue: null,
    },
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const db = env?.DB;

    if (request.method === 'GET' && pathname === '/suc-khoe') {
      const meta = await docMetaD1(db);
      return phanHoiJson({
        ok: Boolean(db),
        dichVu: 'oz-hs-dao',
        daoId: String(env?.DAO_ID || meta.daoId || 'chua-dat'),
        taiKhoan: String(env?.TAI_KHOAN || 'chua-dat'),
        banDuLieu: String(env?.BAN_DU_LIEU || meta.bundleSha || 'chua-nap'),
        bundleSha: meta.bundleSha || null,
        ngayVn: meta.ngayVn || null,
      });
    }

    if (request.method !== 'POST') {
      return phanHoiJson({ ok: false, loi: 'Phuong thuc khong ho tro' }, { status: 405 });
    }

    if (!(await xacThucDao(request, env))) {
      return phanHoiJson({ ok: false, loi: 'Thieu hoac sai DAO_BEARER_TOKEN' }, { status: 401 });
    }

    if (!db || typeof db.prepare !== 'function') {
      return phanHoiJson({ ok: false, loi: 'Thieu rang buoc D1 (env.DB)' }, { status: 503 });
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      return phanHoiJson({ ok: false, loi: 'Than JSON khong hop le' }, { status: 400 });
    }

    let ketQua;
    if (pathname === '/buoc0') ketQua = await xuLyBuoc0(db, body);
    else if (pathname === '/chi-muc') ketQua = await xuLyChiMuc(db, body);
    else if (pathname === '/ho-so-tui') ketQua = await xuLyHoSoTui(db, body);
    else if (pathname === '/do-thi') ketQua = await xuLyDoThi(db, body);
    else if (pathname === '/goi') ketQua = await xuLyGoi(db, body);
    else if (pathname === '/goi-nhom') ketQua = await xuLyGoiNhom(db, body);
    else if (pathname === '/thue') ketQua = await xuLyThue(db, body, env);
    else ketQua = { status: 404, duLieu: { ok: false, loi: `Duong dan khong ton tai: ${pathname}` } };

    return phanHoiJson(ketQua.duLieu, { status: ketQua.status });
  },
};
