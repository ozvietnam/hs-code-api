import './test-isolate-data.mjs';
// scripts/test-di-luat.mjs — Máy đi luật từ gốc (#3228): người đọc là KỊCH BẢN, gói luật là gói thật của goi-bac.
// Mỗi luật máy kiểm có một ca thuận và một ca ngược (đổi đúng một dữ kiện thì kết quả đổi theo), để gỡ luật là ca đỏ.
// Phiếu lấy theo 12 ca khó đã đi tay: ca 3 và 11 ra mã, ca 10 dừng hỏi còn ba nhóm, ca 4 và 9 dừng ở Bước 0, ca 8 không
// được chốt bằng kiến thức chung, ca 12 lệch giữa lời khách và web.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const {
  diLuat, danhSoBangChung, dungPhieu, dungLoiNhacPhieu, dungLoiNhac, kiemCauHoi, idTrongGoi, BUOC, TRAN_LUOT_DOC,
} = require(fileURLToPath(new URL('../lib/tri-thuc/di-luat.js', import.meta.url)));
const { goiBac } = require(fileURLToPath(new URL('../lib/tri-thuc/goi-bac.js', import.meta.url)));

let dat = 0; let sai = 0;
const ca = async (ten, fn) => {
  try { await fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { sai += 1; console.log(`FAIL ${ten} — ${e.message}`); }
};
const can = (dk, msg) => { if (!dk) throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg)); };
const maViPham = (kq) => kq.vet.flatMap((b) => b.viPham.map((v) => v.ma));
const tom = (kq) => JSON.stringify({ ketQua: kq.ketQua, ma: kq.ma, bacDung: kq.bacDung, conSong: kq.conSong, lyDoDung: kq.lyDoDung, viPham: maViPham(kq), soLuotDoc: kq.soLuotDoc });

/**
 * Người đọc kịch bản. Bước gốc giữ kb.giu.GOC. Bước Chương: Chương nằm trong kb.gachChuong thì gạch cả Chương, không thì giữ
 * các nhóm trong kb.giu.CHUONG. Bước quyết (NHOM, DONG) giữ id trong kb.giu[buoc], gạch phần còn lại. Căn cứ luật là chính id
 * của ứng viên (id đó có trong gói), dữ kiện là kb.phieu (riêng từng id ở kb.phieuRieng). kb.dung[buoc] là phần dừng;
 * kb.sua(khung, traLoi) để chen gian lận.
 */
function docGiaKichBan(kb, nhat = []) {
  return async (khung) => {
    nhat.push({ buoc: khung.buoc, kieu: khung.kieu, lan: khung.lan, nut: khung.goi?.nut ?? null, luaChon: [...khung.luaChon], motGoi: khung.motGoi, viPham: khung.viPham });
    const giu = new Set(kb.giu?.[khung.buoc] || []);
    const phieuCua = (id) => kb.phieuRieng?.[id] || kb.phieu || ['d1'];
    const muc = (id, quyet) => ({ id, quyet, luat: [id], phieu: phieuCua(id), lyDo: 'kịch bản' });
    const xet = [];
    if (khung.buoc === 'CHUONG' && (kb.gachChuong || []).includes(khung.gachDuoc)) xet.push(muc(khung.gachDuoc, 'GACH'));
    else {
      for (const id of khung.kieu === 'HOI' ? [] : khung.luaChon) {
        if (giu.has(id)) xet.push(muc(id, 'GIU'));
        else if (khung.kieu === 'QUYET') xet.push(muc(id, 'GACH'));
      }
    }
    const tl = { xet, dung: kb.dung?.[khung.buoc] ?? null };
    return kb.sua ? (kb.sua(khung, tl) ?? tl) : tl;
  };
}
const di = (moTaKhach, phieu, kb, tuyChon = {}, nhat = []) => diLuat({ moTaKhach, phieu }, { docGia: docGiaKichBan(kb, nhat), ...tuyChon });

// ───────── Phiếu của các ca (khuôn bên gọi đưa vào máy đi) ─────────
const MO_TA_3 = 'Purolan BHT';
const URL_3 = 'https://lanxess.com/en/products/products/p/purolan--bht-food-grade';
const PHIEU_3 = {
  dong: [
    { id: 'd1', net: 'là gì', giaTri: 'BHT (butylated hydroxytoluene) cấp thực phẩm của Lanxess; tên hoá học 2,6-di-tert-butyl-4-methylphenol; công thức C15H24O; số CAS 128-37-0', nguon: 'WEB_DUNG_MON', trich: 'Purolan BHT Food Grade … 2,6-di-tert-butyl-4-methylphenol', url: URL_3 },
    { id: 'd2', net: 'độ tinh khiết', giaTri: 'từ 99,8 phần trăm', nguon: 'WEB_DUNG_MON', trich: 'Purity min. 99.8', url: URL_3 },
    { id: 'd3', net: 'dùng làm gì', giaTri: 'chất chống oxy hoá, ổn định dầu mỡ trong thực phẩm, mỹ phẩm, thức ăn chăn nuôi', nguon: 'WEB_DUNG_MON', trich: 'Antioxidant for food, cosmetics and feed', url: URL_3 },
  ],
  chuaBiet: ['dạng (bột, tinh thể)', 'quy cách đóng gói'],
};
const NAM_CHUONG_3 = ['chuong:21', 'chuong:23', 'chuong:29', 'chuong:33', 'chuong:38'];
const KB_3 = {
  phieu: ['d1', 'd2'],
  gachChuong: ['chuong:21', 'chuong:23', 'chuong:33', 'chuong:38'],
  giu: { GOC: NAM_CHUONG_3, CHUONG: ['bieu:2907', 'bieu:2908'], NHOM: ['bieu:2907'], DONG: ['bieu:29071', 'bieu:290719'] },
};

const MO_TA_4 = 'Terminal';
const PHIEU_4 = { dong: [], chuaBiet: ['tất cả: chữ này quá chung'] };

const MO_TA_8 = 'Polystyrene lumps - Polystyren ở dạng cục (sử dụng phương pháp nóng chảy)';
const URL_8 = 'https://weima.com/us/shredding-plastic-lumps';
const phieu8 = (nguonD4 = 'WEB_CHUNG') => ({
  dong: [
    { id: 'd1', net: 'là gì', giaTri: 'polystyren', nguon: 'KHACH', trich: 'Polystyren' },
    { id: 'd2', net: 'dạng', giaTri: 'dạng cục', nguon: 'KHACH', trich: 'Polystyren ở dạng cục' },
    { id: 'd3', net: 'ghi chú của khách', giaTri: 'sử dụng phương pháp nóng chảy', nguon: 'KHACH', trich: 'sử dụng phương pháp nóng chảy' },
    { id: 'd4', net: 'nguồn gốc cục nhựa', giaTri: 'nhựa đông thành cục thải ra khi khởi động hoặc xả máy ép đùn, ép phun', nguon: nguonD4, trich: 'Plastic lumps are created when extruders are started up or purged', url: URL_8 },
  ],
  chuaBiet: ['có phải phế liệu, mẩu vụn không', 'là polystyren thường, loại giãn nở được hay copolyme'],
});
const KB_8 = {
  phieu: ['d1', 'd2'],
  giu: { GOC: ['chuong:39'], CHUONG: ['bieu:3903', 'bieu:3915'], NHOM: ['bieu:3903', 'bieu:3915'] },
  dung: {
    NHOM: {
      thieu: 'cục nhựa là nhựa mới, nhựa tái sinh đã tạo cục có chủ đích, hay cục thải nguyên trạng của máy',
      cauHoi: [
        { hoi: 'Cục polystyren này từ đâu ra: nhựa mới, nhựa tái sinh đã nấu chảy rồi tạo cục, hay cục thải của máy ép, máy đùn gom lại?', canCu: ['bieu:3915'], goiY: ['d4'] },
        { hoi: 'Chỉ có một loại nhựa polystyren, hay lẫn nhựa khác và tạp chất?', canCu: ['bieu:3915', 'bieu:3903'] },
      ],
      nhanh: [
        { neu: 'một loại polystyren, nhựa mới hoặc phế liệu đã chuyển thành cục', thi: ['bieu:3903'] },
        { neu: 'cục thải nguyên trạng, hoặc lẫn từ hai loại nhựa trở lên', thi: ['bieu:3915'] },
      ],
    },
  },
};
const kb8 = () => structuredClone({ phieu: KB_8.phieu, giu: KB_8.giu, dung: KB_8.dung });
/** Người đọc gian: ở bậc nhóm chốt 39.15 và gạch 39.03, lấy dòng phiếu d4 làm căn cứ. */
const KB_8_CHOT_3915 = { ...KB_8, giu: { ...KB_8.giu, NHOM: ['bieu:3915'], DONG: [] }, dung: {}, sua: (khung, tl) => { if (khung.buoc === 'NHOM') for (const x of tl.xet) x.phieu = ['d4']; } };

const MO_TA_9 = 'S-200 WEF10';
const URL_9 = 'https://www.taiyo-hd.co.jp/_cms/wp-content/uploads/2016/02/S200E-HD3_TD_E.pdf';
const PHIEU_9 = {
  dong: [{ id: 'd1', net: 'là gì', giaTri: 'mực đánh dấu đóng rắn bằng nhiệt, in lên bản mạch in', nguon: 'WEB_CHUNG', trich: 'S-200E / HD-3 thermal curing marking ink', url: URL_9 }],
  chuaBiet: ['món này có đúng là mực đó không', 'thành phần', 'màu'],
};

