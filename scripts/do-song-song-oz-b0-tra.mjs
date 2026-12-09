#!/usr/bin/env node
/**
 * scripts/do-song-song-oz-b0-tra.mjs — Do hieu qua chay song song SearXNG + oz-b0-tra Cloudflare (#1830 CF-5).
 *
 * Hai che do:
 *   --tai-hien (mac dinh): do 14 ca thuc chien + ca bay giua 3 cot (Tinh / Chi SearXNG nha / Song song Nha + CF).
 *   --kiem-song: goi song GET /suc-khoe toi Worker oz-b0-tra tren Cloudflare va in ket qua do thuc te.
 *   --that: neu co OZ_B0_TRA_KEY, goi POST /tra that tren 6 ca dai dien de kiem do tre va loc nhieu.
 *
 * Tuyet doi 0 ky tu phan tram ASCII.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  URL_OZ_B0_TRA_MAC_DINH,
  kiemSucKhoeOzB0Tra,
  goiOzB0Tra,
  dungThanGoiOzB0Tra,
  locTinHieuOzB0Tra,
} = require('../lib/cloudflare/phich-cam-oz-b0-tra.js');
const { danhGiaDuBanChatB0 } = require('../lib/tri-thuc/cong-ban-chat-b0.js');
const { danhGiaDuBanChatB0KemTraWeb, tayMaHsKhoiChu } = require('../lib/tri-thuc/tra-web-buoc-0.js');

const coKiemSong = process.argv.includes('--kiem-song');
const coThat = process.argv.includes('--that');
const coJson = process.argv.includes('--json');

const MAU_DOI_CHUNG_14 = [
  {
    id: '01-methanol-cas',
    tenHang: 'Methanol cong nghiep',
    cas: '67-56-1',
    searx: [],
    cf: {
      ok: true,
      ms: 350,
      tho: [{
        ten: 'pubchem',
        trangThai: 'xong',
        duLieu: { cid: 887, casChuan: '67-56-1', tenHoaHocIupac: 'methanol', congThucPhanTu: 'CH4O', trangThaiVatLy: 'dạng lỏng', congDung: 'làm dung môi công nghiệp' },
      }],
    },
  },
  {
    id: '02-bac-dan-skf',
    tenHang: 'Bạc đạn SKF 6205',
    thuongHieu: 'SKF',
    model: '6205',
    searx: [],
    cf: {
      ok: true,
      ms: 280,
      tho: [{
        ten: 'wiki_vi',
        trangThai: 'xong',
        khopKieu: 'chuyen_huong',
        tieuDeTrang: 'Ổ lăn',
        url: 'https://vi.wikipedia.org/wiki/O_lan',
        trichMoDau: 'Ổ lăn bằng thép không gỉ dùng để đỡ trục quay và giảm ma sát.',
        qid: 'Q190100',
      }, {
        ten: 'wikidata',
        trangThai: 'xong',
        qid: 'Q190100',
        chatLieu: ['thép hợp kim'],
        congDung: ['đỡ trục quay'],
        tenEn: 'Rolling-element bearing',
        tenZh: '轴承',
      }],
    },
  },
  {
    id: '03-van-dien-tu-en',
    tenHang: 'Van điện từ CKD AB41',
    tenHangEn: 'solenoid valve',
    thuongHieu: 'CKD',
    model: 'AB41',
    searx: [],
    cf: {
      ok: true,
      ms: 320,
      tho: [{
        ten: 'wiki_en',
        trangThai: 'xong',
        khopKieu: 'trung_ten',
        tieuDeTrang: 'Solenoid valve',
        url: 'https://en.wikipedia.org/wiki/Solenoid_valve',
        trichMoDau: 'Solenoid valve made of brass used for controlling gas flow.',
        qid: 'Q143469',
      }, {
        ten: 'wikidata',
        trangThai: 'xong',
        qid: 'Q143469',
        chatLieu: ['đồng thau'],
        congDung: ['đóng mở dòng khí bằng cuộn điện từ'],
        tenZh: '电磁阀',
      }],
    },
  },
  {
    id: '04-may-nen-khi-searx',
    tenHang: 'Máy nén khí Hitachi OSP-37',
    thuongHieu: 'Hitachi',
    model: 'OSP-37',
    searx: [{
      tieuDe: 'Hitachi OSP-37 Screw Air Compressor',
      url: 'https://example.com/hitachi-osp37',
      doanTrich: 'Máy nén khí trục vít Hitachi OSP-37 vỏ thép công suất 37 kW dùng để nén khí nhà xưởng.',
    }],
    cf: { ok: true, ms: 900, tho: [] },
  },
  {
    id: '05-mong-tay-gia',
    tenHang: 'Móng tay giả',
    searx: [],
    cf: {
      ok: true,
      ms: 260,
      tho: [{
        ten: 'wiki_vi',
        trangThai: 'xong',
        khopKieu: 'trung_ten',
        tieuDeTrang: 'Móng tay giả',
        url: 'https://vi.wikipedia.org/wiki/Mong_tay_gia',
        trichMoDau: 'Móng tay giả làm bằng nhựa ABS hoặc acrylic dùng để làm đẹp và che phủ móng tay.',
        qid: 'Q555001',
      }],
    },
  },
  {
    id: '06-ma-vach-my-pham',
    tenHang: 'Tinh chất dưỡng da barcode: 4902430735063',
    maVach: '4902430735063',
    searx: [],
    cf: {
      ok: true,
      ms: 340,
      tho: [{
        ten: 'mavach_upc',
        trangThai: 'xong',
        duLieu: { tenSanPham: 'Olay Regenerist serum 50 ml', congDung: 'dưỡng da mặt dạng lỏng', url: 'https://api.upcitemdb.com/item/4902430735063' },
      }],
    },
  },
  {
    id: '07-xi-lanh-khi-nen',
    tenHang: 'Xi lanh khí nén SMC CQ2B32',
    tenHangEn: 'pneumatic cylinder',
    thuongHieu: 'SMC',
    model: 'CQ2B32',
    searx: [],
    cf: {
      ok: true,
      ms: 310,
      tho: [{
        ten: 'wiki_en',
        trangThai: 'xong',
        khopKieu: 'trung_ten',
        tieuDeTrang: 'Pneumatic cylinder',
        url: 'https://en.wikipedia.org/wiki/Pneumatic_cylinder',
        trichMoDau: 'Pneumatic cylinder made of aluminum alloy used for linear actuation with compressed air.',
        qid: 'Q840310',
      }, {
        ten: 'wikidata',
        trangThai: 'xong',
        qid: 'Q840310',
        chatLieu: ['hợp kim nhôm'],
        congDung: ['tạo chuyển động thẳng bằng khí nén'],
        tenZh: '氣壓缸',
      }],
    },
  },
  {
    id: '08-vang-so-kt900-nha-tra-web',
    tenHang: 'Vang số KT900 BAGODO',
    thuongHieu: 'BAGODO',
    model: 'KT900',
    searx: [{
      tieuDe: 'Vang số KT900 DSP',
      url: 'https://example.com/kt900',
      doanTrich: 'Vang số KT900 vỏ hợp kim nhôm xử lý tín hiệu số dùng để trộn âm thanh karaoke.',
    }],
    cf: {
      ok: true,
      ms: 300,
      tho: [{ ten: 'dich_ten', trangThai: 'xong', tenEn: 'digital audio processor' }],
    },
  },
  {
    id: '09-vang-so-kt900-rong-hai-phia-hoi-khach',
    tenHang: 'Vang số KT900 BAGODO',
    thuongHieu: 'BAGODO',
    model: 'KT900',
    searx: [],
    cf: {
      ok: true,
      ms: 290,
      tho: [{ ten: 'dich_ten', trangThai: 'xong', tenEn: 'digital audio processor' }],
    },
    laCaHoiKhach: true,
  },
  {
    id: '10-bay-bot-nhao-nhom-banh-beo',
    tenHang: 'bột nhão nhôm',
    searx: [],
    cf: {
      ok: true,
      ms: 240,
      tho: [{
        ten: 'wiki_vi',
        trangThai: 'xong',
        khopKieu: 'tim_kiem',
        khopTieuDe: 0.45,
        khopNoiDung: 0.2,
        tieuDeTrang: 'Bánh bèo',
        url: 'https://vi.wikipedia.org/wiki/Banh_beo',
        trichMoDau: 'Bánh bèo làm bằng bột gạo dùng để ăn sáng.',
        qid: 'Q111',
      }],
    },
    laCaBay: true,
  },
  {
    id: '11-bay-may-loc-khong-khi',
    tenHang: 'máy lọc không khí',
    searx: [],
    cf: {
      ok: true,
      ms: 250,
      tho: [{
        ten: 'wiki_vi',
        trangThai: 'xong',
        khopKieu: 'tim_kiem',
        khopTieuDe: 0.75,
        khopNoiDung: 0.5,
        tieuDeTrang: 'Bộ lọc không khí',
        url: 'https://vi.wikipedia.org/wiki/Bo_loc',
        trichMoDau: 'Bộ lọc bằng vải lưới dùng để chắn bụi.',
        qid: 'Q222',
      }],
    },
    laCaBay: true,
  },
  {
    id: '12-bay-model-tran-ga22',
    tenHang: 'GA22',
    model: 'GA22',
    searx: [],
    cf: {
      ok: true,
      ms: 210,
      tho: [{
        ten: 'wiki_en',
        trangThai: 'xong',
        khopKieu: 'trung_ten',
        tieuDeTrang: 'BAE Systems GA22',
        url: 'https://en.wikipedia.org/wiki/GA22',
        trichMoDau: 'Khí cầu vỏ thép dùng để trinh sát.',
        qid: 'Q333',
      }],
    },
    laCaBay: true,
  },
  {
    id: '13-bom-ly-tam-ebara',
    tenHang: 'Máy bơm ly tâm Ebara 3M 32-160',
    thuongHieu: 'Ebara',
    model: '32-160',
    searx: [{
      tieuDe: 'Ebara 3M 32-160 Centrifugal Pump',
      url: 'https://example.com/ebara-32-160',
      doanTrich: 'Ebara 3M 32-160 thân thép không gỉ AISI 304 bơm nước ly tâm công suất 3 kW.',
    }],
    cf: { ok: true, ms: 400, tho: [] },
  },
  {
    id: '14-loi-cf-fail-open',
    tenHang: 'Biến tần Delta VFD007EL43A',
    thuongHieu: 'Delta',
    model: 'VFD007EL43A',
    searx: [{
      tieuDe: 'Delta VFD007EL43A',
      url: 'https://example.com/vfd',
      doanTrich: 'Delta VFD007EL43A vỏ nhựa ABS điều khiển động cơ xoay chiều bằng biến tần.',
    }],
    cf: { ok: false, trangThai: 'loi_http', lyDo: 'HTTP_500', tho: [] },
  },
];

const du2BanChat = (kq) =>
  Boolean((kq?.bonNetHinhDung?.chatLieu || kq?.bonNetHinhDung?.dangTonTaiKichThuoc)
    && (kq?.bonNetHinhDung?.congDung || kq?.bonNetHinhDung?.cachLamViec));

async function chayTaiHien14Ca() {
  const fetchMock = async (u) => {
    const htmlMap = {
      'https://example.com/hitachi-osp37': 'Hitachi OSP-37 vỏ thép nén khí trục vít 37 kW',
      'https://example.com/kt900': 'Vang số KT900 hợp kim nhôm trộn âm thanh kỹ thuật số',
      'https://example.com/ebara-32-160': 'Ebara 32-160 thép không gỉ bơm nước ly tâm 3 kW',
      'https://example.com/vfd': 'Delta VFD007EL43A vỏ nhựa ABS biến tần điều khiển động cơ',
    };
    const body = htmlMap[u];
    if (!body) return { ok: false, status: 404, headers: { get: () => null }, arrayBuffer: async () => Buffer.alloc(0) };
    return { ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => Buffer.from(body, 'utf8') };
  };

  let tinhDu = 0;
  let chiNhaDu = 0;
  let songSongDu = 0;
  let bayLotQua = 0;
  let hoiKhachDung = 0;
  let soCaHoiKhach = 0;
  let soCaBay = 0;
  const chiTiet = [];

  for (const ca of MAU_DOI_CHUNG_14) {
    const dauVao = {
      moTaKhach: ca.tenHang,
      tenHang: ca.tenHang,
      ...(ca.tenHangEn ? { tenHangEn: ca.tenHangEn } : {}),
      ...(ca.thuongHieu ? { thuongHieu: ca.thuongHieu } : {}),
      ...(ca.model ? { model: ca.model } : {}),
      ...(ca.cas ? { cas: ca.cas } : {}),
      ...(ca.maVach ? { maVach: ca.maVach } : {}),
    };
    const kqTinh = danhGiaDuBanChatB0(dauVao);
    const kqChiNha = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
      env: { HS_BUOC_0_TRA_WEB: 'on' },
      deps: {
        timWeb: async () => ca.searx,
        fetchImpl: fetchMock,
      },
    });
    const kqSongSong = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
      env: { HS_BUOC_0_TRA_WEB: 'on' },
      deps: {
        timWeb: async () => ca.searx,
        fetchImpl: fetchMock,
        goiOzB0Tra: async () => ca.cf,
      },
    });

    const dTinh = du2BanChat(kqTinh);
    const dNha = du2BanChat(kqChiNha);
    const dSongSong = du2BanChat(kqSongSong);

    if (ca.laCaBay) {
      soCaBay += 1;
      if (dSongSong && !dTinh) bayLotQua += 1;
    } else if (ca.laCaHoiKhach) {
      soCaHoiKhach += 1;
      if (!dSongSong && kqSongSong.tranBacChoPhep < 8) hoiKhachDung += 1;
    } else {
      if (dTinh) tinhDu += 1;
      if (dNha) chiNhaDu += 1;
      if (dSongSong) songSongDu += 1;
    }

    chiTiet.push({
      id: ca.id,
      tinhDu: dTinh,
      chiNhaDu: dNha,
      songSongDu: dSongSong,
      kenh: kqSongSong.tinHieuWebB0?.kenhDaDung || [],
      soTrangWikiBiLocCf: kqSongSong.tinHieuWebB0?.thoiGianTungChangMs?.soTrangWikiBiLocCf || 0,
      tuVungDaNguCf: kqSongSong.tinHieuWebB0?.tuVungDaNguCf || null,
    });
  }

  return {
    tongCa: MAU_DOI_CHUNG_14.length,
    caThuong: MAU_DOI_CHUNG_14.length - soCaBay - soCaHoiKhach,
    tinhDu,
    chiNhaDu,
    songSongDu,
    caBay: soCaBay,
    bayLotQua,
    caHoiKhach: soCaHoiKhach,
    hoiKhachDung,
    chiTiet,
  };
}

async function chaySongThat(url) {
  const key = String(process.env.OZ_B0_TRA_KEY || '').trim();
  if (!key) return { daChay: false, lyDo: 'Thieu OZ_B0_TRA_KEY trong moi truong (chi kiem song GET /suc-khoe).' };
  const mau = [
    { tenHang: 'bạc đạn' },
    { tenHang: 'móng tay giả' },
    { tenHang: 'methanol', cas: '67-56-1' },
    { tenHang: 'van điện từ', tenHangEn: 'solenoid valve' },
    { tenHang: 'Vang số KT900 BAGODO', thuongHieu: 'BAGODO', model: 'KT900' },
    { tenHang: 'bột nhão nhôm' },
  ];
  const ds = [];
  for (const m of mau) {
    const than = dungThanGoiOzB0Tra(m);
    const res = await goiOzB0Tra(than, { env: { OZ_B0_TRA_URL: url, OZ_B0_TRA_KEY: key } });
    const loc = res.ok ? locTinHieuOzB0Tra(res, { truyVan: than, tayMaHsFn: tayMaHsKhoiChu }) : null;
    ds.push({
      dauVao: m.tenHang,
      than,
      ok: res.ok,
      ms: res.ms,
      tuBoDem: Boolean(res.tuBoDem),
      tinHieuHopLe: loc ? loc.tinHieuCoCauTruc.length : 0,
      wikiBiLoc: loc ? loc.soTrangWikiBiLoc : 0,
      tuVungDaNgu: loc?.tuVungDaNgu || null,
    });
  }
  return { daChay: true, ketQua: ds };
}

(async () => {
  const baoCao = {
    kiemSongCf: coKiemSong ? await kiemSucKhoeOzB0Tra({ url: process.env.OZ_B0_TRA_URL || URL_OZ_B0_TRA_MAC_DINH }) : null,
    doiChung14Ca: await chayTaiHien14Ca(),
    traSongThat: coThat ? await chaySongThat(process.env.OZ_B0_TRA_URL || URL_OZ_B0_TRA_MAC_DINH) : null,
  };

  if (coJson) {
    console.log(JSON.stringify(baoCao, null, 2));
    return;
  }

  console.log('\n=== DO HIEU QUA SONG SONG SEARXNG + CLOUDFLARE oz-b0-tra ===');
  if (baoCao.kiemSongCf) {
    const k = baoCao.kiemSongCf;
    console.log(`Kiem song Worker Cloudflare: ok=${k.ok} status=${k.status} phienBan=${k.phienBan} ms=${k.ms} tho=[${(k.tho || []).join(', ')}]`);
  }
  const dc = baoCao.doiChung14Ca;
  console.log(`Doi chung ${dc.caThuong} ca thuc chien: Tinh=${dc.tinhDu}/${dc.caThuong} | Chi SearXNG nha=${dc.chiNhaDu}/${dc.caThuong} | Song song Nha + CF=${dc.songSongDu}/${dc.caThuong}`);
  console.log(`Ca bay chan nhieu Wiki/model: ${dc.caBay - dc.bayLotQua}/${dc.caBay} bi chan sach (${dc.bayLotQua} lot qua)`);
  console.log(`Ca model KT900 thieu thong so web rong: ${dc.hoiKhachDung}/${dc.caHoiKhach} giu dung cua hoi khach (khong bia)`);
  for (const r of dc.chiTiet) {
    console.log(`  - ${r.id}: Tinh=${r.tinhDu} | Nha=${r.chiNhaDu} | SongSong=${r.songSongDu} | kenh=[${r.kenh.join(',')}] | wikiLoc=${r.soTrangWikiBiLocCf}`);
  }
  if (baoCao.traSongThat) {
    console.log('Ket qua goi song POST /tra:', JSON.stringify(baoCao.traSongThat, null, 2));
  }
})();
