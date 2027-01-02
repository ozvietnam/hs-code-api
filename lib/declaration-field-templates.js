/**
 * Template phân nhóm 4 số — nguồn chuyên gia khai báo ECUS.
 * Build script gộp vào data/heading-declaration-fields.json.
 */

const TEMPLATES = {
  perfume: {
    required: ['fragranceType', 'dosageForm', 'volumeMl'],
    recommended: ['activeIngredient'],
    noteVi: 'Nước hoa/tinh dầu — ghi hương, dạng (xịt/EDP/EDT), dung tích ml',
  },
  cosmetic: {
    required: ['cosmeticFunction', 'dosageForm', 'activeIngredient'],
    recommended: ['volumeMl'],
    noteVi: 'Mỹ phẩm — công dụng cụ thể, dạng bào chế, hoạt chất chính',
  },
  hygiene: {
    required: ['dosageForm', 'activeIngredient'],
    recommended: ['targetGroup'],
    noteVi: 'Chế phẩm vệ sinh cá nhân — dạng và thành phần hoạt chất',
  },
  soapDetergent: {
    required: ['dosageForm', 'activeIngredient', 'form'],
    recommended: [],
    noteVi: 'Xà phòng/chất tẩy — dạng (bột/lỏng/thanh), thành phần surfactant/enzyme',
  },
  lubricant: {
    required: ['viscosityGrade', 'dosageForm', 'baseOilType'],
    recommended: ['volumeMl'],
    noteVi: 'Dầu bôi trơn — độ nhớt SAE/ISO, dạng, loại dầu gốc',
  },
  waxPolish: {
    required: ['dosageForm', 'applicationSurface'],
    recommended: ['activeIngredient'],
    noteVi: 'Sáp/đánh bóng — dạng và bề mặt dùng (da/gỗ/kim loại)',
  },
  polymerPrimary: {
    required: ['polymerType', 'form', 'meltIndex'],
    recommended: ['color'],
    noteVi: 'Nhựa nguyên sinh — loại polymer, dạng (hạt/bột), chỉ số nóng chảy nếu có',
  },
  polymerProduct: {
    required: ['polymerType', 'form', 'dimensions'],
    recommended: ['thickness'],
    noteVi: 'Sản phẩm nhựa — loại nhựa, dạng (tấm/ống/phim), kích thước/độ dày',
  },
  rubberPrimary: {
    required: ['rubberType', 'form'],
    recommended: ['moisturePercent'],
    noteVi: 'Cao su nguyên liệu — thiên nhiên/tổng hợp, dạng (tấm/hạt/mủ)',
  },
  tire: {
    required: ['tireSize', 'rubberType', 'plyRating'],
    recommended: ['brand', 'modelNumber'],
    noteVi: 'Lốp xe — quy cách (205/55R16), loại cao su, số lớp bố',
  },
  rubberProduct: {
    required: ['rubberType', 'form', 'application'],
    recommended: [],
    noteVi: 'Sản phẩm cao su — loại, dạng, công dụng (gioăng/ống/đế)',
  },
  knitGarment: {
    required: ['fiberContent', 'constructionType', 'targetGroup', 'garmentType'],
    recommended: ['size'],
    noteVi: 'Hàng dệt kim — % sợi, dệt kim, nam/nữ/trẻ em, loại (áo/quần/bộ)',
  },
  wovenGarment: {
    required: ['fiberContent', 'constructionType', 'targetGroup', 'garmentType'],
    recommended: ['size'],
    noteVi: 'Hàng dệt thoi — % sợi, dệt thoi, đối tượng, loại trang phục',
  },
  textileArticle: {
    required: ['fiberContent', 'constructionType', 'articleType'],
    recommended: ['dimensions'],
    noteVi: 'Hàng vải khác — % sợi, cấu trúc, loại (chăn/rèm/túi/bạt)',
  },
  engineCombustion: {
    required: ['engineDisplacement', 'power', 'cylinderCount', 'fuelType'],
    recommended: ['modelNumber'],
    noteVi: 'Động cơ đốt trong — dung tích xi lanh, công suất, số xy lanh, nhiên liệu',
  },
  pump: {
    required: ['power', 'voltage', 'flowRate', 'pumpType'],
    recommended: ['modelNumber', 'headPressure'],
    noteVi: 'Bơm — công suất, điện áp, lưu lượng (m³/h hoặc L/min), loại bơm',
  },
  compressor: {
    required: ['power', 'voltage', 'flowRate', 'pressureRating'],
    recommended: ['modelNumber'],
    noteVi: 'Máy nén — công suất, điện áp, lưu lượng khí, áp suất làm việc',
  },
  // 8414.51/8414.59/8414.60 (#3359): quạt điện và chụp hút có quạt không có áp suất làm việc (bar/PN) như máy nén khí.
  electricFan: {
    required: ['power', 'voltage'],
    recommended: ['application', 'flowRate', 'dimensions', 'modelNumber'],
    noteVi: 'Quạt điện / chụp hút có quạt — công suất (W), điện áp; công dụng/loại quạt (bàn/hộp/trần/treo/thông gió, có lưới bảo vệ, phòng nổ hầm lò, làm mát vi xử lý/viễn thông, máy thổi khí, tủ hút phòng thí nghiệm), lưu lượng gió, kích thước, model nếu có',
  },
  refrigeration: {
    required: ['coolingCapacity', 'voltage', 'refrigerant'],
    recommended: ['power', 'modelNumber'],
    noteVi: 'Máy lạnh/tủ lạnh — công suất lạnh (BTU/HP), điện áp, môi chất lạnh',
  },
  lifting: {
    required: ['liftCapacity', 'power', 'voltage', 'liftHeight'],
    recommended: ['modelNumber'],
    noteVi: 'Thiết bị nâng — tải trọng nâng, công suất, điện áp, chiều cao nâng',
  },
  excavator: {
    required: ['operatingWeight', 'bucketCapacity', 'power', 'modelNumber'],
    recommended: ['voltage'],
    noteVi: 'Máy xúc/đào — trọng lượng vận hành, dung tích gầu, công suất động cơ',
  },
  agriculturalMachine: {
    required: ['power', 'workingWidth', 'machineFunction'],
    recommended: ['modelNumber', 'voltage'],
    noteVi: 'Máy nông nghiệp — công suất, chiều rộng làm việc, chức năng (cày/gặt)',
  },
  machineTool: {
    required: ['spindlePower', 'controlType', 'voltage'],
    recommended: ['modelNumber', 'tableSize'],
    noteVi: 'Máy gia công — công suất trục chính, CNC/thủ công, điện áp',
  },
  // 84.56 (#725 lỗi 30): máy gia công bằng laser/tia sáng, siêu âm, phóng điện, plasma, tia nước — KHÔNG có trục chính;
  // thông số phân biệt là công suất nguồn (laser/plasma…), không phải "công suất trục chính".
  beamMachineTool: {
    required: ['power', 'controlType', 'voltage'],
    recommended: ['modelNumber', 'tableSize'],
    noteVi: 'Máy gia công bằng laser/plasma/tia nước/siêu âm/phóng điện — công suất nguồn (vd công suất laser), CNC/thủ công, điện áp',
  },
  computer: {
    required: ['cpuModel', 'ramCapacity', 'storageCapacity', 'modelNumber'],
    recommended: ['screenSize', 'voltage'],
    noteVi: 'Máy tính — CPU, RAM, ổ cứng/SSD, model; không bắt buộc tần số lưới',
  },
  printer: {
    required: ['printTechnology', 'modelNumber', 'voltage'],
    recommended: ['printSpeed'],
    noteVi: 'Máy in — công nghệ (laser/phun/offset), model, điện áp',
  },
  motor: {
    required: ['power', 'voltage', 'rpm', 'phaseCount'],
    recommended: ['modelNumber', 'frequency'],
    noteVi: 'Động cơ điện — công suất, điện áp, vòng/phút, 1/3 pha',
  },
  transformer: {
    required: ['power', 'voltagePrimary', 'voltageSecondary', 'frequency'],
    recommended: ['modelNumber'],
    noteVi: 'Máy biến áp — công suất kVA, điện áp đầu vào/ra, tần số',
  },
  battery: {
    required: ['voltage', 'capacityAh', 'batteryChemistry'],
    recommended: ['modelNumber'],
    noteVi: 'Pin/ắc quy — điện áp, dung lượng Ah, loại (Li-ion/ắc quy chì)',
  },
  telecom: {
    required: ['modelNumber', 'hasSim', 'storageCapacity', 'networkGeneration'],
    recommended: ['screenSize', 'voltage'],
    noteVi: 'Điện thoại/thiết bị viễn thông — model, SIM, bộ nhớ, 4G/5G',
  },
  audioVideo: {
    required: ['modelNumber', 'power', 'voltage'],
    recommended: ['connectivity'],
    noteVi: 'Thiết bị âm thanh — model, công suất, điện áp',
  },
  display: {
    required: ['screenSize', 'resolution', 'modelNumber', 'voltage'],
    recommended: ['panelType'],
    noteVi: 'Màn hình/TV — kích thước inch, độ phân giải, model',
  },
  semiconductor: {
    required: ['partNumber', 'function', 'packageType'],
    recommended: ['voltage'],
    noteVi: 'Linh kiện bán dẫn — mã part, chức năng, kiểu đóng gói',
  },
  switchgear: {
    required: ['voltage', 'currentRating', 'poleCount'],
    recommended: ['modelNumber'],
    noteVi: 'Thiết bị đóng cắt — điện áp, dòng định mức, số cực',
  },
  appliance: {
    required: ['power', 'voltage', 'applianceFunction'],
    recommended: ['modelNumber', 'frequency'],
    noteVi: 'Thiết bị gia dụng điện — công suất, điện áp, chức năng',
  },
  machineryGeneric: {
    required: ['machineFunction', 'power', 'voltage'],
    recommended: ['modelNumber', 'frequency'],
    noteVi: 'Máy móc chung — chức năng chính, công suất, điện áp',
  },
  footwear: {
    required: ['upperMaterial', 'soleMaterial', 'targetGroup', 'size'],
    recommended: ['modelNumber'],
    noteVi: 'Giày dép — chất liệu mũi/đế, nam/nữ/trẻ em, size',
  },
  glassProduct: {
    required: ['glassType', 'dimensions', 'application'],
    recommended: ['modelNumber'],
    noteVi: 'Thủy tinh — loại (cường lực/dán), kích thước, công dụng',
  },
  steelArticle: {
    required: ['steelGrade', 'form', 'dimensions', 'application'],
    recommended: ['modelNumber'],
    noteVi: 'Sắt thép — mác thép, dạng, kích thước, công dụng',
  },
  handTool: {
    required: ['toolType', 'bladeMaterial', 'dimensions'],
    recommended: ['modelNumber'],
    noteVi: 'Dụng cụ cầm tay — loại dao/khoan, vật liệu lưỡi, kích thước',
  },
  sensorInstrument: {
    required: ['measurementType', 'principle', 'modelNumber', 'voltage'],
    recommended: ['dimensions'],
    noteVi: 'Thiết bị đo/cảm biến — đại lượng đo, nguyên lý, model, điện áp',
  },
  lighting: {
    required: ['power', 'voltage', 'lightType', 'application'],
    recommended: ['modelNumber', 'dimensions'],
    noteVi: 'Đèn — công suất, điện áp, loại LED/compact, công dụng',
  },
  cableWire: {
    required: ['conductorMaterial', 'crossSection', 'voltage', 'cableLength'],
    recommended: ['modelNumber', 'connectivity'],
    noteVi: 'Dây/cáp — vật liệu lõi, tiết diện, điện áp, chiều dài',
  },
  controlPanel: {
    required: ['voltage', 'currentRating', 'machineFunction', 'modelNumber'],
    recommended: ['dimensions'],
    noteVi: 'Tủ/bảng điện — điện áp, dòng, chức năng điều khiển, model',
  },
  valve: {
    required: ['valveType', 'material', 'pressureRating', 'dimensions'],
    recommended: ['modelNumber', 'voltage'],
    noteVi: 'Van — loại van, vật liệu, áp suất, kích thước danh nghĩa',
  },
  pneumaticCylinder: {
    required: ['boreDiameter', 'strokeLength', 'pressureRating', 'modelNumber'],
    recommended: ['material'],
    noteVi: 'Xi lanh khí — đường kính xy lanh, hành trình, áp suất làm việc',
  },
  powerSupply: {
    required: ['power', 'voltage', 'outputVoltage', 'modelNumber'],
    recommended: ['connectivity'],
    noteVi: 'Nguồn/sạc — công suất, điện áp vào/ra, model',
  },
  loaiKhacArticle: {
    required: ['application', 'material', 'dimensions', 'modelNumber'],
    recommended: ['form'],
    noteVi: 'Mã Loại khác — mô tả cụ thể công dụng + vật liệu + kích thước + model (CV 5189/755)',
  },

  // --- Chương 90 tách theo dải nhóm (CEO 08/10/2026: kính lão không thể bị đòi điện áp) ---
  opticalLens: {
    required: ['material', 'application'],
    recommended: ['focalLength', 'lensPower', 'dimensions', 'modelNumber'],
    noteVi: 'Thấu kính/quang học — chất liệu, công dụng; độ/tiêu cự, kích thước nếu có',
  },
  eyewearFrame: {
    required: ['frameMaterial', 'modelNumber'],
    recommended: ['targetGroup', 'dimensions', 'color'],
    noteVi: 'Gọng kính — chất liệu gọng (kim loại/nhựa/TR90), model',
  },
  eyewear: {
    // lensPower chỉ khuyến nghị: nhóm 9004 gồm cả kính râm/bảo hộ không có độ (09/10/2026).
    required: ['eyewearType', 'lensMaterial', 'frameMaterial', 'modelNumber'],
    recommended: ['lensPower', 'targetGroup', 'dimensions', 'color'],
    noteVi: 'Kính mắt — loại (thuốc/râm/bảo hộ), có độ hay không, chất liệu tròng, chất liệu gọng, model',
  },
  opticalMagnifier: {
    required: ['application', 'magnification', 'modelNumber'],
    recommended: ['powerSource', 'dimensions'],
    noteVi: 'Ống nhòm/kính hiển vi — công dụng, độ phóng đại, model; nguồn điện nếu có',
  },
  opticalApparatus: {
    required: ['application', 'modelNumber'],
    recommended: ['magnification', 'powerSource', 'resolution', 'dimensions'],
    noteVi: 'Máy ảnh/máy chiếu/thiết bị quang học — công dụng, model; nguồn điện nếu có',
  },
  measuringInstrument: {
    required: ['measurementType', 'modelNumber'],
    recommended: ['principle', 'powerSource', 'material', 'dimensions'],
    noteVi: 'Dụng cụ đo tay/la bàn/cân — đại lượng đo, model; nguyên lý, nguồn điện tuỳ chọn',
  },
  medicalDevice: {
    // riskClass do hồ sơ phân loại quyết định (24/2026/TT-BYT), khách ít khi biết → khuyến nghị, không chặn phiếu.
    required: ['application', 'bodyContact', 'material', 'modelNumber'],
    recommended: ['riskClass', 'powerSource', 'dimensions'],
    noteVi: 'Thiết bị y tế — công dụng y tế, bộ phận tiếp xúc cơ thể, chất liệu, model, phân loại rủi ro A/B/C/D; nguồn điện tuỳ chọn',
  },
  demonstrationModel: {
    required: ['application', 'material', 'dimensions'],
    recommended: ['modelNumber'],
    noteVi: 'Mô hình/dụng cụ trình diễn, giảng dạy — công dụng, chất liệu, kích thước',
  },

  // --- Chương 94: ghế/tủ/đệm/nhà lắp ghép không phải đèn ---
  furniture: {
    required: ['furnitureType', 'material', 'dimensions', 'application'],
    recommended: ['modelNumber', 'color'],
    noteVi: 'Đồ nội thất — loại (ghế/bàn/tủ/giường), chất liệu khung + bọc, kích thước, nơi dùng',
  },
  bedding: {
    required: ['articleType', 'material', 'dimensions'],
    recommended: ['fiberContent', 'modelNumber'],
    noteVi: 'Đệm/chăn/gối — loại, chất liệu ruột + vỏ, kích thước',
  },
  prefabBuilding: {
    required: ['material', 'dimensions', 'application'],
    recommended: ['modelNumber'],
    noteVi: 'Nhà lắp ghép — vật liệu khung/vách, kích thước, công dụng',
  },

  // --- Mẫu chung cho hàng không có điện bị gán nhầm mẫu máy ---
  machinePart: {
    required: ['application', 'material', 'dimensions', 'modelNumber'],
    recommended: ['form'],
    noteVi: 'Bộ phận máy — lắp cho máy gì, vật liệu, kích thước, mã part',
  },
  // 84.73 (#725 lỗi 38): bộ phận/phụ kiện máy văn phòng, máy xử lý dữ liệu — chủ yếu bo mạch đã lắp ráp, mô-đun, card. Vật liệu
  // ("nhôm, thép, nhựa") không phân biệt mã và vô nghĩa với bo mạch; thông số phân biệt là lắp cho máy gì + mã part.
  officeMachinePart: {
    required: ['application', 'modelNumber'],
    recommended: ['dimensions', 'voltage'],
    noteVi: 'Bộ phận/phụ kiện chủ yếu là bo mạch đã lắp ráp, mô-đun, card — lắp cho máy gì, model/mã part; không đòi vật liệu',
  },
  bearing: {
    required: ['modelNumber', 'dimensions', 'material'],
    recommended: ['application'],
    noteVi: 'Ổ bi/ổ lăn — mã (6204-2RS), đường kính trong/ngoài, vật liệu',
  },
  nonElectricMachine: {
    required: ['machineFunction', 'modelNumber'],
    recommended: ['power', 'pressureRating', 'flowRate', 'dimensions', 'powerSource'],
    noteVi: 'Máy/thiết bị không chạy điện lưới (nồi hơi, tua-bin, bình chữa cháy, lọc) — chức năng, model; thông số kèm nếu có',
  },
  storageMedia: {
    required: ['storageCapacity', 'modelNumber', 'connectivity'],
    recommended: ['dimensions'],
    noteVi: 'Ổ cứng/SSD/USB/thẻ nhớ — dung lượng, model, chuẩn kết nối; không đòi điện áp',
  },
  magnet: {
    required: ['material', 'dimensions', 'application'],
    recommended: ['modelNumber', 'voltage'],
    noteVi: 'Nam châm — vật liệu (NdFeB/ferrite), kích thước, công dụng; điện áp chỉ khi là nam châm điện',
  },
  pcb: {
    required: ['dimensions', 'material', 'application'],
    recommended: ['modelNumber'],
    noteVi: 'Mạch in — kích thước, vật liệu/số lớp, lắp cho thiết bị gì',
  },
  insulator: {
    required: ['material', 'voltage', 'dimensions'],
    recommended: ['modelNumber'],
    noteVi: 'Sứ cách điện/phụ kiện cách điện — vật liệu, cấp điện áp, kích thước',
  },
  handToolGeneric: {
    required: ['toolType', 'material', 'dimensions'],
    recommended: ['modelNumber'],
    noteVi: 'Dụng cụ cầm tay không lưỡi (cờ lê, búa, thìa dĩa) — loại, vật liệu, kích thước',
  },
  footwearPart: {
    required: ['material', 'application'],
    recommended: ['dimensions', 'modelNumber'],
    noteVi: 'Bộ phận giày dép (đế, mũ, gót) — vật liệu, bộ phận nào',
  },
  glassContainer: {
    required: ['glassType', 'volumeMl', 'application'],
    recommended: ['dimensions', 'color'],
    noteVi: 'Chai/lọ/bình thủy tinh — loại thủy tinh, dung tích, đựng gì',
  },
  wasteScrap: {
    required: ['material', 'form'],
    recommended: ['color', 'application'],
    noteVi: 'Phế liệu/mảnh vụn — vật liệu, dạng (vụn/khối/mảnh)',
  },
  candle: {
    required: ['material', 'form', 'dimensions'],
    recommended: ['fragranceType', 'application'],
    noteVi: 'Nến — loại sáp, dạng (cây/cốc/thơm), kích thước',
  },
  modellingPaste: {
    required: ['form', 'material', 'application'],
    recommended: ['dosageForm'],
    noteVi: 'Bột nặn/sáp nha khoa — dạng, thành phần, công dụng',
  },

  // --- #141: 12 nhóm 4 số bổ sung từ nhu cầu hàng thật (không đòi điện ở hàng cơ khí) ---
  pyrophoricFuel: {
    required: ['material', 'form', 'application'],
    recommended: ['volumeMl', 'fuelType', 'dimensions'],
    noteVi: 'Nhiên liệu bật lửa/đá lửa/hợp kim tự cháy — thành phần vật liệu, dạng (khí hóa lỏng/lỏng/rắn/viên), công dụng; dung tích ml (ngưỡng 300 cm³ cho 3606.10) nếu là bình nạp',
  },
  leatherArticle: {
    required: ['material', 'dimensions', 'application'],
    recommended: ['form', 'color', 'modelNumber'],
    noteVi: 'Sản phẩm bằng da thuộc/da tổng hợp — loại da (tự nhiên/tổng hợp), kích thước, công dụng cụ thể (dây giày/đai an toàn/kỹ thuật/khác)',
  },
  knottedNetting: {
    required: ['fiberContent', 'dimensions', 'application'],
    recommended: ['form', 'color', 'modelNumber'],
    noteVi: 'Lưới thắt nút/lưới đánh cá bằng vật liệu dệt — thành phần sợi (nhân tạo hay tự nhiên), kích thước/mắt lưới, công dụng (đánh cá/túi lưới/che chắn)',
  },
  headgearSafety: {
    required: ['material', 'application'],
    recommended: ['modelNumber', 'size', 'targetGroup', 'color'],
    noteVi: 'Mũ bảo hiểm/mũ bảo hộ/vật đội đầu khác — chất liệu vỏ (ABS/thép/cao su/nhựa/silicon), công dụng (xe máy/bảo hộ lao động/bơi); model, cỡ, đối tượng nếu có',
  },
  ceramicRoofTile: {
    required: ['material', 'dimensions', 'application'],
    recommended: ['thickness', 'color', 'form', 'modelNumber'],
    noteVi: 'Ngói lợp mái và vật liệu kiến trúc bằng gốm — chất liệu gốm (tráng men/không tráng men), kích thước, công dụng (lợp mái/trang trí kiến trúc)',
  },
  aluminumStructure: {
    required: ['material', 'form', 'dimensions', 'application'],
    recommended: ['thickness', 'modelNumber', 'color'],
    noteVi: 'Kết cấu và bộ phận kết cấu bằng nhôm — hợp kim nhôm, dạng (cửa/khung/tấm/giàn đã gia công), kích thước, công dụng lắp dựng',
  },
  lockHardware: {
    required: ['material', 'application'],
    recommended: ['dimensions', 'modelNumber', 'powerSource', 'color'],
    noteVi: 'Ổ khóa, khóa móc và chìa bằng kim loại — vật liệu, công dụng (khóa móc/cửa/xe/nội thất/chìa rời); kích thước, model và nguồn điện (nếu là khóa điện) khi có',
  },
  autoPart: {
    required: ['application', 'material', 'modelNumber'],
    recommended: ['dimensions', 'color'],
    noteVi: 'Bộ phận và phụ kiện xe cơ giới 87.01–87.05 — lắp cho vị trí và loại xe nào (xe con/tải/máy kéo), vật liệu, model/mã phụ tùng; kích thước nếu có',
  },
  wristwatch: {
    required: ['material', 'modelNumber'],
    recommended: ['powerSource', 'dimensions', 'targetGroup', 'color'],
    noteVi: 'Đồng hồ đeo tay/bỏ túi (vỏ không bằng kim loại quý) — chất liệu vỏ/dây, model; nguồn điện (pin hay cơ không dùng điện), kích thước mặt, đối tượng nếu có',
  },
  musicalInstrumentPart: {
    required: ['application', 'material', 'dimensions'],
    recommended: ['modelNumber', 'color'],
    noteVi: 'Bộ phận và phụ kiện nhạc cụ (dây đàn, máy nhịp, phụ kiện đàn) — dùng cho nhạc cụ nào (piano/guitar/nhạc cụ điện), vật liệu, kích thước; model nếu có',
  },
  toy: {
    required: ['material', 'application', 'dimensions'],
    recommended: ['targetGroup', 'modelNumber', 'powerSource', 'color'],
    noteVi: 'Đồ chơi trẻ em (xếp hình, búp bê, thú bông, mô hình, xe đồ chơi) — chất liệu, loại/công dụng đồ chơi, kích thước; độ tuổi/đối tượng, model, nguồn điện (nếu có dùng pin)',
  },
  carvingGelatinArticle: {
    required: ['material', 'application'],
    recommended: ['form', 'dimensions', 'color', 'modelNumber'],
    noteVi: 'Vỏ viên nang gelatin và sản phẩm chạm khắc/đúc từ sáp, nhựa tự nhiên — vật liệu (gelatin/sáp/vật liệu chạm khắc), công dụng (dược phẩm/trang trí/khác); dạng, kích thước, màu sắc nếu có',
  },
  // --- #141 (2026-12-21): vật tư hàn nhóm 83.11 (que hàn/dây hàn có bọc hoặc có lõi chất trợ dung) ---
  weldingConsumable: {
    required: ['material', 'form', 'application'],
    recommended: ['dimensions', 'steelGrade', 'modelNumber'],
    noteVi: 'Que hàn/dây hàn có bọc hoặc có lõi chất trợ dung — kim loại/thành phần hợp kim (vd C, Cr), dạng (cuộn/que/tấm/ống), công dụng (hàn hồ quang/hàn hơi/hàn thiếc/phun kim loại); kích thước, mác thép/hợp kim, model nếu có',
  },
};