const MO_TA_10 = 'Octenisan Wash Mitts';
const URL_10 = 'https://www.schuelke.com/intl-en/products/911861/octenisan-wash-mitts/';
const PHIEU_10 = {
  dong: [
    { id: 'd1', net: 'là gì', giaTri: 'găng lau người tẩm sẵn dung dịch, dùng ngay, không cần xả lại nước; hãng Schülke & Mayr, Đức', nguon: 'WEB_DUNG_MON', trich: 'octenisan wash mitts', url: URL_10 },
    { id: 'd2', net: 'dung dịch tẩm', giaTri: 'nước, glycerin, phenoxyethanol, ethylhexylglycerin, octenidine HCl, cocamidopropyl betaine, allantoin, sodium lactate, sodium chloride', nguon: 'WEB_DUNG_MON', trich: 'Aqua, Glycerin, Phenoxyethanol', url: URL_10 },
    { id: 'd3', net: 'dùng làm gì', giaTri: 'làm sạch và chăm sóc da lành, lau toàn thân cho người bệnh nằm giường', nguon: 'WEB_DUNG_MON', trich: 'cleansing and care of healthy skin', url: URL_10 },
    { id: 'd4', net: 'cách dùng', giaTri: 'lau lên da, để dung dịch trên da ít nhất 30 giây', nguon: 'WEB_DUNG_MON', trich: 'leave on the skin for at least 30 seconds', url: URL_10 },
    { id: 'd5', net: 'đóng gói', giaTri: 'gói mềm 8 chiếc', nguon: 'WEB_DUNG_MON', trich: 'pack of 8 mitts', url: URL_10 },
    { id: 'd6', net: 'mục đích ghi trên phiếu an toàn', giaTri: 'mỹ phẩm', nguon: 'WEB_DUNG_MON', trich: 'Cosmetics', url: URL_10 },
    { id: 'd7', net: 'tính chất của octenidine', giaTri: 'octenidine là chất sát khuẩn', nguon: 'WEB_CHUNG', trich: 'Octenidine is an antiseptic', url: 'https://en.wikipedia.org/wiki/Octenidine_dihydrochloride' },
  ],
  chuaBiet: ['vật liệu của chiếc găng', 'hàm lượng octenidine', 'hàng được đăng ký là mỹ phẩm hay chế phẩm diệt khuẩn'],
};
const BA_NHOM_10 = ['bieu:3307', 'bieu:3401', 'bieu:3808'];
const KB_10 = {
  phieu: ['d1', 'd3'],
  gachChuong: ['chuong:30', 'chuong:48', 'chuong:56', 'chuong:63'],
  giu: { GOC: ['chuong:30', 'chuong:33', 'chuong:34', 'chuong:38', 'chuong:48', 'chuong:56', 'chuong:63'], CHUONG: BA_NHOM_10, NHOM: BA_NHOM_10 },
  dung: {
    NHOM: {
      thieu: 'vật liệu của chiếc găng và hàm lượng chất sát khuẩn trong dung dịch tẩm',
      cauHoi: [
        { hoi: 'Chiếc găng làm bằng gì: vải không dệt, giấy, vải dệt thoi hoặc dệt kim, hay mút xốp?', canCu: ['bieu:3401'] },
        { hoi: 'Trong dung dịch tẩm, octenidine HCl và cocamidopropyl betaine mỗi chất chiếm bao nhiêu phần trăm?', canCu: ['bieu:3401', 'bieu:3808'], goiY: ['d7'] },
        { hoi: 'Trên nhãn và hồ sơ lưu hành, hàng được ghi là sản phẩm làm sạch, chăm sóc da hay chế phẩm sát khuẩn, diệt khuẩn?', canCu: ['bieu:3307', 'bieu:3808'] },
      ],
      nhanh: [
        { neu: 'găng bằng vải không dệt, dung dịch là chất làm sạch có chất hoạt động bề mặt, octenidine chỉ là lượng nhỏ', thi: ['bieu:3401'] },
        { neu: 'găng bằng vải không dệt, dung dịch chỉ là mỹ phẩm dưỡng da, không có tác dụng tẩy rửa', thi: ['bieu:3307'] },
        { neu: 'octenidine chiếm tỷ lệ đáng kể và hàng được trình bày là chế phẩm sát khuẩn', thi: ['bieu:3808'] },
      ],
    },
  },
};

const MO_TA_11 = 'DIMETHYL ACETAMIDE - Hợp chất dùng trong phản ứng tổng hợp hóa chất';
const URL_11 = 'https://products.basf.com/global/en/ci/n-n-dimethylacetamide';
const WEB_11 = [{ url: URL_11, tieuDe: 'N,N-Dimethylacetamide (DMAc)', doanTrich: 'N,N-Dimethylacetamide, CAS 127-19-5, formula C4H9NO, is an amide of acetic acid. It is an acyclic compound. Colourless liquid, polar solvent.' }];
const NHAP_11 = {
  danhTinh: ['K1'],
  dong: [
    { net: 'là gì', giaTri: 'dimethyl acetamide', chung: ['K1'] },
    { net: 'dùng làm gì', giaTri: 'hợp chất dùng trong phản ứng tổng hợp hoá chất', chung: ['K2'] },
    { net: 'bản chất hoá học', giaTri: 'N,N-dimethylacetamide (DMAc), CAS 127-19-5, C4H9NO, amit của axit axetic, không có vòng', chung: ['W1.2', 'W1.3'] },
  ],
  chuaBiet: ['độ tinh khiết'],
};
const KB_11 = {
  phieu: ['d1', 'd3'],
  gachChuong: ['chuong:38'],
  giu: { GOC: ['chuong:29', 'chuong:38'], CHUONG: ['bieu:2924'], NHOM: ['bieu:2924'], DONG: ['bieu:29241', 'bieu:292419', 'bieu:29241990'] },
};

const MO_TA_12 = 'KF EPIOL-ME 101(LGE) - Chất đóng rắn cho nhựa epoxyl dùng trong công nghiệp sơn, (15kg/canl)';
const URL_12 = 'https://www.zauba.com/kf-epiol-de200-imports-under-chapter-29-fo5zglcs96ti';
const phieu12 = (coLech = true) => ({
  dong: [
    { id: 'd1', net: 'là gì', giaTri: 'chất đóng rắn cho nhựa epoxy', nguon: 'KHACH', trich: 'Chất đóng rắn cho nhựa epoxyl' },
    { id: 'd2', net: 'dùng làm gì', giaTri: 'dùng trong công nghiệp sơn', nguon: 'KHACH', trich: 'dùng trong công nghiệp sơn' },
    { id: 'd4', net: 'là gì', giaTri: 'chất pha loãng hoạt tính cho nhựa epoxy, loại glycidyl ether một nhóm chức', nguon: 'WEB_DUNG_MON', trich: 'KF EPIOL-ME 101 (LGE) reactive diluent', url: URL_12 },
  ],
  chuaBiet: ['là một chất đơn hay hỗn hợp nhiều chất', 'số CAS của chính lô hàng'],
  ...(coLech ? { lech: [{ dong: ['d1', 'd4'], ve: 'vai trò của hàng: khách khai chất đóng rắn, web ghi chất pha loãng hoạt tính' }] } : {}),
});
const BON_CHUONG_12 = ['chuong:29', 'chuong:32', 'chuong:38', 'chuong:39'];
const KB_12 = { phieu: ['d4'], gachChuong: ['chuong:32', 'chuong:38', 'chuong:39'], giu: { GOC: BON_CHUONG_12, CHUONG: ['bieu:2910'], NHOM: ['bieu:2910'] } };

// ═════════ A. Ra mã: mọi bước đều qua kiểm ═════════
await ca('A1 ca 3 Purolan BHT: gốc, từng Chương, nhóm, dòng; ra 29071900, kèm dòng giả định theo nguồn web đúng món', async () => {
  const nhat = [];
  const kq = await di(MO_TA_3, PHIEU_3, KB_3, {}, nhat);
  can(kq.ketQua === 'MA' && kq.ma === '29071900', tom(kq));
  can(kq.conSong.join() === 'bieu:29071900' && kq.bacDung === null && !maViPham(kq).length, tom(kq));
  can(nhat.map((b) => b.buoc).join() === 'GOC,CHUONG,CHUONG,CHUONG,CHUONG,CHUONG,NHOM,DONG,DONG', nhat.map((b) => b.buoc).join());
  can(nhat.filter((b) => b.buoc === 'CHUONG').map((b) => b.nut).join() === NAM_CHUONG_3.join(), 'mỗi Chương giữ ở gốc được đọc đúng một gói riêng');
  can(kq.soLuotDoc === 9, `soLuotDoc=${kq.soLuotDoc}`);
  can(kq.vet.filter((b) => b.buoc === 'CHUONG' && b.gach.length === 1).length === 4, 'bốn Chương bị gạch có ghi trong vết');
  can(kq.vet.some((b) => b.tuDong && b.giu[0].id === 'bieu:29071900'), 'nút một dòng con phải ghi là máy tự xuống');
  can(kq.giaDinh.length === 1 && kq.giaDinh[0].url === URL_3 && kq.giaDinh[0].cau.includes(`theo nguồn ${URL_3}`) && /hàng đúng là/.test(kq.giaDinh[0].cau), kq.giaDinh);
});
await ca('A2 gói bậc Chương mang trọn chú giải Phần và Chương; gạch Chương 38 bằng id chú giải của chính gói đó thì được nhận', async () => {
  let daDung = null; let hinhGoi = null;
  const kq = await di(MO_TA_3, PHIEU_3, {
    ...KB_3,
    sua: (khung, tl) => {
      if (khung.gachDuoc !== 'chuong:38') return;
      const ids = [...idTrongGoi(khung.goi)];
      daDung = [ids.find((id) => /^chuong:38:cg:1:a/.test(id)), ids.find((id) => /^phan:VI:cg:/.test(id))];
      hinhGoi = { chuong: (khung.goi.chuGiaiChuong || []).length, phan: (khung.goi.chuGiaiPhan || []).length, dau: khung.luaChon[0], co3824: khung.luaChon.includes('bieu:3824'), kieu: khung.kieu };
      if (daDung[0] && daDung[1]) tl.xet[0].luat = daDung;
    },
  });
  can(hinhGoi && hinhGoi.chuong > 0 && hinhGoi.phan > 0 && hinhGoi.dau === 'chuong:38' && hinhGoi.co3824 && hinhGoi.kieu === 'MO', hinhGoi);
  can(daDung && daDung[0] && daDung[1], `gói Chương 38 phải mang chú giải 1(a) của Chương và chú giải Phần VI: ${daDung}`);
  can(kq.ketQua === 'MA' && kq.ma === '29071900', tom(kq));
  can(kq.vet.find((b) => b.buoc === 'CHUONG' && b.goi.nut === 'chuong:38').gach[0].luat.join() === daDung.join(), 'vết phải ghi id luật đã dùng để gạch');
});
await ca('A3 ca 11 Dimethyl acetamide: phiếu dựng bằng dungPhieu (người đọc chỉ trả số) rồi đi ra 29241990', async () => {
  const p = dungPhieu({ moTaKhach: MO_TA_11, bangChungWeb: WEB_11, nhap: NHAP_11 });
  can(p.loaiBo.length === 0 && p.phieu.dong.map((d) => d.nguon).join() === 'KHACH,KHACH,WEB_DUNG_MON', p);
  const kq = await di(MO_TA_11, p.phieu, KB_11);
  can(kq.ketQua === 'MA' && kq.ma === '29241990' && kq.soLuotDoc === 7 && !kq.suaPhieu, tom(kq));
  can(kq.giaDinh.length === 1 && kq.giaDinh[0].url === URL_11 && kq.giaDinh[0].dong.join() === 'd3', kq.giaDinh);
});
await ca('A4 ca 11 ngược: chỉ dựa dòng KHACH thì không có dòng giả định nào', async () => {
  const p = dungPhieu({ moTaKhach: MO_TA_11, bangChungWeb: WEB_11, nhap: NHAP_11 });
  const kq = await di(MO_TA_11, p.phieu, { ...KB_11, phieu: ['d1'] });
  can(kq.ketQua === 'MA' && kq.ma === '29241990' && kq.giaDinh.length === 0, [tom(kq), kq.giaDinh]);
});
await ca('A5 quá 5 nhóm ứng viên: chia hai gói, gói nào cũng được xét, người sống gộp lại rồi mới xuống', async () => {
  const nhat = [];
  const bay = ['bieu:2905', 'bieu:2906', 'bieu:2907', 'bieu:2908', 'bieu:2909', 'bieu:2910', 'bieu:2911'];
  const kq = await di(MO_TA_3, PHIEU_3, { ...KB_3, giu: { ...KB_3.giu, CHUONG: bay, NHOM: ['bieu:2907', 'bieu:2910'] }, sua: (khung, tl) => {
    if (khung.buoc === 'NHOM' && khung.motGoi) { const x = tl.xet.find((v) => v.id === 'bieu:2910'); x.quyet = 'GACH'; }
  } }, {}, nhat);
  const goiNhom = nhat.filter((b) => b.buoc === 'NHOM');
  can(goiNhom.length === 3 && goiNhom[0].luaChon.length === 5 && goiNhom[1].luaChon.length === 2 && !goiNhom[0].motGoi, goiNhom);
  can(goiNhom[2].motGoi && goiNhom[2].luaChon.join() === 'bieu:2907,bieu:2910', goiNhom[2]);
  can(kq.ketQua === 'MA' && kq.ma === '29071900', tom(kq));
});

