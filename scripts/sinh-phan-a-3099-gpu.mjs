#!/usr/bin/env node
/**
 * scripts/sinh-phan-a-3099-gpu.mjs — Bo sinh Phan A (#3099 dot 2, 795 nhom) chay qua cong GPU ADR-0043.
 *
 * Chi dung du lieu cong khai cua repo (bieu thue, tax.json, notes.json, so-tay khong WCO).
 * Tuyen doi khong dung du lieu rieng tu, khong WCO, khong ky tu phan tram ASCII (0x25).
 * Ho tro chay tiep (resume) an toan theo nhom4 tu id "gpu3099:<nhom4>:<muc>" trong ket-qua.jsonl.
 */
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { khongDau, xayChiMucBoThu3099 } from './kiem-lot-bo-thu-3099.mjs';
import { G10, kiemTraDuongDanRaAnToan } from './sinh-du-lieu-day-nhan-dang-nhom.mjs';
import { kiemLoPhanA3099 } from './kiem-va-rap-phan-a-3099.mjs';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const TRAN_CHO_429_MS = 1800 * 1000;
const CHOP_NHOM = [
  'TEN', 'TEN', 'TEN',
  'TEN_CHAT_LIEU_CONG_DUNG', 'TEN_CHAT_LIEU_CONG_DUNG',
  'TEN_CHAT_LIEU_CONG_DUNG', 'TEN_CHAT_LIEU_CONG_DUNG',
  'TIN_RAO', 'TIN_RAO', 'TIN_RAO',
];
const CHOP_NGON_NGU = ['vi', 'vi', 'vi', 'vi', 'vi', 'vi', 'en', 'en', 'zh', 'zh'];

