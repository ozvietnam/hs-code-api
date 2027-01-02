/**
 * Nhập khẩu phế liệu, phế thải, đọc từ TÊN DÒNG BIỂU và bảng mã của Danh mục phế liệu được phép nhập khẩu (13/2023/QĐ-TTg) trong sổ oz-wiki-plhq. Không liệt kê mã HS.
 *
 * VÌ SAO (#3229): sổ chỉ ghi mã ĐƯỢC nhập. Mã phế liệu mà Danh mục không ghi (chì, vonfram, pin và ắc quy hỏng, nhựa xốp PS) thì không có dòng nào, nên ERP hiện xanh, trong khi Điều 71 khoản 1
 * Luật Bảo vệ môi trường chỉ cho nhập phế liệu thuộc Danh mục, và Điều 6 khoản 6 cấm nhập chất thải dưới mọi hình thức.
 *
 * Mức:
 * - Không được nhập (chặn): mọi thứ dưới dòng đều là phế liệu, và Danh mục đã kê từng mã cho loại vật liệu ấy (cùng Phần của Biểu: kim loại, nhựa, giấy, thủy tinh) mà không có mã này;
 *   hoặc tên dòng gọi hàng là phế thải, chất thải: là phế liệu thì ngoài Danh mục, là chất thải thì cấm nhập, đằng nào cũng không nhập được.
 * - Có thể (chuyên viên kiểm): dòng gộp phế liệu với hàng khác hoặc với hàng đã chế biến lại (bột, hạt cao su); hoặc loại vật liệu Danh mục không nhắc tới (dệt, mi ca, kim loại quý),
 *   phải xem hàng có đúng là phế liệu theo Điều 3 khoản 27 hay không. Cùng mức ấy: dòng "Loại khác" của nhóm có một vế riêng là phế liệu (4501: "…; lie phế liệu; …") mà không dòng nào
 *   khác trong nhóm nhận; và xỉ, tro, cặn còn lại sau khi luyện kim loại hoặc đốt rác.
 * - Không nói gì: tên chỉ nhắc tới phế liệu (xe thu gom phế thải, sợi kéo từ phế liệu tơ tằm); phụ phẩm nông sản, thực phẩm đã có văn bản chuyên ngành quản như hàng hoá; phế liệu phóng xạ (luật riêng).
 */
const T = require('./hs-tree.js');
const { bangCua, evaluateStatusAt, khoa } = require('./plhq-registry');
const { DANH_MUC_PHE_LIEU: DM, trichDanPheLieu } = require('./legal-basis');

const PHE_LIEU = 'phế liệu|vải vụn|giấy loại';
const CHAT_THAI = 'phế thải|chất thải|rác thải|bùn cặn của nước thải|dung môi hữu cơ thải|dầu thải';
const re = (mau) => new RegExp(mau, 'iu');
const DAU_VE = re(`^(?:các )?(?:${PHE_LIEU}|${CHAT_THAI})(?!\\p{L})`);
/** Phế liệu là một trong các món của dòng ("… và phế liệu lanh", "…; phế liệu và mảnh vụn; bột"), không phải thứ để làm ra hay để máy xử lý ("kéo từ phế liệu", "thu gom phế thải"). */
const LA_MON = re(`(?:^|;\\s*|(?<!\\p{L})(?:và|hoặc|kể cả)\\s+)(?:các )?(?:${PHE_LIEU}|${CHAT_THAI})(?!\\p{L})`);
const CO_CHU = re(`(?<!\\p{L})(?:${PHE_LIEU}|${CHAT_THAI})(?!\\p{L})`);
const CO_CHAT_THAI = re(`(?<!\\p{L})(?:${CHAT_THAI})(?!\\p{L})`);
/** Dòng gồm cả thứ đã làm ra từ phế liệu (4004: "… và bột và hạt thu được từ chúng"). */
const DA_CHE_BIEN = /(?<!\p{L})bột(?!\p{L})/iu;
const CO_PHE_LIEU = re(PHE_LIEU);
const LOAI_KHAC = /^loại khác$/iu;
/** Một vế riêng của tên nhóm là phế liệu: "lie phế liệu", "tô (tow) và phế liệu gai dầu"; không phải "cao su cứng ở các dạng, kể cả phế liệu". */
const VE_PHE_LIEU = re(`(?:^|(?<!\\p{L})và )(?:các )?(?:${PHE_LIEU})(?!\\p{L})|(?<!\\p{L})(?:${PHE_LIEU})$`);
/** "Xỉ, tro và cặn (trừ loại thu được từ quá trình sản xuất sắt hoặc thép)…", "Tro và cặn từ quá trình đốt rác thải đô thị". Xỉ hạt lò cao không thuộc: 13/2023 Điều 4 khoản 2 giao cho luật vật liệu xây dựng. */
const XI_TRO_CAN = /^(?:xỉ, )?tro và cặn(?!\p{L})/iu;
/** Chú giải 3 Chương 27 của Biểu (data/chu-giai-chuong.json). */
const CHU_GIAI_DAU_THAI = 'các chất thải chứa chủ yếu là dầu có nguồn gốc từ dầu mỏ và các loại dầu thu từ khoáng bi-tum';

