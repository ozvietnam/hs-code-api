'use strict';
/**
 * lib/tri-thuc/don-chat-zh.js — tên đơn chất (Chương 28, 29) nằm trong một tên hàng tiếng Trung dài hơn (#3228).
 *
 * Tiếng Trung để danh từ chính ở cuối, nên chữ Hán dính ngay sau tên chất chỉ được là chữ tả cấp, dạng, bao gói, chào bán
 * ("柠檬酸粉末工业级"). Còn chữ khác thì hàng là thứ khác: "盐酸储罐" là bồn chứa, "磷酸铁锂电池" là pin, "硫酸钡" là bari sulphat.
 * Danh sách dưới là DANH SÁCH TRẮNG: tên lạ thì không nhận (máy đi tiếp như chưa biết tên), không đoán.
 */
const HAN = '\u3400-\u9fff';

const CAP = ['工业级', '食品级', '医药级', '药用级', '医用级', '化妆品级', '电子级', '试剂级', '电池级', '饲料级', '农业级', '农用级', '纳米级', '优等品', '一等品', '合格品', '优级纯', '分析纯', '化学纯',
  '色谱纯', '光谱纯', '超纯', '高纯度', '高纯', '纯度', '纯品', '精制', '工业品', '工业用', '工业', '食用', '国标', '优质', '高含量', '含量', '高浓度', '浓度', '热法', '湿法', '重质', '轻质', '锐钛型', '金红石型', '活性', '通用型'];
const DANG = ['水溶液', '溶液', '液体', '原液', '浓缩液', '粉末', '粉状', '粉剂', '粉体', '颗粒状', '颗粒', '粒状', '粒子', '片状', '块状', '固体', '晶体', '结晶体', '结晶', '无水物', '无水', '粉', '晶', '状', '的'];
const LOAI = ['化工原料', '化工产品', '化工', '原料药', '原料', '溶剂', '单体', '试剂', '产品'];
const BAN = ['厂家直销', '厂家直供', '厂家供应', '厂家', '直销', '直供', '供应', '现货', '批发', '零售', '包邮', '进口', '国产', '大量', '促销', '特价', '热销'];
const BAO = ['包装箱', '包装袋', '包装桶', '包装瓶', '包装', '大桶装', '小桶装', '吨桶装', '桶装', '袋装', '瓶装', '罐装', '散装', '大桶', '小桶', '吨桶', '纸箱装', '箱装', '纸箱', '箱', '公斤', '千克', '毫升', '克', '吨', '升', '每', '桶', '袋', '瓶'];
const theoDoDai = (ds) => [...new Set(ds)].sort((a, b) => b.length - a.length).join('|'); // chữ dài xét trước, kẻo "高纯" ăn mất đầu của "高纯度"
const RE_CHU_TA = new RegExp(`[一二三四五六七八九十半]水(?:合物|物)?|水合物|${theoDoDai([...CAP, ...DANG, ...LOAI, ...BAN, ...BAO])}`, 'gu'); // ngậm nước: "一水合物", "二水"
// Số, đơn vị, chữ Latinh, ngoặc xen giữa tên chất và phần còn lại: "双氧水 3 phần trăm 消毒液", "硫酸（工业级）储罐".
const RE_XEN = new RegExp('^(?:[\\d.,~+/\\-\\u0025％‰°]|[A-Za-z]|[（(【\\[][^）)】\\]]{0,20}[）)】\\]])+', 'u');
const RE_XEN_MOI = /[（(【\[]([^）)】\]]{0,20})[）)】\]]/gu;
const RE_HAN_DAU = new RegExp(`^[${HAN}]+`, 'u');
// Đoạn đứng sau dấu cách thường là thuộc tính rời; chỉ coi là món hàng khi nó kết thúc bằng danh từ chỉ đồ vật, chế phẩm.
const RE_KET_THUC_MON = /(?:储罐|罐|泵|阀|机|仪器|仪|计|器|膏|霜|皂|灯|箱|盒|手套|口罩|膜|枪|电池|牙膏|面膜|胶水|涂料|油漆|油墨|消毒液|清洗剂|洗衣液|洗洁精|湿巾|饼干|母粒|软膏|胶囊|药片|(?<![溶试])剂)$/u;

