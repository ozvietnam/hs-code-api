import './test-isolate-data.mjs';
// Test cho bộ xếp làn duyệt (scripts/lan-duyet.mjs, ADR-0020). Không mạng, không LLM.
import { boKiem, co, doc, docJson } from './lib-luat.mjs';
import { phanLan, soBangCo, LAN_0, LAN_2 } from './lan-duyet.mjs';

const { kiem, xong } = boKiem('test-lan-duyet');
const lan = (...tep) => phanLan({ tep }).lan;

// ── Làn 0: chỉ danh sách trắng ──
kiem('phiếu giao việc, ghi chép việc, lịch sử, hai tệp trạng thái: làn 0', lan('docs/giao-viec/mui-s8.md') === 0 && lan('docs/viec/a.md', 'docs/lich-su/b.md') === 0 && lan('docs/activeContext.md', 'docs/roadmap.md') === 0);
kiem('CA NGƯỢC: quyết định kiến trúc, khế ước, tệp mẫu, luật đường khách KHÔNG vào làn 0', [['docs/decisions/0020-x.md'], ['docs/hop-dong/s8.md'], ['docs/hop-dong/mau/s8.json'], ['docs/luat-duong-khach.md'], ['docs/mong/phan-cong.json']].every((t) => lan(...t) === 1));
kiem('CA NGƯỢC: hướng dẫn cho tác nhân KHÔNG vào làn 0', lan('CLAUDE.md') === 1 && lan('AGENTS.md') === 1 && lan('.agents/agents/oz-pr-auditor.md') === 1 && lan('docs/huong-dan-ai-tra-ma.md') === 1);
kiem('CA NGƯỢC: một tệp ngoài danh sách trắng là đủ để rời làn 0', lan('docs/giao-viec/a.md', 'scripts/x.mjs') === 1);
kiem('CA NGƯỢC: tên giống mà khác thư mục không lọt (docs/giao-viec-khac, docs/roadmap.md.bak)', lan('docs/giao-viec-khac/a.md') === 1 && lan('docs/roadmap.md.bak') === 1 && lan('x/docs/giao-viec/a.md') === 1);
kiem('danh sách tệp rỗng không được coi là làn 0', lan() === 1 && phanLan({}).lan === 1 && phanLan().lan === 1);

// ── Làn 2: cửa một chiều theo đường dẫn ──
kiem('khoá và CI: làn 2', lan('.github/qt-duyet/qt-duyet.mjs') === 2 && lan('.github/workflows/test-all.yml') === 2);
kiem('chính bộ xếp làn là làn 2: PR sửa scripts/lan-duyet.mjs không tự xếp mình vào làn 1', lan('scripts/lan-duyet.mjs') === 2 && JSON.stringify(phanLan({ tep: ['scripts/lan-duyet.mjs'] }).lyDo) === JSON.stringify([{ tep: 'scripts/lan-duyet.mjs', luat: 'KHOA_VA_CI' }]));
kiem('CA NGƯỢC: tệp test của bộ xếp làn và tệp tên gần giống vẫn là làn 1', lan('scripts/test-lan-duyet.mjs') === 1 && lan('scripts/lan-duyet.mjs.bak') === 1 && lan('x/scripts/lan-duyet.mjs') === 1);
kiem('triển khai: làn 2', lan('Dockerfile') === 2 && lan('package.json') === 2 && lan('package-lock.json') === 2 && lan('server.js') === 2);
kiem('mở đường vào: làn 2', lan('routes.json') === 2 && lan('lib/public-access.js') === 2 && lan('lib/auth.js') === 2 && lan('lib/cors.js') === 2 && lan('lib/public-llm.js') === 2 && lan('lib/public-llm-meter.js') === 2);
kiem('quyền riêng tư và chuỗi mô hình: làn 2', lan('lib/llm-privacy.js') === 2 && lan('lib/privacy-filter.js') === 2 && lan('lib/llm-tier.js') === 2 && lan('lib/llm.mjs') === 2);
kiem('một tệp làn 2 kéo cả PR vào làn 2, kể cả khi còn lại là tài liệu', lan('docs/giao-viec/a.md', 'routes.json') === 2);
kiem('lý do ghi đúng tệp và đúng mã', JSON.stringify(phanLan({ tep: ['routes.json', 'lib/a.js'] }).lyDo) === JSON.stringify([{ tep: 'routes.json', luat: 'MO_DUONG_VAO' }]));
kiem('CA NGƯỢC: mã thường trong lib và api là làn 1, có cờ vùng khoá', lan('lib/tri-thuc/cua-cau-hoi.js') === 1 && lan('api/classify.js') === 1 && phanLan({ tep: ['lib/a.js'] }).vungKhoa === true);
kiem('CA NGƯỢC: tên gần giống không bị kéo nhầm vào làn 2', lan('lib/llm-cost.js') === 1 && lan('lib/auth-helper.js') === 1 && lan('scripts/server.js') === 1 && lan('docs/routes.json') === 1 && lan('lib/tri-thuc/llm.mjs') === 1);
kiem('dữ liệu và kịch bản ngoài vùng khoá: làn 1, không cờ vùng khoá', lan('data/thuc-the/a.jsonl', 'scripts/x.mjs') === 1 && phanLan({ tep: ['scripts/x.mjs'] }).vungKhoa === false);
kiem('mọi tệp làn 2 hiện có trong kho đều tồn tại (danh sách không trỏ vào tệp ma)', ['Dockerfile', 'package.json', 'server.js', 'routes.json', 'lib/auth.js', 'lib/cors.js', 'lib/public-access.js', 'lib/public-llm.js', 'lib/llm-privacy.js', 'lib/privacy-filter.js', 'lib/llm-tier.js', 'lib/llm.mjs'].every((t) => co(t) && LAN_2.some(([re]) => re.test(t))));
kiem('không tệp nào vừa làn 0 vừa làn 2', !['docs/giao-viec/a.md', 'docs/viec/a.md', 'docs/lich-su/a.md', 'docs/activeContext.md', 'docs/roadmap.md'].some((t) => LAN_2.some(([re]) => re.test(t))) && LAN_0.length === 5);

