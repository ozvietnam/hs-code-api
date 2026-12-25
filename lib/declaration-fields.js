// lib/declaration-fields.js — danh mục trường cần khai theo nhóm hàng, dạng dùng được cho
// ERP và addon: nhãn tiếng Việt, câu hỏi tiếng Việt + tiếng Trung (gửi shop), nhãn tiếng
// Trung hay gặp trên trang nguồn. Nguồn: getDeclarationFieldSpec (HS 8 số → nhóm 4 số →
// chương) + từ điển mở data/attribute-synonyms-zh.json.
//
// Kế hoạch OZSource H3 + H6: danh sách "còn thiếu" lấy theo NHÓM 4 SỐ thay vì mẫu chung
// của chương (SSD không còn bị đòi điện áp, công suất).

const { getDeclarationFieldSpec, fieldCatalog } = require('./compliance-data');
const { dictionary, presentKeysFromZh } = require('./zh-specs');
const { registry, isPresent, haystacks } = require('./attributes');
const { removeDiacritics } = require('./search-utils');
const { batGiuCongSuatVaLocDc, daCoSoPhaHoacDcTrongChu } = require('./giu-cong-suat-loc-dc');

/** "8413" | "841370" | "84137011" → mã 8 số để tra (nhóm/phân nhóm đệm 0 bên phải). */
function toLookupHs(code) {
  const d = String(code || '').replace(/\D/g, '');
  if (d.length < 4) return null;
  return d.slice(0, 8).padEnd(8, '0');
}

function enrichField(f, required) {
  const zh = dictionary().keys?.[f.key]?.zh || [];
  const hint = f.ecusHint && f.ecusHint !== f.key ? ` (${f.ecusHint})` : '';
  return {
    key: f.key,
    labelVi: f.labelVi || f.key,
    required,
    ecusHint: f.ecusHint || null,
    examples: f.examples || [],
    zhLabels: zh,
    questionVi: `${f.labelVi || f.key} của hàng là gì?${hint}`,
    questionZh: zh.length ? `请问${zh[0]}是什么？` : null,
  };
}

/**
 * declarationFields(code) → { hsCode, heading, chapter, source, template, titleVi, noteVi, fields: [...] } | null
 * code: 4, 6 hoặc 8 số. 4/6 số thì chỉ áp quy tắc nhóm/chương (không có ngoại lệ 8 số).
 */
function declarationFields(code) {
  const hs = toLookupHs(code);
  if (!hs) return null;
  const spec = getDeclarationFieldSpec(hs, { rawCode: code });
  if (!spec) return null;
  const exact = String(code).replace(/\D/g, '').length >= 8;
  return {
    hsCode: exact ? spec.hsCode : null,
    heading: spec.heading,
    chapter: spec.chapter,
    source: spec.source,
    template: spec.template,
    titleVi: spec.titleVi,
    noteVi: spec.noteVi,
    fields: [
      ...spec.required.map((f) => enrichField(f, true)),
      ...spec.recommended.map((f) => enrichField(f, false)),
    ],
  };
}

const RE_GIA_TRI_RONG_KT = /^(?:[-–—]+|n\/a|none|null|undefined|chua\s*(?:ro|co|biet|xac\s*dinh)|khong\s*(?:ro|biet|xac\s*dinh)|\?+)$/i;

function laGiaTriHopLeSau(v, depth) {
  if (v == null || depth > 4) return false;
  if (Array.isArray(v)) {
    return v.some((x) => laGiaTriHopLeSau(x, depth + 1));
  }
  if (typeof v === 'object') {
    if ('value' in v || 'valueVi' in v) {
      return [v.valueVi, v.value].some((x) => laGiaTriHopLeSau(x, depth + 1));
    }
    return Object.values(v).some((x) => laGiaTriHopLeSau(x, depth + 1));
  }
  if (typeof v === 'number' && !Number.isFinite(v)) return false;
  const s = String(v).trim();
  if (!s) return false;
  const f = removeDiacritics(s).toLowerCase().replace(/\s+/g, ' ').trim();
  return !RE_GIA_TRI_RONG_KT.test(f);
}

function laGiaTriKichThuocHopLe(v) {
  return laGiaTriHopLeSau(v, 0);
}

