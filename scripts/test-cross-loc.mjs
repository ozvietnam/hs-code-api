import './test-isolate-data.mjs';
// Lọc phán quyết CROSS công khai (scripts/phan-quyet/cross-loc.mjs): bỏ tên, địa chỉ, điện thoại, thư điện tử; bỏ mã Chương 99;
// gắn cờ thu hồi; bỏ trùng; chia theo chương; ReDoS.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cheNguoi, cheBenXin, cacMaPhanLoai, locMot, locThuMuc, lamTieuDe, boCauBenXin, boHauToBenXin } from './phan-quyet/cross-loc.mjs';
import { lamSachCross } from './phan-quyet/lap-vao-doc.mjs';

const GOC = path.dirname(fileURLToPath(import.meta.url));
let dat = 0; let truot = 0;
function ca(ten, fn) { try { fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { truot += 1; console.log(`FAIL ${ten}: ${e.message}`); } }
const can = (dk, msg) => { if (!dk) throw new Error(msg); };

const THAN = 'Style B31486 is a handbag constructed of fully genuine leather. It is designed and sized to carry the small personal effects that are carried on a daily basis such as keys or a wallet. It has a textile-lined main compartment.';
const thu = (o = {}) => ({
  rulingNumber: 'N111977', rulingDate: '2010-07-07T23:00:00', collection: 'ny', subject: 'The tariff classification of a handbag from China',
  tariffs: '4202.21.9000, 9903.88.15', revokedBy: [], modifiedBy: [], operationallyRevoked: false,
  text: `N111977\r\rJuly 8, 2010\r\rCLA-2-42\r\rRachael Becker\rCole Haan\rOne Cole Haan Drive\rYarmouth, ME 04096\r\rRE:\tThe tariff classification of a handbag from China\r\rDear Ms. Becker:\r\r${THAN} Please contact Mr. John Smith at (212) 637-7020 or john.smith@cbp.dhs.gov for samples. The applicable subheading will be 4202.21.9000.\r\rIf you have any questions regarding the ruling, contact National Import Specialist Jane Doe at jane.doe@cbp.dhs.gov.`,
  ...o,
});

ca('bỏ đầu thư (tên, địa chỉ), lời chào, khuôn mẫu cuối; che tên người, điện thoại, thư điện tử', () => {
  const r = locMot(thu());
  const v = r.banGhi.van;
  can(!/Rachael|Becker|Cole Haan Drive|Yarmouth|John Smith|Jane Doe|637-7020|@/.test(v), v);
  can(v.includes('[tên]') && v.includes('[điện thoại]') && v.includes('genuine leather') && v.includes('4202.21.9000'), v);
  can(r.ten === 1 && r.dt === 1, `${r.ten} ${r.dt}`);
});
ca('mã: bỏ Chương 99, bỏ trùng, hs6 từ mã đầu; không có mã phân loại thì bỏ', () => {
  can(JSON.stringify(cacMaPhanLoai('9903.88.15, 4202.21.9000, 4202.21.9000, 6402.99.31, rác')) === '["4202.21.9000","6402.99.31"]', 'cacMa');
  const r = locMot(thu());
  can(r.banGhi.hs6 === '420221' && r.banGhi.cacMa.length === 1, JSON.stringify(r.banGhi.cacMa));
  can(locMot(thu({ tariffs: '9903.88.15' })).bo === 'khong-ma-phan-loai', 'chỉ 9903 phải bỏ');
});
ca('cờ thu hồi: revokedBy / modifiedBy / operationallyRevoked', () => {
  can(locMot(thu()).banGhi.biThuHoi === false, 'sạch');
  const a = locMot(thu({ revokedBy: ['H300001'] })).banGhi;
  can(a.biThuHoi && a.thuHoiBoi[0] === 'H300001', JSON.stringify(a));
  can(locMot(thu({ operationallyRevoked: true })).banGhi.biThuHoi, 'operationallyRevoked');
});
ca('ca ngược: văn ngắn, số sai, không phải object', () => {
  can(locMot(thu({ text: 'RE: x short' })).bo === 'van-ngan', 'ngắn');
  can(locMot(thu({ rulingNumber: '../x' })).bo === 'so-sai' && locMot(null).bo === 'so-sai', 'số sai');
});
ca('che thêm: điện thoại dính chữ, "Re:" chữ thường cắt đầu thư, cán bộ NIS, bên xin "on behalf of"', () => {
  const a = cheNguoi('Washington, DC 20250 Tel. 202.720.4486Website: x. Attn: Binding Rulings Section, NIS Judy Lee.These products. NIS 231 handles rice.');
  can(!/4486|Judy|Lee/.test(a.ra) && a.ra.includes('NIS 231') && a.dt === 1 && a.ten === 1, a.ra);
  const b = cheNguoi('requested a ruling on behalf of Stonehill Group LLC (Brooklyn, NY). You describe the goods.');
  can(b.ra === 'requested a ruling on behalf of [bên xin]. You describe the goods.' && b.ben === 1, b.ra);
  const r = locMot(thu({ text: `Water Shipping US Inc. 16945 Northchase Drive Houston, TX 77060 Re: The tariff classification of meat ${THAN} The applicable subheading will be 4202.21.9000.` }));
  can(r.banGhi && !/Northchase|Houston|77060/.test(r.banGhi.van), r.banGhi && r.banGhi.van);
});
ca('xuống dòng \\r thành khoảng trắng, không dính chữ ("ChinaIn")', () => {
  const v = locMot(thu()).banGhi.van;
  can(v.startsWith('RE: The tariff classification of a handbag from China ') && !/ChinaStyle|China[A-Z]/.test(v), v.slice(0, 120));
});
ca('bên xin: che hết câu kể cả hậu tố công ty, dba, tên viết tắt trong ngoặc, "for your client", khoảng trắng không ngắt', () => {
  const ca1 = [
    ['a ruling on behalf of ABC Screens LLC dba Wizard Screens. The item is a screen.', 'a ruling on behalf of [bên xin]. The item is a screen.'],
    ['on behalf of Gravis Ltd. (“Gravis”). You describe the item.', 'on behalf of [bên xin]. You describe the item.'],
    ['on behalf of Coating Technologies Inc. (“CTI”). The sample is a coat.', 'on behalf of [bên xin]. The sample is a coat.'],
    ['a ruling for your client, Premier 1 Supplies LLC. The sample was sent.', 'a ruling for your client [bên xin]. The sample was sent.'],
    ['on behalf of\u00a0Gilbarco Inc. The pump is used.', 'on behalf of [bên xin]. The pump is used.'],
    ['In your letter dated May 1, 2019, on behalf of Acme Corp., you requested a ruling.', 'In your letter dated May 1, 2019, on behalf of [bên xin], you requested a ruling.'],
    ['on behalf of your client, Arcadian Organic & Natural Meat Co. You describe beef.', 'on behalf of your client [bên xin]. You describe beef.'],
    ['received July 20, 2010, 0n behalf of TSPS Industries Inc., dba Tagg Industries; you requested a ruling.', 'received July 20, 2010, 0n behalf of [bên xin]; you requested a ruling.'],
    ['a ruling behalf of Assa Abloy, Inc. Photographs were sent.', 'a ruling behalf of [bên xin]. Photographs were sent.'],
    ['you requested a ruling, on the behalf of ResMed Motor Technologies, Inc., on the classification of a motor.', 'you requested a ruling, on the behalf of [bên xin], on the classification of a motor.'],
    ['dated June 28, 2013, on behalf your client Forbes Foods, you requested a ruling.', 'dated June 28, 2013, on behalf your client [bên xin], you requested a ruling.'],
    ['a ruling, of behalf of your client, Connell Bros. Co. LLC, on “Amino Acids.” The acid is pure.', 'a ruling, of behalf of your client [bên xin], on “Amino Acids.” The acid is pure.'],
    ['In the present case, your client, IIC, plans to import the cheese scrap.', 'In the present case, your client [bên xin], plans to import the cheese scrap.'],
    ['on behalf of your client, Koala Toys Pty. Ltd. (Sydney, Australia). The goods are toys.', 'on behalf of your client [bên xin]. The goods are toys.'],
    ['on behalf of Lucky Trading Co., Ltd. The sample is a cup.', 'on behalf of [bên xin]. The sample is a cup.'],
    ['a ruling on behalf of Spin Master Inc. Color photographs were received.', 'a ruling on behalf of [bên xin]. Color photographs were received.'],
    ['made on behalf of Plantation Patterns Furniture Company. FACTS: The goods are cushions.', 'made on behalf of [bên xin]. FACTS: The goods are cushions.'],
    ['on behalf of your client Fred Meyer, Inc./The Kroger Co. Style 5290 is a pajama.', 'on behalf of your client [bên xin]. Style 5290 is a pajama.'],
    ['on behalf your client, St. Louis Group. The product is a chemical.', 'on behalf your client [bên xin]. The product is a chemical.'],
    ['on behalf of West Coast Marketing DBA Thane Direct U.S.A. A sample of the exercise system was received.', 'on behalf of [bên xin]. A sample of the exercise system was received.'],
    ['on behalf of your client Bulklift International LLC, doing business as (“DBA”) Gravis, for woven polypropylene sleeves.', 'on behalf of your client [bên xin], for woven polypropylene sleeves.'],
    ['on behalf of Omega Ltd., trading as Omega Home, regarding a lamp.', 'on behalf of [bên xin], regarding a lamp.'],
    ['a ruling on behalf of Grohe America on whether the marking is acceptable.', 'a ruling on behalf of [bên xin] on whether the marking is acceptable.'],
    ['on behalf of Igloo Corporation concerning your request for a ruling.', 'on behalf of [bên xin] concerning your request for a ruling.'],
    ['on behalf of Bank of the West and Sons for three styles.', 'on behalf of [bên xin] for three styles.'],
    ['on behalf of Acme Packaging.The item is a box.', 'on behalf of [bên xin].The item is a box.'],
    ['on behalf of Northern Paint Canada.The anti-corrosive lacquer coating is sold.', 'on behalf of [bên xin].The anti-corrosive lacquer coating is sold.'],
    ['on behalf of your client, Holland Foods BV.Product literature was sent.', 'on behalf of your client [bên xin].Product literature was sent.'],
    ['on behalf of Delta Tech Inc.The oil is of Chinese origin.', 'on behalf of [bên xin].The oil is of Chinese origin.'],
    ['on behalf of Kappa Corp. Descriptive literature was provided.', 'on behalf of [bên xin]. Descriptive literature was provided.'],
    ['on behalf of Wizard Inc. dba Wizard Screens. The screen is retractable.', 'on behalf of [bên xin]. The screen is retractable.'],
    ['on behalf of Max Ltd. d/b/a Maxi Toys (Brooklyn, NY). The toy is plush.', 'on behalf of [bên xin]. The toy is plush.'],
  ];
  for (const [vao, mong] of ca1) { const r = cheBenXin(vao); can(r.ra === mong && r.dem === 1, `${r.ra} | ${mong}`); }
});
ca('đầu thư không có "RE:": cắt sau lời chào; không có cả lời chào thì bỏ; "FURNITURE:" không bị coi là "RE:"', () => {
  const t1 = `N111878 July 14, 2010 CATEGORY: Country of Origin Mr. Bernhard Pommer EOS GmbH Robert-Stirling-Ring 1 Krailling Dear Mr. Pommer: ${THAN} The country of origin is Germany.`;
  const r1 = locMot(thu({ text: t1 }));
  can(r1.banGhi && !/Pommer|Robert-Stirling|Krailling|EOS GmbH/.test(r1.banGhi.van) && r1.banGhi.van.startsWith('Style B31486'), r1.banGhi && r1.banGhi.van.slice(0, 80));
  can(locMot(thu({ text: `Mr. X Y Company 1 Main St ${THAN} ${THAN}` })).bo === 'van-ngan', 'không RE:, không Dear phải bỏ');
  const r3 = locMot(thu({ text: `HOME FURNITURE: catalog. Mr. A B. RE: The tariff classification of chairs ${THAN}` }));
  can(r3.banGhi && r3.banGhi.van.startsWith('RE: The tariff classification of chairs'), r3.banGhi && r3.banGhi.van.slice(0, 60));
});
ca('hết hạn mức 160 ký tự mà chưa thấy hết câu: không nuốt cả đoạn, dừng ở dấu phẩy / chấm đầu tiên', () => {
  const dai = `on behalf of Omega Group Holdings Worldwide ${'Ab'.repeat(30)}, ${'Y'.repeat(150)} Z`;
  const r = cheBenXin(dai).ra;
  can(r.startsWith('on behalf of [bên xin], ') && r.includes('Y'.repeat(150)), r.slice(0, 80));
});
ca('vòng 4: khối người nhận sau "RE:", DBA viết hoa, tên công ty cùng câu với bên xin, "Dr. Reddy’s"', () => {
  const t1 = `RE: The tariff classification of Biokia berry products from Finland Ms. Jane Roe BDG International, Inc. 840 Tollgate Road Elgin, IL 60123 In your letter dated April 4, 2017, you requested a ruling. ${THAN}`;
  const v1 = locMot(thu({ text: t1 })).banGhi.van;
  can(!/BDG|Tollgate|Elgin|60123|Roe/.test(v1) && v1.startsWith('RE: The tariff classification of Biokia berry products from Finland In your letter'), v1.slice(0, 140));
  const t2 = `RE: Article 509 Mr. John Doe Royal Customs Brokers, Inc., DBA Speed Global\u000b2299 Kenmore Ave\u000bBuffalo, NY 14207 In your letter you asked. ${THAN}`;
  const v2 = locMot(thu({ text: t2 })).banGhi.van;
  can(!/Royal|Kenmore|Buffalo|14207/.test(v2), v2.slice(0, 120));
  const t3 = `RE: The tariff classification of a lamp Mr. Al Bo KPC Products 16 Goddard Irvine, California 92618 Dear Mr. Bo: ${THAN}`;
  can(!/KPC|Goddard|Irvine|92618/.test(locMot(thu({ text: t3 })).banGhi.van), 't3');
  const cs = [
    ['on behalf of Mario Group Corp. DBA Mario Sardo Sales, Inc.; you requested a ruling.', /Mario|Sardo/],
    ['on behalf of [x] its client, Grillblazer, LLC. The grill is steel.', /Grillblazer/],
    ['a ruling on behalf of your client a division of Berwick Offray LLC. The ribbon is woven.', /Berwick|Offray/],
    ['on behalf of your clients, Titin Athletic LLC and Samsung C&T America, Inc. The vest is padded.', /Titin|Samsung/],
    ['on behalf of Dr. Reddy’s Laboratories, Inc. The tablets are generic.', /Reddy/],
    ['a ruling on behalf of Oxford Industries division, Sugartown Worldwide, LLC, dba Lilly Pulitzer. The flap is cork.', /Sugartown|Lilly|Pulitzer/],
    // vòng 5: chữ cái đầu viết tắt ("W.C.", "M.", "A.W.I.") không phải hết câu; "Flowers. Incorporated" gõ nhầm.
    ['a ruling on behalf of your client, W.C. Bradley, DBA Zebco. The bags are vinyl.', /Bradley|Zebco/],
    ['a ruling on behalf of your client, William M. Berry, dba Sundial Forest Products. The request was returned.', /Berry|Sundial/],
    ['a ruling on behalf of A.W.I. Acquisition Co., dba Allied International. The samples are returned.', /Acquisition|Allied/],
    ['a ruling on behalf of your client, J. Bond & Sons, Ltd. (dba JBS Equipment), located in Canada. The item is a bucket.', /Bond|JBS/],
    ['a ruling on behalf of your client, Flowers. Incorporated, dba Burton & Burton. The sample is retained.', /Flowers|Burton/],
    ['a ruling on behalf of your client, U.S. Surgitech, Inc. The pad is foam.', /Surgitech/],
    ['a ruling on behalf of your client, S.A. Vitabri, of Besancon, France. The ruling concerns gazebos.', /Vitabri/],
  ];
  for (const [vao, cam] of cs) { const r = cheNguoi(vao).ra; can(!cam.test(r) && /\. The|; you/.test(r), r); }
});
ca('vòng 5: tên bên xin nhắc lại trong thân văn bản cũng bị che; không che nhầm địa danh / chữ thường', () => {
  const r1 = cheNguoi('In your letter, on behalf of your client, Pacific Motion DBA Stanton, you requested a ruling. Pacific Motion DBA Stanton, item the Upholstery Kit, is woven. The Motion Kit is red.').ra;
  can(!/Pacific|Stanton/.test(r1) && /Upholstery Kit, is woven/.test(r1) && /The Motion Kit is red\./.test(r1), r1);
  const r2 = cheNguoi('a ruling on behalf of Gamex, Inc. of St.-Paul, Quebec. Gamex, Inc. purchases used tractors.').ra;
  can(!/Gamex/.test(r2) && /purchases used tractors/.test(r2), r2);
  const r3 = cheNguoi('a ruling on behalf of your client, Renault Samsung Motors of Gangseo-gu, Republic of Korea. The heads are cast in Japan and assembled in Republic of Korea.').ra;
  can(!/Renault/.test(r3) && /assembled in Republic of Korea\./.test(r3), r3);
  const r4 = cheNguoi('a ruling on behalf of your client, Flowers. Incorporated, dba Burton & Burton. The ribbon has Flowers printed on it.').ra;
  can(!/Burton/.test(r4) && /has Flowers printed/.test(r4), r4);
  const r5 = cheNguoi('on behalf of Acme S.A. The product is a valve.').ra;
  can(/\[bên xin\]\. The product is a valve\./.test(r5), r5);
});
ca('vòng 6: "J. & P.", "the U.S. …", ngoặc kép mở, dba trước dấu phẩy, "also known as", ZIP chỉ nhận mã bang thật', () => {
  const cs = [
    ['a ruling on behalf of J. & P. Coats, Inc. The thread is cotton.', /Coats|& P\./],
    ['a ruling on behalf of the U.S. Surgitech, Inc. The pad is foam.', /Surgitech/],
    ['a ruling on behalf of “U.S. Surgitech, Inc.” The pad is foam.', /Surgitech/],
    ['a ruling on behalf of "U.S. Surgitech, Inc." The pad is foam.', /Surgitech/],
    ['a ruling on behalf of your client Prinko Image Co. USA Inc. The pad is tape.', /Prinko|USA/],
    ['a ruling on behalf of Juishi U.S.A. Fiberglass Co., you requested a ruling. The pad is glass.', /Juishi|Fiberglass/],
    ['a ruling on behalf of Anhui Ruitong Intl. Trade Co., Ltd. The pad is a lens.', /Anhui|Ruitong|Trade/],
    ['a ruling on behalf of Kathryn Bonanno, PG. FGA, Inc., you requested a ruling. The pad is wool.', /Bonanno|FGA/],
    ['a ruling on behalf of your client, The London Dough Co. USA (Dover, DE), also known as Doughlicious. The pad is dough.', /Dough|Dover/],
    ['a ruling on behalf of E. R. Squibb & Sons, LLC., a Bristol-Myers Squibb Company, you requested a ruling. The pad is a tablet.', /Squibb|Bristol/],
  ];
  for (const [vao, cam] of cs) { const r = cheNguoi(vao).ra; can(!cam.test(r) && /The (thread|pad) is/.test(r), r); }
  const r0 = cheNguoi('on behalf of your client, Co. Expo Ltd., you requested a ruling. Spin Master Inc. Color photographs were sent.').ra;
  can(!/Expo/.test(r0) && /Spin Master Inc\. Color photographs were sent\./.test(r0), r0);
  const r1 = cheNguoi('on behalf of Acme Corp., its client, Pacific Motion LLC, dba Stanton, you requested a ruling.').ra;
  can(!/Stanton|Pacific/.test(r1) && /you requested a ruling\./.test(r1), r1);
  const r2 = cheNguoi('on behalf of Acme Corp., doing business as ("DBA") Gravis Footwear, you requested a ruling.').ra;
  can(!/Gravis/.test(r2) && /you requested a ruling\./.test(r2), r2);
  const r3 = cheNguoi('on behalf of Doughlicious Ltd., also known as Doughlicious USA, you requested a ruling.').ra;
  can(!/Doughlicious/.test(r3) && /you requested a ruling\./.test(r3), r3);
  const t4 = `RE: The tariff classification of Dr. Martens model AB 12345 Your request asks about boots. ${THAN}`;
  const v4 = locMot(thu({ text: t4 })).banGhi.van;
  can(/^RE: The tariff classification of (?:Dr\. Martens|\[tên\]) model AB 12345 Your request/.test(v4), v4.slice(0, 120)); // tiêu đề không bị cắt ("Dr. Martens" bị che theo luật danh xưng là chấp nhận được)
  const t5 = `RE: The tariff classification of boots from China Ms. Jane Roe Acme Shoes 1 Main St Springfield, Illinois 62701 Dear Ms. Roe: ${THAN}`;
  const v5 = locMot(thu({ text: t5 })).banGhi.van;
  can(!/Acme|Springfield|62701|Roe/.test(v5), v5.slice(0, 120));
});
ca('vòng 7: che địa chỉ đường phố ngay sau tên bên xin (văn bản 2007-2009); không che câu mô tả có thành phố + ZIP, không che số model', () => {
  const cs = [
    ['In your letter dated August 20, 2007, on behalf of Acme Planners Inc. located at 48 S Service Road, Melville, NY 11747, you requested a ruling.', /Service Road|Melville|11747/],
    ['on behalf of Zeta Knit Inc. 9th St., Suite C701, Los Angeles, CA 90079, you requested a classification.', /Suite C701|Los Angeles|90079/],
    ['on behalf of Big Co. subsidiary Small Co., 1411 Broadway, 7th floor, New York, NY 10018, you requested a classification.', /Broadway|10018/],
    ['on behalf of Delta Inc. B, Unit 1D, Brooklyn Army Terminal, Brooklyn, NY 11220, you requested a classification.', /Brooklyn|11220/],
  ];
  for (const [vao, cam] of cs) { const r = cheNguoi(vao); can(!cam.test(r.ra) && /\[địa chỉ\], you requested/.test(r.ra) && r.dc === 1, r.ra); }
  const giu = ['on behalf of Acme Inc. The carts are shipped to the warehouse in Dallas, TX 75201 for sale.', 'Model number MT 10026 measures 18 inches.'];
  for (const x of giu) { const r = cheNguoi(x); can(/Dallas, TX 75201|MT 10026/.test(r.ra) && !r.dc, r.ra); }
  const t0 = Date.now(); cheNguoi('[bên xin] '.repeat(40000) + ', NY 10018'); can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms`);
});
ca('vòng 8: tiêu đề cắt khối người nhận dính liền (Mr./Ms., "Article 509<Tên>", "[tên]", Dear, In your letter); bẩn thì lấy từ dòng RE:', () => {
  const V = 'RE: The tariff classification of widgets from China In your letter dated May 1, 2009, you requested a ruling.';
  const cs = [
    ['The tariff classification of Omnicat 432 from ChinaMr. Fred ZijlmansIGM Resins USA, Inc.3300 Westinghouse Blvd.Charlotte, NC 28273', 'The tariff classification of Omnicat 432 from China'],
    ['The tariff classification of syrup from Canada; Article 509Daniel E. WaltzSquire Patton Boggs (US) LLP2550 M Street NWWashington, D.C.  20037', 'The tariff classification of syrup from Canada; Article 509'],
    ['The tariff classification of berry products from Finland Ms. Jane Roe International, Inc.840 Tollgate RoadElgin, IL 60123', 'The tariff classification of berry products from Finland'],
    ['The tariff classification of three girls’ garments from China. Dear Ms. Smith:', 'The tariff classification of three girls’ garments from China.'],
    ['ght Services, Ltd.4659 World Parkway CircleSt. Louis, MO 63134', 'The tariff classification of widgets from China'],
    ['In your letter dated May 21, 2007, you requested a ruling on behalf of Acme Inc.', 'The tariff classification of widgets from China'],
    ['The tariff classification of Investigational Drug BI 10773 in bulk form, from Germany', 'The tariff classification of Investigational Drug BI 10773 in bulk form, from Germany'],
    ['The tariff classification of a 4Kids toy and 3M tape', 'The tariff classification of a 4Kids toy and 3M tape'],
    ['The tariff classification of an 18Volt Cordless Drill and a 1Point Lift System from China', 'The tariff classification of an 18Volt Cordless Drill and a 1Point Lift System from China'],
    ['eived in this office May 13, 2008, on behalf of Smiffys, you requested a ruling.', 'The tariff classification of widgets from China'],
  ];
  for (const [vao, mong] of cs) { const r = lamTieuDe(vao, V); can(r === mong, `${vao.slice(0, 40)} -> ${r}`); }
  { const r = lamTieuDe('Acme Inc.12 Main StreetBoston, MA 02110', 'RE: x Mr. John Roe, Boston, MA 02110 Dear'); can(!/Acme|Main|Boston|John|02110/.test(r), `bẩn cả hai nguồn: ${r}`); }
  const t0 = Date.now(); lamTieuDe('Mr. '.repeat(40000), 'RE: ' + 'In your '.repeat(40000)); can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms`);
});
ca('vòng 9: khối người nhận không danh xưng / địa chỉ nước ngoài, tên bên xin học từ thân thư, ATTN, tên trước chức danh cán bộ; giữ "Dr. Martens"', () => {
  const V = 'RE: The tariff classification of widgets from China In your letter dated May 1, 2009, you requested a ruling.';
  const cs = [
    ['The tariff classification of plastic bags from China Wang Bule Guangzhou SIRUIER Green Packaging Technology Co., Ltd. Room 1601-05, Building B3, Tianhe District, Guangdong Province, China', 'The tariff classification of plastic bags from China'],
    ['The tariff classification of a light fixture from China Jane Doe Brand X Lighting 123 Main Street Calgary, Alberta T2P 1J9 Canada', 'The tariff classification of a light fixture from China'],
    ['The tariff classification of Dr. Martens boots from Vietnam', 'The tariff classification of Dr. Martens boots from Vietnam'],
    ['The tariff classification of Building Blocks from Denmark', 'The tariff classification of Building Blocks from Denmark'],
    ['The tariff classification of a road bicycle from Taiwan', 'The tariff classification of a road bicycle from Taiwan'],
    ['The tariff classification of meat from Canada. Correction to Ruling Number N087749', 'The tariff classification of meat from Canada. Correction to Ruling Number N087749'],
    ['The status of tea from the United States; Article 509; Eligibility under 9801.00.1095', 'The status of tea from the United States; Article 509; Eligibility under 9801.00.1095'],
    ['Protest No. 3501-24-103378; Classification of a Paint Sprayer from China', 'Protest No. 3501-24-103378; Classification of a Paint Sprayer from China'],
    ['The tariff classification of beef from Canada. Correction to Ruling Number N261729 dated February 24, 2015', 'The tariff classification of beef from Canada. Correction to Ruling Number N261729 dated February 24, 2015'],
    ['Ruling; Modification of NY 853255; Tariff Classification of Molybdenum Disulphide Powder', 'Ruling; Modification of NY 853255; Tariff Classification of Molybdenum Disulphide Powder'],
    ['The tariff classification of surfactants; Alkonat 1214 CH (CAS # 37762-41-8) from Brazil', 'The tariff classification of surfactants; Alkonat 1214 CH (CAS # 37762-41-8) from Brazil'],
  ];
  for (const [vao, mong] of cs) { const r = lamTieuDe(vao, V); can(r === mong, `${vao.slice(0, 40)} -> ${r}`); }
  can(lamTieuDe('Classification of certain LED display panels; NEOTI, LLC.', V, ['NEOTI, LLC.']) === 'Classification of certain LED display panels', 'NEOTI');
  const thu = (text) => locMot({ rulingNumber: 'N999001', rulingDate: '2020-01-01', collection: 'ny', subject: 'x', tariffs: '8471.30.0100', text }).banGhi;
  const THAN = 'The merchandise is a portable computer with a screen and keyboard used for data processing. '.repeat(4);
  const b1 = thu(`RE: The tariff classification of a laptop from China Wang Bule Guangzhou SIRUIER Technology Co., Ltd. Room 1601-05, Building B3, Guangdong Province, China In your letter dated May 1, 2020, you requested a ruling. ${THAN}`);
  can(b1.van.startsWith('RE: The tariff classification of a laptop from China In your letter') && !/Wang|SIRUIER|Room|Guangdong Province/.test(b1.van), b1.van.slice(0, 160));
  const b2 = thu(`RE: The tariff classification of a laptop from Canada; Article 509 Daniel E. Waltz Squire Patton Boggs (US) LLP 2550 M Street NW Washington, D.C. 20037 Dear [x]: ${THAN}`);
  can(!/Waltz|Squire|2550 M Street|20037/.test(b2.van) && /Article 509/.test(b2.van), b2.van.slice(0, 160));
  const b3 = thu(`RE: The tariff classification of a laptop from China In your letter you requested a ruling. ${THAN} This merchandise is subject to review. ATTN: Timothy R. Huyett, Supervisory Import Specialist This is our decision.`);
  can(!/Timothy|Huyett/.test(b3.van) && /This is our decision\./.test(b3.van), b3.van.slice(-160));
  const r4 = cheNguoi('Please contact Jane Q. Roe, National Import Specialist at the address. Import Specialist This decision stands.').ra;
  can(!/Jane|Roe/.test(r4) && /Import Specialist This decision stands\./.test(r4), r4);
});
ca('vòng 10: "your client. <Tên>, you…", địa chỉ không ZIP / N.Y. / nước ngoài sau bên xin; tiêu đề giữ phần sau chỗ che', () => {
  const cs = [
    ['In your letter, on behalf of your client. Redpath Sugar, you requested a ruling.', /Redpath/, /client \[bên xin\], you requested a ruling\./],
    ['a ruling on behalf of Acme Inc. wholly owned subsidiary Beta Co., 1411 Broadway 7th Floor, New York, N.Y. 10018. The item is a scarf.', /Beta|Broadway|10018/, /\[địa chỉ\]\. The item is a scarf\./],
    ['a ruling on behalf of Acme Inc. subsidiary, Beta Co., 1411 Broadway, 7th floor, New York, NY, you requested a ruling.', /Broadway|New York/, /\[địa chỉ\], you requested/],
    ['a ruling on behalf of Acme Inc. at Blue Star Imports L. P. located at 150 Thorn Hill Road, Warrendale, PA. The sample is returned.', /Blue Star|Thorn Hill|Warrendale/, /\[địa chỉ\]\. The sample is returned\./],
    ['a ruling on behalf of Gamma Ltd. new Trend Center, 704 Prince Edward Road East, San Po Kong, Kowloon, Hong Kong, you requested a ruling.', /Trend|Prince Edward|Kowloon/, /\[địa chỉ\], you requested/],
    ['a ruling on behalf of your client Loov OU located at Toompuiestee 33a, 10149, Tallinn, Estonia regarding five products.', /Loov|Toompuiestee|Tallinn/, /\[địa chỉ\] regarding five products\./],
  ];
  for (const [vao, cam, can2] of cs) { const r = cheNguoi(vao).ra; can(!cam.test(r) && can2.test(r), r); }
  const giu = ['a ruling on behalf of your client. Item Description 1 Tetraethoxysilane polymerized is a liquid.',
    'on behalf of Acme Inc. The product is sold in New York, NY. It is red.'];
  for (const x of giu) { const r = cheNguoi(x).ra; can(/Item Description 1 Tetraethoxysilane|sold in New York, NY\. It is red\./.test(r), r); }
  const V = 'RE: x In your letter';
  // Vòng 7 (mac-agy): tên bên xin trùng tên thương hiệu / sản phẩm trong tiêu đề GIỮ NGUYÊN; chỉ che khi đứng như tên công ty (trước hậu tố / cuối tiêu đề).
  { const t = lamTieuDe('The tariff classification of “Cards Against Humanity Explains the Joke” from China', V, ['Cards Against Humanity']); can(t === 'The tariff classification of “Cards Against Humanity Explains the Joke” from China', t); }
  { const t = lamTieuDe('The tariff classification of Water Pik model WP-900 from China', V, ['Water Pik, Inc']); can(t === 'The tariff classification of Water Pik model WP-900 from China', t); }
  { const t = lamTieuDe('The tariff classification of LED display panels; NEOTI, LLC.', V, ['NEOTI, LLC']); can(t === 'The tariff classification of LED display panels', t); }
  { const r = lamTieuDe('The tariff classification of Mr. Moisturizing Shave Cream and Mrs. Moisturizing Shaving Cream from Canada', V); can(/^The tariff classification of .+ Cream and .+ Cream from Canada$/.test(r), r); } // không cụt; danh xưng có thể bị che thành [tên]
  can(lamTieuDe('The tariff classification of berry products from Finland Ms. Jane Roe BDG International, Inc.840 Tollgate Road', V) === 'The tariff classification of berry products from Finland', 'Ms. + công ty vẫn cắt');
  can(lamTieuDe('The tariff classification of DeSheli Hair Kit Cosmetic Box, Style # 6-F03 (HK), from China', V) === 'The tariff classification of DeSheli Hair Kit Cosmetic Box, Style # 6-F03 (HK), from China', 'tiêu đề sạch giữ nguyên');
});
ca('vòng 11: đuôi tên / địa chỉ sau bên xin (Chr., GmbH & Co. KG, Co., clients X and Y, bang viết đủ, chữ có dấu); RE dính; tiêu đề cắt [tên] ở cuối', () => {
  const cs = [
    ['on behalf of Chr. Hansen, Milwaukee, WI, you requested a ruling.', /Hansen|Milwaukee/, /\[bên xin\], you requested a ruling\./],
    ['on behalf of your client Acme Intl. Marketing Consultants, of Germany, you requested a ruling.', /Marketing|Germany/, /\[bên xin\], you requested/],
    ['on behalf of Beta GmbH & Co. KG of Düren, Germany. The item is a pump.', /KG|Düren/, /\[bên xin\]\. The item is a pump\./],
    ['on behalf of your customer, A.B.O. International Co., you requested a ruling.', /A\.B\.O|International/, /\[bên xin\], you requested/],
    ['filed on behalf of your clients Acme Corp. and FerniaCreek Global Supply Chain Consulting Group, for further review.', /FerniaCreek|Consulting/, /\[bên xin\], for further review\./],
    ['on behalf of Acme Inc. located on Malaga Park Drive, New Jersey. The item is a motorcycle.', /Malaga|Jersey/, /\[bên xin\]\. The item is a motorcycle\./],
    ['on behalf of Acme Oy located in Hännisentie, Koivulaht. The items are boards.', /Hännisentie|Koivulaht/, /\[bên xin\]\. The items are boards\./],
    ['on behalf of Shinola/Detroit, LLC, an affiliate of Bedrock Manufacturing, you requested a ruling.', /Shinola|Bedrock/, /\[bên xin\], you requested/],
    ['RE: The tariff classification of a bowl from China Mr. Bob Lee In your letter dated February 2, 2026, you requested a ruling.', /Bob|Lee/, /In your letter dated/],
  ];
  for (const [vao, cam, can2] of cs) { const r = cheNguoi(vao).ra; can(!cam.test(r) && can2.test(r), r); }
  const giu = ['on behalf of Acme Inc. Samples, ingredient breakdowns and photos were provided.', 'on behalf of Acme Inc. The product is red, you requested a ruling.'];
  for (const x of giu) { const r = cheNguoi(x).ra; can(/Samples, ingredient breakdowns|The product is red/.test(r), r); }
  const V = 'RE: x In your';
  can(lamTieuDe('The tariff classification of a plastic bowl from China Mr. Bob Lee', V) === 'The tariff classification of a plastic bowl from China', 'tên cuối tiêu đề');
  can(lamTieuDe('RE Mr. Ann Roe ADI FootwearCalle El Mirador, No. 5546, Colonia Excalon, San Salvador, El SalvadorRE The tariff classification of footwear produced in El Salvador', V) === 'The tariff classification of footwear produced in El Salvador', 'RE dính');
  const b = locMot({ rulingNumber: 'N999002', rulingDate: '2020-01-01', collection: 'ny', subject: 'x', tariffs: '6404.19.3960', text: `RE: Mr. Ann Roe ADI Footwear Calle El Mirador, No. 5546, San Salvador, El SalvadorRE: The tariff classification of footwear from El Salvador In your letter you requested a ruling. ${'The shoe is made of leather with a rubber sole and textile lining. '.repeat(4)}` }).banGhi;
  can(b.van.startsWith('RE: The tariff classification of footwear from El Salvador In your letter') && !/Calle|Mirador|ADI/.test(b.van), b.van.slice(0, 140));
  const t0 = Date.now(); cheNguoi('[bên xin] '.repeat(20000) + 'Aa '.repeat(20000)); can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms`);
});
ca('vòng 12: bỏ nguyên câu nhận diện bên xin (behalf of / filed by / customs broker / c/o); giữ dòng RE và câu sự kiện; viết tắt cuối tên không nuốt câu sau', () => {
  const cs = [
    ['RE: The tariff classification of a pump from Germany In your letter dated May 1, 2020, on behalf of your client Acme Inc. Widgets Ltd., importer, David P. Reichwein, dba – DPR, Inc., you requested a tariff classification ruling. The pump is made of steel. Samples were submitted by Sandi Siegel of M.E. Dey & Co., customs broker. The pump weighs 2 kg.',
      'RE: The tariff classification of a pump from Germany In your letter dated May 1, 2020, you requested a tariff classification ruling. The pump is made of steel. The pump weighs 2 kg.'],
    ['RE: Protest 123; Classification of a pump This is in response to the Application for Further Review of Protest No. 1 filed by Smith & Jones LLP on behalf of Acme Corp. The pump is steel. FACTS: The item is a pump.',
      'RE: Protest 123; Classification of a pump This is in response to the Application for Further Review of Protest No. 1 filed. The pump is steel. FACTS: The item is a pump.'],
    ['RE: x In your letter, on behalf of [bên xin] subsidiary, GENEWIZ, c/o Newell Rubbermaid, you requested a ruling. The item is a cup.', 'RE: x In your letter, you requested a ruling. The item is a cup.'],
    ['RE: x In your letter dated 2018, you requested a ruling, on behalf of your client Acme Inc., on tariff classification and status under NAFTA for two products, A Skin Mimicking Material and B Gel. The item is a pad.',
      'RE: x In your letter dated 2018, you requested a ruling, on tariff classification and status under NAFTA for two products, A Skin Mimicking Material and B Gel. The item is a pad.'],
    ['RE: x A tank fitting package is comprised of 1 tank tee c/o TW and 1 nipple c/o CN. The item is a kit.', 'RE: x A tank fitting package is comprised of 1 tank tee c/o TW and 1 nipple c/o CN. The item is a kit.'],
    ['RE: The tariff classification of a lamp from China Your client states that the lamp is used indoors. The lamp is brass.', 'RE: The tariff classification of a lamp from China Your client states that the lamp is used indoors. The lamp is brass.'],
  ];
  for (const [vao, mong] of cs) { const r = boCauBenXin(vao).ra; can(r === mong, r); }
  const b = locMot({ rulingNumber: 'N999003', rulingDate: '2020-01-01', collection: 'ny', subject: 'x', tariffs: '8413.70.2004', text: `RE: The tariff classification of a pump from Germany Dear Jane Roe, Esq.: In your letter dated May 1, 2020, on behalf of Beta GmbH & Co. KG, you requested a ruling. ${'The pump is a centrifugal pump made of cast iron with an electric motor. '.repeat(4)}` }).banGhi;
  can(!/Esq|Jane|Beta|behalf/.test(b.van) && b.van.startsWith('RE: The tariff classification of a pump from Germany'), b.van.slice(0, 160));
  { const r = boCauBenXin('RE: x The importer, Hornady, through their customs broker, TLR, alleges the item is a cabinet. The item is wood.').ra; can(r === 'RE: x The importer, [bên xin], through their customs broker, [bên xin], alleges the item is a cabinet. The item is wood.', r); } // câu lập luận giữ nguyên, chỉ thay tên nhà nhập khẩu / môi giới
  { const r = boCauBenXin('RE: x In your letter on behalf of your client [bên xin] merchandise subject to this ruling is referred to as the Ts2 system that provides communications for the utility and is used for communication to and from meters in the field over long distances. The item is a radio.').ra; can(/merchandise subject to this ruling is referred to as the Ts2 system/.test(r) && !/behalf/.test(r), r); } // không thấy chỗ chuyển ý: chỉ bỏ tới hết chỗ che
  { const b = locMot({ rulingNumber: 'N999004', rulingDate: '2020-01-01', collection: 'ny', subject: 'x', tariffs: '6201.93.3511', text: `RE: The tariff classification of a men’s jacket from Sri Lanka\r\rDear Ms. Schaefer\r\r\tThis letter replaces NY J89811. ${'The jacket is made of woven polyester fabric with a full front zipper. '.repeat(4)}` }).banGhi;
    can(!/Dear|Schaefer|\[tên\]/.test(b.van) && /Sri Lanka This letter replaces/.test(b.van), b.van.slice(0, 160)); } // lời chào không dấu câu (N015757)
  { const r = boCauBenXin('RE: x you requested a tariff classification ruling for Enray, Inc., a subsidiary of the J.M. Smucker Company. Descriptions follow. NY N306583, which was issued to Wismettac Asian Foods, Inc. on November 18, 2019. The internal advice request, initiated by Dentons LLP (“Dentons”), concerning salsa. The ruling for Section 301 applies. A classification ruling for the tariff item.', 6).ra;
    can(!/Enray|Smucker|Wismettac|Dentons/.test(r) && /ruling\. Descriptions follow/.test(r) && /which was issued on November 18, 2019/.test(r) && /The ruling for Section 301 applies/.test(r) && /classification ruling for the tariff item/.test(r), r); } // vòng 13: ruling for / issued to / initiated by <Công ty>
  { const r = boCauBenXin('RE: x you requested a tariff classification ruling for Lipobead Green-T, a chemical mixture. You requested a tariff classification ruling for HATU, chemically known as O-(7-Azabenzotriazol-1-yl). NY N319093, which was issued to Bemis Manufacturing Company, involves the tariff classification of the Bio Bidet. You requested a tariff classification ruling for your customer Lippert Components Inc. The product is a step. A ruling issued to you. NY N091575 issued to IJA Trading Inc., and NY N213371 issued to Costco Wholesale Corporation, by CBP. A request initiated by U.S. Customs and Border Protection.', 6).ra;
    can(/ruling for Lipobead Green-T, a chemical mixture/.test(r) && /ruling for HATU, chemically known/.test(r) && /which was issued, involves the tariff classification of the Bio Bidet/.test(r) && /ruling\. The product is a step/.test(r) && /issued to you/.test(r) && /N091575 issued, and NY N213371 issued, by CBP/.test(r) && /initiated by U\.S\. Customs/.test(r) && !/Bemis|Lippert|IJA|Costco/.test(r), r); } // tên sản phẩm / hoá chất viết hoa giữ nguyên; chỉ bỏ đúng cụm tên công ty
  { const r = boHauToBenXin('imported by your client [bên xin], LLP. CBP classified. You state that [bên xin] Inc. manufactures items sold by [bên xin], Inc., a firm'); can(r === 'imported by your client [bên xin]. CBP classified. You state that [bên xin] manufactures items sold by [bên xin], a firm', r); }
  { const t0 = Date.now(); boCauBenXin('classification ruling for Aa '.repeat(40000)); boCauBenXin(`classification ruling for ${'A.B. '.repeat(40000)}`); boCauBenXin(`issued to Aa, a subsidiary of ${'Bb '.repeat(40000)}`); boCauBenXin('issued to Aa '.repeat(40000)); boHauToBenXin('[bên xin], Inc. '.repeat(40000)); can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms`); }
  { const t0 = Date.now(); lamSachCross(`RE: x ${'Dear Mr. Aaa '.repeat(40000)}`); can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms`); }
  const t0 = Date.now(); boCauBenXin('on behalf of Acme Inc. '.repeat(5000)); can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms`);
});
ca('vòng 13 (mac-agy vòng 7): bỏ ĐÚNG cụm tên, giữ mô tả hàng; hãng luật / môi giới / người nộp; Cc: cuối thư; "Dear …" trên hàng', () => {
  const cs = [
    // mất mô tả hàng khi "Inc." bị hiểu nhầm là hết câu (N110398)
    ['RE: x In your letter dated June 8, 2010 you requested a ruling on behalf of Rodolfo Corral Inc. The submitted sample, Style 4340, is a tank top.', 'RE: x In your letter dated June 8, 2010 you requested a ruling. The submitted sample, Style 4340, is a tank top.'],
    // mất tên hoá chất + CAS khi câu không có chỗ chuyển ý (N280174)
    ['RE: x you requested a tariff classification ruling on behalf of [bên xin], on “Phosphine Gas, CAS # 7803-51-5.” It is a gas.', 'RE: x you requested a tariff classification ruling, on “Phosphine Gas, CAS # 7803-51-5.” It is a gas.'],
    // "filed by <Hãng>" giữ "filed" (H316992)
    ['RE: x Protest No. 1, timely filed by the law firm of Sandler, Travis & Rosenberg, P.A. on February 19, 2020, regarding salsa.', 'RE: x Protest No. 1, timely filed on February 19, 2020, regarding salsa.'],
    ['RE: x the ruling request submitted on May 1, 2012 by Frank Zambrelli and your follow up letter, you requested a ruling.', 'RE: x the ruling request submitted on May 1, 2012 and your follow up letter, you requested a ruling.'],
    ['RE: x Your Customs broker, Kuehne & Nagel, submitted a ruling request.', 'RE: x Your Customs broker, [bên xin], submitted a ruling request.'],
    ['RE: x initiated by the law firm of Crowell & Moring LLP, on behalf of their client [bên xin] or “Requestor”), regarding wood.', 'RE: x initiated, regarding wood.'],
    ['RE: x Venable LLP requested that certain information be treated as confidential.', 'RE: x [bên xin] requested that certain information be treated as confidential.'],
    ['RE: x new counsel of record (Sandler, Travis & Rosenberg, P.A.), who replaced the previous counsel.', 'RE: x new counsel of record ([bên xin]), who replaced the previous counsel.'],
    ['RE: x In that ruling your client was identified as prospective importer Innovairre Communications. Per your letter, the correct importer will be Quadriga Art LLC. On June 2 you requested a ruling.', 'RE: x In that ruling your client was identified as prospective importer [bên xin]. Per your letter, the correct importer will be [bên xin]. On June 2 you requested a ruling.'],
    ['RE: x you requested a ruling. Shinola/Detroit, LLC, an affiliate of Bedrock, will import watches.', 'RE: x you requested a ruling. [bên xin], will import watches.'],
    ['RE: x you requested a ruling on behalf of your client [bên xin].Gumihinhwarecision, located in -Si, South Korea.The item is an assembly.', 'RE: x you requested a ruling.The item is an assembly.'],
    ['RE: x which was received on July 26, 2017. Inc. The ruling was requested on caps.', 'RE: x which was received on July 26, 2017. The ruling was requested on caps.'],
    ['RE: x Protest No. 1, timely filed on October 6, 2020, by The Obert Law Group, P.C., regarding X.', 'RE: x Protest No. 1, timely filed on October 6, 2020, regarding X.'],
    ['RE: x you requested a ruling on behalf of Rolls Royce Corp. The items are a Rolls Royce A250/C20 Engine. Legal Note 11 applies.', 'RE: x you requested a ruling. The items are a Rolls Royce A250/C20 Engine. Legal Note 11 applies.'], // tên bên xin trùng thương hiệu: không che chỗ nhắc trong mô tả hàng
    ['RE: x At the request of Health Green, we met. Varieties which Health Green markets as Mallwa. It is the Shinola 705 movement. Health Green Inc. v. United States, 1 CIT 2.', 'RE: x At the request of [bên xin], we met. Varieties which [bên xin] markets as Mallwa. It is the Shinola 705 movement. Health Green Inc. v. United States, 1 CIT 2.'], // tên học ở phần mở che lại chỗ nhắc sau (H334131)
    ['RE: x you requested a ruling on behalf of [bên xin]. Samples were submitted by Sandi Siegel of M.E. Dey & Co., [tên] customs broker. [tên] shoes are said to be adapted for people with diabetes.', 'RE: x you requested a ruling. [tên] shoes are said to be adapted for people with diabetes.'], // N113676
  ];
  for (const [vao, ra] of cs) { const r = boCauBenXin(vao, 6).ra; can(r === ra, `\n  vào: ${vao}\n  ra : ${r}\n  cần: ${ra}`); }
  // giữ nguyên: lập luận, tên sản phẩm viết hoa, "submitted by you", "initiated by U.S. Customs"
  for (const x of ['RE: x The importer acting on behalf of the seller paid the duty.', 'RE: x you requested a tariff classification ruling for Lipobead Green-T, a chemical mixture.', 'RE: x The sample was submitted by you. A request initiated by U.S. Customs and Border Protection.', 'RE: x See Texas Instruments Inc. v. United States, 681 F.2d 778 (C.C.P.A. 1982). U.S. v. Gibson-Thomsen Co., Inc., 27 C.C.P.A. 267.', 'RE: x The item is referred to as the P.C. Gizmo. You provided 3V Sigma S.P.A. Uvasorb S130 data.', 'RE: x The court in The Home Depot, U.S.A., Inc., v. the United States, Slip Op. 1, held it.']) { const r = boCauBenXin(x, 6).ra; can(r === x, r); }
  // Cc: + chữ ký cuối thư HQ; "Dear …" trong ngoặc là chữ in trên hàng
  const thu = `RE: The tariff classification of books Dear Ms. Smith: In your letter you requested a ruling. The books are entitled “Dear Mom, You’re the Best,” and “Dear Dad, You’re the Best.” ${'The books are printed on paper and bound in hardcover. '.repeat(12)}Sincerely, Yuliya A. Gulis, Director Commercial and Trade Facilitation Division Cc: Bruce H. Chiu, Esq. Cohen & Grigsby, P.C. 625 Liberty Avenue Pittsburgh, PA 15222`;
  const t = lamSachCross(thu);
  { const dc = lamSachCross(`RE: x In your letter you requested a ruling. ${'The engine is new. '.repeat(30)}Of a cylinder capacity exceeding 1,500 cc: Other: New. The rate is 2.5 percent.`); can(/1,500 cc: Other: New\. The rate is 2\.5 percent\.$/.test(dc), dc.slice(-90)); } // "cc:" dung tích không phải Cc:
  can(/“Dear Mom, You’re the Best,” and “Dear Dad, You’re the Best\.”/.test(t) && !/Smith|Sincerely|Gulis|Cc:|Chiu|Grigsby|Liberty/.test(t), t.slice(0, 200) + ' … ' + t.slice(-120));
  { const t0 = Date.now(); for (const k of ['Aa, ', 'Aa and ', 'on behalf of Aa ', 'law firm of Aa, ', 'J.M. ', 'Aa.Bb ', 'issued to NY N123456 and ']) boCauBenXin(`RE: x ${k.repeat(40000)}`, 4); for (const k of ['Dear Mom, ', 'Sincerely, ', 'Cc: ']) lamSachCross(`RE: x ${k.repeat(40000)}`); can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms`); }
});
ca('vòng 14 (mac-agy vòng 8): "counsel for <Tên>", "<Tên> (“Requestor”)", "<Tên> Request for Internal Advice", hậu tố PA / s.r.o, "your subsidiary, X"', () => {
  const cs = [
    ['RE: x request for internal advice, initiated by counsel for Zippo Manufacturing Company (“requestor”), pertaining to hand warmers. Counsel for Overgaard argues. In its request, Overgaard identified two entries. The conference between counsel for Briggs and CBP was held. Counsel for the Protestant agreed.',
      'RE: x request for internal advice, initiated by counsel for [bên xin] (“requestor”), pertaining to hand warmers. Counsel for [bên xin] argues. In its request, [bên xin] identified two entries. The conference between counsel for [bên xin] and CBP was held. Counsel for the Protestant agreed.'],
    ['RE: x Specifically, Target General Merchandise (“Requestor”) is requesting a change. Target General Merchandise also states it.', 'RE: x Specifically, [bên xin] (“Requestor”) is requesting a change. [bên xin] also states it.'],
    ['RE: x Protest No. 1, received on December 31, 2020, filed by Sonnenberg & Cummingham, PA, on behalf of [bên xin] or “Big Kahuna”), regarding textiles.', 'RE: x Protest No. 1, received on December 31, 2020, filed, regarding textiles.'],
    ['RE: x you requested a tariff classification ruling on behalf of [bên xin] subsidiary, GENEWIZ. It is synthesized “in a GENEWIZ lab.”', 'RE: x you requested a tariff classification ruling. It is synthesized “in a [bên xin] lab.”'],
    ['RE: x Classification of shoes Attn.: [tên], Import Specialist This is in response to the AFR.', 'RE: x Classification of shoes This is in response to the AFR.'],
    ['RE: x NY N1, which was issued to Woongjin Coway USA, Inc. (Coway) regarding X. Coway argues. The tariff (HTSUS) applies. [bên xin] (“Protestant” or “Big Kahuna”) filed. Big Kahuna states. [bên xin] (“B&K”) protested. B&K says.', 'RE: x NY N1, which was issued regarding X. [bên xin] argues. The tariff (HTSUS) applies. [bên xin] (“Protestant”) filed. [bên xin] states. [bên xin] protested. [bên xin] says.'], // tên gọi tắt trong ngoặc
    ['RE: x Protest No. 1, timely filed by Thomas L. Jarvis on behalf of [bên xin] or (“Protestant”). The Protest pertains to fans.', 'RE: x Protest No. 1, timely filed. The Protest pertains to fans.'],
    ['RE: x Protest No. 2, timely filed by Zisser Customs Law Group, PC, on September 24, 2019, concerning lazer material.', 'RE: x Protest No. 2, timely filed on September 24, 2019, concerning lazer material.'],
    ['RE: x Protest No. 3, which was filed on December 21, 2022 by MVE Biological Solutions U.S., Inc. (“protestant”). The protest pertains to canisters.', 'RE: x Protest No. 3, which was filed on December 21, 2022. The protest pertains to canisters.'],
    ['RE: x you requested a tariff classification ruling on behalf of your client [bên xin] s.r.o. We referred it to the laboratory.', 'RE: x you requested a tariff classification ruling. We referred it to the laboratory.'],
  ];
  for (const [vao, ra] of cs) { const r = boCauBenXin(vao, 6).ra; can(r === ra, `\n  vào: ${vao}\n  ra : ${r}\n  cần: ${ra}`); }
  const V = 'RE: x In your letter';
  for (const [vao, ra] of [['Target General Merchandise Request for Internal Advice; 19 C.F.R. § 177.11; Classification of plush articles', 'Request for Internal Advice; 19 C.F.R. § 177.11; Classification of plush articles'],
    ['Internal Advice Request; Classification of panels', 'Internal Advice Request; Classification of panels'], ['Application for Further Review of Protest No. 200617101281; B&K, LLC', 'Application for Further Review of Protest No. 200617101281'], ['Application for Further Review of Protest No. 1; Classification of hinges', 'Application for Further Review of Protest No. 1; Classification of hinges']]) {
    const t = lamTieuDe(vao, V, []); can(t === ra, `${t} ≠ ${ra}`);
  }
  { const t0 = Date.now(); for (const k of ['counsel for Aa ', 'Aa (“Requestor”) ', 'Aa Bb Request for ', 'on behalf of AAAA ']) { boCauBenXin(`RE: x ${k.repeat(40000)}`, 4); lamTieuDe(k.repeat(40000), V, []); } can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms`); }
});
ca('vòng 15 (mac-agy vòng 9): "requested by", "counsel to", "by the X dba Y", hậu tố Pte / GMBH / Co. Ltd. / & Co., Inc. / Ag. and Mfg. Corp, A&D, "<Tên> Inc. filed"; tên án lệ luôn giữ', () => {
  const cs = [
    ['RE: x The internal advice was requested by LA Lucky of California. LA Lucky explains that the coffee is instant.', 'RE: x The internal advice was requested. [bên xin] explains that the coffee is instant.'],
    ['RE: x our teleconference held with counsel to PSI on December 2, 2020. On July 7, 2019, PSI entered engines.', 'RE: x our teleconference held with counsel to [bên xin] on December 2, 2020. On July 7, 2019, [bên xin] entered engines.'],
    ['RE: x In your letter dated July 2, 2024, filed by the Radix Group International dba DHL Global Forwarding, you requested a ruling.', 'RE: x In your letter dated July 2, 2024, filed, you requested a ruling.'],
    ['RE: x the goods are made by a subsidiary of Ghim Li Global Pte. Ltd. in Cambodia. A photo was received from African Minerals Intrl. Co. Ltd., depicting gold.', 'RE: x the goods are made by a subsidiary of [bên xin] in Cambodia. A photo was received from [bên xin], depicting gold.'],
    ['RE: x a ruling for Fownes Brothers & Co., Inc., you requested. A ruling for MESSTECHNIK GMBH, you requested. A ruling for Davidson Ag. and Mfg. Corp, you requested. A letter from Henson Co., Inc., that identifies it.', 'RE: x a ruling for [bên xin], you requested. A ruling for [bên xin], you requested. A ruling for [bên xin], you requested. A letter from [bên xin], that identifies it.'],
    ['RE: x a request for internal advice that you submitted at the request of A&D Engineering, Inc. The A&D Engineering BPMs are monitors.', 'RE: x a request for internal advice that you submitted at the request of [bên xin]. The [bên xin] BPMs are monitors.'],
  ];
  for (const [vao, ra] of cs) { const r = boCauBenXin(vao, 6).ra; can(r === ra, `\n  vào: ${vao}\n  ra : ${r}\n  cần: ${ra}`); }
  // giữ nguyên (lỗi tự gây khi vá vòng 9): chữ bắt đầu bằng "Inc", "provided/represented/amended by the <Văn bản / bộ phận>", "by (the) Protestant"
  for (const x of ['RE: x Included with the protest are photos. Incorporated into each wipe is a pouch. Including the lid it is 4 inches.', 'RE: x Your sample will be returned. Style INC-069411001 is a sweater. The guidance provided by HQ Memorandum 084118 referenced in HQ H270389 applies.', 'RE: x as provided by the Explanatory Notes to heading 38.22. The Act was amended by the Food, Conservation, and Energy Act of 2008. It was submitted by the Protestant. A meeting requested by Protestant, with counsel. It is provided by Legal Note 11. The configuration represented by Part Number 0190-32011. The models represented by Sample B.']) { const r = boCauBenXin(x, 6).ra; can(r === x, r); }
  { const r = boCauBenXin('RE: x Below are images, provided by Imaginings, of Lip Pops. The information provided by Pactimo. Drawings, prepared by MTF, included.', 6).ra; can(r === 'RE: x Below are images, provided, of Lip Pops. The information provided. Drawings, prepared, included.', r); }
  { const v = locMot({ rulingNumber: 'N999011', subject: 'x', tariffs: '3923.10.9000', text: `RE: The tariff classification of a box In your letter on behalf of Storewall, LLC, you requested a ruling. ${'The box is plastic. '.repeat(12)}The court in Storewall, LLC versus the United States held it.` }).banGhi.van; can(/Storewall, LLC versus the United States/.test(v) && !/behalf/.test(v), v.slice(-120)); }
  { const r = boCauBenXin('RE: x Protest No. 1, timely filed on July 17, 2015 by Del Mar International NY Inc. (“Protestant”), on behalf of [bên xin], concerning jackets. Exported under your brand goVida Healthy Foods, LLC. The rate is free.', 6).ra; can(r === 'RE: x Protest No. 1, timely filed on July 17, 2015, concerning jackets. Exported under your brand [bên xin]. The rate is free.', r); }
  { const r = boCauBenXin(`RE: x In your letter you requested a ruling. ${'The item is a plastic box. '.repeat(120)}On October 16, 2023, C.H. Robinson International Inc. filed Protest No. 1.`, 6).ra; can(/\[bên xin\] filed Protest No\. 1\.$/.test(r), r.slice(-80)); }
  // tên án lệ giữ nguyên dù "V." viết hoa, nằm ngang ranh 2.500 ký tự, hay tên bên xin trùng tên trong án lệ
  const an = ['Vista International Packaging Corp. V. United States, 19 CIT 868 (1995)', 'Conair Corp. v. United States, 29 CIT 888 (2005)', 'Bauerhin Technologies Limited Partnership, & John V. Carr & Son, Inc. v. United States, 110 F.3d 774 (1997)', 'United States v. Gibson-Thomsen Co., Inc., 27 C.C.P.A. 267'];
  for (const a of an) {
    for (const dem of [10, 2440, 2470]) {
      const j = { rulingNumber: 'N999009', rulingDate: '2020-01-01', collection: 'ny', subject: 'The tariff classification of a box from China', tariffs: '3923.10.9000', text: `RE: The tariff classification of a box from China In your letter dated May 1, 2020, on behalf of Vista International Packaging Corp., you requested a ruling. ${'x'.repeat(dem)} The box is plastic. See ${a}. The box is a container.` };
      const v = locMot(j).banGhi.van; can(v.includes(a) && !/on behalf/.test(v), `${a} @${dem}: ${v.slice(v.indexOf('See') - 20, v.indexOf('See') + 120)}`);
    }
  }
  { const t0 = Date.now(); for (const k of ['Aa Bb ', 'Aa, ', 'Aa v. ', 'United States v. Aa ', 'counsel to Aa ', 'Aa Co. Ltd. ', 'Aa Mfg. and ']) { locMot({ rulingNumber: 'N999010', subject: 'x', tariffs: '3923.10.9000', text: `RE: x In your letter ${k.repeat(40000)}` }); } can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms`); }
});
ca('vòng 16 (mac-agy vòng 10): "for <Tên>, you requested", (Quốc gia) trong tên, L.P., dba, họp với <Tên>, tên gọi tắt; dòng RE giữ thương hiệu', () => {
  const cs = [
    ['RE: x In your letter dated August 20, 2008, for Becton, Dickinson and Company, you requested a ruling. In your letters dated May 1, for Givaudan Fragrances you requested a ruling. In your letter, for MEDI USA LP, you requested a ruling.', 'RE: x In your letter dated August 20, 2008, you requested a ruling. In your letters dated May 1 you requested a ruling. In your letter, you requested a ruling.'],
    ['RE: x In your letter, for Mauna Kea Technologies, you requested a ruling. Per Mauna Kea’s letter, the items are probes. The Mauna Kea Cellvizio system is a probe.', 'RE: x In your letter, you requested a ruling. Per [bên xin]’s letter, the items are probes. The Mauna Kea Cellvizio system is a probe.'],
    ['RE: x The importer is IFL (US) Inc., 3710-B Irongate Road, Bellingham, Washington. The item is a pump.', 'RE: x The importer is [bên xin]. The item is a pump.'],
    ['RE: x Our client, CPI ([bên xin]) manufactures tubes. CPI states that the tubes are amplifiers.', 'RE: x Our client, [bên xin] manufactures tubes. [bên xin] states that the tubes are amplifiers.'],
    ['RE: x on behalf of Blue Star Imports, L.P., you requested a ruling. The supplier [bên xin] dba Robix ships it.', 'RE: x, you requested a ruling. The supplier [bên xin] ships it.'],
    ['RE: x NY N1, issued on behalf of [bên xin] to DSV Air & Sea, by U.S. Customs and Border Protection, concerning gel.', 'RE: x NY N1, issued, by U.S. Customs and Border Protection, concerning gel.'],
    ['RE: x the protestant, [bên xin], (“Pactimo”). We held a teleconference with Destaco and counsel. CBP sent a notice to Destaco notifying it. A Destaco clamp is shown. Samples representative of DW Vernon were sent. We met with FDA and with Protestant. A meeting with InnoLux on January 28. A representative from Oregon Tool attended. Pactimo states it.', 'RE: x the protestant, [bên xin]. We held a teleconference with [bên xin] and counsel. CBP sent a notice to [bên xin] notifying it. A Destaco clamp is shown. Samples representative of DW Vernon were sent. We met with FDA and with Protestant. A meeting with [bên xin] on January 28. A representative from [bên xin] attended. [bên xin] states it.'],
    ['RE: x your request, filed by North Face®, a Division of VF Corporation LLC (“Requestor”), for reconsideration.', 'RE: x your request, filed, for reconsideration.'],
  ];
  for (const [vao, ra] of cs) { const r = boCauBenXin(vao, 6).ra; can(r === ra, `\n  vào: ${vao}\n  ra : ${r}\n  cần: ${ra}`); }
  for (const x of ['RE: x The incorrect subheading was indicated for Frozen Surimi Crab Stick. A complete corrected ruling follows. In your letter, you requested a ruling. Frozen Surimi Crab Stick consists of surimi.', 'RE: x on behalf of [bên xin] (“Protestant”), regarding turmeric. In its submission, Protestant provided a certificate. The gloves obtained FDA pre-market approval.']) { const r = boCauBenXin(x, 6).ra; can(/Frozen Surimi Crab Stick consists|In its submission, Protestant provided a certificate\. The gloves obtained FDA/.test(r), r); } // không học / che nhầm vai trò, cơ quan, tên hàng
  // dòng RE giữ thương hiệu trùng tên bên xin; thân thư vẫn che; án lệ có ";" giữ; thư dài không bị cụt sau 600 ký tự
  { const v = locMot({ rulingNumber: 'N999012', subject: 'The tariff classification of Water Pik model WP-900 from China', tariffs: '8509.80.5095', text: `RE: The tariff classification of Water Pik model WP-900 from China In your letter dated May 30, 2012, on behalf of Water Pik, Inc., you requested a ruling. ${'The device is a water flosser. '.repeat(10)}The court in Continental Arms Corp.; Gehrig, Hoban & Co., Inc. v. United States held it.` }).banGhi.van;
    can(v.startsWith('RE: The tariff classification of Water Pik model WP-900 from China In your letter') && !/behalf/.test(v) && /Continental Arms Corp\.; Gehrig, Hoban & Co\., Inc\. v\. United States/.test(v), v.slice(0, 160) + ' … ' + v.slice(-120)); }
  { const t = lamSachCross(`RE: The tariff classification of a carton from France. Dear In your letter dated May 21, 2014, you requested a ruling. ${'The carton is made of cardboard. '.repeat(60)}The rate is free.`); can(t.startsWith('RE: The tariff classification of a carton from France. In your letter') && t.endsWith('The rate is free.'), t.slice(0, 120) + ' … ' + t.slice(-60)); }
});
ca('vòng 17 (mac-agy vòng 10 sau a9888097): cán bộ số nhiều, "for M.Z. <Tên>", bang viết đủ + ZIP, "at the bequest of", "representative(s) of", tên tắt "(X)", d/b/a + tỉnh, đuôi tên "by the Dozen" / ". L.P. (NOV)", nhãn "Distributed by"', () => {
  const thuR = (id, text, subject = 'The tariff classification of a part') => locMot({ rulingNumber: id, subject, tariffs: '8504.31.4000', text: `RE: ${subject} ${text} ${'The item is a part of a machine. '.repeat(8)}` }).banGhi;
  const b = (x) => boCauBenXin(x, 6).ra;
  { const v = thuR('N999101', 'On January 29, 2009, National Import Specialists Linda M. Hackett and Thomas Campanelli of this office participated in a conference call with you and representatives of Oriental motors, USA, Corporation, Angelo Cabanban and John Wong, to obtain information.').van;
    can(!/Hackett|Campanelli|Oriental|Cabanban|John Wong/.test(v) && /National Import Specialists \[tên\] of this office/.test(v) && /representatives of \[bên xin\], to obtain/.test(v), v.slice(0, 400)); }
  { const v = thuR('N999102', 'In your letter dated March 4, 2009, for M.Z. Berger & Co., you requested a tariff classification ruling.').van; can(!/Berger/.test(v) && /March 4, 2009, you requested/.test(v), v.slice(0, 200)); }
  { const v = thuR('N999103', 'In your letter you requested a ruling. ' + 'The shirt is a knitted garment. '.repeat(20) + 'The U.S. origin yarn is purchased from Buhler Quality Yarns Corp., Jefferson, Georgia 30549 by a mill. The label reads “Distributed by Upfield U.S. Inc. 433 Hackensack Ave, Hackensack, New Jersey 07602.”').van;
    can(!/Buhler|Jefferson|30549|Upfield|Hackensack|07602/.test(v) && /purchased from \[bên xin\] \[địa chỉ\] by a mill/.test(v), v.slice(0, 400)); }
  { const r = b('RE: x The IA request was initiated by the Port of Atlanta at the bequest of Alston & Bird (“Counsel”), representing [bên xin]. The IA was made at the bequest of [bên xin], representing [bên xin], d/b/a Trux Accessories of Laval, Quebec (“Trux”). Trux states the lights are lamps.');
    can(!/Alston|Bird|Trux|Laval|Quebec/.test(r) && /representing \[bên xin\]\. The IA concerns|representing \[bên xin\]\. \[bên xin\] states/.test(r), r); }
  { const r = b('RE: x consideration was given to our conference with counsel and a representative of MPS, held on January 28. MPS states that the capacity is low. Samples representative of DW Vernon were sent.');
    can(!/MPS/.test(r) && /DW Vernon/.test(r), r); }
  { const r = b('RE: x This is in response to your request, dated October 2, 2019, on behalf of Thoma-Sea Marine Constructors, LLC (Thoma-Sea), in which you requested Internal Advice. This request was precipitated by Thoma-Sea’s request for a ruling. Thereafter, Thoma-Sea filed a supplemental request.');
    can(!/Thoma/.test(r), r); }
  { const r = b('RE: x This letter is in reply to your request that you submitted as attorneys representing Vantage Vehicle Group. The models of Vantage’s mini trucks are low-speed. Vantage contends that they are works trucks.'); can(!/Vantage/.test(r), r); }
  { const v = thuR('H999104', 'This is in response to your request regarding the classification of a Hornady Manufacturing Company’s (“Hornady”) imported metal gun vault. The importer of the subject merchandise, Hornady, through its broker, alleges it is furniture. Hornady requested a classification ruling.', 'Internal Advice; Classification of Hornady Manufacturing Company’s Titan metal gun vaults');
    can(!/Hornady/.test(v.van) && !/Hornady/.test(v.tieuDe), v.tieuDe + ' | ' + v.van.slice(0, 400)); }
  { const r = thuR('H999105', 'This is in response to a request for Internal Advice, filed by counsel on March 5, 2018 on behalf of National Oilwell DHT. L.P. (NOV) and pertaining to the classification of four products. NOV states that they are parts.').van;
    can(!/NOV|L\.P\.|Oilwell/.test(r) && /March 5, 2018 and pertaining/.test(r), r.slice(0, 300)); }
  { const r = b('RE: x request for Internal Advice made by counsel on behalf of Beads by the Dozen (hereinafter, “Beads” or “requester”), regarding the bags. According to the submission from Beads “the bags are made of polypropylene.” Beads further states that the bags are strong.');
    can(!/Beads|Dozen/.test(r) && /made by counsel, regarding the bags/.test(r), r); }
  { const r = b('RE: x information provided during our meeting with InnoLux on January 28, 2021. All five models are manufactured by Innolux or its subsidiaries.'); can(!/inno ?lux/i.test(r), r); }
  // không che nhầm: ngoặc nơi chốn trong tên ("(Thailand)", "(Singapore)"), chữ thường trùng tên tắt ("precision"), hậu tố trùng tên hàng ("Gaming PC (PC)")
  { const r = b('RE: x you requested a ruling on behalf of your client, Pearl Machine (Thailand) Co., Ltd. The final assembly occurs in Thailand using parts from Thailand and China. On behalf of your client, Precision Flexo & Gravure, LLC (“Precision”), you asked. Precision states it. The precision grinding is a process. The item is the Newest Mini Gaming PC (PC), a desktop. The PC has ports. It comprises Manual Tonneau Bed Covers and Common Panel Assembly; Manual Tonneau Co (PT00978689-D). The watches are imported by Njord Gear Co. (Canada). They ship from Canada.');
    can(/occurs in Thailand using parts from Thailand and China/.test(r) && /The precision grinding/.test(r) && /\[bên xin\] states it/.test(r) && /Gaming PC \(PC\), a desktop\. The PC has ports/.test(r) && /comprises Manual Tonneau Bed Covers and Common Panel Assembly; Manual Tonneau Co \(PT00978689-D\)/.test(r) && !/Njord/.test(r) && /They ship from Canada/.test(r), r); }
});
ca('vòng 18 (mac-agy vòng 11 sau 84449dab): NIS <số> <Tên>, "meeting with you and <Tên> officials", "(“Protestant” or “<Tên>”)", "KG. (“X” or …)", "referred to as “X”)" mồ côi; án lệ "v., 681 F.2d"', () => {
  const thuR = (id, text, subject = 'The tariff classification of a part') => locMot({ rulingNumber: id, subject, tariffs: '8504.31.4000', text: `RE: ${subject} ${text} ${'The item is a part of a machine. '.repeat(8)}` }).banGhi;
  { const v = thuR('N999201', 'In your letter you requested a ruling. ' + 'The cardigan is knitted. '.repeat(20) + 'Send it for review by NIS 361 Margaret Fitzgerald. (Attention: NIS 348 Rosemarie Hayward).').van;
    can(!/Fitzgerald|Hayward|Margaret|Rosemarie/.test(v) && /review by NIS \[tên\]\./.test(v), v.slice(-400)); }
  { const v = thuR('H999202', 'Our decision considers our meeting with you and Allegro officials on July 30, 2019. Allegro states that the sensor is a circuit.', 'Tariff classification of Allegro Microsystems “CA/CB Integrated Circuits”');
    can(!/Allegro/.test(v.van.slice(v.van.indexOf('Our decision'))) && !/Allegro/.test(v.tieuDe) && /“CA\/CB Integrated Circuits”/.test(v.tieuDe), v.tieuDe + ' | ' + v.van.slice(0, 300)); }
  { const v = thuR('H999203', 'This AFR, timely filed by counsel on behalf of Boxwell LLC. (“Protestant” or “Boxwell”). The containers imported by Boxwell under entry 1 were liquidated. Boxwell filed this Protest.').van; can(!/Boxwell/.test(v), v.slice(0, 300)); }
  { const v = thuR('H999204', 'This is in response to your letter in which you appeal HQ H289652 on behalf of Vecoplan Maschinenfabrik GmbH & Co. KG. (“Vecoplan” or “protestant”). HQ H289652 was issued to the Port. Vecoplan maintains that it is a shredder. Its subsidiary company, Vecoplan LLC, holds patents.').van;
    can(!/Vecoplan|KG\./.test(v) && /H289652\. HQ H289652 was issued/.test(v), v.slice(0, 400)); }
  { const r = boCauBenXin('RE: x This letter is in reply to your request that you submitted on behalf of counsel on behalf of Goodman Global Holdings, Inc. (hereinafter also referred to as “GGH”). GGH contends that it is a part.', 6).ra; can(!/GGH|Goodman/.test(r), r); }
  { const v = thuR('N999205', 'In your letter you requested a ruling. See Texas Instruments Inc. v., 681 F.2d 778 (C.C.P.A. 1982).').van; can(/Texas Instruments Inc\. v\., 681 F\.2d/.test(v), v.slice(0, 300)); }
});
ca('vòng 19 (mac-agy vòng 12 sau 2f2a1c5e): tên có chữ thường / hậu tố ngoại (A.S., d.o.o., inc., LTD, L.P.), dấu chấm trong ngoặc tên tắt, "Front of the House", "referred to herein as" mồ côi, tên đã học + website / literature', () => {
  const thuR = (id, text, subject = 'The tariff classification of a part') => locMot({ rulingNumber: id, subject, tariffs: '8504.31.4000', text: `RE: ${subject} ${text} ${'The item is a part of a machine. '.repeat(8)}` }).banGhi;
  for (const [id, tx, re] of [
    ['N999301', 'In your letter dated October 7, 2020, on behalf of your client, Onem Gida Sanayi ve Ticaret A.S., you requested a tariff classification ruling.', /Onem|Ticaret|A\.S/],
    ['N999302', 'In your letter dated, June 19, 2014, on behalf of your client, Minerva textiles LTD, you requested a classification ruling.', /Minerva|textiles LTD/],
    ['N999303', 'In your letter dated March 19, 2007 on behalf of MeadWestvaco Calmar, inc., you requested a tariff classification ruling.', /Calmar|inc\./],
    ['N999304', 'In your letter dated May 19, 2015, on behalf of BG Boatguard d.o.o., you requested a tariff classification ruling.', /Boatguard|d\.o\.o/],
    ['N999305', 'In your letter dated April 17, 2007, you requested a tariff classification ruling on behalf of your client, ept automotive, L.P. The merchandise is a connector.', /\bept\b|automotive, L\.P/],
    ['H999306', 'This AFR was timely filed on June 27, 2018, by Seko Customs Brokerage, Inc., on behalf of U.S. Weights Inc. (“U.S. Weights” or “Protestant”), regarding belts. The U.S. Weight website shows the belts.', /Weights?”|Weight website|or “Protestant”\)/],
    ['H999307', 'The AFR was timely filed on July 20, 2021, by Front of the House (“FOH Inc.” or “Protestant”). FOH is a brand. See the Front of the House website.', /FOH|Front of the House/],
    ['H999308', 'This request for reconsideration was filed on behalf of your client, Sanko Tekstil Isletmeleri San. Ve Tic. A.S. (“Sanko” or “Requestor”). Sanko states that the pants are woven.', /Sanko|A\.S\./],
    ['H999309', 'This is in response to your letter in which you appeal HQ H289652 on behalf of Vecoplan Maschinenfabrik GmbH & Co. KG. (“Vecoplan” or “protestant”). On the Vecoplan website, the machines are shredders. Vecoplan product literature indicates a patent.', /Vecoplan/],
  ]) { const v = thuR(id, tx).van; can(!re.test(v), `${id}: ${v.slice(0, 360)}`); }
  { const r = boCauBenXin('RE: x This letter replies to your request for a ruling pursuant to 19 CFR 177.2 referred to herein as “AMI”) on October 31, 2022. The AFR was filed referred to herein as “Protestant”) on July 20, 2017. The lamp (also referred to herein as “THL”) is halogen.', 6).ra;
    can(!/AMI|referred to herein as “Protestant”/.test(r) && /\(also referred to herein as “THL”\)/.test(r), r); }
  // không che nhầm / không nuốt câu sau: viết tắt có chấm giữa câu, ngoặc tên không ngoặc kép, hậu tố "s.r.o." cuối tên
  for (const [id, tx, giu] of [
    ['N999310', 'In your letter you requested a ruling. ' + 'The pistol emits a laser. '.repeat(20) + 'It registers on software programs like L.A.S.R. The rate is free. Chemicals are listed by C.A.S. registry number and C.A.S. No. 3380-34-5.', /programs like L\.A\.S\.R\. The rate is free\. Chemicals are listed by C\.A\.S\. registry number and C\.A\.S\. No\. 3380-34-5/],
    ['N999311', 'In your letter dated January 21, 2026, you requested a tariff classification ruling on behalf of your client, PARTICLE s.r.o. We referred the information to our laboratory.', /ruling\. We referred the information/],
    ['N999312', 'In your letter dated November 26, 2014, you requested a tariff classification ruling on behalf of your client Keyence Corporation of America (Keyence.) The prospective importation is a light.', /The prospective importation is a light/],
  ]) { const v = thuR(id, tx).van; can(giu.test(v) && !/PARTICLE|Keyence/.test(v), `${id}: ${v.slice(0, 420)}`); }  // mac-agy vòng 13: không sập khi nhánh "ht" khớp mà RE_CUM_TEN không; "referred to herein as “protestant”)" chữ thường; "S&K international Co., Ltd."
  { let loi = ''; try { thuR('N999313', 'In your letter filed on behalf, of your client, ept Inc., you requested a ruling.'); boCauBenXin(`RE: x ${'on behalf of a b c d e f Inc. '.repeat(5000)}`, 6); } catch (e) { loi = String(e); } can(!loi, loi); }
  { const v = thuR('H999314', 'This is in reply to the AFR of Protest number 5201-18-100012, filed referred to herein as “protestant”). The Protest is against the classification. The supplier is S&K international Co., Ltd. The protestant argues it.').van;
    can(!/referred to herein|S&K|international Co/.test(v) && /5201-18-100012, filed\. The Protest is against the classification/.test(v) && /The protestant argues it/.test(v), v.slice(0, 400)); }
  { const v = thuR('N999315', 'In your letter dated September 15, 2016, you requested a ruling for Placcel 205U, manufactured by Daicel Corporation. This request was sent to our laboratory.').van; can(/manufactured by \[bên xin\]\. This request was sent/.test(v), v.slice(0, 300)); }
  { const v = thuR('N999316', 'You submitted a tent. It will be imported by Columbia Brands USA, LLC, a wholly-owned subsidiary of Columbia Sportswear Company. The tent body is nylon.').van; can(!/Columbia/.test(v) && /The tent body is nylon/.test(v), v.slice(0, 300)); }
});
ca('vòng 20 (đuôi tồn dư sau #3191): "CO., LTD." viết hoa, ngoặc công ty mẹ "(a division of X plc)", "the X’s", bộ phận công ty là chủ thể', () => {
  const thuR = (id, text, subject = 'The tariff classification of a part') => locMot({ rulingNumber: id, subject, tariffs: '8504.31.4000', text: `RE: ${subject} ${text} ${'The item is a part of a machine. '.repeat(8)}` }).banGhi;
  { const v = thuR('N999401', 'In your letter dated March 13, 2009, you requested a ruling. The supplier is S&K International CO., LTD., Seoul, Korea. You submitted a sample.').van; can(!/S&K|International CO/.test(v) && /The supplier is \[bên xin\], Seoul, Korea\. You submitted/.test(v), v.slice(0, 300)); }
  { const v = thuR('N999402', 'In your letter dated July 25, 2017, on behalf of your client Pentair Technical Solutions (a division of Pentair plc), you requested a ruling. The product is the Pentair’s XTV cable. Pentair’s cables are self-regulating.').van;
    can(!/Pentair|plc\)/.test(v) && /2017, you requested a ruling/.test(v), v.slice(0, 300)); }
  { const v = thuR('H999403', 'This is in response to your request. ' + 'The meal is feather meal. '.repeat(10) + 'Tyson’s Animal Nutrition Group states that the meal is feed. CBP’s National Commodity Specialist Division states that it agrees.').van;
    can(!/Tyson/.test(v) && /CBP’s National Commodity Specialist Division states/.test(v), v.slice(-300)); }
});
ca('vòng 21 (thư HQ 2007-2015 của bộ đầy đủ): khối Port Director / người nhận, tên công ty ở tiêu đề AFR, "request by", "issued X New York Ruling", chữ đầu chung trước chỗ che', () => {
  const thuH = (id, text, subject) => locMot({ rulingNumber: id, subject, tariffs: '8708.99.8180', text: `HQ ${id} CLA-2 Port Director Port of Baltimore 40 South Gay Street Baltimore, MD 21202 RE: ${subject} ${text} ${'The item is a part of a machine. '.repeat(8)}` }).banGhi;
  { const r = thuH('H999501', 'This letter is in reply to your request for internal advice of March 1, 2013, initiated by United Phosphorus, Inc. (“requestor”), pertaining to tires.', 'Internal Advice; Classification of tires from China Port Director U.S. Customs and Border Protection 301 E. Ocean Blvd., Suite 1400 Long Beach, CA 90802 ATTN: John Doe, Sr. Import Specialist');
    can(r.tieuDe === 'Internal Advice; Classification of tires from China', r.tieuDe);
    can(!/Port Director|Ocean Blvd|90802|John Doe|United|Phosphorus/.test(r.van) && /^RE: Internal Advice; Classification of tires from China This letter is in reply/.test(r.van), r.van.slice(0, 300)); }
  { const r = thuH('H999502', 'This is in reference to New York Ruling Letter (NY) N153980, dated April 7, 2011, issued to you.', 'Revocation of NY N153980; Classification of Ceramic Cups Brian G. Pearce Barthco International Division of OHL 2200 Broening Hwy, Suite 200 Baltimore, MD 21224');
    can(!/Pearce|Barthco|Broening|21224/.test(r.van + r.tieuDe) && /Classification of Ceramic Cups This is in reference/.test(r.van), r.van.slice(0, 300)); }
  { const r = thuH('H999503', 'This letter is in reply to your memorandum regarding the AFR of Protest Number 1303-07-100060 filed by Jayson Industries, Inc. Jayson Industries states that the rollers are parts. Jayson’s rollers are forged.', 'Tariff classification of Jayson Industries, Inc. Steel Rollers; Application for Further Review of Protest Number 1303-07-100060.');
    can(r.tieuDe.startsWith('Tariff classification of Steel Rollers; Application'), r.tieuDe);
    can(!/Jayson/.test(r.van) && /^RE: Tariff classification of Steel Rollers;/.test(r.van), r.van.slice(0, 400)); }
  { const v = thuH('H999504', 'This is in response to your correspondence, dated September 16, 2008, forwarding a ruling request by Jammers Apparel Group, requesting a ruling on girls’ apparel. On March 10, 2015, CBP issued Samuel Shapiro & Company New York Ruling Letter (“NY”) N262339. The protest was timely filed on April 6, 2015, by General Electric Kelman (Protestant). General Note 3 applies.', 'Internal Advice Request 8/21; Tariff classification of girls’ knitwear').van;
    can(!/Jammers|Shapiro|Electric|Kelman/.test(v) && /CBP issued New York Ruling Letter/.test(v) && /timely filed on April 6, 2015\. General Note 3 applies/.test(v), v.slice(0, 600)); }
  { const v = thuH('H999505', 'This is in reference to the AFR of Protest No. 3801-17-100738, timely filed on July 5, 2017, by Sandler & Travis Trade Advisory Services (“Protestant”), on behalf of Yanfeng U.S. Automotive Interior Systems I (“Yanfeng”), concerning the classification. A second protest was timely filed on September 3, 2019, by Mr. Kevin J. Horgan of deKieffer & Horgan, on behalf of Pernod Ricard USA, LLC (“Protestant” or “Pernod Ricard”), contesting the classification. Pernod Ricard states that it is a spirit.', 'Application for Further Review of Protest No. 3801-17-100738; Classification of fabric').van;
    can(!/Sandler|Automotive Interior|Horgan|Kieffer|Pernod|Ricard/.test(v) && /timely filed on July 5, 2017, concerning the classification/.test(v), v.slice(0, 700)); }
  { const v = thuH('H999507', 'This letter is in response to your request for internal advice, initiated by counsel on June 18, 2020, on behalf of Ikko International Trading, LLC (“Ikko International” or “Importer”), and supplemented by your office on September 2, 2021. A ruling dated June 30, 2014, was filed on behalf of Ortho Clinical Diagnostics, Inc. (“requestor” or “OCD”). You request a ruling. Protest No. 2704-11-102716 was timely filed on November 21, 2011, on behalf of Poly-Ag Corporation (“Poly-Ag” or “Protestant” regarding the tariff classification of greenhouse nets under the HTSUS.', 'Tariff classification of sushi ginger').van;
    can(!/Ikko|Ortho|Poly-Ag/.test(v) && /June 18, 2020, and supplemented by your office/.test(v) && /was filed\. You request a ruling/.test(v) && /regarding the tariff classification of greenhouse nets/.test(v), v.slice(0, 700)); }
  { const v = thuH('H999506', 'This is in response to a January 7, 2016 request by the Center of Excellence and Expertise for Machinery (“CEE”) for internal advice. The CEE states that the silica is treated.', 'Internal Advice Request; Classification of treated fumed silicas').van;
    can(/request by the Center of Excellence and Expertise for Machinery \(“CEE”\)/.test(v) && /The CEE states/.test(v), v.slice(0, 400)); }
});
ca('vòng 22 (mac-agy soát #3200): "[Tên tắt]" ngoặc vuông, tiêu đề AFR hàng viết thường, "setsATTN", người nhận "Tên Họ <Công ty> <số nhà> <đường>", "Dear.", "importations made by"', () => {
  const thuH = (id, text, subject) => locMot({ rulingNumber: id, subject, tariffs: '9503.00.0090', text: `HQ ${id} CLA-2 Port Director Port of Chicago RE: ${subject} ${text} ${'The item is a part of a machine. '.repeat(8)}` }).banGhi;
  { const r = thuH('H999601', 'This is in reference to the AFR of Protest No. 2809-19-101151, timely filed on September 3, 2019, by Mr. Kevin J. Horgan of deKieffer & Horgan, on behalf of Pernod Ricard USA, LLC (“Protestant” or “Pernod Ricard”), contesting the classification. The label states that [Pernod Ricard] has been using traditional methods. Protest No. 2704-15-100262 was filed February 13, 2015, by Acme Trading, LLC. The Protest is against CBP.', 'Application for Further Review of Protest No. 2809-19-101151; Classification of Spirits Drink');
    can(!/Pernod|Ricard|Acme/.test(r.van) && /methods that \[bên xin\] has been using|label states that \[bên xin\] has been/.test(r.van) && /filed February 13, 2015\. The Protest/.test(r.van), r.van.slice(0, 700)); }
  { const r = thuH('H999602', 'This letter is in reply to protest 3901-08-100747.', 'Tariff classification of Pets International LTD pet water bottle; Application for Further Review Protest Number 3901-08-100747');
    can(r.tieuDe.startsWith('Tariff classification of pet water bottle;') && !/Pets International|LTD/.test(r.tieuDe + r.van), r.tieuDe); }
  { const r = thuH('H999603', 'This is in reply to the AFR of Protest No. 1703-2010-100568.', 'Application for Further Review of Protest No. 1703-2010-100568; classification of LED Christmas tree light setsATTN Jason Todd, Import Specialist');
    can(r.tieuDe === 'Application for Further Review of Protest No. 1703-2010-100568; classification of LED Christmas tree light sets', r.tieuDe); }
  { const r = locMot({ rulingNumber: 'H999604', subject: 'Tariff classification of soft gun-case liners; Reconsideration NY I89555', tariffs: '4202.92.9026', text: `HQ H999604 RE: Tariff classification of soft gun-case liners; Reconsideration NY I89555 Tim Parsons Parsons Trading 5 Thunderbird Drive Novato, California 94949-5883 Dear Mr. Parsons: This letter is to inform you that CBP has reconsidered NY I89555. ${'The liner is textile. '.repeat(10)}` }).banGhi;
    can(!/Parsons|Thunderbird|Novato|94949/.test(r.van) && /^RE: Tariff classification of soft gun-case liners; Reconsideration NY I89555 This letter is to inform you/.test(r.van), r.van.slice(0, 300)); }
  { const r = locMot({ rulingNumber: 'H999605', subject: 'Ruling Request: Tariff classification of a Go-Cart', tariffs: '9503.00.0090', text: `HQ H999605 Ms. Ann Shih Razor USA LLC 12723 E. 166th Street Cerritos, CA 90703 RE: Ruling Request: Tariff classification of a Go-Cart Dear. Ms. Shih: This letter is in response to your request, dated March 4, 2015. ${'The cart is a toy. '.repeat(10)}` }).banGhi;
    can(!/Dear|Shih|\[tên\]/.test(r.van.slice(0, 120)) && /Go-Cart This letter is in response/.test(r.van), r.van.slice(0, 200)); }
  { const r = locMot({ rulingNumber: 'N999607', subject: 'The tariff classification of a cardboard carton from France.', tariffs: '4819.50.4040', text: `N999607 Ms. Najma Gill Acme USA Product, Inc. 50 Connell Drive Berkeley Heights, NJ 07922 RE: The tariff classification of a cardboard carton from France. Dear: Ms. Gill In your letter dated May 21, 2014, you requested a ruling. ${'The carton is paperboard. '.repeat(10)}` }).banGhi;
    can(/France\.\s+In your letter dated May 21, 2014/.test(r.van) && !/Gill|Dear/.test(r.van), r.van.slice(0, 200)); }
  { const v = thuH('H999606', 'This letter is in response to a request from your office for internal advice, concerning importations made by Tecumseh Products Company (TPC). FACTS: Tecumseh describes its product as a unit. In NY N034669, we described it: [Sartomer Company, Inc.] submitted a test report.', 'Request for Internal Advice; Tariff Classification of Condensing Units').van;
    can(!/Tecumseh|TPC|Sartomer|\[\[|\(\[bên xin\]\)/.test(v) && /importations made by \[bên xin\]\. FACTS: \[bên xin\] describes/.test(v) && /it: \[bên xin\] submitted/.test(v), v.slice(0, 500)); }
});
ca('vòng 23 (mac-agy soát #3200 lần 2): "TouchAttnLori" ở tiêu đề, tên thương mại sau "doing business as"', () => {
  const r = locMot({ rulingNumber: 'H999701', subject: 'Internal Advice Request 09/031; classification of Apple’s iPod TouchAttnLori Becquet, SISKathleen Maguire, SIS', tariffs: '8471.30.0100', text: `RE: Internal Advice Request 09/031; classification of Apple’s iPod Touch This is in response to your memorandum, forwarding a request on behalf of Caudill Seed Company, Inc. (“Caudill”). Numerous invoices issued by Caudill, doing business as Caudill Sprouting, document sales. The website of Caudill Sprouting lists seeds. ${'The device is a machine. '.repeat(10)}` }).banGhi;
  can(r.tieuDe === 'Internal Advice Request 09/031; classification of Apple’s iPod Touch', r.tieuDe);
  can(!/Caudill|Sprouting|doing business/.test(r.van), r.van.slice(0, 400));
});
ca('không che nhầm: số đo, số hiệu sản phẩm, chữ "Dr" giữa câu thường', () => {
  const { ra } = cheNguoi('It measures 11.5 x 9 inches, model 1234567890, and is a Drill Driver with 3 speeds.');
  can(ra === 'It measures 11.5 x 9 inches, model 1234567890, and is a Drill Driver with 3 speeds.', ra);
});
ca('thư mục: bỏ trùng số, chia chương, sắp theo số; CLI ghi .jsonl.gz + tong-ket.json', () => {
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'cross-loc-'));
  const tho = path.join(tam, 'tho'); const ra = path.join(tam, 'ra'); fs.mkdirSync(tho);
  fs.writeFileSync(path.join(tho, 'N111.jsonl'), [thu({ rulingNumber: 'N111979' }), thu(), thu(), thu({ rulingNumber: 'N111980', tariffs: '6402.99.31' })].map((x) => JSON.stringify(x)).join('\n') + '\n{hỏng\n');
  const { tk } = locThuMuc(tho);
  can(tk.doc === 5 && tk.giu === 3 && tk.trung === 1 && tk.bo['json-hong'] === 1 && tk.theoChuong['42'] === 2 && tk.theoChuong['64'] === 1, JSON.stringify(tk));
  const r = spawnSync(process.execPath, [path.join(GOC, 'phan-quyet/cross-loc.mjs'), `--tho=${tho}`, `--ra=${ra}`], { encoding: 'utf8' });
  const d42 = zlib.gunzipSync(fs.readFileSync(path.join(ra, '42.jsonl.gz'))).toString().trim().split('\n').map((l) => JSON.parse(l));
  can(r.status === 0 && d42.map((x) => x.so).join(',') === 'N111977,N111979' && fs.existsSync(path.join(ra, 'tong-ket.json')), r.stdout + r.stderr);
  const r2 = spawnSync(process.execPath, [path.join(GOC, 'phan-quyet/cross-loc.mjs'), '--tho'], { encoding: 'utf8' });
  can(r2.status === 2, `thiếu tham số phải thoát 2: ${r2.status}`);
  fs.rmSync(tam, { recursive: true, force: true });
});
ca('ReDoS: che tên/điện thoại trên 40.000 từ lặp dưới 2 giây', () => {
  for (const s of ['[bên xin] Aaa '.repeat(40000), `[bên xin] ${'Aaa Bbb, '.repeat(40000)}`, 'on behalf of X Inc. DBA '.repeat(40000), `RE: x ${'Mr. A '.repeat(40000)}`, 'your client, A, '.repeat(40000), 'behalf behalf '.repeat(40000), 'on behalf of Inc. '.repeat(40000), 'for your client, '.repeat(40000), 'on behalf of '.repeat(40000), 'NIS Aaa '.repeat(40000), 'on behalf of ('.repeat(40000), 'Mr. '.repeat(40000), 'Mr. Aaaa '.repeat(40000), '(212) '.repeat(40000), '212-637-'.repeat(40000), 'Dr '.repeat(40000)]) {
    const t0 = Date.now(); cheNguoi(s); can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms`);
  }
  // mac-agy vòng 11: "for A.B.C. " lặp từng làm RE_MOC_MENH_DE treo (hai nhánh cùng khớp một dấu chấm); thêm các mẫu mới của vòng 17
  for (const m of ['for A.B.C. ', 'for M.Z. Berger & Co. ', 'representatives of Acme Corp, John Smith and ', 'at the bequest of Alston & Bird ', 'Distributed by Acme Foods Inc ', 'Acme Manufacturing Company’s (“Acme”) ', '[bên xin], d/b/a Trux Accessories of Laval, ', 'on behalf of Beads by the Dozen ', 'NIS 361 Margaret ', 'Import Specialists Linda M. Hackett and ', '[bên xin] 433 Hackensack Ave, Hackensack, ', 'referred to as “GGH” ', 'on behalf of your client, Onem Gida Sanayi ve Ticaret ', 'on behalf of U.S. Weights Inc. (“U.S. ', 'Vecoplan website ', 'Tyson’s Animal Nutrition Group ', 'Pentair Technical Solutions (a division of ']) {
    const s = `RE: x ${m.repeat(Math.ceil(40000 / m.split(' ').length))}`;
    const t0 = Date.now(); boCauBenXin(s, 6); cheNguoi(s); can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms: ${m}`);
  }
  // vòng 21: các mẫu mới chạy qua cả locMot (catKhoiNguoiNhan của tiêu đề / dòng RE, tên công ty tiêu đề AFR)
  for (const m of ['Brian G. Pearce ', 'Port Director ', 'Port DirectorU.S. ', 'classification of Jayson Industries, Inc. ', 'issued Samuel Shapiro & Company ', 'a ruling request by Jammers Apparel ', 'United [bên xin] ', 'filed on April 6, 2015, ', 'Tim Parsons Parsons Trading 5 ', 'setsATTN ', 'Dear. Ms. ', 'importations made by Tecumseh Products Company ', 'TouchAttnLori ', '[bên xin], doing business as Caudill Sprouting ']) {
    const s = m.repeat(Math.ceil(40000 / m.split(' ').length));
    const t0 = Date.now(); locMot({ rulingNumber: 'H999599', subject: s.slice(0, 3000), tariffs: '8708.99.8180', text: `RE: x ${s}` }); can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms: ${m}`);
  }
});
console.log(`test-cross-loc: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