/** heading 4 số → template id */
const HEADING_MAP = {
  // Ch 33
  '3301': 'perfume',
  '3302': 'perfume',
  '3303': 'perfume',
  '3304': 'cosmetic',
  '3305': 'hygiene',
  '3306': 'hygiene',
  '3307': 'hygiene',
  // Ch 34
  '3401': 'soapDetergent',
  '3402': 'soapDetergent',
  '3403': 'lubricant',
  '3404': 'waxPolish',
  '3405': 'waxPolish',
  '3406': 'candle', // nến: không có hoạt chất/surfactant
  '3407': 'modellingPaste',
  // Ch 39 — polymer primary 3901-3914, products 3915-3926
  '3901': 'polymerPrimary',
  '3902': 'polymerPrimary',
  '3903': 'polymerPrimary',
  '3904': 'polymerPrimary',
  '3905': 'polymerPrimary',
  '3906': 'polymerPrimary',
  '3907': 'polymerPrimary',
  '3908': 'polymerPrimary',
  '3909': 'polymerPrimary',
  '3910': 'polymerPrimary',
  '3911': 'polymerPrimary',
  '3912': 'polymerPrimary',
  '3913': 'polymerPrimary',
  '3914': 'polymerPrimary',
  '3915': 'wasteScrap', // phế liệu nhựa: không có kích thước/MFI
  '3916': 'polymerProduct',
  '3917': 'polymerProduct',
  '3918': 'polymerProduct',
  '3919': 'polymerProduct',
  '3920': 'polymerProduct',
  '3921': 'polymerProduct',
  '3922': 'polymerProduct',
  '3923': 'polymerProduct',
  '3924': 'polymerProduct',
  '3925': 'polymerProduct',
  '3926': 'polymerProduct',
  // Ch 40
  '4001': 'rubberPrimary',
  '4002': 'rubberPrimary',
  '4003': 'rubberPrimary',
  '4004': 'rubberPrimary',
  '4005': 'rubberPrimary',
  '4006': 'rubberProduct',
  '4007': 'rubberProduct',
  '4008': 'rubberProduct',
  '4009': 'rubberProduct',
  '4010': 'rubberProduct',
  '4011': 'tire',
  '4012': 'tire',
  '4013': 'tire',
  '4014': 'rubberProduct',
  '4015': 'rubberProduct',
  '4016': 'rubberProduct',
  '4017': 'rubberProduct',
  // Ch 61 — all knit
  '6101': 'knitGarment',
  '6102': 'knitGarment',
  '6103': 'knitGarment',
  '6104': 'knitGarment',
  '6105': 'knitGarment',
  '6106': 'knitGarment',
  '6107': 'knitGarment',
  '6108': 'knitGarment',
  '6109': 'knitGarment',
  '6110': 'knitGarment',
  '6111': 'knitGarment',
  '6112': 'knitGarment',
  '6113': 'knitGarment',
  '6114': 'knitGarment',
  '6115': 'knitGarment',
  '6116': 'knitGarment',
  '6117': 'knitGarment',
  // Ch 62 — all woven
  '6201': 'wovenGarment',
  '6202': 'wovenGarment',
  '6203': 'wovenGarment',
  '6204': 'wovenGarment',
  '6205': 'wovenGarment',
  '6206': 'wovenGarment',
  '6207': 'wovenGarment',
  '6208': 'wovenGarment',
  '6209': 'wovenGarment',
  '6210': 'wovenGarment',
  '6211': 'wovenGarment',
  '6212': 'wovenGarment',
  '6213': 'wovenGarment',
  '6214': 'wovenGarment',
  '6215': 'wovenGarment',
  '6216': 'wovenGarment',
  '6217': 'wovenGarment',
  // Ch 63
  '6301': 'textileArticle',
  '6302': 'textileArticle',
  '6303': 'textileArticle',
  '6304': 'textileArticle',
  '6305': 'textileArticle',
  '6306': 'textileArticle',
  '6307': 'textileArticle',
  '6308': 'textileArticle',
  '6309': 'textileArticle',
  '6310': 'textileArticle',
  // Ch 64: bộ phận giày (đế/mũ/gót) không có mũi/đế/size
  '6406': 'footwearPart',
  // Ch 70: mảnh vụn thủy tinh + chai lọ (dung tích) không phải 'tấm kính'
  '7001': 'wasteScrap',
  '7010': 'glassContainer',
  // Ch 82: dụng cụ không có lưỡi (cờ lê, búa, dao bếp cơ, thìa dĩa)
  '8204': 'handToolGeneric',
  '8205': 'handToolGeneric',
  '8206': 'handToolGeneric',
  '8210': 'handToolGeneric',
  '8215': 'handToolGeneric',
  // #141: 12 nhóm 4 số ngoài PRIORITY_CHAPTERS từ nhu cầu hàng thật
  '3606': 'pyrophoricFuel',
  '4205': 'leatherArticle',
  '5608': 'knottedNetting',
  '6506': 'headgearSafety',
  '6905': 'ceramicRoofTile',
  '7610': 'aluminumStructure',
  '8301': 'lockHardware',
  '8311': 'weldingConsumable',
  '8708': 'autoPart',
  '9102': 'wristwatch',
  '9209': 'musicalInstrumentPart',
  '9503': 'toy',
  '9602': 'carvingGelatinArticle',
};