// Bảng ánh xạ khoá tiếng Việt / không dấu / snake_case / camelCase / tiếng Anh → field.key chuẩn (#3359).
// Kết hợp thêm tự động mọi field.key + labelVi trong fieldCatalog.fields và aliases trong data/attributes.json.
const BI_DANH_TRUONG = {
  application: ['congDung', 'congDungChinh', 'mucDich', 'mucDichSuDung', 'ungDung', 'purpose', 'usage', 'use', 'useCase', 'dungCho'],
  power: ['congSuat', 'congSuatDinhMuc', 'congSuatDien', 'congSuatDongCo', 'congSuatNguon', 'congSuatLaser', 'wattage', 'ratedPower', 'outputPower'],
  voltage: ['dienAp', 'dienApDinhMuc', 'dienApHoatDong', 'dienApNguon', 'hieuDienThe', 'nguonDienAp', 'ratedVoltage', 'volt'],
  frequency: ['tanSo', 'tanSoDien', 'tanSoDinhMuc', 'tanSoLuoi', 'hz'],
  material: ['chatLieu', 'vatLieu', 'thanhPhan', 'thanhPhanCauTao', 'chatLieuChinh', 'vatLieuChinh', 'chatLieuVo'],
  dimensions: ['kichThuoc', 'quyCach', 'quyCachKichThuoc', 'size', 'kichCo', 'dimension', 'kichThuocSanPham', 'kichThuocNgoai', 'kichThuocTongThe'],
  flowRate: ['luuLuong', 'luuLuongKhi', 'luuLuongGio', 'luuLuongNuoc', 'luuLuongBom', 'flow', 'airflow', 'airFlow'],
  pressureRating: ['apSuat', 'apSuatLamViec', 'apSuatDinhMuc', 'apSuatToiDa', 'apLuc', 'pressure', 'workingPressure', 'maxPressure'],
  headPressure: ['cotAp', 'dayCao', 'apSuatDay', 'head', 'totalHead'],
  volumeMl: ['dungTich', 'theTich', 'capacity', 'volume', 'dungTichBinh', 'dungTichChua'],
  capacity: ['dungTich', 'dungLuong', 'sucChua', 'congSuatChua', 'capacity', 'volume'],
  color: ['mauSac', 'colour'],
  brand: ['nhanHieu', 'thuongHieu', 'tenThuongHieu', 'trademark'],
  manufacturer: ['nhaSanXuat', 'hangSanXuat', 'nsx', 'nhaCheTao', 'producer', 'maker'],
  modelNumber: ['model', 'maModel', 'maHang', 'maSanPham', 'maSp', 'maHieu', 'soHieu', 'kyHieu', 'soLoai', 'sku', 'partNo', 'partNumber'],
  partNumber: ['maLinhKien', 'maPhuTung', 'maPart', 'partNo', 'mpn', 'model', 'modelNumber', 'maHang'],
  weight: ['khoiLuong', 'trongLuong', 'canNang', 'trongLuongTinh', 'netWeight', 'grossWeight'],
  operatingWeight: ['trongLuongVanHanh', 'khoiLuongVanHanh', 'tuTrongVanHanh'],
  currentRating: ['dongDien', 'dongDinhMuc', 'cuongDoDongDien', 'dongTai', 'current', 'amperage', 'ratedCurrent'],
  coolingCapacity: ['congSuatLanh', 'congSuatLamLanh', 'nangSuatLanh', 'btu'],
  rpm: ['tocDo', 'tocDoQuay', 'soVongQuay', 'vongQuay', 'vongTrenPhut', 'speed', 'rotationSpeed'],
  phaseCount: ['soPha', 'pha', 'loaiPha', 'phase', 'phases'],
  condition: ['tinhTrang', 'tinhTrangHang', 'trangThai', 'trangThaiHang', 'doMoi'],
  thickness: ['doDay', 'beDay', 'chieuDay'],
  size: ['coSize', 'kichCo', 'sizeGiay', 'sizeAo', 'sizeQuan'],
  form: ['dang', 'dangHang', 'hinhDang', 'hinhThai', 'trangThaiVatLy'],
  polymerType: ['loaiNhua', 'chatLieuNhua', 'polymer'],
  rubberType: ['loaiCaoSu', 'chatLieuCaoSu', 'rubber'],
  steelGrade: ['macThep', 'loaiThep'],
  glassType: ['loaiKinh', 'chatLieuKinh', 'loaiThuyTinh'],
  fiberContent: ['thanhPhanSoi', 'thanhPhanVai', 'tiLeSoi', 'tyLeSoi'],
  constructionType: ['cauTrucVai', 'kieuDet', 'loaiDet'],
  targetGroup: ['doiTuong', 'doiTuongSuDung', 'gioiTinh', 'doTuoi', 'gender'],
  garmentType: ['loaiTrangPhuc', 'loaiQuanAo', 'kieuDang'],
  articleType: ['loaiHangVai', 'loaiSanPhamVai'],
  machineFunction: ['chucNang', 'chucNangMay', 'chucNangChinh', 'congNang'],
  applianceFunction: ['chucNang', 'chucNangThietBi', 'chucNangChinh', 'congNang'],
  controlType: ['dieuKhien', 'kieuDieuKhien', 'cheDoDieuKhien', 'phuongThucDieuKhien'],
  spindlePower: ['congSuatTrucChinh', 'congSuatTruc'],
  voltagePrimary: ['dienApVao', 'dienApDauVao', 'dienApSoCap', 'inputVoltage'],
  voltageSecondary: ['dienApRa', 'dienApDauRa', 'dienApThuCap', 'secondaryVoltage'],
  outputVoltage: ['dienApRa', 'dienApDauRa', 'dienApSac'],
  poleCount: ['soCuc', 'soChan', 'soChau', 'poles'],
  connectorType: ['kieuDauNoi', 'loaiDauNoi', 'dauNoi', 'chuanKetNoi'],
  connectivity: ['ketNoi', 'giaoTiep', 'giaoDien', 'congKetNoi', 'interface'],
  powerSource: ['nguonDien', 'loaiNguon', 'nguonCap'],
  capacityAh: ['dungLuongPin', 'dungLuongAcQuy', 'batteryCapacity'],
  batteryChemistry: ['loaiPin', 'loaiAcQuy', 'congNghePin', 'hoaHocPin'],
  storageCapacity: ['boNho', 'oCung', 'dungLuongLuuTru', 'dungLuongOCung', 'dungLuongBoNho', 'storage'],
  ramCapacity: ['ram', 'boNhoRam', 'dungLuongRam'],
  cpuModel: ['cpu', 'viXuLy', 'chip', 'boXuLy'],
  screenSize: ['manHinh', 'kichThuocManHinh', 'coManHinh'],
  resolution: ['doPhanGiai'],
  panelType: ['tamNen', 'loaiTamNen', 'congNgheManHinh'],
  hasSim: ['kheSim', 'sim', 'coSim', 'hoTroSim'],
  networkGeneration: ['mangDiDong', 'congNgheMang', 'chuanMang'],
  refrigerant: ['moiChatLanh', 'gasLanh', 'loaiGas'],
  pumpType: ['loaiBom', 'kieuBom'],
  valveType: ['loaiVan', 'kieuVan'],
  lightType: ['loaiDen', 'nguonSang', 'congNgheDen'],
  pipeDiameter: ['duongKinhOng', 'coOng', 'duongKinhDanhNghia'],
  boreDiameter: ['duongKinhXyLanh', 'duongKinhXiLanh', 'duongKinhTrong', 'duongKinhPittong'],
  strokeLength: ['hanhTrinh', 'hanhTrinhXiLanh', 'hanhTrinhXyLanh'],
  crossSection: ['tietDien', 'tietDienLoi', 'tietDienDay'],
  cableLength: ['chieuDaiCap', 'chieuDaiDay', 'doDaiDay', 'doDaiCap'],
  conductorMaterial: ['vatLieuDan', 'chatLieuLoi', 'vatLieuLoi'],
  upperMaterial: ['muGiay', 'chatLieuMuGiay', 'vatLieuMuGiay', 'chatLieuPhanTren'],
  soleMaterial: ['deGiay', 'chatLieuDe', 'chatLieuDeGiay', 'vatLieuDe'],
  bladeMaterial: ['vatLieuLuoi', 'chatLieuLuoi', 'luoiCat'],
  toolType: ['loaiDungCu', 'kieuDungCu'],
  measurementType: ['daiLuongDo', 'daiDo', 'thongSoDo'],
  principle: ['nguyenLy', 'nguyenLyHoatDong', 'nguyenLyDo'],
  dosageForm: ['dangBaoChe', 'dangChePham'],
  activeIngredient: ['hoatChat', 'hamLuong', 'hoatChatHamLuong', 'thanhPhanChinh'],
  cosmeticFunction: ['congDungMyPham', 'tacDung'],
  fragranceType: ['loaiHuong', 'muiHuong', 'nhomHuong'],
  viscosityGrade: ['doNhot', 'capDoNhot'],
  baseOilType: ['loaiDauGoc', 'dauGoc'],
  applicationSurface: ['beMatDung', 'beMatSuDung'],
  meltIndex: ['chiSoNongChay', 'mfi'],
  moisturePercent: ['doAm', 'tiLeAm', 'hamLuongAm'],
  tireSize: ['quyCachLop', 'coLop', 'kichThuocLop'],
  plyRating: ['soLopBo', 'lopBo'],
  engineDisplacement: ['dungTichXiLanh', 'dungTichXyLanh', 'phanKhoi'],
  cylinderCount: ['soXyLanh', 'soXiLanh'],
  fuelType: ['nhienLieu', 'loaiNhienLieu'],
  liftCapacity: ['taiTrongNang', 'taiTrong', 'sucNang'],
  liftHeight: ['chieuCaoNang', 'doCaoNang'],
  bucketCapacity: ['dungTichGau'],
  workingWidth: ['chieuRongLamViec', 'beRongLamViec'],
  tableSize: ['kichThuocBan', 'kichThuocBanMay'],
  printTechnology: ['congNgheIn', 'phuongPhapIn'],
  printSpeed: ['tocDoIn'],
  lensMaterial: ['chatLieuTrong', 'chatLieuTrongKinh', 'trongKinh'],
  frameMaterial: ['chatLieuGong', 'chatLieuGongKinh', 'gongKinh'],
  lensPower: ['doKinh', 'soDoKinh', 'doCan', 'doVien'],
  eyewearType: ['loaiKinhMat', 'kieuKinh'],
  focalLength: ['tieuCu', 'doHoiTu'],
  magnification: ['doPhongDai', 'heSoPhongDai'],
  bodyContact: ['boPhanTiepXuc', 'viTriTiepXuc', 'viTriSuDung'],
  riskClass: ['phanLoaiRuiRo', 'mucDoRuiRo', 'loaiTtbyt'],
  furnitureType: ['loaiDoNoiThat', 'loaiNoiThat'],
};