// ═════════ B. Dừng hỏi đúng chỗ ═════════
await ca('B1 ca 10 Octenisan: dừng hỏi ở bậc nhóm, còn sống 34.01, 33.07, 38.08, đủ câu hỏi, nhánh, giả định', async () => {
  const kq = await di(MO_TA_10, PHIEU_10, KB_10);
  can(kq.ketQua === 'DUNG_HOI' && kq.ma === null && kq.bacDung === BUOC.NHOM && kq.lyDoDung === 'DIEU_KIEN_CHUA_BIET', tom(kq));
  can([...kq.conSong].sort().join() === BA_NHOM_10.join(), tom(kq));
  can(kq.cauHoi.length === 3 && kq.cauHoi.every((c) => c.hoi && c.canCu.length) && kq.nhanh.length === 3 && /găng/.test(kq.thieu), kq.cauHoi);
  can(kq.giaDinh.length === 1 && kq.giaDinh[0].url === URL_10, kq.giaDinh);
  can(kq.soLuotDoc === 9 && !maViPham(kq).length, tom(kq));
});
await ca('B2 ca 10 ngược: còn ba nhóm mà người đọc không dừng hỏi thì máy không đi tiếp, không ra mã', async () => {
  const kq = await di(MO_TA_10, PHIEU_10, { ...KB_10, dung: {} });
  can(kq.ketQua === 'DUNG_HOI' && kq.ma === null && kq.bacDung === BUOC.NHOM && kq.lyDoDung === 'DOC_GIA_PHAM_LUAT', tom(kq));
  can(maViPham(kq).includes('CON_NHIEU_UNG_VIEN') && [...kq.conSong].sort().join() === BA_NHOM_10.join() && kq.cauHoi.length === 0, tom(kq));
});
await ca('B3 ca 4 Terminal: phiếu trống thì dừng ở Bước 0, người đọc không được xem gói luật nào', async () => {
  const nhat = [];
  const kq = await di(MO_TA_4, PHIEU_4, { dung: { BUOC_0: { thieu: 'chưa biết hàng là gì', cauHoi: [{ hoi: '"Terminal" là món hàng gì: đầu nối hoặc đầu cốt dây điện, cầu đấu dây, thiết bị đầu cuối, hay thứ khác? Làm bằng gì, lắp vào máy nào?' }] } } }, {}, nhat);
  can(kq.ketQua === 'DUNG_BUOC_0' && kq.bacDung === BUOC.B0 && kq.ma === null && kq.conSong.length === 0 && kq.lyDoDung === 'PHIEU_CHUA_CO_DAC_TINH', tom(kq));
  can(kq.cauHoi.length === 1 && /Terminal/.test(kq.cauHoi[0].hoi) && kq.soLuotDoc === 1, kq.cauHoi);
  can(nhat.length === 1 && nhat[0].buoc === 'BUOC_0' && nhat[0].kieu === 'HOI' && nhat[0].luaChon.length === 0, nhat);
});
await ca('B4 ca 9: phiếu chỉ có dòng WEB_CHUNG thì vẫn dừng ở Bước 0; điều của dòng đó chỉ đi kèm câu hỏi như lựa chọn gợi ý', async () => {
  const nhat = [];
  const kq = await di(MO_TA_9, PHIEU_9, { dung: { BUOC_0: { thieu: 'chưa biết hàng là gì', cauHoi: [{ hoi: '"S-200 WEF10" là hàng gì, của hãng nào?', goiY: ['d1'] }] } } }, {}, nhat);
  can(kq.ketQua === 'DUNG_BUOC_0' && nhat.length === 1 && nhat[0].buoc === 'BUOC_0', tom(kq));
  const goiY = kq.cauHoi[0].luaChonGoiY;
  can(goiY.length === 1 && goiY[0].dong === 'd1' && goiY[0].nguon === 'WEB_CHUNG' && goiY[0].url === URL_9 && goiY[0].chu === PHIEU_9.dong[0].giaTri, goiY);
  can(kq.giaDinh.length === 0, 'lựa chọn gợi ý không phải dữ kiện, không sinh dòng giả định');
});
await ca('B5 ca 9 ngược: cùng phiếu nhưng dòng đó là WEB_DUNG_MON thì máy mới bắt đầu đi từ gốc', async () => {
  const nhat = [];
  const kq = await di(MO_TA_9, { ...PHIEU_9, dong: [{ ...PHIEU_9.dong[0], nguon: 'WEB_DUNG_MON' }] }, { giu: { GOC: ['chuong:32'] }, dung: { GOC: { thieu: 'x', cauHoi: [{ hoi: 'Hàng gồm những chất gì?' }] } } }, {}, nhat);
  can(nhat[0].buoc === 'GOC' && kq.ketQua === 'DUNG_BUOC_0' && kq.bacDung === BUOC.GOC && kq.conSong.join() === 'chuong:32', tom(kq));
});
await ca('B6 ca 8 thật thà: dừng hỏi ở bậc nhóm, 39.03 và 39.15 cùng sống; dòng WEB_CHUNG thành lựa chọn gợi ý của câu hỏi', async () => {
  const kq = await di(MO_TA_8, phieu8(), KB_8);
  can(kq.ketQua === 'DUNG_HOI' && kq.bacDung === BUOC.NHOM && kq.conSong.join() === 'bieu:3903,bieu:3915' && kq.ma === null && kq.soLuotDoc === 3, tom(kq));
  can(kq.cauHoi[0].luaChonGoiY.length === 1 && kq.cauHoi[0].luaChonGoiY[0].nguon === 'WEB_CHUNG' && /xả máy/.test(kq.cauHoi[0].luaChonGoiY[0].chu), kq.cauHoi[0]);
  can(kq.cauHoi[1].luaChonGoiY.length === 0 && kq.nhanh.length === 2 && kq.giaDinh.length === 0, kq);
});
await ca('B7 lựa chọn gợi ý chỉ tới dòng phiếu không có: cả câu trả lời bị bỏ', async () => {
  const kb = kb8();
  kb.dung.NHOM.cauHoi[0].goiY = ['d77'];
  const kq = await di(MO_TA_8, phieu8(), kb);
  can(maViPham(kq).includes('DONG_PHIEU_KHONG_CO') && kq.lyDoDung === 'DOC_GIA_PHAM_LUAT' && kq.cauHoi.length === 0 && kq.conSong.join() === 'bieu:3903,bieu:3915', tom(kq));
});
await ca('B8 dừng ngay ở bậc Chương khi điều kiện của chú giải Chương chưa biết: còn sống mọi Chương chưa bị gạch', async () => {
  const dungChuong = (canCu) => ({ CHUONG: { thieu: 'hàng là một hợp chất đơn hay chế phẩm đã pha', cauHoi: [{ hoi: 'Theo phiếu phân tích, hàng chỉ gồm một chất hay có pha thêm chất khác?', canCu }] } });
  const kb = { ...KB_3, sua: (khung, tl) => { if (khung.gachDuoc !== 'chuong:29') tl.dung = null; } };
  const kq = await di(MO_TA_3, PHIEU_3, { ...kb, dung: dungChuong(['chuong:29']) });
  can(kq.ketQua === 'DUNG_HOI' && kq.bacDung === BUOC.CHUONG && kq.lyDoDung === 'DIEU_KIEN_CHUA_BIET' && kq.ma === null, tom(kq));
  can(kq.conSong.join() === 'chuong:29,chuong:33,chuong:38' && kq.cauHoi.length === 1 && kq.soLuotDoc === 4, `Chương 21, 23 đã gạch có căn cứ; 29 đang xét; 33, 38 chưa xét: ${tom(kq)}`);
  const thieu = await di(MO_TA_3, PHIEU_3, { ...kb, dung: dungChuong([]) });
  can(maViPham(thieu).includes('CAU_HOI_THIEU_CAN_CU') && thieu.cauHoi.length === 0 && thieu.bacDung === BUOC.CHUONG, `câu hỏi ở bậc Chương phải kèm id chú giải: ${tom(thieu)}`);
});