function assignCh84Heading(h) {
  const n = parseInt(h, 10);
  // Nồi hơi, lò, tua-bin: có công suất nhưng không điện áp lưới
  if (n >= 8402 && n <= 8406) return 'nonElectricMachine';
  if (n === 8407 || n === 8408) return 'engineCombustion';
  if (n === 8409) return 'machinePart'; // bộ phận động cơ
  if (n === 8410 || n === 8411) return 'nonElectricMachine';
  if (n === 8412) return 'pneumaticCylinder';
  if (n === 8413) return 'pump';
  if (n === 8414) return 'compressor';
  if (n === 8415) return 'refrigeration';
  if (n === 8416 || n === 8417) return 'nonElectricMachine';
  if (n === 8418) return 'refrigeration';
  if (n === 8421) return 'nonElectricMachine'; // lọc/ly tâm: nhiều lõi lọc không điện
  if (n === 8424) return 'nonElectricMachine'; // bình chữa cháy, bình xịt
  if (n >= 8425 && n <= 8428) return 'lifting';
  if (n === 8429) return 'excavator';
  if (n === 8431) return 'machinePart'; // bộ phận máy nâng/đào
  if (n >= 8430 && n <= 8438) return 'agriculturalMachine';
  if (n === 8443) return 'printer';
  if (n === 8456) return 'beamMachineTool';
  if (n === 8466) return 'machinePart'; // cả nhóm là bộ phận, phụ kiện của máy công cụ
  if (n >= 8456 && n <= 8466) return 'machineTool';
  if (n >= 8470 && n <= 8472) return 'computer';
  if (n === 8473) return 'officeMachinePart'; // bộ phận máy tính/máy văn phòng (#725 lỗi 38: không đòi vật liệu)
  if (n === 8481) return 'valve';
  if (n === 8482) return 'bearing';
  if (n === 8483 || n === 8484 || n === 8487) return 'machinePart';
  return 'machineryGeneric';
}

