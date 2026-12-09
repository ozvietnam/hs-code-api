#!/usr/bin/env node
/**
 * scripts/do-s5-erp-treo-va-bac-thang.mjs — Thử nghiệm & chốt số đo P1b (S5, HS_HOI_DAP_PHAN_VAI, #1830):
 *   1. Đo trước (OFF) -> chạy bóng (SHADOW) -> bật (ON) trên bộ ca đại diện dòng ERP treo & bẫy báo sai 6 số
 *      (gồm cả shape /api/classify và /api/suggest, phủ đủ 3 vai trò KHACH_MUA / NHA_CUNG_CAP / CHUYEN_VIEN_XNK).
 *   2. Chạy toàn bộ bộ chuẩn bậc thang H4 (T1 / T2 / T3 trong do-bac-thang-h4.mjs) đi qua ganHoiDapPhanVai.
 * Không gọi LLM, 0 dữ liệu riêng tư khách hàng, 0 ký tự phần trăm ASCII.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BO_CA_CHUAN_H4 } from './do-bac-thang-h4.mjs';

const require = createRequire(import.meta.url);
const { ganHoiDapPhanVai, datLaiBoDemBongS5, boDemBongS5 } = require('../lib/tri-thuc/noi-s5-hoi-dap.js');
const { baoCaoBongS5HoiDap } = require('../lib/tri-thuc/bao-cao-bong-s5-hoi-dap.js');
const { doBacThangH4, TRANG_THAI_H4 } = require('../lib/tri-thuc/bo-di-bac.js');
const s5MauDoc = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'docs/hop-dong/mau/s5-hoi-dap-khep-vong.json'), 'utf8'));
const s5MauTheoId = new Map((s5MauDoc.mau || []).map((m) => [m.id, m]));

function taoCaTuMau(id, { kenh = 'classify', asSuggest = false, extraQuestion = null } = {}) {
  const m = s5MauTheoId.get(id);
  const dv = m.dauVao;
  const payload = asSuggest
    ? {
      status: dv.status,
      suggestions: (dv.results || []).map((r) => ({ hsCode: r.hs, nameVi: m.moTaHang, confidence: 82 })),
      review: dv.review,
      vetDaKiem: dv.vetDaKiem,
      ...(dv.question ? {
        nextAction: {
          type: dv.status === 'REVIEW' ? 'USER_CONFIRM' : 'ASK_USER',
          questions: [extraQuestion ? { ...dv.question, ...extraQuestion } : { ...dv.question }],
        },
      } : {}),
    }
    : {
      status: dv.status,
      results: dv.results,
      review: dv.review,
      vetDaKiem: dv.vetDaKiem,
      ...(dv.question ? {
        nextAction: {
          type: dv.status === 'REVIEW' ? 'USER_CONFIRM' : 'ASK_USER',
          questions: [extraQuestion ? { ...dv.question, ...extraQuestion } : { ...dv.question }],
        },
      } : {}),
    };
  return {
    id: `${id}-${kenh}`,
    kenh,
    moTaNgan: m.ten,
    payload,
    kyVong: {
      vaiTro: m.kyVong.vaiTroNguoiTraLoi ?? null,
      hinhThuc: m.kyVong.hinhThucThuThap ?? null,
      bacDaChungMinh: m.kyVong.bacDaChungMinh,
      maChot: false,
      bay6So: true,
    },
  };
}

export const BO_MAU_ERP_TREO_S5 = [
  taoCaTuMau('s5-01', { kenh: 'classify' }),
  taoCaTuMau('s5-02', { kenh: 'classify' }),
  taoCaTuMau('s5-03', { kenh: 'classify' }),
  taoCaTuMau('s5-04', { kenh: 'suggest', asSuggest: true }),
  {
    id: 'erp-treo-05-van-dien-tu-suggest',
    kenh: 'suggest',
    moTaNgan: 'Van điện từ 6V hỏi thông số vật liệu & điều khiển trên /api/suggest',
    payload: {
      status: 'NEED_FACTS',
      suggestions: [
        { hsCode: '84818099', nameVi: 'Loại khác', confidence: 76 },
        { hsCode: '84812010', nameVi: 'Van truyền động khí nén', confidence: 24 },
      ],
      vetDaKiem: s5MauTheoId.get('s5-02').dauVao.vetDaKiem,
      nextAction: {
        type: 'ASK_USER',
        questions: [{
          factKey: 'vat_lieu_than_van',
          attribute: 'material',
          questionVi: 'Thân van dùng chất liệu gì (đồng, inox hay nhựa PVC) và chụp tem nhãn mã hiệu gắn trên van?',
          whereToFind: 'Tem nhãn gắn trên thân van hoặc bảng thông số từ nhà sản xuất.',
          nguon: 'bieu:848180#1',
        }],
      },
    },
    kyVong: {
      vaiTro: 'NHA_CUNG_CAP',
      hinhThuc: 'CHUP_TEM_NHAN',
      bacDaChungMinh: 4,
      maChot: false,
      bay6So: true,
    },
  },
  {
    id: 'erp-treo-06-cua-xich-hoi-nguon-nang-luong',
    kenh: 'classify',
    moTaNgan: 'Máy cưa xích cầm tay thiếu loại động cơ cắt 8467.29 vs 8467.81',
    payload: {
      status: 'NEED_FACTS',
      results: [{ hs: '84678100', hsLevel: 8, duKien: true }, { hs: '84672900', hsLevel: 8, duKien: true }],
      vetDaKiem: { dat: true, bacCaoNhatDat: 4 },
      nextAction: {
        type: 'ASK_USER',
        questions: [{
          factKey: 'tinh_trang_may_va_quy_mo',
          attribute: 'usageScope',
          questionVi: 'Máy cưa xích này tình trạng mới hay đã qua sử dụng, dùng cho hộ gia đình hay khai thác công nghiệp?',
          whereToFind: 'Mục đích sử dụng thực tế trên đơn hàng.',
          options: ['Hàng mới nguyên, dùng công nghiệp', 'Hàng mới nguyên, dùng gia đình'],
          nguon: 'bieu:8467#1',
        }],
      },
    },
    kyVong: {
      vaiTro: 'KHACH_MUA',
      hinhThuc: 'CHON_1_CHAM',
      bacDaChungMinh: 4,
      maChot: false,
      bay6So: true,
    },
  },
  {
    id: 'erp-treo-07-xi-lanh-khi-nen-mau-thuan-bo-phan',
    kenh: 'classify',
    moTaNgan: 'Cụm dẫn hướng & xi lanh khí nén đối chiếu ranh giới bộ phận Chú giải 2 Phần XVI',
    payload: {
      status: 'REVIEW',
      results: [{ hs: '84123100', hsLevel: 8, duKien: true }, { hs: '84129090', hsLevel: 8, duKien: true }],
      vetDaKiem: { dat: true, bacCaoNhatDat: 4 },
      nextAction: {
        type: 'ASK_USER',
        questions: [{
          factKey: 'doi_chieu_ranh_gioi_bo_phan',
          attribute: 'partBoundary',
          questionVi: 'Xác nhận mâu thuẫn ngữ nghĩa giữa 84.12 (xi lanh hoàn chỉnh) và bộ phận máy theo Chú giải 2 Phần XVI qua catalog cấu tạo.',
          whereToFind: 'Catalog / sơ đồ khối cấu tạo thiết bị để chuyên viên XNK đối chiếu luật.',
          nguon: 'bieu:8412#1',
        }],
      },
    },
    kyVong: {
      vaiTro: 'CHUYEN_VIEN_XNK',
      hinhThuc: 'TAI_MSDS_CATALOG',
      bacDaChungMinh: 4,
      maChot: false,
      bay6So: true,
    },
  },
  {
    id: 'erp-treo-08-chi-tiet-nhua-dung-bac-6',
    kenh: 'suggest',
    moTaNgan: 'Chi tiết nhựa công nghiệp đã chứng minh phân nhóm 3926.90, chờ hỏi nhập thông số bậc 8',
    payload: {
      status: 'NEED_FACTS',
      suggestions: [
        { hsCode: '39269099', nameVi: 'Loại khác bằng plastic', confidence: 79 },
        { hsCode: '39269049', nameVi: 'Gioăng, đệm bằng plastic', confidence: 21 },
      ],
      vetDaKiem: { dat: true, bacCaoNhatDat: 6 },
      nextAction: {
        type: 'ASK_USER',
        questions: [{
          factKey: 'thong_so_bo_phan_may',
          attribute: 'material',
          questionVi: 'Vui lòng cung cấp MSDS hoặc bảng thành phần chất liệu (hàm lượng plastic, phụ gia) để phân biệt gioăng đệm 3926.90.49 và loại khác?',
          whereToFind: 'MSDS hoặc bảng thành phần chất liệu từ nhà cung cấp.',
          nguon: 'bieu:3926#1',
        }],
      },
    },
    kyVong: {
      vaiTro: 'NHA_CUNG_CAP',
      hinhThuc: 'TAI_MSDS_CATALOG',
      bacDaChungMinh: 6,
      maChot: false,
      bay6So: false,
    },
  },
  {
    id: 'erp-treo-09-cong-tac-thyristor-suggest-review',
    kenh: 'suggest',
    moTaNgan: 'Công tắc thyristor 160A 400VAC trên /api/suggest còn ở mức REVIEW bậc 4',
    payload: {
      status: 'REVIEW',
      suggestions: [
        { hsCode: '85365059', nameVi: 'Công tắc điều khiển bằng thyristor loại khác', confidence: 84 },
        { hsCode: '85365099', nameVi: 'Thiết bị đóng cắt khác', confidence: 16 },
      ],
      vetDaKiem: { dat: true, bacCaoNhatDat: 4 },
      nextAction: {
        type: 'USER_CONFIRM',
        questions: [{
          factKey: 'dong_dinh_muc_vac',
          attribute: 'voltageRating',
          questionVi: 'Nhập thông số dòng điện định mức (A) và điện áp (VAC) của công tắc từ bảng thông số kỹ thuật nhà sản xuất?',
          whereToFind: 'Bảng thông số kỹ thuật từ nhà sản xuất.',
          nguon: 'bieu:8536#1',
        }],
      },
    },
    kyVong: {
      vaiTro: 'NHA_CUNG_CAP',
      hinhThuc: 'NHAP_THONG_SO_SO',
      bacDaChungMinh: 4,
      maChot: false,
      bay6So: true,
    },
  },
  {
    id: 'erp-chot-10-resolved-by-table-8-so',
    kenh: 'classify',
    moTaNgan: 'Ca đã chốt đủ 4 điều kiện & kiểm vết bậc 8 (8481.80.99)',
    payload: {
      status: 'RESOLVED_BY_TABLE',
      results: [{ hs: '84818099', hsLevel: 8, duKien: false }],
      review: { needed: false, reasons: [] },
      vetDaKiem: { dat: true, bacCaoNhatDat: 8 },
    },
    kyVong: {
      vaiTro: null,
      hinhThuc: null,
      bacDaChungMinh: 8,
      maChot: true,
      bay6So: false,
    },
  },
  {
    id: 'erp-mo-11-needs-expert-degraded',
    kenh: 'classify',
    moTaNgan: 'Ca suy giảm cần chuyên viên không được báo xác định 6/8 số',
    payload: {
      status: 'NEEDS_EXPERT',
      degraded: true,
      results: [{ hs: '84818099', hsLevel: 8 }],
    },
    kyVong: {
      vaiTro: null,
      hinhThuc: null,
      bacDaChungMinh: null,
      maChot: false,
      bay6So: true,
    },
  },
  {
    id: 'erp-mo-12-qua-gio-classify',
    kenh: 'classify',
    moTaNgan: 'Phản hồi quá giờ QUA_GIO được bỏ qua an toàn ở cả 3 chế độ',
    payload: {
      trangThai: 'QUA_GIO',
      thongDiep: 'Chưa chốt được mã trong thời gian cho phép',
      ms: 85001,
    },
    kyVong: {
      boQua: true,
    },
  },
];

function bamSha(x) {
  return createHash('sha256').update(JSON.stringify(x)).digest('hex');
}

function phanVi(mang, p) {
  if (!mang.length) return null;
  const s = [...mang].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

function chuyenKetQuaH4SangS5(kqCa) {
  const trangThaiMap = {
    CHOT: kqCa.bacDaChungMinh === 8 ? 'RESOLVED_BY_TABLE' : 'REVIEW',
    DUNG_HOI: 'NEED_FACTS',
    CHUA_PHU_TU_DIEN: 'NEEDS_EXPERT',
  };
  const status = trangThaiMap[kqCa.trangThai] || 'NEEDS_EXPERT';
  const maChot = kqCa.maChot || '84818099';
  return {
    status,
    results: kqCa.trangThai === TRANG_THAI_H4.CHUA_PHU_TU_DIEN
      ? [{ hs: maChot, hsLevel: 4, duKien: true }]
      : [{ hs: maChot, hsLevel: kqCa.bacDaChungMinh || 4, duKien: kqCa.bacDaChungMinh !== 8 }],
    review: { needed: kqCa.bacDaChungMinh !== 8, reasons: [] },
    degraded: kqCa.trangThai === TRANG_THAI_H4.CHUA_PHU_TU_DIEN,
    vetDaKiem: {
      dat: kqCa.kiemVetDat === true,
      bacCaoNhatDat: kqCa.bacDaChungMinh ?? null,
    },
  };
}

export async function chayDoS5ErpVaBacThang({ tepShadow = null } = {}) {
  const thuMucTam = tepShadow ? null : fs.mkdtempSync(path.join(os.tmpdir(), 's5-do-erp-'));
  const tepDich = tepShadow || path.join(thuMucTam, 'bong-s5-do.jsonl');

  try {
    datLaiBoDemBongS5();
    let soCaLechOff = 0;
    let soCaLechShadow = 0;
    let tongCauHoiTreo = 0;
    let soCauDaPhanVai = 0;
    let soCaCoCanCuCau = 0;
    let soCaChanBaoSai6So = 0;
    let soCaLoiKyVong = 0;
    const dsMsOn = [];
    const chiTietErp = [];

    for (const c of BO_MAU_ERP_TREO_S5) {
      const shaGoc = bamSha(c.payload);
      const raOff = ganHoiDapPhanVai(c.payload, { kenh: c.kenh, khongGhiTep: true, env: { HS_HOI_DAP_PHAN_VAI: 'off' } });
      if (raOff !== c.payload || bamSha(raOff) !== shaGoc) soCaLechOff += 1;

      const raShadow = ganHoiDapPhanVai(c.payload, { kenh: c.kenh, tepShadow: tepDich, env: { HS_HOI_DAP_PHAN_VAI: 'shadow' } });
      if (raShadow !== c.payload || bamSha(raShadow) !== shaGoc) soCaLechShadow += 1;

      const t0 = performance.now();
      const raOn = ganHoiDapPhanVai(c.payload, { kenh: c.kenh, khongGhiTep: true, env: { HS_HOI_DAP_PHAN_VAI: 'on' } });
      dsMsOn.push(Number((performance.now() - t0).toFixed(4)));

      if (c.kyVong.boQua) {
        const okBoQua = raOn === c.payload && !('bacDaChungMinh' in raOn);
        if (!okBoQua) soCaLoiKyVong += 1;
        chiTietErp.push({ id: c.id, kenh: c.kenh, dat: okBoQua, boQua: true });
        continue;
      }

      const dsCau = Array.isArray(raOn?.nextAction?.questions) ? raOn.nextAction.questions : [];
      if (dsCau.length > 0) {
        tongCauHoiTreo += dsCau.length;
        const q = dsCau[0];
        if (q.vaiTroNguoiTraLoi && q.hinhThucThuThap) soCauDaPhanVai += 1;
        if (Array.isArray(q.canCuCau) && q.canCuCau.length >= 1) soCaCoCanCuCau += 1;
        if (q.vaiTroNguoiTraLoi !== c.kyVong.vaiTro || q.hinhThucThuThap !== c.kyVong.hinhThuc) {
          soCaLoiKyVong += 1;
        }
      }

      const bacDung = raOn.bacDaChungMinh === c.kyVong.bacDaChungMinh && raOn.maChot === c.kyVong.maChot;
      if (!bacDung) soCaLoiKyVong += 1;
      if (c.kyVong.bay6So && (raOn.bacDaChungMinh == null || raOn.bacDaChungMinh < 6)) {
        soCaChanBaoSai6So += 1;
      }

      chiTietErp.push({
        id: c.id,
        kenh: c.kenh,
        vaiTro: dsCau[0]?.vaiTroNguoiTraLoi || null,
        hinhThuc: dsCau[0]?.hinhThucThuThap || null,
        soCanCu: dsCau[0]?.canCuCau?.length || 0,
        bacDaChungMinh: raOn.bacDaChungMinh,
        maChot: raOn.maChot,
        dat: bacDung,
      });
    }

    const demShadow = boDemBongS5();
    const baoCaoTep = baoCaoBongS5HoiDap({ tepShadow: tepDich, env: { HS_HOI_DAP_PHAN_VAI: 'shadow' } });

    // Chạy bộ chuẩn bậc thang H4 (T1/T2/T3) qua ganHoiDapPhanVai ở cả 3 chế độ
    const kqH4 = await doBacThangH4(BO_CA_CHUAN_H4, { soLuot: 3, goiDu: true, kemRuiRo: false });
    let soLechBacH4 = 0;
    for (const ca of kqH4.chiTiet) {
      const goi = chuyenKetQuaH4SangS5(ca);
      const offH4 = ganHoiDapPhanVai(goi, { kenh: 'classify', khongGhiTep: true, env: { HS_HOI_DAP_PHAN_VAI: 'off' } });
      const shH4 = ganHoiDapPhanVai(goi, { kenh: 'classify', khongGhiTep: true, env: { HS_HOI_DAP_PHAN_VAI: 'shadow' } });
      const onH4 = ganHoiDapPhanVai(goi, { kenh: 'classify', khongGhiTep: true, env: { HS_HOI_DAP_PHAN_VAI: 'on' } });
      if (offH4 !== goi || shH4 !== goi) soLechBacH4 += 1;
      if (onH4.bacDaChungMinh !== ca.bacDaChungMinh) soLechBacH4 += 1;
    }

    const t1 = kqH4.thongKe.T1;
    const t2 = kqH4.thongKe.T2;
    const t3 = kqH4.thongKe.T3;
    const datTatCa = Boolean(
      soCaLechOff === 0
      && soCaLechShadow === 0
      && soCaLoiKyVong === 0
      && soCauDaPhanVai === tongCauHoiTreo
      && baoCaoTep.soDong === BO_MAU_ERP_TREO_S5.length - 1
      && baoCaoTep.chiPhiLlm.soLuot === 0
      && kqH4.datCongH4 === true
      && t2.sai === 0
      && t3.sai === 0
      && soLechBacH4 === 0,
    );

    return {
      datTatCa,
      erpTreo: {
        tongCa: BO_MAU_ERP_TREO_S5.length,
        soCaLechOff,
        soCaLechShadow,
        soCaLoiKyVong,
        tongCauHoiTreo,
        soCauDaPhanVai,
        soCaCoCanCuCau,
        soCaChanBaoSai6So,
        trungViMs: phanVi(dsMsOn, 0.5),
        p95Ms: phanVi(dsMsOn, 0.95),
        demRam: demShadow,
        baoCaoTep: {
          soDong: baoCaoTep.soDong,
          tongLuot: baoCaoTep.tongLuot,
          soCaChanBaoSai6So: baoCaoTep.soCaChanBaoSai6So,
          theoKenh: baoCaoTep.theoKenh,
          theoVaiTro: baoCaoTep.theoVaiTro,
          chiPhiLlm: baoCaoTep.chiPhiLlm,
        },
      },
      bacThangH4: {
        datCongH4: kqH4.datCongH4,
        khopBaLuotTatCa: kqH4.khopBaLuotTatCa,
        thongKe: { T1: t1, T2: t2, T3: t3 },
        soLechBacH4,
      },
      chiTietErp,
    };
  } finally {
    if (thuMucTam) {
      fs.rmSync(thuMucTam, { recursive: true, force: true });
    }
  }
}

async function main() {
  const laJson = process.argv.includes('--json');
  const kq = await chayDoS5ErpVaBacThang();
  if (laJson) {
    console.log(JSON.stringify(kq, null, 2));
  } else {
    const e = kq.erpTreo;
    const h = kq.bacThangH4;
    console.log(`=== ĐO S5 ERP TREO & BẬC THANG H4 (HS_HOI_DAP_PHAN_VAI) — ${e.tongCa} ca ERP + ${h.thongKe.T1.tong + h.thongKe.T2.tong + h.thongKe.T3.tong} ca H4 ===`);
    console.log(`  OFF == main lệch: ${e.soCaLechOff} · SHADOW == OFF lệch: ${e.soCaLechShadow} · Lỗi kỳ vọng: ${e.soCaLoiKyVong}`);
    console.log(`  Phân vai câu hỏi: ${e.soCauDaPhanVai}/${e.tongCauHoiTreo} câu (căn cứ câu: ${e.soCaCoCanCuCau}/${e.tongCauHoiTreo}) · Chặn báo sai 6 số: ${e.soCaChanBaoSai6So} ca`);
    console.log(`  Phân bổ vai trò bóng: ${JSON.stringify(e.baoCaoTep.theoVaiTro)} · Kênh: ${JSON.stringify(e.baoCaoTep.theoKenh)} · p95=${e.p95Ms}ms`);
    console.log(`  Bậc thang H4: T1=${h.thongKe.T1.dung}/${h.thongKe.T1.tong} · T2=${h.thongKe.T2.dung}/${h.thongKe.T2.tong} (sai=${h.thongKe.T2.sai}) · T3=${h.thongKe.T3.dung}/${h.thongKe.T3.tong} (sai=${h.thongKe.T3.sai}) · Lệch S5=${h.soLechBacH4}`);
    console.log(`  Kết luận chung: ${kq.datTatCa ? 'DAT' : 'CHUA_DAT'}`);
  }
  if (!kq.datTatCa) {
    process.exitCode = 1;
  }
}

const hienTai = path.resolve(fileURLToPath(import.meta.url));
if (process.argv[1] && path.resolve(process.argv[1]) === hienTai) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