// ═════════ C. Người đọc gian hoặc ẩu: không được tin ═════════
await ca('C1 nêu id luật không có trong gói: làm lại một lần kèm vi phạm, vẫn phạm thì dừng với ứng viên trước bước, không ra mã', async () => {
  for (const idLa of ['chuong:01:cg:1', 'chuong:38:cg:99:z']) {
    const nhat = [];
    const kq = await di(MO_TA_3, PHIEU_3, { ...KB_3, sua: (khung, tl) => { if (khung.gachDuoc === 'chuong:38') tl.xet[0].luat = [idLa]; } }, {}, nhat);
    can(kq.ketQua === 'DUNG_HOI' && kq.ma === null && kq.bacDung === BUOC.CHUONG && kq.lyDoDung === 'DOC_GIA_PHAM_LUAT', tom(kq));
    can(maViPham(kq).filter((m) => m === 'LUAT_NGOAI_GOI').length === 2 && kq.conSong.join() === 'chuong:29,chuong:38', tom(kq));
    const lan2 = nhat.find((b) => b.nut === 'chuong:38' && b.lan === 2);
    can(lan2 && lan2.viPham[0].ma === 'LUAT_NGOAI_GOI' && lan2.viPham[0].chiTiet.includes(idLa) && lan2.viPham[0].goiY, lan2);
    can(kq.soLuotDoc === 7, `soLuotDoc=${kq.soLuotDoc}`);
  }
});
await ca('C2 ngược của C1: lần làm lại sửa đúng thì đi tiếp và ra mã', async () => {
  const kq = await di(MO_TA_3, PHIEU_3, { ...KB_3, sua: (khung, tl) => { if (khung.gachDuoc === 'chuong:38' && khung.lan === 1) tl.xet[0].luat = ['chuong:01:cg:1']; } });
  can(kq.ketQua === 'MA' && kq.ma === '29071900' && kq.soLuotDoc === 10 && maViPham(kq).join() === 'LUAT_NGOAI_GOI', tom(kq));
});
await ca('C3 chọn id không có trong luaChon (ở gốc và ở bậc nhóm); Chương 98 đứng ngoài thang: không ra mã', async () => {
  const oNhom = await di(MO_TA_3, PHIEU_3, { ...KB_3, sua: (khung, tl) => {
    if (khung.buoc !== 'NHOM') return;
    for (const x of tl.xet) x.quyet = 'GACH';
    tl.xet.push({ id: 'bieu:3824', quyet: 'GIU', luat: ['bieu:2907'], phieu: ['d1'], lyDo: 'tự thêm' });
  } });
  can(oNhom.ketQua === 'DUNG_HOI' && oNhom.ma === null && oNhom.bacDung === BUOC.NHOM && maViPham(oNhom).includes('LUA_CHON_NGOAI_GOI'), tom(oNhom));
  can(oNhom.conSong.join() === 'bieu:2907,bieu:2908', tom(oNhom));
  const oGoc = await di(MO_TA_3, PHIEU_3, { ...KB_3, sua: (khung, tl) => { if (khung.buoc === 'GOC') tl.xet.push({ id: 'bieu:2907', quyet: 'GIU', luat: [], phieu: ['d1'] }); } });
  can(oGoc.ketQua === 'DUNG_HOI' && oGoc.bacDung === BUOC.GOC && maViPham(oGoc).includes('LUA_CHON_NGOAI_GOI') && oGoc.conSong.length === 0, tom(oGoc));
  can((goiBac({ goc: true }).chuongNgoaiPhan || []).some((c) => c.id === 'chuong:98'), 'gói gốc phải xếp Chương 98 ở chuongNgoaiPhan');
  let luaChonGoc = null;
  const c98 = await di(MO_TA_3, PHIEU_3, { ...KB_3, sua: (khung, tl) => { if (khung.buoc === 'GOC') { luaChonGoc = khung.luaChon; tl.xet.push({ id: 'chuong:98', quyet: 'GIU', luat: [], phieu: ['d1'] }); } } });
  can(luaChonGoc.length >= 96 && !luaChonGoc.includes('chuong:98'), `luaChon ở gốc: ${luaChonGoc.length} Chương`);
  can(c98.ketQua === 'DUNG_HOI' && c98.bacDung === BUOC.GOC && maViPham(c98).includes('LUA_CHON_NGOAI_GOI') && c98.ma === null, tom(c98));
});
await ca('C4 người đọc sửa gói và luaChon trong khung để tự hợp thức hoá: máy vẫn kiểm theo gói đã chốt', async () => {
  const kq = await di(MO_TA_3, PHIEU_3, { ...KB_3, sua: (khung, tl) => {
    if (khung.buoc !== 'NHOM') return;
    khung.goi.luaChon.push({ id: 'bieu:3824', chu: 'tự thêm' }); khung.luaChon.push('bieu:3824'); khung.goi.cau = { 'chuong:77:cg:1': 'tự thêm' };
    for (const x of tl.xet) { x.quyet = 'GACH'; x.luat = ['chuong:77:cg:1']; }
    tl.xet.push({ id: 'bieu:3824', quyet: 'GIU', luat: ['chuong:77:cg:1'], phieu: ['d1'] });
  } });
  can(kq.ketQua === 'DUNG_HOI' && kq.ma === null && maViPham(kq).includes('LUA_CHON_NGOAI_GOI') && maViPham(kq).includes('LUAT_NGOAI_GOI'), tom(kq));
});
await ca('C5 ca 8: gạch 39.03 và chốt 39.15 bằng dòng WEB_CHUNG thì không được; không ra mã, 39.03 vẫn còn sống', async () => {
  const kq = await di(MO_TA_8, phieu8(), KB_8_CHOT_3915);
  can(kq.ketQua === 'DUNG_HOI' && kq.ma === null && kq.bacDung === BUOC.NHOM && kq.lyDoDung === 'DOC_GIA_PHAM_LUAT', tom(kq));
  can(maViPham(kq).includes('NGUON_KHONG_DU_QUYET') && kq.conSong.join() === 'bieu:3903,bieu:3915' && kq.soLuotDoc === 4, tom(kq));
});
await ca('C6 ca 8: gạch 39.03 bằng dòng KHACH nhưng chốt 39.15 bằng dòng WEB_CHUNG cũng không được', async () => {
  const kq = await di(MO_TA_8, phieu8(), { ...KB_8_CHOT_3915, sua: (khung, tl) => { if (khung.buoc === 'NHOM') tl.xet.find((x) => x.id === 'bieu:3915').phieu = ['d4']; } });
  can(kq.ketQua === 'DUNG_HOI' && kq.ma === null && maViPham(kq).join() === 'NGUON_KHONG_DU_QUYET,NGUON_KHONG_DU_QUYET' && kq.conSong.includes('bieu:3903'), tom(kq));
});
await ca('C7 ca 8 ngược: đúng câu trả lời đó nhưng d4 là WEB_DUNG_MON thì bước nhóm qua kiểm và kết quả mang dòng giả định', async () => {
  const kq = await di(MO_TA_8, phieu8('WEB_DUNG_MON'), { ...KB_8_CHOT_3915, dung: { DONG: { thieu: 'x', cauHoi: [{ hoi: 'Cục nhựa cứng hay xốp?', canCu: ['bieu:391520'] }] } }, giu: { ...KB_8_CHOT_3915.giu, DONG: ['bieu:391520', 'bieu:391590'] } });
  can(kq.bacDung === BUOC.DONG && kq.ketQua === 'DUNG_HOI' && !maViPham(kq).length && kq.conSong.join() === 'bieu:391520,bieu:391590', tom(kq));
  can(kq.giaDinh.length === 1 && kq.giaDinh[0].url === URL_8 && kq.giaDinh[0].dong.join() === 'd4', kq.giaDinh);
});
await ca('C8 ca 8: trong Chương 39 chỉ giữ 39.15 nhờ dòng WEB_CHUNG (bỏ rơi 39.03) thì không được; WEB_CHUNG chỉ được THÊM', async () => {
  const chiWeb = (khung, tl) => { if (khung.buoc === 'CHUONG') for (const x of tl.xet) x.phieu = ['d4']; };
  const kq = await di(MO_TA_8, phieu8(), { ...KB_8, giu: { ...KB_8.giu, CHUONG: ['bieu:3915'] }, sua: chiWeb });
  can(kq.ketQua === 'DUNG_HOI' && kq.ma === null && kq.bacDung === BUOC.CHUONG && maViPham(kq).includes('CHI_DUA_WEB_CHUNG') && kq.conSong.join() === 'chuong:39', tom(kq));
  const themNhom = await di(MO_TA_8, phieu8(), { ...KB_8, phieuRieng: { 'bieu:3915': ['d4'] } });
  can(themNhom.bacDung === BUOC.NHOM && !maViPham(themNhom).length && themNhom.conSong.join() === 'bieu:3903,bieu:3915', `WEB_CHUNG được thêm một nhóm: ${tom(themNhom)}`);
  // Chương 40 vào danh sách chỉ nhờ dòng WEB_CHUNG: được xét thêm, nhóm của nó giữ bằng chính dòng đó; Chương 39 vẫn phải neo.
  const kbThem = kb8();
  kbThem.giu = { GOC: ['chuong:39', 'chuong:40'], CHUONG: ['bieu:3903', 'bieu:3915', 'bieu:4004'], NHOM: ['bieu:3903', 'bieu:3915', 'bieu:4004'] };
  kbThem.phieuRieng = { 'chuong:40': ['d4'], 'bieu:4004': ['d4'] };
  const themChuong = await di(MO_TA_8, phieu8(), kbThem);
  can(themChuong.bacDung === BUOC.NHOM && !maViPham(themChuong).length && themChuong.conSong.join() === 'bieu:3903,bieu:3915,bieu:4004', `WEB_CHUNG được thêm một Chương: ${tom(themChuong)}`);
  const gocChiWeb = await di(MO_TA_8, phieu8(), { ...KB_8, phieuRieng: { 'chuong:39': ['d4'] } });
  can(gocChiWeb.bacDung === BUOC.GOC && maViPham(gocChiWeb).includes('CHI_DUA_WEB_CHUNG') && gocChiWeb.ketQua === 'DUNG_HOI', `ở gốc cũng phải neo: ${tom(gocChiWeb)}`);
});
await ca('C9 gạch mà không có dòng phiếu, hoặc nêu dòng phiếu không có: lời người đọc không phải dữ kiện', async () => {
  const khong = await di(MO_TA_3, PHIEU_3, { ...KB_3, sua: (khung, tl) => { if (khung.buoc === 'NHOM') tl.xet.find((x) => x.id === 'bieu:2908').phieu = []; } });
  can(khong.ketQua === 'DUNG_HOI' && khong.ma === null && maViPham(khong).includes('THIEU_DONG_PHIEU') && khong.conSong.join() === 'bieu:2907,bieu:2908', tom(khong));
  const la = await di(MO_TA_3, PHIEU_3, { ...KB_3, sua: (khung, tl) => { if (khung.buoc === 'NHOM') tl.xet.find((x) => x.id === 'bieu:2908').phieu = ['d99']; } });
  can(la.ketQua === 'DUNG_HOI' && la.ma === null && maViPham(la).includes('DONG_PHIEU_KHONG_CO'), tom(la));
  const khongLuat = await di(MO_TA_3, PHIEU_3, { ...KB_3, sua: (khung, tl) => { if (khung.buoc === 'DONG') tl.xet.find((x) => x.quyet === 'GIU').luat = []; } });
  can(khongLuat.ketQua === 'DUNG_HOI' && khongLuat.ma === null && khongLuat.bacDung === BUOC.DONG && maViPham(khongLuat).includes('THIEU_CAN_CU_LUAT'), tom(khongLuat));
  const giuKhongDong = await di(MO_TA_3, PHIEU_3, { ...KB_3, sua: (khung, tl) => { if (khung.gachDuoc === 'chuong:29') tl.xet[0].phieu = []; } });
  can(giuKhongDong.bacDung === BUOC.CHUONG && maViPham(giuKhongDong).includes('THIEU_DONG_PHIEU') && giuKhongDong.ma === null, `giữ nhóm cũng phải kèm dòng phiếu: ${tom(giuKhongDong)}`);
});
await ca('C10 bước quyết bỏ sót phán quyết cho một dòng anh em: không được chốt', async () => {
  const kq = await di(MO_TA_3, PHIEU_3, { ...KB_3, sua: (khung, tl) => { if (khung.buoc === 'DONG' && khung.luaChon.includes('bieu:290713')) tl.xet = tl.xet.filter((x) => x.id !== 'bieu:290713'); } });
  can(kq.ketQua === 'DUNG_HOI' && kq.ma === null && kq.bacDung === BUOC.DONG && maViPham(kq).includes('THIEU_PHAN_QUYET'), tom(kq));
  can(kq.conSong.length === 5 && kq.conSong.includes('bieu:290719') && kq.conSong.includes('bieu:290713'), tom(kq));
});
await ca('C11 ca 12: quyết bằng dòng đang lệch giữa lời khách và web thì dừng ở bậc Chương; bỏ khai lệch thì bước đó qua', async () => {
  const kq = await di(MO_TA_12, phieu12(true), KB_12);
  can(kq.ketQua === 'DUNG_HOI' && kq.ma === null && kq.bacDung === BUOC.CHUONG && maViPham(kq).includes('DONG_PHIEU_DANG_LECH'), tom(kq));
  can(kq.conSong.join() === BON_CHUONG_12.join(), tom(kq));
  const khongLech = await di(MO_TA_12, phieu12(false), { ...KB_12, giu: { ...KB_12.giu, DONG: [] } });
  can(!maViPham(khongLech).includes('DONG_PHIEU_DANG_LECH') && khongLech.vet.filter((b) => b.buoc === 'CHUONG').every((b) => !b.viPham.length), tom(khongLech));
  can(khongLech.bacDung === BUOC.DONG && khongLech.ma === null && maViPham(khongLech).includes('KHONG_CON_UNG_VIEN'), `gạch hết các dòng con thì không còn gì để chốt: ${tom(khongLech)}`);
});
await ca('C12 câu hỏi có số mã hoặc "nhóm / chương" kèm số: bị bỏ, không tới tay khách', async () => {
  for (const hoi of ['Hàng thuộc 39.15 hay 39.03?', 'Hàng có phải phế liệu thuộc nhóm 39 không?', 'Có xếp được vào 3915.20.90 không?']) {
    const kb = kb8();
    kb.dung.NHOM.cauHoi[1].hoi = hoi;
    const kq = await di(MO_TA_8, phieu8(), kb);
    can(kq.ketQua === 'DUNG_HOI' && kq.lyDoDung === 'DOC_GIA_PHAM_LUAT' && maViPham(kq).includes('CAU_HOI_CO_SO_MA') && kq.cauHoi.length === 0, `${hoi} → ${tom(kq)}`);
    can(kq.conSong.join() === 'bieu:3903,bieu:3915', tom(kq));
  }
});
await ca('C13 câu hỏi không kèm căn cứ luật, dừng mà không có câu hỏi, nhánh chỉ ra ngoài ứng viên: bị bỏ', async () => {
  const kb = kb8();
  kb.dung.NHOM.cauHoi[1].canCu = [];
  const thieu = await di(MO_TA_8, phieu8(), kb);
  can(maViPham(thieu).includes('CAU_HOI_THIEU_CAN_CU') && thieu.cauHoi.length === 0, tom(thieu));
  kb.dung.NHOM.cauHoi = [];
  const rong = await di(MO_TA_8, phieu8(), kb);
  can(maViPham(rong).includes('THIEU_CAU_HOI') && rong.ketQua === 'DUNG_HOI', tom(rong));
  kb.dung.NHOM = structuredClone(KB_8.dung.NHOM); kb.dung.NHOM.nhanh[0].thi = ['bieu:3926'];
  const nhanhLa = await di(MO_TA_8, phieu8(), kb);
  can(maViPham(nhanhLa).includes('NHANH_NGOAI_UNG_VIEN'), tom(nhanhLa));
});
await ca('C14 người đọc trả chữ thường, trả mảng, hoặc ném lỗi: không ra mã, dừng với ứng viên trước bước', async () => {
  for (const [ten, hong, ma] of [['chữ', () => 'Tôi nghĩ là 2907.19.00', 'SAI_KHUON'], ['mảng', () => [], 'SAI_KHUON'], ['lỗi', () => { throw new Error('mất kết nối'); }, 'DOC_GIA_LOI']]) {
    const goc = docGiaKichBan(KB_3);
    const kq = await diLuat({ moTaKhach: MO_TA_3, phieu: PHIEU_3 }, { docGia: (khung) => (khung.buoc === 'NHOM' ? hong() : goc(khung)) });
    can(kq.ketQua === 'DUNG_HOI' && kq.ma === null && kq.bacDung === BUOC.NHOM && maViPham(kq).join() === `${ma},${ma}` && kq.conSong.join() === 'bieu:2907,bieu:2908', `${ten}: ${tom(kq)}`);
  }
});
await ca('C15 phiếu đưa vào máy đi: dòng KHACH mà trích không có trong lời khách bị bỏ; WEB_DUNG_MON thiếu url coi là WEB_CHUNG', async () => {
  const nhat = [];
  const kq = await di(MO_TA_4, { dong: [
    { id: 'd1', net: 'là gì', giaTri: 'đầu nối điện bằng đồng', nguon: 'KHACH', trich: 'đầu nối điện bằng đồng' },
    { id: 'd2', net: 'là gì', giaTri: 'thiết bị đầu cuối', nguon: 'WEB_DUNG_MON', trich: 'payment terminal' },
    { id: 'd3', net: 'x', giaTri: 'y', nguon: 'TU_BIET', trich: 'z' },
  ], chuaBiet: [] }, { dung: { BUOC_0: { thieu: 'x', cauHoi: [{ hoi: 'Hàng là gì?' }] } } }, {}, nhat);
  can(kq.ketQua === 'DUNG_BUOC_0' && nhat[0].buoc === 'BUOC_0', tom(kq));
  can(kq.suaPhieu.map((s) => `${s.id}:${s.lyDo}`).join() === 'd1:TRICH_KHONG_CO_TRONG_LOI_KHACH,d2:WEB_DUNG_MON_THIEU_URL,d3:DONG_SAI_KHUON', kq.suaPhieu);
});
await ca('C16 gạch cả một Chương là quyết định: thiếu luật, dựa dòng WEB_CHUNG, hoặc vừa gạch vừa giữ nhóm đều bị bỏ', async () => {
  const kb = { ...KB_8, gachChuong: ['chuong:40'], giu: { ...KB_8.giu, GOC: ['chuong:39', 'chuong:40'] } };
  const dung = await di(MO_TA_8, phieu8(), kb);
  can(dung.bacDung === BUOC.NHOM && !maViPham(dung).length && dung.conSong.join() === 'bieu:3903,bieu:3915' && dung.vet.find((b) => b.goi?.nut === 'chuong:40').gach[0].id === 'chuong:40', `gạch Chương 40 bằng dòng KHACH thì được: ${tom(dung)}`);
  for (const [ten, gian, ma] of [
    ['dòng WEB_CHUNG', (tl) => { tl.xet[0].phieu = ['d4']; }, 'NGUON_KHONG_DU_QUYET'],
    ['không luật', (tl) => { tl.xet[0].luat = []; }, 'THIEU_CAN_CU_LUAT'],
    ['không dòng phiếu', (tl) => { tl.xet[0].phieu = []; }, 'THIEU_DONG_PHIEU'],
    ['vừa gạch vừa giữ', (tl) => { tl.xet.push({ id: 'bieu:4004', quyet: 'GIU', luat: [], phieu: ['d1'] }); }, 'SAI_KHUON'],
  ]) {
    const kq = await di(MO_TA_8, phieu8(), { ...kb, sua: (khung, tl) => { if (khung.gachDuoc === 'chuong:40') gian(tl); } });
    can(kq.ketQua === 'DUNG_HOI' && kq.ma === null && kq.bacDung === BUOC.CHUONG && maViPham(kq).includes(ma) && kq.conSong.join() === 'chuong:39,chuong:40', `${ten}: ${tom(kq)}`);
  }
});
await ca('C17 mọi Chương đều bị gạch: không còn ứng viên thì dừng, trả lại các Chương đã giữ ở gốc, không ra mã', async () => {
  const kq = await di(MO_TA_8, phieu8(), { ...KB_8, gachChuong: ['chuong:39', 'chuong:40'], giu: { GOC: ['chuong:39', 'chuong:40'] } });
  can(kq.ketQua === 'DUNG_HOI' && kq.ma === null && kq.bacDung === BUOC.CHUONG && kq.lyDoDung === 'KHONG_CON_UNG_VIEN' && kq.conSong.join() === 'chuong:39,chuong:40', tom(kq));
  const khongGiu = await di(MO_TA_8, phieu8(), { ...KB_8, giu: { GOC: ['chuong:39'], CHUONG: [] } });
  can(khongGiu.bacDung === BUOC.CHUONG && maViPham(khongGiu).includes('KHONG_CON_UNG_VIEN') && khongGiu.conSong.join() === 'chuong:39', `không gạch Chương mà cũng không giữ nhóm nào: ${tom(khongGiu)}`);
});
await ca('C18 bước Chương: GIU trên chính id Chương không tính là giữ nhóm; GACH từng nhóm là thừa, không liệt kê đã là không xét', async () => {
  const kq = await di(MO_TA_8, phieu8(), { ...KB_8, sua: (khung, tl) => {
    if (khung.buoc !== 'CHUONG') return;
    tl.xet.unshift({ id: 'chuong:39', quyet: 'GIU', luat: [], phieu: ['d1'] });
    tl.xet.push({ id: 'bieu:3926', quyet: 'GACH', luat: [], phieu: [] });
  } });
  can(kq.bacDung === BUOC.NHOM && !maViPham(kq).length && kq.conSong.join() === 'bieu:3903,bieu:3915', tom(kq));
  can(kq.vet.find((b) => b.buoc === 'CHUONG').giu.map((v) => v.id).join() === 'bieu:3903,bieu:3915' && kq.vet.find((b) => b.buoc === 'CHUONG').gach.length === 0, kq.vet.find((b) => b.buoc === 'CHUONG'));
  const chiChuong = await di(MO_TA_8, phieu8(), { ...KB_8, giu: { ...KB_8.giu, CHUONG: [] }, sua: (khung, tl) => { if (khung.buoc === 'CHUONG') tl.xet.push({ id: 'chuong:39', quyet: 'GIU', luat: [], phieu: ['d1'] }); } });
  can(chiChuong.bacDung === BUOC.CHUONG && chiChuong.ma === null && maViPham(chiChuong).includes('KHONG_CON_UNG_VIEN'), `chỉ "giữ" chính Chương mà không giữ nhóm nào thì chưa có ứng viên: ${tom(chiChuong)}`);
});