function assignCh85Heading(h) {
  const n = parseInt(h, 10);
  if (n >= 8501 && n <= 8502) return 'motor';
  if (n === 8503) return 'machinePart';
  if (n === 8504) return 'transformer';
  if (n === 8505) return 'magnet';
  if (n >= 8506 && n <= 8507) return 'battery';
  if (n >= 8508 && n <= 8510) return 'appliance'; // hút bụi, gia dụng có động cơ, máy cạo râu
  if (n === 8512 || n === 8513) return 'lighting'; // đèn xe, đèn pin
  if (n === 8516) return 'appliance';
  if (n === 8517) return 'telecom';
  if (n === 8522 || n === 8529 || n === 8538 || n === 8548) return 'machinePart'; // cả nhóm là bộ phận
  if (n >= 8518 && n <= 8521) return 'audioVideo';
  if (n === 8523) return 'storageMedia'; // SSD/USB/thẻ nhớ: không đòi điện áp
  if (n === 8524) return 'display';
  if (n >= 8525 && n <= 8528) return 'display';
  if (n === 8532 || n === 8533) return 'semiconductor'; // tụ, điện trở: mã part + đóng gói
  if (n === 8534) return 'pcb';
  if (n === 8535 || n === 8536) return 'switchgear';
  if (n === 8537) return 'controlPanel';
  if (n === 8539) return 'lighting';
  if (n === 8540) return 'semiconductor';
  if (n >= 8541 && n <= 8542) return 'semiconductor';
  if (n === 8543 || n === 8544) return n === 8544 ? 'cableWire' : 'powerSupply';
  if (n === 8546 || n === 8547) return 'insulator';
  return 'machineryGeneric';
}