/** Mọi vế của tên đều mở đầu bằng phế liệu, phế thải. */
const toanPheLieu = (ten) => ten.split(';').every((v) => DAU_VE.test(v.trim()));

/** Có dòng, phân nhóm nào dưới bậc này gọi tên phế liệu không: có thì phế liệu của nhóm đã có chỗ riêng, dòng "Loại khác" không nhận. */
const coDongRieng = (id) => T.conTang(id).some((c) => CO_CHU.test(T.nodeOf(c)?.tenVi || '') || coDongRieng(c));

/** Tên dòng, rồi các bậc trên tới nhóm 4 số; và Phần của Biểu. Tên chương, tên phần quá rộng nên không đọc. */
function duongDan(hs) {
  const ten = []; let id = hs; let phan = null;
  for (let i = 0; id && i < 12; i += 1) {
    const n = T.nodeOf(id); const so = /^\d+$/.test(id) ? id.length : 0;
    if (so >= 4 && n?.tenVi) ten.push(n.tenVi.replace(/^[-\s–]+/u, '').trim());
    if (/^P:/.test(id)) phan = id;
    id = T.chaTang(id);
  }
  return { ten, phan };
}

/** Danh mục đang áp dụng, bảng mã đã đối chiếu bản gốc; không thì null: chưa có căn cứ để nói mã nằm ngoài Danh mục. */
let nho = null;
function danhMuc() {
  const bang = bangCua(DM.soHieu); if (!bang?.daDoiChieu || !evaluateStatusAt(DM.soHieu)?.active) return null;
  if (nho?.bang !== bang) nho = { bang, ma: new Set(bang.dong.map((r) => r.hs)), phan: new Set(bang.dong.map((r) => duongDan(r.hs).phan)) };
  return nho;
}

const CAU = {
  NGOAI_DANH_MUC: 'Không được nhập khẩu từ nước ngoài: phế liệu này không có trong Danh mục được phép nhập',
  CHAT_THAI: 'Không được nhập khẩu: Biểu xếp mã này là chất thải, cấm nhập từ nước ngoài dưới mọi hình thức',
  CO_THE: 'Có thể không được nhập khẩu: nếu hàng là phế liệu thì mã này không có trong Danh mục phế liệu được phép nhập khẩu',
  CHUA_KIEM: 'Có thể không được nhập khẩu: nếu hàng là phế liệu thì phải có tên trong Danh mục phế liệu được phép nhập khẩu, chưa đối chiếu được Danh mục hiện hành',
};
const KHU_PHI_THUE_QUAN = `Chỉ nói phế liệu nhập từ nước ngoài; phế liệu phát sinh từ khu phi thuế quan, khu chế xuất, doanh nghiệp chế xuất thì xét riêng (${trichDanPheLieu('giay-phep').tham_chieu}).`;

/**
 * Phế liệu ngoài Danh mục, cùng dạng với matchPolicyByName để đi chung một đường in. `daCoNghiaVu`: sổ đã có dòng bắt buộc cho mã (kiểm dịch, chất lượng, giấy phép).
 */