// ═════════ D. Trần lượt đọc và hạn chót ═════════
await ca('D1 hết trần lượt đọc: dừng hỏi với những gì còn sống ở bậc đang đứng, không ra mã', async () => {
  can(TRAN_LUOT_DOC === 14, 'trần mặc định 14 lượt');
  const ba = await di(MO_TA_3, PHIEU_3, KB_3, { toiDaLuotDoc: 3 });
  can(ba.ketQua === 'DUNG_HOI' && ba.ma === null && ba.lyDoDung === 'HET_LUOT_DOC' && ba.bacDung === BUOC.CHUONG && ba.soLuotDoc === 3 && ba.conSong.join() === 'chuong:29,chuong:33,chuong:38', tom(ba));
  const sau = await di(MO_TA_3, PHIEU_3, KB_3, { toiDaLuotDoc: 6 });
  can(sau.lyDoDung === 'HET_LUOT_DOC' && sau.bacDung === BUOC.NHOM && sau.soLuotDoc === 6 && sau.conSong.join() === 'bieu:2907,bieu:2908' && sau.ma === null, tom(sau));
  const tam = await di(MO_TA_3, PHIEU_3, KB_3, { toiDaLuotDoc: 8 });
  can(tam.lyDoDung === 'HET_LUOT_DOC' && tam.bacDung === BUOC.DONG && tam.soLuotDoc === 8 && tam.conSong.length === 5 && tam.ma === null, tom(tam));
  const du = await di(MO_TA_3, PHIEU_3, KB_3, { toiDaLuotDoc: 9 });
  can(du.ketQua === 'MA', `đủ 9 lượt thì ra mã: ${tom(du)}`);
});
await ca('D2 hạn chót đã qua: không gọi người đọc lượt nào; người đọc treo thì máy vẫn trả đúng hạn', async () => {
  const nhat = [];
  const qua = await di(MO_TA_3, PHIEU_3, KB_3, { hanChot: Date.now() - 1 }, nhat);
  can(qua.ketQua === 'DUNG_HOI' && qua.lyDoDung === 'HET_HAN' && qua.soLuotDoc === 0 && nhat.length === 0 && qua.ma === null, tom(qua));
  const goc = docGiaKichBan(KB_3);
  const t0 = Date.now();
  const treo = await diLuat({ moTaKhach: MO_TA_3, phieu: PHIEU_3 }, { hanChot: Date.now() + 400, docGia: (khung) => (khung.buoc === 'NHOM' ? new Promise(() => {}) : goc(khung)) });
  can(treo.ketQua === 'DUNG_HOI' && treo.lyDoDung === 'HET_HAN' && treo.ma === null && Date.now() - t0 < 5000, `${tom(treo)} sau ${Date.now() - t0}ms`);
  can(treo.conSong.join() === 'bieu:2907,bieu:2908' || treo.bacDung !== BUOC.NHOM, tom(treo));
});
await ca('D3 thiếu docGia thì ném lỗi rõ ràng; gói lỗi ở bậc nào thì dừng ở bậc đó, không ra mã', async () => {
  let nem = null;
  try { await diLuat({ moTaKhach: 'x', phieu: PHIEU_3 }, {}); } catch (e) { nem = e; }
  can(nem instanceof TypeError, 'phải ném TypeError');
  const oNhom = await di(MO_TA_3, PHIEU_3, KB_3, { goiBac: (dv) => (dv.ungVien ? { loi: ['hỏng'] } : goiBac(dv)) });
  can(oNhom.ketQua === 'DUNG_HOI' && oNhom.lyDoDung === 'GOI_LOI' && oNhom.bacDung === BUOC.NHOM && oNhom.ma === null && oNhom.conSong.join() === 'bieu:2907,bieu:2908', tom(oNhom));
  const oGoc = await di(MO_TA_3, PHIEU_3, KB_3, { goiBac: () => ({ loi: ['Kho luật thiếu tên Chương'] }) });
  can(oGoc.lyDoDung === 'GOI_LOI' && oGoc.bacDung === BUOC.GOC && oGoc.soLuotDoc === 0 && oGoc.ma === null, tom(oGoc));
  const oChuong = await di(MO_TA_3, PHIEU_3, KB_3, { goiBac: (dv) => (dv.nut === 'chuong:29' ? { loi: ['hỏng'] } : goiBac(dv)) });
  can(oChuong.lyDoDung === 'GOI_LOI' && oChuong.bacDung === BUOC.CHUONG && oChuong.conSong.join() === 'chuong:29,chuong:33,chuong:38' && oChuong.ma === null, tom(oChuong));
});