/** Danh sach 795 nhom dot 2 (#3099 binh luan 7749011591): moi nhom < 10 vi du ngoai dot 1 va lo thu 30 nhom. */
export const NHOM_795_DOT_2 = (
  '0101 0102 0103 0104 0105 0201 0202 0203 0204 0205 0206 0207 0208 0209 0210 '
  + '0301 0302 0305 0307 0308 0309 0401 0402 0403 0404 0405 0406 0407 0408 0409 0410 '
  + '0501 0502 0504 0505 0506 0507 0508 0510 0601 0602 0603 0604 '
  + '0701 0702 0704 0705 0706 0707 0708 0710 0711 0712 0713 0714 '
  + '0801 0802 0803 0804 0805 0806 0807 0808 0809 0810 0811 0812 0813 0814 '
  + '0901 0902 0903 0904 0905 0906 0907 0908 0909 0910 '
  + '1001 1002 1003 1004 1005 1006 1007 1008 1101 1102 1103 1104 1105 1106 1107 1108 1109 '
  + '1201 1202 1203 1204 1205 1206 1207 1208 1210 1213 1214 1301 1401 '
  + '1501 1502 1503 1504 1505 1506 1507 1508 1509 1510 1511 1512 1514 1515 1520 1521 1522 '
  + '1601 1603 1604 1605 1701 1703 1801 1802 1803 1804 1805 2006 2105 '
  + '2201 2203 2204 2205 2206 2207 2209 2302 2303 2304 2305 2306 2307 2308 2401 2402 2403 2404 '
  + '2501 2502 2503 2504 2505 2506 2507 2509 2510 2511 2512 2513 2514 2515 2516 2518 2519 2520 2521 2522 2523 2524 2525 2526 2528 2529 '
  + '2601 2602 2603 2604 2605 2606 2607 2608 2609 2610 2611 2612 2613 2614 2615 2616 2618 2619 2621 '
  + '2701 2702 2703 2704 2705 2706 2708 2709 2711 2712 2713 2714 2715 2716 '
  + '2801 2802 2803 2804 2805 2806 2807 2808 2809 2810 2812 2813 2814 2815 2816 2817 2818 2819 2820 2821 2822 2823 2824 2826 2828 2829 2830 2831 2832 2833 2834 2836 2837 2839 2840 2841 2845 2846 2847 2849 2850 '
  + '2902 2906 2908 2911 2912 2913 2919 2923 2925 2926 2927 2928 2929 2932 2935 2938 2940 2941 2942 '
  + '3001 3003 3101 3102 3103 3104 3201 3202 3205 3207 3209 3210 3211 3213 3214 3303 3305 3306 '
  + '3501 3502 3503 3507 3601 3602 3603 3604 3605 3701 3702 3703 3704 3705 3706 3707 '
  + '3803 3805 3807 3811 3813 3814 3815 3816 3817 3818 3819 3820 3821 3823 3826 3827 '
  + '3912 3913 3915 3917 3918 3925 4001 4002 4003 4004 4005 4007 4008 4014 4017 '
  + '4101 4102 4103 4104 4105 4106 4107 4112 4113 4114 4115 4201 4203 4205 4206 4301 4302 4303 4304 '
  + '4401 4402 4403 4404 4405 4406 4408 4409 4410 4411 4413 4414 4416 4417 4419 4420 '
  + '4501 4502 4503 4504 4601 4602 4701 4702 4703 4704 4705 4706 4707 '
  + '4801 4803 4804 4805 4806 4808 4809 4810 4813 4814 4816 4817 4818 4822 '
  + '4901 4902 4903 4904 4905 4906 4907 4909 4910 '
  + '5001 5002 5003 5004 5005 5006 5007 5101 5102 5103 5104 5105 5106 5107 5108 5109 5110 5111 5112 5113 '
  + '5201 5202 5203 5204 5205 5206 5301 5302 5303 5305 5306 5307 5308 5310 5311 '
  + '5402 5403 5404 5405 5406 5408 5501 5502 5503 5504 5505 5506 5507 5509 5514 5515 5516 '
  + '5604 5606 5608 5701 5702 5704 5801 5802 5803 5805 5807 5808 5809 5811 5901 5902 5904 5905 5906 5908 5909 5910 '
  + '6002 6003 6006 6111 6113 6117 6205 6206 6207 6209 6210 6213 6217 6306 6308 6309 6310 '
  + '6403 6406 6501 6502 6505 6507 6602 6701 6703 6801 6803 6805 6807 6808 6811 6813 '
  + '6901 6902 6904 6905 6906 6909 6913 6914 '
  + '7001 7002 7003 7004 7005 7008 7010 7011 7013 7014 7015 7016 7017 '
  + '7101 7102 7103 7104 7105 7106 7107 7108 7109 7110 7111 7112 7113 7114 7115 7116 7117 7118 '
  + '7201 7203 7206 7207 7211 7213 7215 7218 7219 7220 7221 7222 7223 7224 7225 7227 7229 '
  + '7301 7302 7303 7305 7307 7309 7312 7313 7314 7315 7316 7317 7319 7321 7322 7323 '
  + '7401 7402 7403 7404 7405 7406 7409 7410 7411 7413 7415 7501 7502 7503 7504 7505 7506 7507 7508 '
  + '7601 7602 7603 7604 7605 7606 7608 7609 7610 7611 7613 7614 7616 '
  + '7801 7802 7804 7806 7901 7902 7903 7904 7905 7907 8001 8002 8007 '
  + '8101 8103 8104 8105 8106 8108 8109 8110 8111 8112 8113 8201 8203 8208 8209 8210 8214 8308 8309 8310 '
  + '8411 8417 8423 8426 8427 8429 8430 8431 8434 8435 8439 8440 8441 8442 8444 8446 8447 8449 8450 '
  + '8454 8457 8458 8463 8465 8468 8470 8474 8475 8476 8477 8478 8480 8482 8484 8485 8487 '
  + '8502 8505 8506 8511 8519 8521 8522 8524 8527 8529 8533 8534 8535 8540 8545 8546 8549 '
  + '8601 8602 8603 8604 8605 8606 8607 8609 8701 8702 8706 8707 8709 8710 8713 '
  + '8801 8802 8804 8805 8806 8807 8901 8902 8903 8904 8905 8906 8907 8908 '
  + '9002 9005 9007 9008 9011 9012 9014 9016 9020 9024 9026 9028 9032 9033 '
  + '9101 9103 9104 9105 9106 9108 9109 9110 9111 9112 9205 9206 9207 9208 '
  + '9301 9302 9303 9304 9305 9307 9401 9402 9404 9505 9507 '
  + '9601 9602 9604 9605 9606 9608 9610 9611 9614 9617 9618 9620 9701 9702 9703 9704 9705 9706'
).split(' ');

const HUONG_DAN_HE_THONG = [
  'Ban la chuyen vien XNK Viet Nam tao du lieu mo ta hang hoa thuc te cua nguoi mua / san TMĐT cho tung nhom 4 so HS (#3099 Phan A).',
  'CHI bam theo tai lieu cong khai duoc cap (bieu thue, dong con, chu giai chuong, so tay). KHONG nhac ma HS, KHONG nhac so nhom/chuong 4-8 so, KHONG dung ky tu phan tram, KHONG ghi ten cong ty hay ma so thue.',
  'Cac mo ta KHONG duoc sao chep nguyen van ten nhom bieu thue; phai la cach nguoi mua / nha cung cap / tin rao Viet Nam, tieng Anh, tieng Trung go that.',
  'Tra ve DUY NHAT mot doi tuong JSON hop le theo dang: {"dienHinh":[{"slot":1,"ngonNgu":"vi","mucChiTiet":"TEN","loi":"..."},...],"deNham":[{"chiSoLoaiTru":0,"ngonNgu":"vi","mucChiTiet":"TEN_CHAT_LIEU_CONG_DUNG","loi":"..."}]}.',
].join(' ');

