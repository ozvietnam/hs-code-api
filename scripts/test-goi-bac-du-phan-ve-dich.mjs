// scripts/test-goi-bac-du-phan-ve-dich.mjs — Kiểm định kéo PHAN_VE/AP_DUNG cùng Phần/Chương và khép đủ chuGiaiDich khi HS_GOI_BAC_DU=1.
// Tất định, không LLM, không mạng, không ghi data/.
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { goiBac } = require(path.join(GOC, 'lib/tri-thuc/goi-bac.js'));
const LT = require(path.join(GOC, 'lib/tri-thuc/loai-tru.js'));
const { chu } = require(path.join(GOC, 'lib/tri-thuc/ghim-toa-do.js'));

const { kiem, xong } = boKiem('test-goi-bac-du-phan-ve-dich');
const sha256 = (obj) => crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');

function tatCaCauTrongGoi(r) {
  const m = new Map();
  for (const l of r.luaChon || []) if (l.chu != null) m.set(l.id, l.chu);
  for (const b of [...(r.soatLoaiTru || []), ...(r.chuGiaiDich || []), ...(r.chuGiaiDanChieu || [])]) {
    for (const [id, v] of Object.entries(b.cau || {})) m.set(id, v);
  }
  for (const b of r.phaiDoc || []) {
    for (const x of b.muc || []) {
      if (x.nguyenVan != null) m.set(x.id, x.nguyenVan);
      else if (x.cauDau) m.set(x.id, x.cauDau);
    }
  }
  for (const [id, v] of Object.entries(r.nguonDieuKien || {})) m.set(id, v);
  return m;
}

function idCuaGoi(r) {
  const s = new Set();
  for (const [id] of tatCaCauTrongGoi(r)) if (chu(id) != null) s.add(id);
  for (const b of r.phaiDoc || []) for (const x of b.muc || []) if (chu(x.id) != null) s.add(x.id);
  return s;
}

function kiemSieuTap(cu, du) {
  const mapDu = tatCaCauTrongGoi(du);
  const tron = new Set([...mapDu.entries()].filter(([id, v]) => v === chu(id)).map(([id]) => id));
  const co = (id) => {
    if (tron.has(id)) return true;
    const g = id.split('#')[0];
    return g !== id && tron.has(g) && String(chu(g)).includes(String(chu(id)).trim());
  };
  return [...idCuaGoi(cu)].filter((id) => !co(id));
}

// 1. Hàm thuần LT.luatKeoCungGoc
{
  const k8483 = LT.luatKeoCungGoc('8483');
  const k8409 = LT.luatKeoCungGoc('8409');
  kiem('luatKeoCungGoc(8483) kéo đủ phan:XVI:cg:2 và 2:a..c',
    ['phan:XVI:cg:2', 'phan:XVI:cg:2:a', 'phan:XVI:cg:2:b', 'phan:XVI:cg:2:c'].every((id) => k8483.includes(id)),
    k8483.join(','));
  kiem('luatKeoCungGoc(8409) kéo đủ phan:XVI:cg:2 và 2:a..c',
    ['phan:XVI:cg:2', 'phan:XVI:cg:2:a', 'phan:XVI:cg:2:b', 'phan:XVI:cg:2:c'].every((id) => k8409.includes(id)),
    k8409.join(','));
  kiem('luatKeoCungGoc không trùng id và mọi id đều có nguyên văn kho',
    k8483.length === new Set(k8483).size && k8483.every((id) => chu(id) != null));
  const chiApDung = LT.luatKeoCungGoc('8483', { loai: ['AP_DUNG'] });
  kiem('luatKeoCungGoc lọc đúng tuyChon.loai = [AP_DUNG]',
    chiApDung.includes('phan:XVI:cg:2') && !chiApDung.includes('phan:XVI:cg:2:a'),
    chiApDung.join(','));
}

// 2. Đối chứng SHA-256 khi HS_GOI_BAC_DU TẮT (khớp từng bit với origin/main)
const BASELINE_OFF = {
  '8483': 'c8ac03b527655a79c666214eb3e9b5ae40201340cc2e1af2ebc78e91f0a86c2a',
  '8409': 'ac81aa7c5ad13b4cc6cf4957deb9aed0d9e2344c360a42c3cc13b2b8dd6f5eca',
  '6001': '123fc901922e84df6cb29fd403c78a683a5532e094ab6113069e937a9dcbc1a8',
  '6005': '76295bc348f92cbca917b5f9863ba0a03fc8daa3d33735b3f07d5260ce257819',
  '6802': '84e8531b57f5b7bbbe7ee28b5d303a2b7fb44b8399f6c4e25c6513c9dcb01770',
  '2309': '559aa3bdf6126683da1995f4c99c2309ca3d3ed68d63d0cd2fb8620a53a2466b',
  '8108': 'efb7856165c5512cd40a0b225218906f6f164d9bbede3e7b654f6878771a7142',
  '8504': 'fa0da7f2cd80e08b85b42bf2b2f1715508626654fd010a5ab0492aa61d408c2f',
  '3926': '1d0d5122eeccd3ffa4a291664458ba073740c1baae0000a0b26117339df52adf',
  '8501': 'b2046799c846e95eef2f17a285ef68a8dd532bbe47ee6fee3fddeb3653d0ba2e',
  '1504': '4554811d5f39bf8c1bc79d4977ef1e0582320c590344747b272168d22fe81e4c',
  '5911': '752f902f27be15cd92e38616c774701ee6d99d915054ad1f52d82da0a0176712',
};