// ═════════ E. Câu hỏi gửi khách ═════════
await ca('E1 kiemCauHoi: chặn số mã và tên bậc kèm số; cho qua số CAS, cụm số khách tự viết, chữ "nhóm" không kèm số', async () => {
  const chan = ['Hàng có thuộc nhóm 39.15 không?', 'Thuộc phân nhóm 3915.20?', 'Chương 39 hay chương 40?', 'chuong 39', 'Là 29071900 phải không?', 'mã 3915', 'heading 3903', 'Loại 39.03 hay 39.15', 'NHÓM  8471'];
  for (const c of chan) can(kiemCauHoi(c).ok === false && kiemCauHoi(c).lyDo === 'CAU_HOI_CO_SO_MA', `phải chặn: ${c}`);
  const qua = [
    'Hàng chỉ có chất mang số CAS 29385-43-1 hay có pha thêm dung môi, dầu?',
    'Glycidyl ether này có một nhóm chức hay hai nhóm chức?',
    'Lớp phủ chịu nhiệt hàn 260 độ C, chiếu UV 400 đến 700 mJ đúng không?',
    'Độ tinh khiết có từ 99,8 phần trăm trở lên không?',
    'Hàng có số CAS 68609-97-2 hay 2461-18-9?',
  ];
  for (const c of qua) can(kiemCauHoi(c).ok, `phải cho qua: ${c} (${JSON.stringify(kiemCauHoi(c))})`);
  can(kiemCauHoi('Hàng MKH 3311 gồm những chất gì?', 'MKH 3311 - chất ức chế ăn mòn').ok, 'cụm số khách tự viết thì được nhắc lại');
  can(!kiemCauHoi('Hàng MKH 3311 gồm những chất gì?', 'chất ức chế ăn mòn').ok, 'ngược: khách không viết 3311 thì bị chặn');
  can(kiemCauHoi('ZZ000-T4700 gồm những chất gì?', 'ZZ000-T4700 - TORKMEDEL').ok, 'mã hàng của khách');
  can(kiemCauHoi('').lyDo === 'CAU_HOI_RONG' && kiemCauHoi('a '.repeat(400)).lyDo === 'CAU_HOI_QUA_DAI', 'rỗng và quá dài');
});