// Chương 90 theo dải nhóm — mỗi dải một bộ đặc tính riêng, chỉ dải đo/cảm biến mới có điện áp.
function assignCh90Heading(h) {
  const n = parseInt(h, 10);
  if (n === 9001 || n === 9002) return 'opticalLens';
  if (n === 9003) return 'eyewearFrame';
  if (n === 9004) return 'eyewear';
  if (n === 9005 || n === 9011 || n === 9012) return 'opticalMagnifier';
  if (n >= 9006 && n <= 9013) return 'opticalApparatus';
  if (n === 9014 || n === 9016 || n === 9017) return 'measuringInstrument'; // la bàn, cân, thước/compa
  if (n === 9015) return 'sensorInstrument';
  if (n >= 9018 && n <= 9022) return 'medicalDevice';
  if (n === 9023) return 'demonstrationModel';
  if (n >= 9024 && n <= 9032) return 'sensorInstrument';
  if (n === 9033) return 'machinePart'; // bộ phận, phụ kiện dùng chung của Chương 90
  return 'measuringInstrument';
}

// Chương 94: chỉ 9405 là đèn; ghế/tủ/đệm/nhà lắp ghép không có ô điện.
function assignCh94Heading(h) {
  const n = parseInt(h, 10);
  if (n === 9401 || n === 9402 || n === 9403) return 'furniture';
  if (n === 9404) return 'bedding';
  if (n === 9405) return 'lighting';
  if (n === 9406) return 'prefabBuilding';
  return 'furniture';
}