// Gốc hoá học đứng liền trước làm đổi chất. Mỗi dòng: chữ đứng trước, và (nếu có) chỉ xét với tên chất bắt đầu bằng chữ nào; đặt hẹp để tên
// hãng, địa danh ("山东海化", "中石化", "阿拉丁", "东亚") không bị hiểu thành gốc.
const GOC_TRUOC = [
  [/(?:废|聚|过氧|氢氧化|环氧|偏|焦|酰|脂|硫代|异丙叉)$/u],
  [/(?<![经通超])过$/u], [/(?<![东南中西北])亚$/u], [/(?<!首)次$/u], [/(?<![无低脱])(?:氯|溴|碘|氟)(?:化|代)?$/u], [/(?:氧|硫|氢|磺|硝|氮|磷)化$/u],
  [/(?:[氨硝羟磺巯烷甲乙丙丁苯]基|(?<!第)[二三四五六多])$/u], [/(?:异|叔|仲)$/u],
  [/[对邻间]$/u, /^(?:甲苯|二甲苯|苯|硝基|氨基|甲酚)/u], [/重$/u, /^(?:碳酸|铬酸)/u], [/[大小]$/u, /^苏打/u], [/白$/u, /^炭黑/u], [/木$/u, /^(?:醋酸|醇|精)/u], [/酸$/u, /^(?:甘油|乙二醇|甲醇|异丙醇|正丁醇)/u],
];

/** Phần chữ Hán còn lại sau khi bỏ các chữ tả và các tên khác của chính chất đó. */
const conLai = (doan, tenKhac) => {
  let s = doan;
  for (const c of tenKhac) s = s.replaceAll(c, '');
  return s.replace(RE_CHU_TA, '');
};

/**
 * @param {{cumGoc?: string[]}} muc mục từ điển của đơn chất
 * @param {string} nguon tên hàng, còn nguyên dấu cách
 * @param {number} dau vị trí đầu của tên chất trong `nguon`
 * @param {number} cuoi vị trí ngay sau tên chất
 * @returns {boolean} hàng là món khác, hoặc chất khác, chứ không phải chính đơn chất này
 */
function laMonKhac(muc, nguon, dau, cuoi) {
  const truoc = nguon.slice(Math.max(0, dau - 4), dau);
  const ten = nguon.slice(dau, dau + 8);
  if (GOC_TRUOC.some(([re, chiKhi]) => re.test(truoc) && (!chiKhi || chiKhi.test(ten)))) return true;
  const tenKhac = (muc.cumGoc || []).filter((c) => RE_HAN_DAU.test(c)).sort((a, b) => b.length - a.length);
  // Đi hết phần dính liền: chữ Hán, xen số, đơn vị, ngoặc. Giới hạn 60 ký tự cho mỗi lần xét.
  let sau = nguon.slice(cuoi, cuoi + 60);
  let han = '';
  for (;;) {
    const x = RE_XEN.exec(sau); if (x) sau = sau.slice(x[0].length);
    const h = RE_HAN_DAU.exec(sau); if (!h) break;
    han += h[0]; sau = sau.slice(h[0].length);
  }
  if (conLai(han, tenKhac)) return true;
  // Các đoạn đứng rời phía sau, bỏ qua số, đơn vị xen giữa: "硫酸 98 phần trăm 储罐", "硫酸 工业级 储罐"; và chữ trong ngoặc: "硫酸（储罐）".
  const trongNgoac = [...nguon.slice(cuoi, cuoi + 60).matchAll(RE_XEN_MOI)].map((m) => m[1]);
  const roi = [...trongNgoac, sau.replace(RE_XEN_MOI, ' ')].flatMap((x) => x.split(/[^\u3400-\u9fff]+/u)).filter((d) => d && conLai(d, tenKhac) !== '');
  return roi.some((d) => RE_KET_THUC_MON.test(d)) || /化妆品$/u.test(roi[roi.length - 1] || '');
}

module.exports = { laMonKhac };