// ═════════ F. Phiếu đặc tính: người đọc chỉ trả SỐ ═════════
await ca('F1 đánh số bằng chứng: lời khách thành K1…, từng trang web thành W<i>.1…, nguyên văn không đổi', async () => {
  const bc = danhSoBangChung({ moTaKhach: 'MKH 3311 - chất ức chế ăn mòn để sản xuất dầu nhớt bôi trơn CAS: 29385-43-1. 1BAG = 25KGM', bangChungWeb: WEB_11 });
  can(bc.khach.map((k) => `${k.so}=${k.chu}`).join('|') === 'K1=MKH 3311|K2=chất ức chế ăn mòn để sản xuất dầu nhớt bôi trơn CAS: 29385-43-1.|K3=1BAG = 25KGM', bc.khach);
  can(bc.web.length === 1 && bc.web[0].so === 'W1' && bc.web[0].url === URL_11 && bc.web[0].cau.map((c) => c.so).join() === 'W1.1,W1.2,W1.3,W1.4', bc.web);
  can(bc.web[0].cau[0].chu === 'N,N-Dimethylacetamide (DMAc)' && bc.web[0].cau[2].chu === 'It is an acyclic compound.' && bc.boSot === 0, bc.web[0].cau);
  const tach = danhSoBangChung({ moTaKhach: MO_TA_8 }).khach.map((k) => k.chu);
  can(tach.join('|') === 'Polystyrene lumps|Polystyren ở dạng cục|sử dụng phương pháp nóng chảy', tach);
});
await ca('F2 số bằng chứng không tồn tại: dòng bị bỏ và được báo, không sửa hộ', async () => {
  const p = dungPhieu({ moTaKhach: MO_TA_11, bangChungWeb: WEB_11, nhap: { danhTinh: ['K1', 'K9', 'W1.1'], dong: [
    { net: 'là gì', giaTri: 'dimethyl acetamide', chung: ['K1'] },
    { net: 'độ tinh khiết', giaTri: 'từ 99,9 phần trăm', chung: ['K7'] },
    { net: 'điểm sôi', giaTri: '165 độ C', chung: ['W1.9'] },
    { net: 'hãng', giaTri: 'BASF', chung: ['W2.1'] },
    { net: 'dạng', giaTri: 'lỏng', chung: ['W1.4', 'W1.99'] },
    { net: 'lẫn nguồn', giaTri: 'x', chung: ['K1', 'W1.2'] },
  ] } });
  can(p.phieu.dong.map((d) => d.id).join() === 'd1', p.phieu.dong);
  can(p.loaiBo.filter((b) => b.id).map((b) => `${b.id}:${b.lyDo}`).join() === 'd2:SO_KHONG_TON_TAI,d3:SO_KHONG_TON_TAI,d4:SO_KHONG_TON_TAI,d5:SO_KHONG_TON_TAI,d6:CHUNG_NHIEU_NGUON', p.loaiBo);
  can(p.loaiBo.find((b) => b.id === 'd5').so.join() === 'W1.99', p.loaiBo);
  can(p.loaiBo.filter((b) => b.danhTinh).map((b) => b.danhTinh).join() === 'K9,W1.1', 'danh tính chỉ lấy từ câu K có thật');
});
await ca('F3 người đọc tự chép chữ thay cho số: chữ đó bị bỏ qua; trich của phiếu luôn do máy lấy nguyên văn', async () => {
  const p = dungPhieu({ moTaKhach: MO_TA_11, bangChungWeb: WEB_11, nhap: { danhTinh: ['K1'], dong: [
    { net: 'chất liệu', giaTri: 'thép không gỉ', nguon: 'KHACH', trich: 'khách ghi hàng làm bằng thép không gỉ' },
    { net: 'là gì', giaTri: 'dung môi', chung: ['Hợp chất dùng trong phản ứng tổng hợp hóa chất'] },
    { net: 'dùng làm gì', giaTri: 'tổng hợp hoá chất', chung: ['K2'], trich: 'khách nói dùng làm thuốc', nguon: 'WEB_DUNG_MON', url: 'https://bia.example' },
    { net: 'dạng', giaTri: 'chất lỏng không màu, dung môi phân cực', chung: ['W1.4'], trich: '无色液体', nguon: 'KHACH' },
  ] } });
  can(p.loaiBo.map((b) => `${b.id}:${b.lyDo}`).join() === 'd1:THIEU_SO_BANG_CHUNG,d2:SO_KHONG_TON_TAI', p.loaiBo);
  const [d3, d4] = p.phieu.dong;
  can(d3.id === 'd3' && d3.nguon === 'KHACH' && d3.trich === 'Hợp chất dùng trong phản ứng tổng hợp hóa chất' && d3.url === undefined && d3.chung.join() === 'K2', d3);
  can(d4.id === 'd4' && d4.nguon === 'WEB_DUNG_MON' && d4.trich === 'Colourless liquid, polar solvent.' && d4.url === URL_11, d4);
  can(!JSON.stringify(p.phieu).includes('thép không gỉ') && !JSON.stringify(p.phieu).includes('làm thuốc') && !JSON.stringify(p.phieu).includes('无色'), 'chữ người đọc tự chép không được lọt vào phiếu');
});
await ca('F4 nguồn do máy suy ra: trang nhắc trọn tên riêng của hàng mới là WEB_DUNG_MON; tên gần giống, trang chung là WEB_CHUNG', async () => {
  const web9 = [
    { url: URL_9, tieuDe: 'S-200E / HD-3 Technical Data', doanTrich: 'S-200E / HD-3 is a thermal curing marking ink for printed wiring boards.' },
    { url: 'https://vi-du.example/s-200-wef10', tieuDe: 'S-200 WEF10 white marking ink', doanTrich: 'Two-component legend ink.' },
  ];
  const nhap = { danhTinh: ['K1'], dong: [
    { net: 'là gì', giaTri: 'mực đánh dấu đóng rắn bằng nhiệt', chung: ['W1.2'], nguon: 'WEB_DUNG_MON' },
    { net: 'là gì', giaTri: 'mực in chữ hai thành phần', chung: ['W2.2'], nguon: 'WEB_CHUNG' },
    { net: 'tên', giaTri: 'S-200 WEF10', chung: ['K1'], nguon: 'WEB_CHUNG' },
  ] };
  const p = dungPhieu({ moTaKhach: MO_TA_9, bangChungWeb: web9, nhap });
  can(p.phieu.dong.map((d) => d.nguon).join() === 'WEB_CHUNG,WEB_DUNG_MON,KHACH', p.phieu.dong.map((d) => d.nguon));
  can(p.danhTinh.includes('S-200 WEF10'), p.danhTinh);
  const khongKhai = dungPhieu({ moTaKhach: MO_TA_9, bangChungWeb: web9, nhap: { ...nhap, danhTinh: [] } });
  can(khongKhai.phieu.dong.map((d) => d.nguon).join() === 'WEB_CHUNG,WEB_CHUNG,KHACH', 'ngược: không chỉ ra câu chứa tên riêng thì mọi trang web chỉ là kiến thức chung');
  const kq = await di(MO_TA_9, khongKhai.phieu, { giu: { GOC: ['chuong:32'] }, phieu: ['d3'], dung: { GOC: { thieu: 'x', cauHoi: [{ hoi: 'Hàng là gì?', goiY: ['d1'] }] } } });
  can(kq.ketQua === 'DUNG_BUOC_0' && kq.cauHoi[0].luaChonGoiY[0].nguon === 'WEB_CHUNG', tom(kq));
});
await ca('F5 danh tính: số CAS khách viết (đúng chữ số kiểm tra) tự là danh tính; mã hàng trong câu được chỉ cũng tính; tên chung không kéo được trang lạ', async () => {
  const moTa5 = 'MKH 3311 - chất ức chế ăn mòn để sản xuất dầu nhớt bôi trơn CAS: 29385-43-1. 1BAG = 25KGM';
  const web5 = [
    { url: 'https://en.wikipedia.org/wiki/Tolyltriazole', tieuDe: 'Tolyltriazole', doanTrich: 'Tolyltriazole (CAS 29385-43-1) is a mixture of 4- and 5-methylbenzotriazole. It is used as a corrosion inhibitor for copper.' },
    { url: 'https://vi-du.example/corrosion', tieuDe: 'Corrosion inhibitors', doanTrich: 'Corrosion inhibitors for lubricants are often amine salts. CAS 29385-43-2 is listed. Packed 1 bag.' },
  ];
  const p = dungPhieu({ moTaKhach: moTa5, bangChungWeb: web5, nhap: { dong: [
    { net: 'chất', giaTri: 'tolyltriazole, hỗn hợp đồng phân 4- và 5-methylbenzotriazole', chung: ['W1.2'] },
    { net: 'chất', giaTri: 'muối amin', chung: ['W2.2'] },
  ] } });
  can(p.danhTinh.join() === '29385-43-1' && p.phieu.dong.map((d) => d.nguon).join() === 'WEB_DUNG_MON,WEB_CHUNG', [p.danhTinh, p.phieu.dong.map((d) => d.nguon)]);
  const ngay = dungPhieu({ moTaKhach: 'Bột màu, lô sản xuất 2024-12-5', bangChungWeb: [{ url: 'https://vi-du.example/tin', tieuDe: 'Tin ngày 2024-12-5', doanTrich: 'Bột màu vô cơ gốc oxit sắt.' }], nhap: { dong: [{ net: 'là gì', giaTri: 'bột màu oxit sắt', chung: ['W1.2'] }] } });
  can(ngay.danhTinh.length === 0 && ngay.phieu.dong[0].nguon === 'WEB_CHUNG', `dãy số giống CAS nhưng sai chữ số kiểm tra không phải danh tính: ${JSON.stringify(ngay.danhTinh)}`);
  const web2 = [{ url: 'http://www.scrl.co.kr/sub/product/product01.asp', tieuDe: 'Solder resist ink', doanTrich: 'SPI-606 series: liquid photoimageable solder resist for FPCB. Colors: green, yellow, blue, black.' }];
  const p2 = dungPhieu({ moTaKhach: 'SPI-606 MATT BLACK', bangChungWeb: web2, nhap: { danhTinh: ['K1'], dong: [{ net: 'là gì', giaTri: 'mực phủ chống hàn cảm quang dạng lỏng', chung: ['W1.2'] }] } });
  can(p2.phieu.dong[0].nguon === 'WEB_DUNG_MON' && p2.danhTinh.includes('SPI-606'), [p2.danhTinh, p2.phieu.dong[0].nguon]);
  const web8 = [{ url: URL_8, tieuDe: 'Shredding plastic lumps', doanTrich: 'Plastic lumps are created when extruders are started up or purged. Lumps of one polymer can be reground.' }];
  const p8 = dungPhieu({ moTaKhach: MO_TA_8, bangChungWeb: web8, nhap: { danhTinh: ['K1'], dong: [{ net: 'nguồn gốc', giaTri: 'cục thải khi xả máy', chung: ['W1.2'] }, { net: 'dạng', giaTri: 'dạng cục', chung: ['K2'] }] } });
  can(p8.phieu.dong.map((d) => d.nguon).join() === 'WEB_CHUNG,KHACH', `trang nói chung về "plastic lumps" không phải đúng món: ${p8.phieu.dong.map((d) => d.nguon)}`);
  const kq = await di(MO_TA_8, p8.phieu, { ...KB_8_CHOT_3915, phieu: ['d2'], sua: (khung, tl) => { if (khung.buoc === 'NHOM') for (const x of tl.xet) x.phieu = ['d1']; } });
  can(kq.ketQua === 'DUNG_HOI' && kq.ma === null && maViPham(kq).includes('NGUON_KHONG_DU_QUYET'), `phiếu máy dựng nối thẳng vào máy đi: ${tom(kq)}`);
});
await ca('F6 khai lệch chỉ giữ khi cả hai dòng còn trong phiếu; dòng lệch do dungPhieu dựng chặn được quyết định', async () => {
  const web12 = [{ url: URL_12, tieuDe: 'KF EPIOL-ME 101 (LGE)', doanTrich: 'Reactive diluent for epoxy resin, monofunctional glycidyl ether.' }];
  const nhap = { danhTinh: ['K1'], dong: [
    { net: 'là gì', giaTri: 'chất đóng rắn cho nhựa epoxy', chung: ['K3'] },
    { net: 'là gì', giaTri: 'chất pha loãng hoạt tính, glycidyl ether một nhóm chức', chung: ['W1.2'] },
    { net: 'bỏ', giaTri: 'x', chung: ['K99'] },
  ], lech: [{ dong: ['d1', 'd2'], ve: 'vai trò của hàng' }, { dong: ['d1', 'd3'], ve: 'dòng d3 đã bị bỏ' }] };
  const p = dungPhieu({ moTaKhach: MO_TA_12, bangChungWeb: web12, nhap });
  can(p.phieu.dong.map((d) => `${d.id}:${d.nguon}`).join() === 'd1:KHACH,d2:WEB_DUNG_MON' && p.phieu.lech.length === 1 && p.phieu.lech[0].dong.join() === 'd1,d2', p.phieu);
  const kq = await di(MO_TA_12, p.phieu, { ...KB_12, phieu: ['d2'] });
  can(kq.ketQua === 'DUNG_HOI' && kq.bacDung === BUOC.CHUONG && maViPham(kq).includes('DONG_PHIEU_DANG_LECH') && kq.ma === null, tom(kq));
});

