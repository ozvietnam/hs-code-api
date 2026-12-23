#!/usr/bin/env node
/**
 * scripts/chuan-viec-gpu-131.mjs — Chuan mau dang ky & tham so goi cong GPU .131 (ADR-0039/0043).
 *
 * Ap dung cho moi viec dang ky moi tu #68+:
 * - Kiem du 10 dieu kien phieu dang ky (bao gom --vao, --mo-ta-ceo doi thuong, --doc-ket-qua,
 *   --bo-thi-mat nghiep vu, cam goi cong tho 11434/11436/1234, co cong tu cham cuoi lenh).
 * - Chuan hoa endpoint (/api/chat vs /v1/chat/completions) va tham so chong loi:
 *   gemma4 (>= 4096 token dau ra) va qwen3.5 (repeat_penalty: 1.1).
 * Tuyen doi khong chua ky tu phan tram ASCII (0x25) va khong hardcode IP noi bo.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const KY_TU_PHAN_TRAM = String.fromCharCode(37);

export const CHUAN_CONG_GPU = Object.freeze({
  '72g': Object.freeze({
    cong: 11439,
    moHinh: ['gemma4:31b', 'qwen4:35b-a3b'],
    numPredictToiThieu: 4096,
  }),
  '16g': Object.freeze({
    cong: 11437,
    moHinh: ['qwen3.5:9b', 'bge-m3:latest', 'nomic-embed-text-v2-moe:latest', 'qwen3-embedding:0.6b'],
    repeatPenalty: 1.1,
  }),
});

const MAU_CAM_MO_TA_CEO = [
  { nhan: 'ten mo hinh', re: /\b(?:qwen\d*|gemma\d*|phi\d*|llama\d*|bge-m3|nomic-embed|granite\d*|glm-\d|muse-glimmer)\b/i },
  { nhan: 'ten phan cung hoac VRAM', re: /\b(?:16g|72g|5060|rtx|vram|card|gpu\s*\d+\s*gb|\d+\s*gb)\b/i },
  { nhan: 'lenh hoac ten tep', re: /(?:--[a-z0-9-]+|\.(?:mjs|py|js|jsonl|json|sh|ts)\b|\bnode\s+[a-z0-9_./-]+)/i },
  { nhan: 'ma co hoac quy uoc ky thuat', re: /\b(?:OZ_GPU_[A-Z0-9_]*|ADR-\d+|G10|G14|CAL-\d+|API|CLI|LLM|PII|RBAC|JSONL|HTTP)\b/i },
  { nhan: 'cong mang hoac URL', re: /https?:\/\/|:[0-9]{4,5}\b|\.(?:131|125|120)\b/i },
];

const MAU_CAM_BO_THI_MAT = [
  /^khong du lieu khach hang$/i,
  /^không dữ liệu khách hàng$/i,
  /^(?:n\/a|none|null|khong co|không có|khong|không|chua ro|chưa rõ)$/i,
];

const MAU_CAM_CONG_THO = /(?:127\.0\.0\.1|localhost|0\.0\.0\.0|\[::1\]|192\.168\.[0-9.]+):(?:11434|11436|1234)\b/i;
const MAU_BUOC_TU_CHAM = /(?:tu[-_]?cham|cham[-_]?(?:diem|doc[-_]phan[-_]quyet|bo[-_]de[-_]bay|kho[-_]dap[-_]an)\b|(?:^|[/\s])cham\.(?:mjs|py|js|sh)\b|kiem[-_]|(?:^|[/\s])kiem\.(?:mjs|py|js|sh)\b|tong[-_]tu[-_]jsonl|--min-pass-rate|--tong-tu-jsonl|--kiem(?:\s|=|$))/i;

export function laMoHinhGemma4(model) {
  return /^gemma4(?:$|[:/-])/i.test(String(model || '').trim());
}

export function laMoHinhQwen35(model) {
  return /^qwen3\.5(?:$|[:/-])/i.test(String(model || '').trim());
}

export function laMoHinh72g(model) {
  const m = String(model || '').trim().toLowerCase();
  return CHUAN_CONG_GPU['72g'].moHinh.some((x) => m === x || m.startsWith(`${x.split(':')[0]}:`));
}

/** Chuan hoa endpoint cua cong GPU .131 (nhanh /api/chat cho Ollama/cong-gpu.py, /v1/chat/completions cho OpenAI). */
export function xacDinhEndpointGpu(rawUrl) {
  const clean = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!clean) {
    throw new Error('Thieu bien OZ_GPU_URL de goi cong GPU .131');
  }
  if (clean.endsWith('/api/chat')) return { url: clean, mode: 'ollama' };
  if (clean.endsWith('/chat/completions')) return { url: clean, mode: 'openai' };
  if (clean.endsWith('/v1')) return { url: `${clean}/chat/completions`, mode: 'openai' };
  return { url: `${clean}/api/chat`, mode: 'ollama' };
}