function chuanHoaKhoaTruong(k) {
  return removeDiacritics(String(k || '')).toLowerCase().replace(/[^a-z0-9]+/g, '');
}

let _chiMucKhoaTruong = null;
function chiMucKhoaTruong() {
  if (_chiMucKhoaTruong) return _chiMucKhoaTruong;
  const idx = new Map();
  const them = (canon, alias) => {
    const n = chuanHoaKhoaTruong(alias);
    if (!n) return;
    let tap = idx.get(n);
    if (!tap) {
      tap = new Set();
      idx.set(n, tap);
    }
    tap.add(canon);
  };
  for (const [k, def] of Object.entries(fieldCatalog.fields || {})) {
    them(k, k);
    if (def?.labelVi) {
      them(k, def.labelVi);
      const boNgoac = String(def.labelVi).replace(/\([^)]*\)/g, '').trim();
      if (boNgoac && boNgoac !== def.labelVi) them(k, boNgoac);
    }
  }
  for (const [canon, def] of Object.entries(registry() || {})) {
    them(canon, canon);
    for (const a of def?.aliases || []) them(canon, a);
  }
  for (const [canon, ds] of Object.entries(BI_DANH_TRUONG)) {
    them(canon, canon);
    for (const a of ds) them(canon, a);
  }
  _chiMucKhoaTruong = idx;
  return idx;
}