export function chuanUrlCongGpu(rawUrl = process.env.OZ_GPU_URL || 'http://127.0.0.1:11434') {
  const s = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!s) return 'http://127.0.0.1:11434/v1';
  return s.endsWith('/v1') ? s : `${s}/v1`;
}

export function napTaiNguyenCongKhai() {
  const taxRaw = JSON.parse(fs.readFileSync(path.join(GOC, 'data/tax.json'), 'utf8'));
  const notesRaw = JSON.parse(fs.readFileSync(path.join(GOC, 'data/notes.json'), 'utf8'));
  const dongTheoNhom = new Map();
  for (const x of Object.values(taxRaw)) {
    if (!x || !/^\d{8}$/.test(String(x.hs || ''))) continue;
    const h4 = String(x.hs).slice(0, 4);
    if (!dongTheoNhom.has(h4)) dongTheoNhom.set(h4, []);
    dongTheoNhom.get(h4).push({
      hs: x.hs,
      vn: String(x.vn || '').normalize('NFC').replace(/^[-\s]+/, '').replace(/\s+/g, ' ').trim(),
      en: String(x.en || '').replace(/\s+/g, ' ').trim(),
    });
  }
  return {
    dongTheoNhom,
    notesRaw,
    chiMucBoThu: xayChiMucBoThu3099(),
  };
}