const gocOff = {};
delete process.env.HS_GOI_BAC_DU;
for (const [m, expected] of Object.entries(BASELINE_OFF)) {
  const r = goiBac({ ungVien: [m] });
  gocOff[m] = r;
  const actual = sha256(r);
  kiem(`HS_GOI_BAC_DU TẮT (${m}) khớp SHA-256 origin/main`, actual === expected, `got=${actual}`);
}

// 3. Khi HS_GOI_BAC_DU=1: 8483 & 8409 kéo trọn phan:XVI:cg:2 và phan:XVI:cg:2:a..c
process.env.HS_GOI_BAC_DU = '1';
for (const m of ['8483', '8409']) {
  const r = goiBac({ ungVien: [m] });
  const cauSoat = Object.assign({}, ...(r.soatLoaiTru || []).map((b) => b.cau));
  const duIds = ['phan:XVI:cg:2', 'phan:XVI:cg:2:a', 'phan:XVI:cg:2:b', 'phan:XVI:cg:2:c'];
  kiem(`HS_GOI_BAC_DU=1 (${m}) có trọn nguyên văn phan:XVI:cg:2 và 2:a..c trong soatLoaiTru`,
    duIds.every((id) => cauSoat[id] === chu(id)),
    duIds.filter((id) => cauSoat[id] !== chu(id)).join(','));
  kiem(`HS_GOI_BAC_DU=1 (${m}) không còn chuGiaiDichConLai`,
    !r.chuGiaiDichConLai || r.chuGiaiDichConLai.length === 0,
    JSON.stringify(r.chuGiaiDichConLai));
  const mat = kiemSieuTap(gocOff[m], r);
  kiem(`HS_GOI_BAC_DU=1 (${m}) là siêu tập nguyên văn của gói tắt`, mat.length === 0, mat.join(','));
}

// 4. Khi HS_GOI_BAC_DU=1: 6001 khép đủ chuGiaiDich chuong:59 (ông, cha và trọn nút #1 + #2 của chuong:59:cg:2:a:1)
{
  const r = goiBac({ ungVien: ['6001'] });
  const d59 = (r.chuGiaiDich || []).find((b) => b.den === 'chuong:59');
  kiem('HS_GOI_BAC_DU=1 (6001) có chuGiaiDich đích chuong:59', Boolean(d59), JSON.stringify((r.chuGiaiDich || []).map((b) => b.den)));
  const cau59 = d59 ? d59.cau : {};
  const du59 = ['chuong:59:cg:2', 'chuong:59:cg:2:a', 'chuong:59:cg:2:a:1'];
  kiem('HS_GOI_BAC_DU=1 (6001) mang trọn ông, cha và nút chuong:59:cg:2:a:1 (gồm cả #1 và #2)',
    du59.every((id) => cau59[id] === chu(id))
      && String(cau59['chuong:59:cg:2:a:1'] || '').includes(chu('chuong:59:cg:2:a:1#1').trim())
      && String(cau59['chuong:59:cg:2:a:1'] || '').includes(chu('chuong:59:cg:2:a:1#2').trim()),
    Object.keys(cau59).join(','));
  kiem('HS_GOI_BAC_DU=1 (6001) không cắt mất bất kỳ đích nào vào chuGiaiDichConLai',
    !r.chuGiaiDichConLai || r.chuGiaiDichConLai.length === 0,
    JSON.stringify(r.chuGiaiDichConLai));
  const mat = kiemSieuTap(gocOff['6001'], r);
  kiem('HS_GOI_BAC_DU=1 (6001) là siêu tập nguyên văn của gói tắt', mat.length === 0, mat.join(','));
}

// 5. Đối chứng các nhóm còn lại + cụm nhiều ứng viên với HS_GOI_BAC_DU=1
for (const m of Object.keys(BASELINE_OFF)) {
  const r = goiBac({ ungVien: [m] });
  const mat = kiemSieuTap(gocOff[m], r);
  const saiNguyenVan = [...tatCaCauTrongGoi(r).entries()].filter(([id, v]) => chu(id) != null && v !== chu(id)).map(([id]) => id);
  kiem(`HS_GOI_BAC_DU=1 (${m}) siêu tập + nguyên văn + 0 chuGiaiDichConLai + kichThuoc <= 45 KB`,
    mat.length === 0 && saiNguyenVan.length === 0 && (!r.chuGiaiDichConLai || !r.chuGiaiDichConLai.length) && r.kichThuoc <= 45 * 1024,
    `mat=${mat.length} sai=${saiNguyenVan.length} dichConLai=${JSON.stringify(r.chuGiaiDichConLai)} size=${r.kichThuoc}`);
}

{
  delete process.env.HS_GOI_BAC_DU;
  const cuCum = goiBac({ ungVien: ['8483', '8409'] });
  process.env.HS_GOI_BAC_DU = '1';
  const duCum = goiBac({ ungVien: ['8483', '8409'] });
  const cauSoat = Object.assign({}, ...(duCum.soatLoaiTru || []).map((b) => b.cau));
  const mat = kiemSieuTap(cuCum, duCum);
  kiem('HS_GOI_BAC_DU=1 cụm [8483, 8409] có phan:XVI:cg:2:a và là siêu tập nguyên văn',
    cauSoat['phan:XVI:cg:2:a'] === chu('phan:XVI:cg:2:a') && mat.length === 0 && (!duCum.chuGiaiDichConLai || !duCum.chuGiaiDichConLai.length),
    `mat=${mat.join(',')}`);
}

delete process.env.HS_GOI_BAC_DU;
xong();