function capKhoaGiaTri(obj) {
  if (!obj || typeof obj !== 'object') return [];
  if (Array.isArray(obj)) {
    return obj
      .filter((x) => x && x.key != null)
      .map((x) => [x.key, laGiaTriKichThuocHopLe(x.valueVi) ? x.valueVi : x.value]);
  }
  return Object.entries(obj);
}

const KHOA_HOP_CHUA = new Set(['thongSo', 'attributes', 'chapterSpecific', 'facts']);

function tapKhoaCoCauTruc(attrs) {
  const co = new Set();
  if (!attrs || typeof attrs !== 'object') return co;
  const idx = chiMucKhoaTruong();
  const cacTang = [
    [attrs, true],
    [attrs.thongSo, false],
    [attrs.attributes, false],
  ];
  for (const [tang, boHopChua] of cacTang) {
    for (const [k, v] of capKhoaGiaTri(tang)) {
      if (boHopChua && KHOA_HOP_CHUA.has(k)) continue;
      if (!laGiaTriKichThuocHopLe(v)) continue;
      const n = chuanHoaKhoaTruong(k);
      let nhom = idx.get(n);
      if (!nhom && /\([^)]*\)/.test(String(k))) {
        nhom = idx.get(chuanHoaKhoaTruong(String(k).replace(/\([^)]*\)/g, ' ')));
      }
      if (nhom) {
        for (const canon of nhom) co.add(canon);
      } else if (n) {
        co.add(k);
        co.add(n);
      }
    }
  }
  return co;
}

function locGiaTriRong(attrs) {
  if (!attrs || typeof attrs !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(attrs)) {
    if (!laGiaTriKichThuocHopLe(v)) continue;
    out[k] = v;
  }
  return out;
}