/** Tao tham so chuan cho tung dong mo hinh: gemma4 >= 4096 token ra, qwen3.5 repeat_penalty 1.1 cho sinh van ban dai (dat chonJsonNgan=true cho QA chon phuong an tu prompt de giu repeat_penalty=1.0). */
export function thamSoMoHinhGpuChuan(model, { maxTokens = 4096, repeatPenalty, mode = 'ollama', chonJsonNgan = false } = {}) {
  const rawMax = Number(maxTokens);
  const soToken = Number.isFinite(rawMax) && rawMax > 0 ? Math.trunc(rawMax) : 4096;
  const max_tokens = laMoHinhGemma4(model) ? Math.max(4096, soToken) : soToken;
  const out = { max_tokens };
  if (mode === 'ollama') {
    if (chonJsonNgan && repeatPenalty == null) {
      out.repeat_penalty = 1.0;
    } else if (laMoHinhQwen35(model)) {
      const rp = Number(repeatPenalty);
      out.repeat_penalty = Number.isFinite(rp) && rp > 0 ? rp : 1.1;
    } else if (Number.isFinite(Number(repeatPenalty)) && Number(repeatPenalty) > 0) {
      out.repeat_penalty = Number(repeatPenalty);
    }
  }
  return out;
}

/** Tao body HTTP chuan theo che do ollama (/api/chat) hoac openai (/v1/chat/completions). */
export function taoThanYeuCauGpu({
  model,
  messages,
  temperature = 0.1,
  maxTokens = 4096,
  repeatPenalty,
  chonJsonNgan = false,
  jsonMode = true,
  mode = 'ollama',
  think,
} = {}) {
  const tenModel = String(model || '').trim();
  const chuan = thamSoMoHinhGpuChuan(tenModel, { maxTokens, repeatPenalty, mode, chonJsonNgan });
  if (mode === 'ollama') {
    const options = {
      temperature,
      num_predict: chuan.max_tokens,
      ...(chuan.repeat_penalty != null ? { repeat_penalty: chuan.repeat_penalty } : {}),
    };
    const body = {
      model: tenModel,
      stream: false,
      messages,
      options,
    };
    if (jsonMode) body.format = 'json';
    if (think === false) body.think = false;
    return body;
  }
  const body = {
    model: tenModel,
    messages,
    temperature,
    max_tokens: chuan.max_tokens,
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
  };
  if (think === false) body.reasoning_effort = 'none';
  return body;
}

/**
 * Kiem tra --lenh co buoc tu cham chay noi tiep (&& hoac ;) sau khi viec chinh xong,
 * tranh nham `cd repo && node viec.mjs` hay `|| node tu-cham.mjs` la co tu cham.
 */
export function kiemCongTuChamTrongLenh(lenh) {
  const dsBuocAnd = String(lenh || '')
    .split(/(?:&&|;)/)
    .map((s) => s.trim())
    .filter(Boolean);
  const buocThucThi = [];
  for (const b of dsBuocAnd) {
    // Khong tinh phan sau `||` la buoc tu cham vi chi chay khi lenh truoc loi.
    const truocOr = b.split('||')[0].trim();
    if (!truocOr || /^cd\s+/i.test(truocOr)) continue;
    buocThucThi.push(truocOr);
  }
  if (!buocThucThi.length) return false;
  if (buocThucThi.length === 1) {
    return /(?:--min-pass-rate\b|--tong-tu-jsonl\b)/i.test(buocThucThi[0]);
  }
  const cacBuocSauChinh = buocThucThi.slice(1);
  return cacBuocSauChinh.some((b) => MAU_BUOC_TU_CHAM.test(b) && /(?:^|\s)(?:node|python3?|bash|sh)\s+/i.test(b));
}

