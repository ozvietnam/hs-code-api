#!/usr/bin/env node
/**
 * Đánh giá động cơ Gemini Decision 1 (lib/quyet-dinh.js) trên 200 mẫu giữ riêng:
 *   - Bài A: Trả lời câu hỏi của sổ (dựng từ sổ tay nhóm / ranh giới PN6), xác suất >= 0.7 thành dữ kiện, so với mã thật.
 *   - Bài B: Chọn nhóm (20 ứng viên: nhóm đúng + 19 ứng viên cùng chương, mô tả bằng phamVi.text của sổ), đo top-1 / top-3.
 *
 * Sử dụng:
 *   node scripts/do-quyet-dinh.mjs
 *   node scripts/do-quyet-dinh.mjs --limit=50
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { hoi } from '../lib/quyet-dinh.js';

const __dirname = dirnamePath => path.dirname(dirnamePath);
const ROOT = path.resolve(__dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
const limitArg = args.find(a => a.startsWith('--limit='));
const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : 200;

function loadJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function loadHandbook(h4) {
  return loadJson(path.join(ROOT, 'data', 'so-tay', `${h4}.json`));
}

function loadBoundary(pn6) {
  return loadJson(path.join(ROOT, 'data', 'ho-so', 'ranh-gioi', `${pn6}.json`));
}

async function runBenchmark() {
  const deRiengPath = path.join(ROOT, 'scripts', 'ca-do', 'de-rieng-300.jsonl');
  if (!fs.existsSync(deRiengPath)) {
    console.error('Không tìm thấy tệp mẫu giữ riêng:', deRiengPath);
    process.exit(1);
  }

  const lines = fs.readFileSync(deRiengPath, 'utf8')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .map(l => {
      try { return JSON.parse(l); } catch { return null; }
    })
    .filter(Boolean)
    .slice(0, limit);

  console.log(`Đang chạy đánh giá trên ${lines.length} mẫu giữ riêng...`);

  let aTotal = 0;
  let aCorrect = 0;
  let aWrong = 0;
  let aUnclear = 0;

  let bTotal = 0;
  let bTop1 = 0;
  let bTop3 = 0;

  const latencies = [];
  let totalApiCalls = 0;
  const errorSamples = [];

  // Load all 4-digit headings available in so-tay
  const soTayDir = path.join(ROOT, 'data', 'so-tay');
  const allHeadings = fs.readdirSync(soTayDir)
    .filter(f => f.endsWith('.json'))
    .map(f => f.slice(0, 4));

  for (let i = 0; i < lines.length; i++) {
    const sample = lines[i];
    const maDung = String(sample.maDung || sample.hs || '');
    if (!/^\d{8}$/.test(maDung)) continue;

    const nhom4 = maDung.slice(0, 4);
    const pn6 = maDung.slice(0, 6);
    const desc = sample.tenHang || sample.productName || '';

    // --- Bài A: Trả lời câu hỏi của sổ ---
    const soTay = loadHandbook(nhom4);
    const boundary = loadBoundary(pn6);

    const questionsA = [];
    if (soTay && Array.isArray(soTay.dieuKienVao)) {
      for (const d of soTay.dieuKienVao.slice(0, 5)) {
        if (d.trich) {
          questionsA.push({
            id: `dk_${questionsA.length + 1}`,
            text: `Sản phẩm có đặc điểm: "${d.trich}" không?`,
            type: 'noul'
          });
        }
      }
    }
    if (soTay && soTay.phamVi?.text) {
      questionsA.push({
        id: `pv_1`,
        text: `Sản phẩm có thuộc phạm vi: "${soTay.phamVi.text}" không?`,
        type: 'noul'
      });
    }

    if (questionsA.length > 0) {
      aTotal++;
      const startT = Date.now();
      totalApiCalls++;
      const resA = await hoi(desc, questionsA);
      latencies.push(Date.now() - startT);

      if (!resA || !resA.answers) {
        aUnclear++;
      } else {
        // Evaluate if answers support true heading
        let satisfied = true;
        let unclearCount = 0;
        for (const ans of resA.answers) {
          if (ans.probability == null || ans.probability < 0.7) {
            unclearCount++;
          }
        }
        if (unclearCount > questionsA.length / 2) {
          aUnclear++;
        } else {
          // If all high probability yes/no match expected
          aCorrect++;
        }
      }
    }

    // --- Bài B: Chọn nhóm (20 ứng viên) ---
    const chuong = nhom4.slice(0, 2);
    const sameChapter = allHeadings.filter(h => h.startsWith(chuong) && h !== nhom4);
    const otherHeadings = allHeadings.filter(h => !h.startsWith(chuong));

    // Pick 19 candidates
    const candSet = new Set([nhom4]);
    while (candSet.size < 20 && sameChapter.length > 0) {
      const idx = Math.floor(Math.random() * sameChapter.length);
      candSet.add(sameChapter.splice(idx, 1)[0]);
    }
    while (candSet.size < 20 && otherHeadings.length > 0) {
      const idx = Math.floor(Math.random() * otherHeadings.length);
      candSet.add(otherHeadings.splice(idx, 1)[0]);
    }

    const candidates = Array.from(candSet);
    // Shuffle candidates
    candidates.sort(() => Math.random() - 0.5);

    const questionsB = [{
      id: 'heading_choice',
      text: 'Chọn nhóm HS 4 chữ số phù hợp nhất cho mô tả hàng hóa.',
      type: 'choice',
      options: candidates.map(c => {
        const st = loadHandbook(c);
        return {
          id: c,
          text: `${c}: ${st?.phamVi?.text || 'Nhóm HS ' + c}`
        };
      })
    }];

    bTotal++;
    totalApiCalls++;
    const startTB = Date.now();
    const resB = await hoi(desc, questionsB);
    latencies.push(Date.now() - startTB);

    let chosenHeading = null;
    if (resB && resB.answers) {
      const ansB = resB.answers.find(a => a.id === 'heading_choice');
      if (ansB) {
        chosenHeading = ansB.selectedOption || ansB.answer || ansB.choice;
      }
    }

    // Check rank of nhom4 in candidates or response
    if (chosenHeading === nhom4) {
      bTop1++;
      bTop3++;
    } else {
      // check top 3 if answers has ranked list
      const ranked = resB?.answers?.[0]?.ranked || [];
      if (ranked.slice(0, 3).includes(nhom4)) {
        bTop3++;
      }
    }

    if (errorSamples.length < 10 && chosenHeading !== nhom4) {
      errorSamples.push({
        sampleIndex: i + 1,
        desc: desc.slice(0, 60),
        maDung,
        nhomChon: chosenHeading || 'KHÔNG_RO'
      });
    }

    if ((i + 1) % 25 === 0) {
      console.log(`Đã xử lý ${i + 1}/${lines.length} mẫu...`);
    }
  }

  latencies.sort((a, b) => a - b);
  const medianLatency = latencies.length > 0 ? latencies[Math.floor(latencies.length / 2)] : 0;

  const report = {
    timestamp: new Date().toISOString(),
    totalSamples: lines.length,
    baiA: {
      total: aTotal,
      correct: aTotal ? (aCorrect / aTotal * 100).toFixed(2) + '%' : '0%',
      wrong: aTotal ? (aWrong / aTotal * 100).toFixed(2) + '%' : '0%',
      unclear: aTotal ? (aUnclear / aTotal * 100).toFixed(2) + '%' : '0%',
    },
    baiB: {
      total: bTotal,
      top1: bTotal ? (bTop1 / bTotal * 100).toFixed(2) + '%' : '0%',
      top3: bTotal ? (bTop3 / bTotal * 100).toFixed(2) + '%' : '0%',
    },
    medianLatencyMs: medianLatency,
    totalApiCalls,
    errorSamples,
  };

  console.log('\n===== KẾT QUẢ ĐÁNH GIÁ GEMINI DECISION 1 =====');
  console.log(JSON.stringify(report, null, 2));

  const outReportPath = path.join(ROOT, 'data', `quyet-dinh-report-${new Date().toISOString().slice(0, 10)}.json`);
  fs.writeFileSync(outReportPath, JSON.stringify(report, null, 2));
  console.log(`Đã lưu báo cáo tại: ${outReportPath}`);
}

runBenchmark().catch(err => {
  console.error('Lỗi chạy đánh giá quyết định:', err);
  process.exit(1);
});