// Tiêu chí nhận diện loại quạt / đặc điểm phân dòng biểu thuế 8414.51/59/60 (#3359):
// khi mô tả đã nêu rõ loại quạt (bàn/hộp/trần/treo/đứng/thông gió/hút/tản nhiệt/phòng nổ/máy thổi khí/tủ-chụp hút)
// hoặc đặc điểm phân dòng (lưới bảo vệ, hầm lò) thì coi như đã có application; tên chung "Quạt điện 25W 220V" vẫn hỏi.
const VI_DAU_QUAT_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const RE_LOAI_QUAT_RAW = /(?<![\p{L}\p{N}])(?:quạt\s+(?:điện\s+)?(?:để\s+)?bàn|quạt\s+(?:điện\s+)?(?:dạng\s+)?hộp|quạt\s+(?:điện\s+)?trần|quạt\s+(?:điện\s+|gió\s+)?(?:cây|đứng|lửng|sàn|treo(?:\s+tường)?|cửa\s+sổ|áp\s+mái|thông\s+gió|hút(?:\s+mùi)?|tản\s+nhiệt|làm\s+mát|công\s+nghiệp|phòng\s+nổ)|hầm\s+lò|lưới\s+bảo\s+vệ|máy\s+thổi\s+khí|quạt\s+thổi\s+khí|con\s+sò|tủ\s+hút|chụp\s+hút|máy\s+hút\s+mùi)(?![\p{L}\p{N}])/iu;
const RE_LOAI_QUAT_FOLDED_RO = /(?<![a-z0-9])(?:quat\s+(?:dien\s+)?de\s+ban|quat\s+(?:dien\s+)?dang\s+hop|quat\s+(?:dien\s+)?tran|quat\s+(?:dien\s+|gio\s+)?(?:cay|lung|treo(?:\s+tuong)?|cua\s+so|ap\s+mai|thong\s+gio|hut(?:\s+mui)?|tan\s+nhiet|lam\s+mat|cong\s+nghiep|phong\s+no)|ham\s+lo|luoi\s+bao\s+ve|may\s+thoi\s+khi|quat\s+thoi\s+khi|tu\s+hut|chup\s+hut|may\s+hut\s+mui)(?![a-z0-9])/i;
const RE_LOAI_QUAT_FOLDED_DAU = /(?<![a-z0-9])(?:quat\s+(?:dien\s+)?(?:ban|hop)|quat\s+(?:dien\s+|gio\s+)?(?:dung|san)|con\s+so)(?![a-z0-9])/i;

function coLoaiQuat8414TrongChu(hays) {
  if (RE_LOAI_QUAT_RAW.test(hays.raw)) return true;
  if (RE_LOAI_QUAT_FOLDED_RO.test(hays.folded)) return true;
  if (!VI_DAU_QUAT_RE.test(hays.raw) && RE_LOAI_QUAT_FOLDED_DAU.test(hays.folded)) return true;
  return false;
}

function fieldPresent(field, attrs, hays, spec) {
  const coCauTruc = hays?._khoaCauTruc || tapKhoaCoCauTruc(attrs);
  if (hays && !hays._khoaCauTruc) hays._khoaCauTruc = coCauTruc;
  if (coCauTruc.has(field.key) || coCauTruc.has(chuanHoaKhoaTruong(field.key))) return true;
  if (hays.zhKeys.has(field.key)) return true;
  if (spec?.template === 'electricFan' && field.key === 'application' && coLoaiQuat8414TrongChu(hays)) return true;
  if (batGiuCongSuatVaLocDc() && field.key === 'phaseCount' && daCoSoPhaHoacDcTrongChu(hays.raw)) return true;
  if (registry()[field.key]) {
    const attrsSach = hays?._attrsSach || locGiaTriRong(attrs);
    if (hays && !hays._attrsSach) hays._attrsSach = attrsSach;
    return isPresent(field.key, attrsSach, hays);
  }
  for (const pat of field.patterns || []) {
    try {
      if (new RegExp(pat, 'iu').test(hays.raw) || new RegExp(removeDiacritics(pat), 'i').test(hays.folded)) return true;
    } catch { /* regex hỏng → bỏ qua */ }
  }
  return false;
}

/**
 * missingStructured(code, attrs) → [{ key, labelVi, required, heading, questionVi, questionZh, zhLabels }]
 * Chỉ trả trường BẮT BUỘC chưa có trong hồ sơ (field có cấu trúc, chữ tiếng Việt, hoặc
 * thông số tiếng Trung khớp từ điển).
 */