/** Kiem tra phieu dang ky viec GPU theo chuan 10 dieu kien CEO 17/12/2026 (viec #68+). */
export function kiemPhieuDangKyGpu(phieu = {}, { kiemTraTepVao = false } = {}) {
  const loi = [];
  const canhBao = [];
  const ten = String(phieu.ten || '').trim();
  const chu = String(phieu.chu || '').trim();
  const lenh = String(phieu.lenh || '').trim();
  const thuMuc = String(phieu.thuMuc || '').trim();
  const vao = String(phieu.vao || '').trim();
  const ketQua = String(phieu.ketQua || '').trim();
  const moHinh = String(phieu.moHinh || '').trim();
  const docKetQua = String(phieu.docKetQua || '').trim();
  const boThiMat = String(phieu.boThiMat || '').trim();
  const moTaCeo = String(phieu.moTaCeo || '').normalize('NFC').trim();
  const luong = Number(phieu.luong ?? 1);
  const uocPhut = Number(phieu.uocPhut ?? 0);
  const chiDem = Boolean(phieu.chiDem);

  if (ten.length < 3 || ten.length > 120) {
    loi.push('ten viec (--ten) phai tu 3 den 120 ky tu');
  }
  if (!chu) {
    loi.push('thieu --chu (ten kho/chu viec)');
  }
  if (moTaCeo.length < 20 || moTaCeo.length > 220) {
    loi.push('--mo-ta-ceo phai dai 20 den 220 ky tu');
  } else {
    if (moTaCeo.includes(KY_TU_PHAN_TRAM)) {
      loi.push('--mo-ta-ceo cam chua ky tu phan tram ASCII');
    }
    if (!/[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/iu.test(moTaCeo)) {
      loi.push('--mo-ta-ceo phai la cau tieng Viet co dau doi thuong');
    }
    for (const m of MAU_CAM_MO_TA_CEO) {
      const hit = moTaCeo.match(m.re);
      if (hit) {
        loi.push(`--mo-ta-ceo khong duoc chua ${m.nhan}: "${hit[0]}"`);
      }
    }
  }

  if (!vao) {
    loi.push('thieu --vao (tep JSONL dau vao bat buoc de bang tinh tien do)');
  } else if (!vao.endsWith('.jsonl')) {
    loi.push('--vao phai la tep .jsonl');
  } else if (kiemTraTepVao) {
    if (!fs.existsSync(vao)) {
      loi.push(`khong tim thay tep --vao: ${vao}`);
    } else {
      const ids = new Set();
      const lines = fs.readFileSync(vao, 'utf8').split(/\r?\n/).filter((x) => x.trim());
      if (!lines.length) loi.push('tep --vao rong');
      for (let i = 0; i < lines.length; i += 1) {
        try {
          const obj = JSON.parse(lines[i]);
          const id = obj?.id == null ? '' : String(obj.id).trim();
          if (!id) { loi.push(`tep --vao dong ${i + 1} thieu truong id`); break; }
          if (ids.has(id)) { loi.push(`tep --vao trung id "${id}"`); break; }
          ids.add(id);
        } catch {
          loi.push(`tep --vao dong ${i + 1} loi JSON`);
          break;
        }
      }
    }
  }

  if (!ketQua || !ketQua.endsWith('.jsonl')) {
    loi.push('--ket-qua phai la tep .jsonl');
  } else if (vao) {
    const goc = thuMuc || '/';
    const vaoFull = path.posix.resolve(goc, vao);
    const kqFull = path.posix.resolve(goc, ketQua);
    if (vaoFull === kqFull) {
      loi.push('--ket-qua khong duoc trung tep --vao');
    }
  }

  if (!thuMuc || !/^(?:\/home\/oz\/gpu-viec|~\/gpu-viec)\/[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(thuMuc)) {
    loi.push('--thu-muc phai theo dang /home/oz/gpu-viec/<chu>/<slug>');
  }

  if (!lenh) {
    loi.push('thieu --lenh');
  } else {
    if (!/OZ_GPU_(?:KET_QUA|URL|MODEL)/.test(lenh)) {
      loi.push('--lenh phai doc bien moi truong OZ_GPU_URL / OZ_GPU_MODEL / OZ_GPU_KET_QUA');
    }
    if (MAU_CAM_CONG_THO.test(lenh)) {
      loi.push('--lenh cam goi thang cong tho 11434/11436/1234 (phai qua OZ_GPU_URL cua cong dieu phoi)');
    }
    if (!kiemCongTuChamTrongLenh(lenh)) {
      loi.push('--lenh bat buoc kem cong tu cham cuoi lenh (vd && node scripts/tu-cham.mjs ...)');
    }
    if (/do-hoi-thoai\.mjs\b/i.test(lenh)) {
      const dsBuocDoHoiThoai = lenh
        .split(/(?:&&|;|\|\|)/)
        .map((s) => s.trim())
        .filter((s) => /do-hoi-thoai\.mjs\b/i.test(s));
      for (const buocHoiThoai of dsBuocDoHoiThoai) {
        const dsLap = [...buocHoiThoai.matchAll(/(?:^|\s)--chong-lap(?:=|\s+)(?:"([^"]*)"|'([^']*)'|([^\s"'&|;]+))/gi)];
        const coCongApiChat = /(?:^|\s)--cong-gpu-api-chat(?:\s|$)/i.test(buocHoiThoai);
        const coCoChongLap = /(?:^|\s)--chong-lap(?:\s|=|$)/i.test(buocHoiThoai);
        let coChongLapHopLe = false;
        for (const mLap of dsLap) {
          const rawVal = (mLap[1] ?? mLap[2] ?? mLap[3] ?? '').trim();
          const numVal = Number(rawVal);
          if (!rawVal || !Number.isFinite(numVal) || numVal <= 0) {
            loi.push(`do-hoi-thoai.mjs gia tri --chong-lap khong hop le: "${rawVal}" (phai la so > 0 va <= 1.0, vi du --chong-lap=1.0)`);
          } else if (numVal > 1.0) {
            loi.push('do-hoi-thoai.mjs cam dung --chong-lap > 1.0 (#122: repeat_penalty=1.1 phat token prompt lam tut dung8So 59->16/424; dat <= 1.0)');
          } else {
            coChongLapHopLe = true;
          }
        }
        if (coCoChongLap && !dsLap.length) {
          loi.push('do-hoi-thoai.mjs thieu gia tri sau --chong-lap (dat --chong-lap=1.0)');
        }
        if (coCongApiChat && !coCoChongLap) {
          loi.push('do-hoi-thoai.mjs khi dung --cong-gpu-api-chat bat buoc truyen --chong-lap=1.0 (tranh Ollama ap repeat_penalty mac dinh > 1.0)');
        } else if (coCongApiChat && dsLap.length && !coChongLapHopLe) {
          // Loi cu the da duoc ghi nhan o tren.
        }
        const coNguoiMoHinh = /(?:^|\s)--nguoi(?:=|\s+)["']?MO_HINH(?::|["'\s]|$)/i.test(buocHoiThoai);
        const coTongTuJsonl = /(?:^|\s)--tong-tu-jsonl(?:\s|=|$)/i.test(buocHoiThoai);
        const coChoNhomDungS8 = /(?:^|\s)--cho-nhom-dung(?:\s|$)/i.test(buocHoiThoai) && /(?:^|\s)--cau-s8(?:\s|$)/i.test(buocHoiThoai);
        const coCongKhachMoHinh = /(?:^|\s)--cong-khach-mo-hinh(?:\s|$)/i.test(buocHoiThoai);
        const coCongChuan = /(?:^|\s)--cong-chuan(?:\s|$)/i.test(buocHoiThoai);
        if (coNguoiMoHinh && !coTongTuJsonl && !coChoNhomDungS8 && !coCongKhachMoHinh && !coCongChuan) {
          loi.push('do-hoi-thoai.mjs khi dung --nguoi=MO_HINH o buoc chay chinh bat buoc kem --cong-khach-mo-hinh (tru --cho-nhom-dung --cau-s8 hoac --cong-chuan)');
        }
      }
      if (/1692|lo-[123]/i.test(`${ten} ${vao}`) && !/--buoc(?:=|\s+)["']?1["']?\b/i.test(lenh) && !/--cho-nhom-dung\b/i.test(lenh)) {
        loi.push('do-hoi-thoai.mjs lo day du (1.692 ca) bat buoc ghi --buoc=1 --bo-ma-cu (mac dinh buoc=4 chi chay 454 ca)');
      }
    }
  }

  if (docKetQua.length < 20) {
    loi.push('--doc-ket-qua phai neu ro ai doc, tep nao va dieu kien dat (>= 20 ky tu)');
  }
  if (boThiMat.length < 20) {
    loi.push('--bo-thi-mat phai neu hau qua nghiep vu (>= 20 ky tu)');
  } else if (MAU_CAM_BO_THI_MAT.some((re) => re.test(boThiMat))) {
    loi.push('--bo-thi-mat khong duoc dung cau ne ky thuat');
  }

  if (!moHinh) loi.push('thieu --mo-hinh');
  if (!Number.isInteger(luong) || luong < 1 || luong > 4) loi.push('--luong phai la so nguyen 1..4');
  if (!Number.isFinite(uocPhut) || uocPhut < 1) loi.push('--uoc-phut phai > 0');

  if (laMoHinh72g(moHinh) && uocPhut >= 60 && !chiDem) {
    canhBao.push('Viec nang tren lan 72g >= 60 phut nen gan --chi-dem (tru khi duoc duyet chay RANH)');
  }

  return { dat: loi.length === 0, loi, canhBao };
}

function bocShellDon(giaTri) {
  const s = String(giaTri ?? '');
  return `'${s.replace(/'/g, "'\"'\"'")}'`;
}

/** Sinh lenh gpu-viec dang-ky chi khi phieu dat 10/10 dieu kien. */
export function taoLenhDangKyGpu(phieu, opts = {}) {
  const kq = kiemPhieuDangKyGpu(phieu, opts);
  if (!kq.dat) {
    throw new Error(`Phieu dang ky GPU khong dat chuan:\n- ${kq.loi.join('\n- ')}`);
  }
  const args = [
    'gpu-viec dang-ky',
    `--ten ${bocShellDon(phieu.ten.trim())}`,
    `--chu ${bocShellDon(phieu.chu.trim())}`,
    `--thu-muc ${bocShellDon(phieu.thuMuc.trim())}`,
    `--vao ${bocShellDon(phieu.vao.trim())}`,
    `--ket-qua ${bocShellDon(phieu.ketQua.trim())}`,
    `--mo-hinh ${bocShellDon(phieu.moHinh.trim())}`,
    `--luong ${Number(phieu.luong ?? 1)}`,
    `--uoc-phut ${Math.trunc(Number(phieu.uocPhut))}`,
    ...(phieu.chiDem ? ['--chi-dem'] : []),
    `--lenh ${bocShellDon(phieu.lenh.trim())}`,
    `--doc-ket-qua ${bocShellDon(phieu.docKetQua.trim())}`,
    `--bo-thi-mat ${bocShellDon(phieu.boThiMat.trim())}`,
    `--mo-ta-ceo ${bocShellDon(phieu.moTaCeo.normalize('NFC').trim())}`,
  ];
  return args.join(' \\\n  ');
}

export function runCli(argv = process.argv.slice(2)) {
  const argKiem = argv.find((a) => a.startsWith('--kiem-json='));
  const argInLenh = argv.includes('--in-lenh');
  if (!argKiem) {
    console.log('Dung: node scripts/chuan-viec-gpu-131.mjs --kiem-json=<phieu.json> [--in-lenh] [--kiem-tep-vao]');
    return 0;
  }
  const raw = JSON.parse(fs.readFileSync(argKiem.slice('--kiem-json='.length), 'utf8'));
  const kq = kiemPhieuDangKyGpu(raw, { kiemTraTepVao: argv.includes('--kiem-tep-vao') });
  console.log(JSON.stringify(kq, null, 2));
  if (kq.dat && argInLenh) {
    console.log('\n' + taoLenhDangKyGpu(raw));
  }
  return kq.dat ? 0 : 1;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  process.exit(runCli());
}