const CHAPTER_TEMPLATE = {
  '64': 'footwear',
  '70': 'glassProduct',
  '73': 'steelArticle',
  '82': 'handTool',
};

const CHAPTER_RULES = {
  '84': assignCh84Heading,
  '85': assignCh85Heading,
  '90': assignCh90Heading,
  '94': assignCh94Heading,
};

function resolveTemplateId(heading) {
  if (HEADING_MAP[heading]) return HEADING_MAP[heading];
  const ch = heading.slice(0, 2);
  if (CHAPTER_RULES[ch]) return CHAPTER_RULES[ch](heading);
  if (CHAPTER_TEMPLATE[ch]) return CHAPTER_TEMPLATE[ch];
  // Nhóm Loại khác nhựa 3926
  if (heading.startsWith('3926')) return 'loaiKhacArticle';
  return null;
}

/**
 * Phân nhóm 6 số có bản chất thiết bị khác hẳn khuôn chung của nhóm 4 số (#3359):
 * nhóm 8414 gộp cả máy nén khí/bơm chân không lẫn quạt điện (8414.51/8414.59) và chụp hút có quạt (8414.60).
 */
const SUBHEADING_MAP = {
  '841451': 'electricFan',
  '841459': 'electricFan',
  '841460': 'electricFan',
};