function missingStructured(code, attrs = {}) {
  const hs = toLookupHs(code);
  if (!hs) return [];
  const spec = getDeclarationFieldSpec(hs, { rawCode: code });
  if (!spec) return [];
  const hays = haystacks(attrs);
  if (!hays.zhKeys) hays.zhKeys = presentKeysFromZh(attrs.nameZh, attrs.specs, attrs.specsZh);
  return spec.required
    .filter((f) => !fieldPresent(f, attrs, hays, spec))
    .map((f) => ({ ...enrichField(f, true), heading: spec.heading }));
}

/**
 * chapterDeclarationFields(chapter) → khuôn khai CHUNG của một chương 2 số (dùng khi chưa có
 * danh mục theo nhóm 4 số): { chapter, titleVi, source:'chapter', version, legalRefs, fields:[...] }
 * | null. Nguồn: data/chapter-declaration-fields.json (tĩnh). Dùng lại enrichField để đồng shape
 * với declarationFields (fields có questionVi/questionZh/required/zhLabels).
 */
function chapterDeclarationFields(chapter) {
  const ch = String(chapter || '').replace(/\D/g, '');
  if (ch.length < 2) return null;
  const ch2 = String(parseInt(ch.slice(0, 2), 10)).padStart(2, '0');
  const rule = (fieldCatalog.chapters || {})[ch2];
  if (!rule) return null;
  const catalog = fieldCatalog.fields || {};
  const resolve = (key) => catalog[key] || { key, labelVi: key };
  return {
    chapter: ch2,
    titleVi: rule.titleVi || null,
    source: 'chapter',
    version: fieldCatalog.version || null,
    legalRefs: fieldCatalog.legalRefs || [],
    fields: [
      ...(rule.required || []).map((k) => enrichField(resolve(k), true)),
      ...(rule.recommended || []).map((k) => enrichField(resolve(k), false)),
    ],
  };
}

// Giới hạn độ dài từng trường trước khi dò regex trong daCoTruongTrongMoTa (tránh chậm/ReDoS trên mô tả rác dài).
const TRAN_DA_CO = {
  tenHang: 400,
  moTa: 1200,
  specs: 1200,
  model: 120,
  brand: 120,
  nameZh: 600,
  specsZh: 600,
};

// Regex đại lượng vật lý bắt buộc có SỐ kèm ĐƠN VỊ (không nhận chữ trần "công suất", "điện áp", "tần số"...).
const RE_DAI_LUONG_SO_DON_VI = {
  power: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:[mk]?w|watt|hp|k?va|ma\s*luc)(?![a-z0-9])/i,
  voltage: /(?<![a-z0-9])\d+(?:[.,]\d+)?(?:\s*-\s*\d+(?:[.,]\d+)?)?\s*(?:[mk]?v|vac|vdc|volt)(?![a-z0-9])/i,
  frequency: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:[mk]?hz)(?![a-z0-9])/i,
  flowRate: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:m3\/h|m³\/h|m3\/phut|l\/min|l\/phut|l\/h|l\/s)(?![a-z0-9])/i,
  pressureRating: /(?<![a-z0-9])(?:pn\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*(?:bar|mpa|kpa|psi|kgf\/cm2|kg\/cm2|atm))(?![a-z0-9])/i,
  headPressure: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:m|bar|mpa|kpa)(?![a-z0-9])/i,
  currentRating: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:m?a|ka|amp)(?![a-z0-9])/i,
  coolingCapacity: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:btu(?:\/h)?|hp|[mk]?w|rt|ton)(?![a-z0-9])/i,
  liftCapacity: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:tan|ton|kg|t)(?![a-z0-9])/i,
  liftHeight: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:mm|cm|m)(?![a-z0-9])/i,
  operatingWeight: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:tan|ton|kg|t)(?![a-z0-9])/i,
  rpm: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:rpm|vong\/phut|v\/p)(?![a-z0-9])/i,
  voltagePrimary: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:[mk]?v|vac|vdc)(?![a-z0-9])/i,
  voltageSecondary: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:[mk]?v|vac|vdc)(?![a-z0-9])/i,
  outputVoltage: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:[mk]?v|vac|vdc)(?![a-z0-9])/i,
  capacityAh: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:m?ah|k?wh)(?![a-z0-9])/i,
  thickness: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:mm|cm|um|µm|mil)(?![a-z0-9])/i,
  boreDiameter: /(?<![a-z0-9])(?:(?:ø|phi|fi|dn)\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*(?:mm|cm|inch|"))(?![a-z0-9])/i,
  strokeLength: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:mm|cm|m|inch)(?![a-z0-9])/i,
  pipeDiameter: /(?<![a-z0-9])(?:(?:dn|ø|phi|fi)\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*(?:mm|cm|inch|"))(?![a-z0-9])/i,
  crossSection: /(?<![a-z0-9])(?:\d+(?:[.,]\d+)?\s*(?:mm2|mm²|cm2|awg)|awg\s*\d+)(?![a-z0-9])/i,
  cableLength: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:mm|cm|m|km|ft)(?![a-z0-9])/i,
  volumeMl: /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:ml|l|lit|cc|cm3|m3|m³)(?![a-z0-9])/i,
  doChinhXac: /(?<![a-z0-9])(?:[±+-]\s*)?\d+(?:[.,]\d+)?\s*(?:mm|cm|um|µm|mg|g|kg|do|°c|c|ppm|s|ms)(?![a-z0-9])/i,
};