export function taoTaiLieuCongKhaiNhom(nhom4, taiNguyen) {
  const chuBieu = G10.chuNhom(nhom4);
  if (!chuBieu) return null;
  let enBieu = '';
  try { enBieu = String(chu(`en:${nhom4}`) || '').trim(); } catch { enBieu = ''; }

  const dongCon = [];
  const thayDong = new Set();
  for (const d of (taiNguyen.dongTheoNhom.get(nhom4) || [])) {
    if (!d.vn || /^(?:loại khác|khác)$/iu.test(d.vn)) continue;
    const key = khongDau(d.vn);
    if (!key || thayDong.has(key)) continue;
    thayDong.add(key);
    dongCon.push({ vn: d.vn.slice(0, 140), en: d.en.slice(0, 140) });
    if (dongCon.length >= 14) break;
  }

  const chuongKey = String(Number(nhom4.slice(0, 2)));
  const ghiChuChuong = String(taiNguyen.notesRaw[chuongKey] || '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 1400);

  let phamVi = '';
  const loaiTruHopLe = [];
  const pSoTay = path.join(GOC, 'data/so-tay', `${nhom4}.json`);
  const nguonCo = [`bieu:${nhom4}`];
  if (fs.existsSync(pSoTay)) {
    try {
      const st = JSON.parse(fs.readFileSync(pSoTay, 'utf8'));
      const pvNguon = String(st?.phamVi?.nguon || '');
      if (st?.phamVi?.text && !pvNguon.startsWith('wco')) {
        phamVi = String(st.phamVi.text).normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 600);
        nguonCo.push(`so-tay:${nhom4}`);
      }
      const thayDich = new Set();
      for (const lt of (Array.isArray(st?.loaiTru) ? st.loaiTru : [])) {
        const dich = String(lt?.sangNhom || '').trim();
        const trich = String(lt?.trich || '').normalize('NFC').replace(/\s+/g, ' ').trim();
        const ng = String(lt?.nguon || '');
        if (!/^\d{4}$/.test(dich) || dich === nhom4 || !G10.chuNhom(dich)) continue;
        if (trich.length < 8 || ng.startsWith('wco')) continue;
        const kDich = `${dich}|${khongDau(lt?.dieuKien || '')}`;
        if (thayDich.has(kDich)) continue;
        thayDich.add(kDich);
        loaiTruHopLe.push({
          chiSoLoaiTru: loaiTruHopLe.length,
          sangNhom: dich,
          chuNhomDich: G10.chuNhom(dich),
          dieuKien: String(lt?.dieuKien || '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 240),
          trich: trich.slice(0, 420),
        });
        if (loaiTruHopLe.length >= 3) break;
      }
    } catch { /* bo qua so tay loi dinh dang */ }
  }
  if (ghiChuChuong) nguonCo.push(`chuong:${nhom4.slice(0, 2)}`);

  return {
    nhom4,
    chuBieu,
    enBieu,
    dongCon,
    phamVi,
    ghiChuChuong,
    nguonCo,
    loaiTruHopLe,
  };
}

export function taoYeuCauNhom(tl, { soLuongDienHinh = 10, boQuaLoaiTru = false } = {}) {
  const slots = [];
  for (let i = 0; i < soLuongDienHinh; i += 1) {
    slots.push({
      slot: i + 1,
      ngonNgu: CHOP_NGON_NGU[i] || (i - Math.floor(i / 3) * 3 === 0 ? 'en' : 'vi'),
      mucChiTiet: CHOP_NHOM[i] || 'TEN_CHAT_LIEU_CONG_DUNG',
    });
  }
  return JSON.stringify({
    nhomGoc: tl.nhom4,
    moTaNhomThamKhaoKhongDuocChepNguyenVan: tl.chuBieu,
    ...(tl.enBieu ? { moTaTiengAnh: tl.enBieu } : {}),
    ...(tl.phamVi ? { phamViSoTay: tl.phamVi } : {}),
    ...(tl.dongCon.length ? { dongConTrongBieu: tl.dongCon } : {}),
    ...(tl.ghiChuChuong ? { chuGiaiChuong: tl.ghiChuChuong } : {}),
    yeuCauDienHinh: {
      soLuong: slots.length,
      quyTac: 'Viet dung so luong cac mat hang khac nhau cua nhom nay theo tung slot (ngonNgu + mucChiTiet). Khong nhac bat ky ma so 4..8 chu so nao va khong dung ky tu phan tram.',
      slots,
    },
    ...(!boQuaLoaiTru && tl.loaiTruHopLe.length
      ? {
          yeuCauDeNham: {
            quyTac: 'Voi moi muc loaiTru duoi day, viet 1 mo ta hang hoa bi loai sang nhom dich (khong chuan doan ma, khong chep trich nguyen van lam loi hang). Chi giu chiSoLoaiTru, ngonNgu, mucChiTiet, loi.',
            danhSachLoaiTru: tl.loaiTruHopLe.map((x) => ({
              chiSoLoaiTru: x.chiSoLoaiTru,
              dieuKienBiLoai: x.dieuKien,
              nhomDichThamKhao: x.chuNhomDich,
              trichNguon: x.trich,
            })),
          },
        }
      : {}),
  });
}

function phanTichJsonAnToan(raw) {
  const s = String(raw || '').slice(0, 80000).trim();
  if (!s) return null;
  try { return JSON.parse(s); } catch { /* thu cat ngoac nhon */ }
  const i1 = s.indexOf('{');
  const i2 = s.lastIndexOf('}');
  if (i1 >= 0 && i2 > i1) {
    try { return JSON.parse(s.slice(i1, i2 + 1)); } catch { return null; }
  }
  return null;
}

function nguCoHuy(ms, signal) {
  if (!signal) return new Promise((r) => setTimeout(r, ms));
  if (signal.aborted) return Promise.reject(new Error('Bi ngat boi SIGTERM'));
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Bi ngat boi SIGTERM'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export async function goiCongGpuJson(messages, {
  baseUrl = chuanUrlCongGpu(),
  model = String(process.env.OZ_GPU_MODEL || 'gemma4:31b').trim(),
  apiKey = String(process.env.OZ_GPU_API_KEY || 'oz-gpu-local').trim(),
  temperature = 0.4,
  maxTokens = 4096,
  timeoutMs = 120000,
  maxRetryWaitMs = TRAN_CHO_429_MS,
  signal = null,
  sleep = nguCoHuy,
} = {}) {
  let choCongMs = 0;
  let res = null;
  while (true) {
    if (signal?.aborted) throw new Error('Bi ngat boi SIGTERM');
    const reqSignal = signal
      ? AbortSignal.any([AbortSignal.timeout(timeoutMs), signal])
      : AbortSignal.timeout(timeoutMs);
    res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
      }),
      signal: reqSignal,
    });
    if ((res.status === 429 || res.status === 503) && choCongMs < maxRetryWaitMs) {
      await res.text().catch(() => '');
      const rawRetry = res.headers?.get?.('retry-after');
      const parsed = rawRetry != null && rawRetry !== '' ? Number(rawRetry) : NaN;
      const giay = Number.isFinite(parsed) && parsed > 0 ? parsed : 20;
      const waitMs = Math.min(giay * 1000, maxRetryWaitMs - choCongMs);
      choCongMs += waitMs;
      await sleep(waitMs, signal);
      continue;
    }
    break;
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
  }
  let raw = (await res.text()).trim();
  while (/data:[ \t]*\[DONE\]$/.test(raw)) {
    raw = raw.replace(/data:[ \t]*\[DONE\]$/, '').trim();
  }
  const data = JSON.parse(raw);
  const content = data?.choices?.[0]?.message?.content ?? '';
  const parsed = phanTichJsonAnToan(content);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Phan hoi JSON khong hop le tu mo hinh GPU');
  }
  return parsed;
}