function matchPheLieu({ hs, daCoNghiaVu = false }) {
  const { ten, phan } = duongDan(hs); if (!ten.length || ten.some((t) => /phóng xạ/iu.test(t))) return [];
  if (Number(hs.slice(0, 2)) < 25 && daCoNghiaVu) return [];
  const dm = danhMuc(); if (dm?.ma.has(hs)) return [];
  const toan = ten.filter(toanPheLieu); const sach = toan.filter((t) => !DA_CHE_BIEN.test(t)).join('; ');
  const cungNhom = CO_CHU.test(ten[0]) && [...(dm?.ma || [])].some((m) => m.startsWith(hs.slice(0, 4))); // 7204.50: thỏi đúc phế liệu nấu lại, cùng nhóm với phế liệu có trong Danh mục
  const xiTro = ten.some((t) => XI_TRO_CAN.test(t));
  const veCuaNhom = LOAI_KHAC.test(ten[0]) && ten.at(-1).split(';').some((v) => VE_PHE_LIEU.test(v.trim())) && !coDongRieng(hs.slice(0, 4));
  if (!toan.length && !cungNhom && !xiTro && !veCuaNhom && !LA_MON.test(ten[0])) return [];
  const [camChatThai, trongDm, dinhNghia, giayCu] = ['cam-chat-thai', 'trong-danh-muc', 'phe-lieu', 'giay-cu'].map(trichDanPheLieu);
  const chung = { source: 'name', soHieu: trongDm.vanBan, coQuan: 'BNNMT', matchedIn: 'tariffNameVi', ruleId: 'phe-lieu', loaiTacDong: 'CAM_NHAP_KHAU', nguon: `Biểu thuế, mã ${hs}`, ten: toan.at(-1) || ten[0] };
  if (CO_CHAT_THAI.test(sach) && !CO_PHE_LIEU.test(sach)) {
    return [{ ...chung, level: 'BLOCKING', cauVi: CAU.CHAT_THAI, canCu: camChatThai.tham_chieu, lyDo: /dầu thải/iu.test(sach) ? `Tên dòng Biểu là dầu thải, Chú giải 3 Chương 27 định nghĩa là "${CHU_GIAI_DAU_THAI}"` : 'Tên dòng Biểu là phế thải, chất thải', ghiChu: trichDanPheLieu('chat-thai').trich, trich: `${camChatThai.tham_chieu}: "${camChatThai.trich}"` }];
  }
  const cungLoai = Boolean(dm?.phan.has(phan)); const laChatThai = !cungLoai && CO_CHAT_THAI.test(sach); const cam = Boolean(dm && sach && (cungLoai || laChatThai));
  const dieu = `${laChatThai ? `Điều ${camChatThai.dieu} khoản ${camChatThai.khoan}, ` : ''}${trongDm.tham_chieu}`; const conGiayCu = cam && hs === DM.giayCu;
  return [{
    ...chung, level: cam ? 'BLOCKING' : 'REVIEW',
    cauVi: cam ? `${CAU.NGOAI_DANH_MUC}${conGiayCu ? ', trừ khi còn giấy phép môi trường thành phần cấp trước 01/6/2023' : ''}` : dm ? CAU.CO_THE : CAU.CHUA_KIEM,
    canCu: `${DM.soHieu}, ${dieu}`,
    lyDo: cam ? `Tên dòng Biểu chỉ gồm phế liệu${laChatThai ? ', phế thải' : ''}, bảng mã của ${DM.soHieu} đã đối chiếu bản gốc không có mã này` : xiTro ? 'Dòng Biểu là xỉ, tro, cặn còn lại của một quá trình khác, phải xem hàng là phế liệu, chất thải hay sản phẩm' : 'Dòng Biểu có phế liệu, phải xem hàng có đúng là phế liệu không',
    ghiChu: [conGiayCu && `${giayCu.tham_chieu}: "${giayCu.trich}"`, KHU_PHI_THUE_QUAN].filter(Boolean).join(' '),
    trich: `${dinhNghia.tham_chieu}: "${dinhNghia.trich}" ${trongDm.tham_chieu}: "${trongDm.trich}"${laChatThai || xiTro ? ` ${camChatThai.tham_chieu}: "${camChatThai.trich}"` : ''}`,
  }];
}