const TU_KHOA_PHU_DINH_TRUONG = {
  power: ['cong suat'],
  voltage: ['dien ap'],
  frequency: ['tan so'],
  material: ['chat lieu', 'vat lieu'],
  fiberContent: ['thanh phan soi', 'thanh phan vai', 'chat lieu', 'thanh phan'],
  upperMaterial: ['mu giay', 'chat lieu mu', 'phan tren'],
  soleMaterial: ['de giay', 'chat lieu de', 'de'],
  targetGroup: ['doi tuong', 'gioi tinh'],
  polymerType: ['loai nhua', 'chat lieu nhua', 'chat lieu'],
  rubberType: ['loai cao su', 'chat lieu cao su', 'chat lieu'],
  steelGrade: ['mac thep', 'loai thep', 'chat lieu'],
  machineFunction: ['chuc nang may', 'chuc nang'],
};

const RE_VIET_NAM_RAW = /(?<![\p{L}\p{N}])vi[eệ]t\s+nam(?![\p{L}\p{N}])/giu;
const RE_VIET_NAM_FOLDED = /(?<![a-z0-9])viet\s+nam(?![a-z0-9])/gi;

function catChuoi(v, tran) {
  if (v == null) return '';
  return String(v).trim().slice(0, tran);
}

function escapeRe(s) {
  return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function chuanHoaSoDai(s) {
  return String(s || '').replace(/\d{17,}/g, (m) => m.slice(0, 16));
}

function coPhuDinhTruong(folded, key, field) {
  const tuKhoa = new Set(TU_KHOA_PHU_DINH_TRUONG[key] || []);
  const nhan = removeDiacritics(String(field?.labelVi || '').toLowerCase()).replace(/\([^)]*\)/g, '').trim();
  if (nhan && nhan !== key.toLowerCase()) tuKhoa.add(nhan);
  if (!tuKhoa.size) return false;
  const alt = [...tuKhoa].filter(Boolean).sort((a, b) => b.length - a.length).map(escapeRe).join('|');
  const re = new RegExp(`(?<![a-z0-9])(?:chua\\s+(?:ro|biet|co|xac\\s+dinh)|khong\\s+(?:ro|biet))(?:\\s+(?:thong\\s+so|chat\\s+lieu|ve|la))?\\s*[:\\-]?\\s*(?:${alt})(?![a-z0-9])`, 'i');
  return re.test(folded);
}