const LA_KY_TU_CAT_DAU = /^[-\u2022\s"']$/;

export function lamSachLoiKhach(raw) {
  const nfc = String(raw || '').normalize('NFC');
  let dau = 0;
  let cuoi = nfc.length;
  while (dau < cuoi && LA_KY_TU_CAT_DAU.test(nfc[dau])) dau += 1;
  while (cuoi > dau && LA_KY_TU_CAT_DAU.test(nfc[cuoi - 1])) cuoi -= 1;
  let s = nfc.slice(dau, cuoi).replace(/\s+/g, ' ').trim();
  if (s.includes(KY_TU_PHAN_TRAM)) {
    s = s.split(KY_TU_PHAN_TRAM).join(' phan tram').replace(/\s+/g, ' ').trim();
  }
  return s;
}

export function locVaChuanHoaKetQuaNhom(tl, parsed, { chiMucBoThu, daThayLoi, tienToId = 'gpu3099' }) {
  const ketQua = [];
  const loiTuChoi = [];
  const dsDienHinh = Array.isArray(parsed?.dienHinh) ? parsed.dienHinh : [];
  let stt = 0;

  for (let i = 0; i < dsDienHinh.length && stt < 10; i += 1) {
    const muc = dsDienHinh[i];
    if (!muc || typeof muc !== 'object') continue;
    const ngonNgu = ['vi', 'en', 'zh'].includes(muc.ngonNgu) ? muc.ngonNgu : (CHOP_NGON_NGU[i] || 'vi');
    const mucChiTiet = ['TEN', 'TEN_CHAT_LIEU_CONG_DUNG', 'TIN_RAO'].includes(muc.mucChiTiet)
      ? muc.mucChiTiet
      : (CHOP_NHOM[i] || 'TEN_CHAT_LIEU_CONG_DUNG');
    const loi = lamSachLoiKhach(muc.loi);
    const id = `${tienToId}:${tl.nhom4}:${String(stt + 1).padStart(2, '0')}`;
    const candidate = {
      id,
      nhom4: tl.nhom4,
      loi,
      ngonNgu,
      mucChiTiet,
      loai: 'DIEN_HINH',
      nguon: tl.nguonCo,
    };
    const keyLoi = khongDau(loi);
    if (!keyLoi || daThayLoi.has(keyLoi)) {
      loiTuChoi.push('TRUNG_TOAN_LO');
      continue;
    }
    const ck = kiemLoPhanA3099([candidate], { nguongGiong: 0.70, chiMucBoThu });
    if (ck.soDat === 1) {
      daThayLoi.add(keyLoi);
      ketQua.push(candidate);
      stt += 1;
    } else if (ck.dongTruot[0]) {
      loiTuChoi.push(`${ck.dongTruot[0].lyDo}:${ck.dongTruot[0].chiTiet}`);
    }
  }

  const dsDeNham = Array.isArray(parsed?.deNham) ? parsed.deNham : [];
  const daDungIdx = new Set();
  for (let i = 0; i < dsDeNham.length && daDungIdx.size < 3; i += 1) {
    const muc = dsDeNham[i];
    if (!muc || typeof muc !== 'object') continue;
    const idx = Number(muc.chiSoLoaiTru);
    const lt = Number.isInteger(idx) ? tl.loaiTruHopLe[idx] : null;
    if (!lt || daDungIdx.has(idx)) continue;
    const ngonNgu = ['vi', 'en', 'zh'].includes(muc.ngonNgu) ? muc.ngonNgu : 'vi';
    const mucChiTiet = ['TEN', 'TEN_CHAT_LIEU_CONG_DUNG', 'TIN_RAO'].includes(muc.mucChiTiet)
      ? muc.mucChiTiet
      : 'TEN_CHAT_LIEU_CONG_DUNG';
    const loi = lamSachLoiKhach(muc.loi);
    const id = `${tienToId}:${tl.nhom4}:dn${daDungIdx.size + 1}`;
    const candidate = {
      id,
      nhom4: lt.sangNhom,
      loi,
      ngonNgu,
      mucChiTiet,
      loai: 'DE_NHAM',
      nguon: [`so-tay:${tl.nhom4}`, `bieu:${lt.sangNhom}`],
      trich: lt.trich,
    };
    const keyLoi = khongDau(loi);
    if (!keyLoi || daThayLoi.has(keyLoi)) continue;
    const ck = kiemLoPhanA3099([candidate], { nguongGiong: 0.70, chiMucBoThu });
    if (ck.soDat === 1) {
      daThayLoi.add(keyLoi);
      daDungIdx.add(idx);
      ketQua.push(candidate);
    } else if (ck.dongTruot[0]) {
      loiTuChoi.push(`dn:${ck.dongTruot[0].lyDo}`);
    }
  }

  return { ketQua, loiTuChoi };
}

export function docTrangThaiResume(raPath) {
  const nhomDaXong = new Set();
  const idDaCo = new Set();
  const daThayLoi = new Set();
  if (!raPath || !fs.existsSync(raPath)) return { nhomDaXong, idDaCo, daThayLoi };
  for (const raw of fs.readFileSync(raPath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    try {
      const obj = JSON.parse(line);
      if (obj && typeof obj.id === 'string' && obj.id) {
        idDaCo.add(obj.id);
        const m = /^gpu3099[a-z0-9_-]*:(\d{4}):/i.exec(obj.id);
        if (m) nhomDaXong.add(m[1]);
      }
      if (obj && typeof obj.loi === 'string' && obj.loi) {
        const k = khongDau(obj.loi);
        if (k) daThayLoi.add(k);
      }
    } catch {
      // Bo qua dong cuoi bi cat do neu ngat ngang giua chung.
    }
  }
  return { nhomDaXong, idDaCo, daThayLoi };
}

function damBaoXuongDongCuoi(filePath) {
  if (!fs.existsSync(filePath)) return;
  const sz = fs.statSync(filePath).size;
  if (sz <= 0) return;
  const buf = Buffer.alloc(1);
  const fd = fs.openSync(filePath, 'r');
  try {
    fs.readSync(fd, buf, 0, 1, sz - 1);
  } finally {
    fs.closeSync(fd);
  }
  if (buf[0] !== 10) fs.appendFileSync(filePath, '\n', 'utf8');
}

export function docDanhSachNhomVao(vaoPath = null, gioiHan = 0) {
  let ds;
  if (vaoPath) {
    const abs = path.resolve(String(vaoPath));
    ds = [];
    for (const raw of fs.readFileSync(abs, 'utf8').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      if (/^\d{4}$/.test(line)) { ds.push(line); continue; }
      const obj = JSON.parse(line);
      const h4 = String(obj?.nhom4 || obj?.id || '').replace(/^nhom:/, '').trim();
      if (/^\d{4}$/.test(h4)) ds.push(h4);
    }
  } else {
    ds = [...NHOM_795_DOT_2];
  }
  return gioiHan > 0 ? ds.slice(0, gioiHan) : ds;
}

export function tuChamLoPhanA(raPath, nhomMucTieu, { minPassRate = 0.9, nguongGiong = 0.70 } = {}) {
  const tapMucTieu = Array.isArray(nhomMucTieu) || nhomMucTieu instanceof Set
    ? new Set([...nhomMucTieu].map((n) => String(n).trim()).filter(Boolean))
    : null;
  const tongNhom = tapMucTieu ? tapMucTieu.size : Math.max(0, Number(nhomMucTieu) || 0);
  if (!raPath || !fs.existsSync(raPath)) {
    return {
      dat: false,
      tongDong: 0,
      soDat: 0,
      soTruot: 0,
      soNhomXong: 0,
      tongNhom,
      tyLeNhom: 0,
      tyLeDat: 0,
      nguong: minPassRate,
    };
  }
  let dauVaoKiem = raPath;
  if (tapMucTieu) {
    const dongMucTieu = [];
    for (const raw of fs.readFileSync(raPath, 'utf8').split(/\r?\n/)) {
      const s = raw.trim();
      if (!s) continue;
      try {
        const obj = JSON.parse(s);
        const m = typeof obj?.id === 'string' ? /^gpu3099[a-z0-9_-]*:(\d{4}):/i.exec(obj.id) : null;
        const nhomNguon = m ? m[1] : String(obj?.nhom4 || '').trim();
        if (tapMucTieu.has(nhomNguon)) dongMucTieu.push(obj);
      } catch {
        // Bo qua dong cat do cuoi tep neu bi ngat giua chung.
      }
    }
    dauVaoKiem = dongMucTieu;
  }
  const kq = kiemLoPhanA3099(dauVaoKiem, { nguongGiong });
  const st = docTrangThaiResume(raPath);
  const soNhomXong = tapMucTieu
    ? [...tapMucTieu].filter((n) => st.nhomDaXong.has(n)).length
    : st.nhomDaXong.size;
  const tyLeNhom = tongNhom > 0 ? soNhomXong / tongNhom : (soNhomXong > 0 ? 1 : 0);
  const tyLeDat = kq.tongDong > 0 ? kq.soDat / kq.tongDong : 0;
  const dat = kq.tongDong > 0 && tyLeNhom >= minPassRate && tyLeDat >= minPassRate;
  return {
    dat,
    tongDong: kq.tongDong,
    soDat: kq.soDat,
    soTruot: kq.soTruot,
    soNhomXong,
    tongNhom,
    tyLeNhom: Math.round(tyLeNhom * 10000) / 10000,
    tyLeDat: Math.round(tyLeDat * 10000) / 10000,
    nguong: minPassRate,
  };
}

export async function chaySinhPhanAGpu({
  ra = process.env.OZ_GPU_KET_QUA || null,
  vao = null,
  gioiHan = 0,
  maxTokens = 4096,
  lo = '',
  tuCham = false,
  minPassRate = 0.9,
  choPhepTrongTam = false,
  goiLlm = null,
} = {}) {
  if (!ra) {
    throw new Error('Thieu --ra <ket-qua.jsonl> hoac bien moi truong OZ_GPU_KET_QUA');
  }
  if (!choPhepTrongTam) {
    const kt = kiemTraDuongDanRaAnToan(ra);
    if (!kt.ok) throw new Error(kt.lyDo);
  }
  const raAbs = path.resolve(String(ra));
  fs.mkdirSync(path.dirname(raAbs), { recursive: true });
  damBaoXuongDongCuoi(raAbs);

  const hauToLo = String(lo || '').trim().replace(/[^a-z0-9_-]/gi, '').toLowerCase();
  const tienToId = hauToLo ? `gpu3099${hauToLo}` : 'gpu3099';
  const tranToken = Math.max(256, Math.trunc(Number(maxTokens) || 4096));

  const dsNhom = [...new Set(docDanhSachNhomVao(vao, gioiHan))];
  const { nhomDaXong, idDaCo, daThayLoi } = docTrangThaiResume(raAbs);
  const taiNguyen = napTaiNguyenCongKhai();
  const abortCtl = new AbortController();
  const goi = goiLlm || ((msgs, opts) => goiCongGpuJson(msgs, { maxTokens: tranToken, signal: abortCtl.signal, ...opts }));

  let biNgatTinHieu = false;
  const onSigterm = () => {
    biNgatTinHieu = true;
    abortCtl.abort();
  };
  process.once('SIGTERM', onSigterm);

  let daGhiDong = 0;
  let nhomMoiXong = 0;
  let boQuaResume = 0;
  let loiLienTiep = 0;

  try {
    for (const nhom4 of dsNhom) {
      if (biNgatTinHieu) break;
      if (nhomDaXong.has(nhom4)) {
        boQuaResume += 1;
        continue;
      }
      const tl = taoTaiLieuCongKhaiNhom(nhom4, taiNguyen);
      if (!tl) continue;

      let dongNhom = [];
      try {
        const userJson = taoYeuCauNhom(tl);
        const parsed1 = await goi([
          { role: 'system', content: HUONG_DAN_HE_THONG },
          { role: 'user', content: userJson },
        ], { temperature: 0.4, maxTokens: tranToken });
        const r1 = locVaChuanHoaKetQuaNhom(tl, parsed1, { chiMucBoThu: taiNguyen.chiMucBoThu, daThayLoi, tienToId });
        dongNhom.push(...r1.ketQua);

        const dienHinhCount = dongNhom.filter((d) => d.loai === 'DIEN_HINH').length;
        if (dienHinhCount < 6 && !biNgatTinHieu) {
          const userRetry = taoYeuCauNhom(tl, { soLuongDienHinh: 10 - dienHinhCount, boQuaLoaiTru: true });
          const parsed2 = await goi([
            { role: 'system', content: HUONG_DAN_HE_THONG },
            { role: 'user', content: userRetry },
          ], { temperature: 0.6, maxTokens: tranToken });
          const r2 = locVaChuanHoaKetQuaNhom(tl, parsed2, { chiMucBoThu: taiNguyen.chiMucBoThu, daThayLoi, tienToId });
          let sttBoSung = dienHinhCount;
          for (const item of r2.ketQua) {
            if (item.loai !== 'DIEN_HINH' || sttBoSung >= 10) continue;
            sttBoSung += 1;
            item.id = `${tienToId}:${nhom4}:${String(sttBoSung).padStart(2, '0')}`;
            dongNhom.push(item);
          }
        }
        loiLienTiep = 0;
      } catch (err) {
        if (biNgatTinHieu) break;
        loiLienTiep += 1;
        console.error(`Loi nhom ${nhom4} (${loiLienTiep}): ${err?.message || err}`);
        if (loiLienTiep >= 5) {
          throw new Error(`Dung vi cong GPU loi lien tiep ${loiLienTiep} nhom: ${err?.message || err}`);
        }
        continue;
      }

      if (biNgatTinHieu) break;
      const dongChuaCo = dongNhom.filter((d) => !idDaCo.has(d.id));
      if (dongChuaCo.length > 0) {
        for (const d of dongChuaCo) idDaCo.add(d.id);
        const chunk = `${dongChuaCo.map((d) => JSON.stringify(d)).join('\n')}\n`;
        fs.appendFileSync(raAbs, chunk, 'utf8');
        daGhiDong += dongChuaCo.length;
        nhomMoiXong += 1;
        nhomDaXong.add(nhom4);
      }
    }
  } finally {
    process.removeListener('SIGTERM', onSigterm);
  }

  const ketQuaTuCham = (tuCham && !biNgatTinHieu) ? tuChamLoPhanA(raAbs, dsNhom, { minPassRate }) : null;
  if (biNgatTinHieu) {
    process.exitCode = 143;
  } else if (ketQuaTuCham && !ketQuaTuCham.dat) {
    console.error(`TU_CHAM_TRUOT: tyLeNhom=${ketQuaTuCham.tyLeNhom} tyLeDat=${ketQuaTuCham.tyLeDat} < nguong=${ketQuaTuCham.nguong}`);
    process.exitCode = 1;
  }

  return {
    ra: raAbs,
    tongNhom: dsNhom.length,
    boQuaResume,
    nhomMoiXong,
    daGhiDong,
    tongDongHienCo: idDaCo.size,
    ...(biNgatTinHieu ? { biNgatTinHieu: true } : {}),
    ...(ketQuaTuCham ? { tuCham: ketQuaTuCham } : {}),
  };
}

export function phanTichThamSo(argv) {
  const lay = (cacTen) => {
    for (const ten of cacTen) {
      const eq = argv.find((a) => a.startsWith(`--${ten}=`));
      if (eq) return eq.slice(ten.length + 3);
      const idx = argv.indexOf(`--${ten}`);
      if (idx >= 0 && idx + 1 < argv.length) return argv[idx + 1];
    }
    return null;
  };
  const maxRaw = lay(['max-tokens']);
  const minRaw = lay(['min-pass-rate']);
  const maxParsed = maxRaw != null ? Number(maxRaw) : NaN;
  const minParsed = minRaw != null ? Number(minRaw) : NaN;
  return {
    ra: lay(['ra', 'ket-qua', 'ket-qua-jsonl']) || process.env.OZ_GPU_KET_QUA || null,
    vao: lay(['vao']),
    gioiHan: Math.max(0, Number(lay(['gioi-han'])) || 0),
    maxTokens: Number.isFinite(maxParsed) && maxParsed > 0 ? Math.max(256, Math.trunc(maxParsed)) : 4096,
    lo: String(lay(['lo']) || '').trim().replace(/[^a-z0-9_-]/gi, '').toLowerCase(),
    tuCham: argv.includes('--tu-cham') || minRaw != null,
    minPassRate: Number.isFinite(minParsed) ? Math.min(1, Math.max(0, minParsed)) : 0.9,
    json: argv.includes('--json'),
  };
}

const laMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (laMain) {
  const opts = phanTichThamSo(process.argv.slice(2));
  const kq = await chaySinhPhanAGpu(opts);
  if (opts.json) console.log(JSON.stringify(kq));
  else console.log(`sinh-phan-a-3099-gpu | tongNhom=${kq.tongNhom} | boQuaResume=${kq.boQuaResume} | nhomMoiXong=${kq.nhomMoiXong} | daGhiDong=${kq.daGhiDong} | tongDongHienCo=${kq.tongDongHienCo}`);
}