/** Dòng nói trọn nghĩa vụ của mã phế liệu: cấm vì ngoài Danh mục, vì là chất thải, hoặc điều kiện của mã trong Danh mục. Tóm tắt AI viết theo mã ("không yêu cầu giấy phép") nói ngược hoặc thiếu, nên nhường. */
const laDongPheLieu = (l) => l.level === 'BLOCKING' && ((l.rule === 'LISTING_CAM_NHAP_KHAU' && l.soHieu === trichDanPheLieu('trong-danh-muc').vanBan) || laDongDanhMuc(l));
const haDau = (s) => s.charAt(0).toLowerCase() + s.slice(1);
/** Dòng bảng của Danh mục phế liệu được phép nhập khẩu. */
const laDongDanhMuc = (l) => l?.loaiTacDong === 'GIAY_PHEP' && khoa(l.soHieu) === khoa(DM.soHieu);
/**
 * Mã CÓ trong Danh mục: câu nói đúng nghĩa vụ (giấy phép môi trường, ký quỹ, chứng thư giám định theo quy chuẩn của loại phế liệu), thay cho "Phải có giấy phép nhập khẩu".
 * Danh mục chỉ nhận vài loại trong mã ("chỉ áp dụng với Polyme Styren (PS)…") thì loại khác không được nhập, nên vẫn là mức bắt buộc chứ không phải "có thể".
 */
function nghiaVuPheLieu(l) {
  if (!laDongDanhMuc(l)) return null;
  const qc = DM.quyChuan[String(l.nhom || '').split('.')[0]]?.[0].replace('/BTNMT', ''); if (!qc) return null;
  const chi = /chỉ áp dụng với (.+?)(?:; chuyển tiếp|$)/iu.exec(l.dieuKien || '')?.[1];
  const gon = chi?.split(/,\s*/).map((t) => /\(([A-Z]{2,5})\)$/.exec(t)?.[1] || haDau(t)).join(', ');
  const canCu = `${DM.soHieu}, Điều 45, 46 ${trichDanPheLieu('ho-so').vanBan}`; const du = ['giay-phep', 'ho-so', 'ky-quy'].map(trichDanPheLieu);
  return {
    text: gon ? `Chỉ được nhập ${gon}; phải có giấy phép môi trường, ký quỹ, giám định ${qc} — ${canCu.replace('Điều 45, 46 ', '')}`
      : `Chỉ cơ sở sản xuất có giấy phép môi trường và đã ký quỹ mới được nhập phế liệu này; từng lô phải có chứng thư giám định đạt ${qc} — ${canCu}`,
    chi, trich: du.map((d) => `${d.tham_chieu}: "${d.trich}"`).join(' '),
  };
}

/** Hồ sơ của thẻ thủ tục "Phế liệu" cho người đọc. */
function hoSoPheLieu(hs) {
  const muc = bangCua(DM.soHieu)?.dong.find((r) => r.hs === hs)?.nhom; const qc = DM.quyChuan[String(muc || '').split('.')[0]];
  const d = (id) => trichDanPheLieu(id).tham_chieu;
  return {
    documents: [
      'Giấy phép môi trường (hoặc giấy phép môi trường thành phần) còn hiệu lực, có nội dung nhập khẩu phế liệu, còn khối lượng được nhập',
      'Văn bản xác nhận đã ký quỹ bảo đảm phế liệu nhập khẩu; ký quỹ trước khi phế liệu dỡ xuống cảng',
      `Chứng thư giám định chất lượng lô hàng${qc ? ` theo ${qc[0]}` : ''} của tổ chức giám định được chỉ định`,
      'Hợp đồng, hoá đơn, phiếu đóng gói, vận đơn',
    ],
    agency: 'Cơ quan Hải quan (kiểm giấy phép và ký quỹ trước khi cho dỡ hàng); cơ quan cấp giấy phép môi trường; tổ chức giám định được chỉ định',
    legalBasis: `${d('trong-danh-muc')}; Điều 45, 46 ${trichDanPheLieu('ho-so').vanBan}; ${DM.soHieu}${qc ? `; ${qc[1]}` : ''}`,
    exemptions: [`Phế liệu phát sinh từ khu phi thuế quan, khu chế xuất, doanh nghiệp chế xuất không cần giấy phép môi trường (${d('giay-phep')})`],
    notes: 'Chỉ nhập cho chính cơ sở sản xuất của mình, không nhập để sơ chế rồi bán lại.',
    onFail: 'Không được dỡ hàng xuống cảng hoặc không được thông quan; phải tái xuất, không tái xuất được thì tiền ký quỹ dùng để xử lý, tiêu hủy.',
  };
}

module.exports = { matchPheLieu, nghiaVuPheLieu, laDongPheLieu, hoSoPheLieu };