function khopTruongChoIdentify(field, attrs, hays) {
  const key = field.key;
  if (key === 'dimensions') {
    const kT = attrs?.thongSo;
    const kA = attrs?.attributes;
    const ungVien = [
      attrs?.dimensions, attrs?.kichThuoc, attrs?.kich_thuoc, attrs?.size, attrs?.quyCach,
      ...(kT && typeof kT === 'object' ? [kT.dimensions, kT.kichThuoc, kT.kich_thuoc, kT.size, kT.quyCach] : []),
      ...(kA && typeof kA === 'object' ? [kA.dimensions, kA.kichThuoc, kA.kich_thuoc, kA.size, kA.quyCach] : []),
    ];
    if (ungVien.some(laGiaTriKichThuocHopLe)) return true;
  } else if (attrs[key] != null && String(attrs[key]).trim() !== '') {
    return true;
  }
  const def = registry()[key];
  if (def) {
    for (const a of def.aliases || []) {
      if (attrs[a] != null && String(attrs[a]).trim() !== '') return true;
    }
    for (const sf of def.sourceAttrs || []) {
      if (attrs[sf] != null && String(attrs[sf]).trim() !== '') return true;
    }
  }
  // Lỗi A: có cụm "chưa rõ / chưa biết / không rõ / chưa có" ngay trước tên trường → coi như CHƯA có.
  if (coPhuDinhTruong(hays.folded, key, field)) return false;
  if (hays.zhKeys.has(key) || (def && (def.aliases || []).some((a) => hays.zhKeys.has(a)))) return true;
  // Lỗi B: đại lượng vật lý bắt buộc có SỐ kèm ĐƠN VỊ (không chấp nhận chữ trần).
  if (RE_DAI_LUONG_SO_DON_VI[key]) {
    const reSo = RE_DAI_LUONG_SO_DON_VI[key];
    return reSo.test(hays.raw) || reSo.test(hays.folded);
  }
  // Lỗi C1: xoá cụm "Việt Nam" trước khi dò targetGroup để không dính chữ "nam".
  let rawCheck = hays.raw;
  let foldedCheck = hays.folded;
  if (key === 'targetGroup') {
    rawCheck = rawCheck.replace(RE_VIET_NAM_RAW, ' ');
    foldedCheck = foldedCheck.replace(RE_VIET_NAM_FOLDED, ' ');
  }
  if (def) {
    return isPresent(key, attrs, { raw: rawCheck, folded: foldedCheck, zhKeys: hays.zhKeys });
  }
  for (const pat of field.patterns || []) {
    try {
      // Lỗi C2: mẫu "in" trong machineFunction bắt buộc có ranh giới từ (không dính "linh", "bình", "tính"...).
      if (key === 'machineFunction' && pat === 'in') {
        if (/(?<![\p{L}\p{N}])in(?![\p{L}\p{N}])/iu.test(rawCheck) || /(?<![a-z0-9])in(?![a-z0-9])/i.test(foldedCheck)) return true;
        continue;
      }
      if (new RegExp(pat, 'iu').test(rawCheck) || new RegExp(removeDiacritics(pat), 'i').test(foldedCheck)) return true;
    } catch { /* regex hỏng → bỏ qua */ }
  }
  return false;
}

/**
 * Xác định tất định tập khoá trường khai báo TT39 đã có mặt trong dữ liệu đầu vào
 * (tenHang, moTa, model, brand, specs, nameZh, specsZh).
 * Áp trần độ dài trường + chuẩn hoá chuỗi số dài (tránh ReDoS), chặn phủ định "chưa rõ",
 * đòi số+đơn vị cho đại lượng vật lý, loại "Việt Nam" khi dò targetGroup và siết ranh giới từ "in".
 * @param {Iterable<string>} keys
 * @param {object} attrs
 * @returns {Set<string>}
 */
function daCoTruongTrongMoTa(keys, attrs = {}) {
  const daCo = new Set();
  if (!keys || !attrs || typeof attrs !== 'object') return daCo;
  const catalog = fieldCatalog.fields || {};
  const tenHang = catChuoi(attrs.tenHang, TRAN_DA_CO.tenHang);
  const moTa = catChuoi(attrs.moTa, TRAN_DA_CO.moTa);
  const specs = catChuoi(attrs.specs, TRAN_DA_CO.specs);
  const model = catChuoi(attrs.model, TRAN_DA_CO.model);
  const brand = catChuoi(attrs.brand, TRAN_DA_CO.brand);
  const nameZh = catChuoi(attrs.nameZh, TRAN_DA_CO.nameZh);
  const specsZh = catChuoi(attrs.specsZh, TRAN_DA_CO.specsZh);
  const specsParts = [specs, moTa, model, brand].filter(Boolean);
  const a = {
    ...attrs,
    ...(tenHang ? { tenHang } : { tenHang: '' }),
    ...(moTa ? { moTa } : { moTa: '' }),
    ...(model ? { model } : {}),
    ...(brand ? { brand } : {}),
    ...(nameZh ? { nameZh } : { nameZh: '' }),
    ...(specsZh ? { specsZh } : { specsZh: '' }),
    ...(specsParts.length ? { specs: specsParts.join(' | ') } : { specs: '' }),
    ...(model && attrs.modelNumber == null ? { modelNumber: model } : {}),
  };
  const haysGoc = haystacks({
    ...a,
    tenHang: chuanHoaSoDai(a.tenHang),
    specs: chuanHoaSoDai(a.specs),
    nameZh: chuanHoaSoDai(a.nameZh),
    specsZh: chuanHoaSoDai(a.specsZh),
  });
  if (!haysGoc.zhKeys) haysGoc.zhKeys = presentKeysFromZh(a.nameZh, a.specs, a.specsZh);
  for (const key of keys) {
    const field = catalog[key];
    if (!field) continue;
    if (khopTruongChoIdentify(field, a, haysGoc)) daCo.add(key);
  }
  return daCo;
}

module.exports = { declarationFields, missingStructured, toLookupHs, chapterDeclarationFields, daCoTruongTrongMoTa };