function resolveSubheadingTemplateId(hs6) {
  const d = String(hs6 || '').replace(/\D/g, '').slice(0, 6);
  if (d.length < 6) return null;
  return SUBHEADING_MAP[d] || null;
}

const O_CUA_BO_PHAN = new Set(['application', 'material', 'dimensions', 'modelNumber', 'form']);
/**
 * Khuôn cho một dòng nằm dưới nút "Bộ phận" của nhóm máy, đèn: bộ phận không có công suất, điện áp, SIM, môi chất lạnh như cả cái máy (#3233 S7).
 * Căn cứ là chữ của chính biểu thuế, từ nút cha tới dòng lá ("- Parts:", "- Parts and accessories:", "…; other parts of sewing machines:"), không phải bảng từ khoá. "Bộ phận trao đổi nhiệt" (Heat exchange
 * units), "bộ phận nhân tạo của cơ thể" (artificial parts) không phải nút bộ phận nên dùng tiếng Anh của biểu để phân biệt.
 * Trả null khi khuôn của nhóm đã hợp với bộ phận.
 */
function resolvePartTemplateId(templateId, chapter, duongDanEn) {
  if (!['84', '85', '90'].includes(chapter) && templateId !== 'lighting') return null;
  const i = (duongDanEn || []).findIndex((x, k) => /^[\s-]*(?:Other )?Parts\b/i.test(x) || (k > 0 && /;\s*(?:other )?parts of\b/i.test(x)));
  if (i < 0 || templateId === 'officeMachinePart') return null;
  if (duongDanEn.slice(i + 1).some((x) => /printed circuit (?:boards?, assembled|(?:board )?assembl)/i.test(x))) return 'officeMachinePart';
  return TEMPLATES[templateId].required.every((k) => O_CUA_BO_PHAN.has(k)) ? null : 'machinePart';
}

module.exports = {
  TEMPLATES,
  HEADING_MAP,
  SUBHEADING_MAP,
  CHAPTER_TEMPLATE,
  resolveTemplateId,
  resolveSubheadingTemplateId,
  resolvePartTemplateId,
  assignCh84Heading,
  assignCh85Heading,
  assignCh90Heading,
  assignCh94Heading,
};