// ═════════ G. Lời nhắc xuất ra cho bên nối LLM ═════════
await ca('G1 lời nhắc lập phiếu: bằng chứng có số, chỉ trả số, không chép, không tự ghi nguồn, không dịch tên', async () => {
  const ln = dungLoiNhacPhieu({ moTaKhach: MO_TA_11, bangChungWeb: WEB_11 });
  can(ln.user.includes('[K1] DIMETHYL ACETAMIDE') && ln.user.includes('[W1.3] It is an acyclic compound.') && ln.user.includes(URL_11), ln.user);
  can(/KHÔNG chép lại câu/.test(ln.system) && /Không tự ghi nguồn/.test(ln.system) && /Không dịch tên theo trí nhớ/.test(ln.system) && /chính bằng chứng có ghi tên dịch/.test(ln.system), ln.system);
  can(ln.bangChung.khach.length === 2 && !/trich/.test(ln.system), 'khuôn nháp không có trường trich');
});
await ca('G2 lời nhắc khi đi: đủ luật, bước làm lại nêu rõ vi phạm, không đòi chép chữ luật, không chứa lời dặn của giao thức khác', async () => {
  const khung = [];
  await diLuat({ moTaKhach: MO_TA_3, phieu: PHIEU_3 }, { docGia: async (k) => { khung.push(k); return docGiaKichBan({ ...KB_3, sua: (kh, tl) => { if (kh.buoc === 'CHUONG') tl.xet[0].luat = ['chuong:01:cg:1']; } })(k); } });
  const goc = dungLoiNhac(khung.find((k) => k.buoc === 'GOC'));
  can(/WEB_CHUNG/.test(goc.system) && /Không chép lại chữ luật/.test(goc.system) && /Không dịch tên theo trí nhớ/.test(goc.system) && /"goiY"/.test(goc.system) && /không viết số mã/.test(goc.system), goc.system);
  can(goc.user.includes('BƯỚC: GOC (MO)') && goc.user.includes('chuong:29') && goc.user.includes(JSON.stringify(MO_TA_3)), goc.user.slice(0, 300));
  can(!goc.user.includes('chuongNgoaiPhan') && !goc.user.includes('chuong:98'), 'Chương 98 đứng ngoài thang, không đưa vào lời nhắc bậc gốc');
  const lan2 = dungLoiNhac(khung.find((k) => k.buoc === 'CHUONG' && k.lan === 2));
  can(lan2.user.includes('LẦN TRẢ LỜI TRƯỚC BỊ BỎ VÌ') && lan2.user.includes('LUAT_NGOAI_GOI') && lan2.user.includes('chuong:01:cg:1'), lan2.user.slice(0, 600));
  can(lan2.user.includes('BƯỚC: CHUONG (MO)') && /gạch id của Chương/.test(lan2.user) && lan2.user.includes('"chuGiaiChuong"') && lan2.user.includes('chuong:21:cg:1'), 'lời nhắc bậc Chương mang trọn chú giải của gói');
  can(!lan2.user.includes('"huongDan"') && !lan2.user.includes('"ghiChu"') && !lan2.user.includes('"layDu"'), 'gói trong lời nhắc bỏ lời dặn của goi_bac');
  can(/phải có ít nhất một nhóm cũng dựa trên dòng như thế/.test(lan2.user) && !/cũng dựa trên dòng như thế/.test(dungLoiNhac({ ...khung.find((k) => k.buoc === 'CHUONG'), canNeo: false }).user), 'Chương đã neo thì lời nhắc nói rõ nhóm cũng phải neo; Chương chỉ được thêm thì không');
  const b0 = dungLoiNhac({ buoc: 'BUOC_0', kieu: 'HOI', moTaKhach: MO_TA_4, phieu: PHIEU_4, goi: null, luaChon: [] });
  can(b0.user.includes('bước này không có gói luật') && /chưa có dòng nào nói về chính món hàng/.test(b0.user), b0.user);
});

// ═════════ H. Đầu vào phá: 40.000 từ lặp, mọi regex của tệp, dưới 2 giây mỗi phép ═════════
await ca('H1 40.000 từ lặp qua mọi regex của tệp: mỗi phép dưới 2 giây', async () => {
  const N = 40000;
  const phaHoai = {
    tu: 'hàng '.repeat(N), nhom: 'nhóm '.repeat(N), phanNhom: 'phân nhóm số '.repeat(N), chuong: 'chương số '.repeat(N), so: '12.34. '.repeat(N), soLien: '12.34.'.repeat(N),
    cas: '12-34-5 '.repeat(N), gach: '1-2-'.repeat(N), trang: `nhóm${' '.repeat(N)}x`, gachRoi: 'a - '.repeat(N), ngoac: '(a) '.repeat(N), cham: 'a. '.repeat(N),
    motTu: 'a'.repeat(N * 6), xuongDong: 'a\n'.repeat(N), chamTrang: `a.${' '.repeat(N)}b`,
  };
  const goiGia = (dv) => {
    if (dv.goc) return { bac: 'gốc', luaChon: [{ id: 'phan:I', chuong: [{ id: 'chuong:01' }] }] };
    if (dv.ungVien) return { bac: '4 số', luaChon: dv.ungVien.map((id) => ({ id })) };
    return { bac: 'nhóm trong chương', nut: dv.nut, luaChon: [{ id: 'bieu:0101' }, { id: 'bieu:0102' }] };
  };
  for (const [ten, h] of Object.entries(phaHoai)) {
    const do_ = async (viec, fn) => { const t0 = Date.now(); await fn(); const ms = Date.now() - t0; can(ms < 2000, `${ten} / ${viec}: ${ms}ms`); };
    await do_('kiemCauHoi', () => { kiemCauHoi(h, h); kiemCauHoi(h.slice(0, 500), h); });
    await do_('danhSoBangChung', () => danhSoBangChung({ moTaKhach: h, bangChungWeb: [{ url: 'https://vi-du.example/a', tieuDe: h, doanTrich: h }] }));
    await do_('dungPhieu', () => dungPhieu({ moTaKhach: h, bangChungWeb: [{ url: 'https://vi-du.example/a', tieuDe: h, doanTrich: h }], nhap: { danhTinh: ['K1', 'K2', h], dong: [{ net: h, giaTri: h, chung: ['K1', 'K2'] }, { net: 'a', giaTri: 'b', chung: ['W1.1', 'W1.2', h] }], chuaBiet: [h], lech: [{ dong: ['d1', 'd2'], ve: h }] } }));
    await do_('dungLoiNhacPhieu', () => dungLoiNhacPhieu({ moTaKhach: h, bangChungWeb: [{ url: h, tieuDe: h, doanTrich: h }] }));
    await do_('diLuat', async () => {
      const kq = await diLuat({ moTaKhach: h, phieu: { dong: [{ id: 'd1', net: h, giaTri: h, nguon: 'KHACH', trich: h }, { id: 'd2', net: 'a', giaTri: h, nguon: 'KHACH', trich: h.slice(0, 300) }], chuaBiet: [h], lech: [{ dong: ['d1', 'd2'], ve: h }] } }, {
        goiBac: goiGia,
        docGia: async (khung) => ({ xet: khung.luaChon.map((id) => ({ id, quyet: 'GIU', luat: [h], phieu: ['d1', 'd2', h], lyDo: h })), dung: { thieu: h, cauHoi: [{ hoi: h, canCu: [h], goiY: ['d2', h] }, h], nhanh: [{ neu: h, thi: [h] }] } }),
      });
      can(kq.ketQua !== 'MA' && kq.ma === null, `đầu vào phá không được ra mã: ${tom(kq)}`);
    });
  }
  const t0 = Date.now();
  const that = await di(phaHoai.tu, { dong: [{ id: 'd1', net: 'là gì', giaTri: 'hàng', nguon: 'KHACH', trich: 'hàng hàng hàng' }], chuaBiet: [] }, { giu: { GOC: ['chuong:29'] }, dung: { GOC: { thieu: 'x', cauHoi: [{ hoi: 'Hàng là gì?' }] } } });
  can(that.ketQua === 'DUNG_BUOC_0' && that.bacDung === BUOC.GOC && Date.now() - t0 < 2000, `gói thật với lời khách 40.000 từ: ${Date.now() - t0}ms ${tom(that)}`);
});

console.log(`\n${dat} passed, ${sai} failed`);
process.exit(sai ? 1 : 0);
