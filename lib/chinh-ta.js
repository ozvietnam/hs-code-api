'use strict';
/**
 * Hai cách viết của CÙNG một chữ, gộp về một dạng ở CẢ hai vế khi so chữ khách với chữ luật. Không phải từ đồng nghĩa, không trỏ tới mã nào.
 *  - y / i cuối âm tiết sau h, k, l, m, qu, s, t: "ly tâm" = "li tâm", "kỹ" = "kĩ", "quý" = "quí". Chú giải viết "li tâm", khách viết "ly tâm".
 *    Sau nguyên âm thì y và i là hai vần khác nhau ("máy" / "mái", "tay" / "tai") nên không đụng.
 *  - "laser" phiên âm: chú giải viết "tia lade", biểu thuế viết "tia laser", khách viết "laser".
 */
const Y_SANG_I = { y: 'i', 'ý': 'í', 'ỳ': 'ì', 'ỷ': 'ỉ', 'ỹ': 'ĩ', 'ỵ': 'ị' };
const RE_Y_CUOI = /(?<![\p{L}\p{M}\p{N}])(h|k|l|m|qu|s|t)([yýỳỷỹỵ])(?![\p{L}\p{M}\p{N}])/gu;
const RE_LASER = /(?<![\p{L}\p{M}\p{N}])(?:lade|lazer|laze)(?![\p{L}\p{M}\p{N}])/gu;

/** `s` là chữ thường (có dấu hoặc đã bỏ dấu). */
const chuanChinhTa = (s) => String(s == null ? '' : s).replace(RE_Y_CUOI, (_, dau, y) => dau + Y_SANG_I[y]).replace(RE_LASER, 'laser');

module.exports = { chuanChinhTa };