// ── Làn 2: bật sẵn hoặc gỡ một cờ đổi quyết định LLM ──
const co1 = (ten, o = {}) => ({ ten, macDinhBat: false, doiQuyetDinhLLM: true, ...o });
const bang = (...c) => ({ co: c });
const B = 'data/luat/bang-co.json';
kiem('khai thêm một cờ mặc định tắt: làn 1', phanLan({ tep: [B], bangCoTruoc: bang(co1('A')), bangCoSau: bang(co1('A'), co1('B')) }).lan === 1);
{
  const r = phanLan({ tep: [B], bangCoTruoc: bang(co1('A')), bangCoSau: bang(co1('A', { macDinhBat: true })) });
  kiem('bật sẵn một cờ đổi quyết định LLM: làn 2, ghi tên cờ', r.lan === 2 && r.lyDo[0].luat === 'BAT_SAN_CO_DOI_QUYET_DINH_LLM' && r.lyDo[0].co === 'A');
}
kiem('cờ mới khai mà bật sẵn ngay: làn 2', phanLan({ tep: [B], bangCoTruoc: bang(), bangCoSau: bang(co1('M', { macDinhBat: true })) }).lan === 2);
kiem('gỡ một cờ đổi quyết định LLM khỏi bảng: làn 2', phanLan({ tep: [B], bangCoTruoc: bang(co1('A'), co1('B')), bangCoSau: bang(co1('A')) }).lyDo[0]?.luat === 'GO_CO_DOI_QUYET_DINH_LLM');
kiem('CA NGƯỢC: tắt một cờ đang bật là quay lại được, không phải làn 2', phanLan({ tep: [B], bangCoTruoc: bang(co1('A', { macDinhBat: true })), bangCoSau: bang(co1('A')) }).lan === 1);
kiem('CA NGƯỢC: bật sẵn cờ công tắc không đổi quyết định LLM: làn 1', phanLan({ tep: [B], bangCoTruoc: bang(co1('A', { doiQuyetDinhLLM: false })), bangCoSau: bang(co1('A', { doiQuyetDinhLLM: false, macDinhBat: true })) }).lan === 1);
kiem('CA NGƯỢC: cờ đã bật sẵn từ trước, chỉ sửa chữ mô tả: làn 1', phanLan({ tep: [B], bangCoTruoc: bang(co1('A', { macDinhBat: true })), bangCoSau: bang(co1('A', { macDinhBat: true, mucDich: 'x' })) }).lan === 1);
{
  const r = phanLan({ tep: [B] });
  kiem('chạm bảng cờ mà thiếu hai bản để so: báo chuaSoBangCo, không im lặng', r.chuaSoBangCo === true && r.lan === 1 && phanLan({ tep: ['lib/a.js'] }).chuaSoBangCo === false);
}
kiem('bảng cờ hỏng hoặc rỗng không ném lỗi', soBangCo(null, undefined).length === 0 && soBangCo({ co: 'x' }, { co: [null, {}] }).length === 0);
kiem('bảng cờ thật của kho so với chính nó: không có gì bật thêm', soBangCo(docJson(B), docJson(B)).length === 0);

// ── Khớp với quyết định ──
const adr = co('docs/decisions/0020-ba-lan-duyet-theo-rui-ro.md') ? doc('docs/decisions/0020-ba-lan-duyet-theo-rui-ro.md') : '';
kiem('ADR-0020 nêu mọi mã lý do làn 2 mà bộ xếp làn dùng', [...new Set(LAN_2.map(([, m]) => m)), 'BAT_SAN_CO_DOI_QUYET_DINH_LLM', 'GO_CO_DOI_QUYET_DINH_LLM'].every((m) => adr.includes(m)));
kiem('ADR-0020 nêu đủ năm mục của danh sách trắng làn 0', ['docs/giao-viec/', 'docs/viec/', 'docs/lich-su/', 'docs/activeContext.md', 'docs/roadmap.md'].every((m) => adr.includes(m)));

// ── Chịu tải ──
{
  const t0 = Date.now();
  phanLan({ tep: Array.from({ length: 20000 }, (_, i) => `docs/giao-viec/${'a/'.repeat(20)}${i}.md`).concat(['lib/'.repeat(40000)]) });
  kiem('20.000 tệp và một đường dẫn 40.000 đoạn lặp: dưới 2 giây', Date.now() - t0 < 2000, `${Date.now() - t0} ms`);
}

xong();
