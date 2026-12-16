// Nội dung trang Giới thiệu — lấy từ tài liệu “Giới thiệu về Bán đảo Sơn Trà (cập nhật số liệu mới)”.
// Ảnh trong public/img/gioi-thieu/NN.webp theo đúng thứ tự trong tài liệu; chú thích giữ nguyên tên tác giả/nguồn.
export const IMG = (n) => `./img/gioi-thieu/${String(n).padStart(2, '0')}.webp`;

export const SECTIONS = [
  ['tong-quan', 'Tổng quan'],
  ['lich-su', 'Lịch sử & tên gọi'],
  ['vai-tro', 'Vai trò'],
  ['da-dang', 'Đa dạng sinh học'],
  ['loai', 'Loài tiêu biểu'],
  ['bien', 'Hệ sinh thái biển'],
  ['nguy-co', 'Kho báu mong manh'],
  ['ket', 'Lời kết'],
];

export const HERO_FACTS = [
  { v: 4370, s: ' ha', l: 'diện tích bán đảo' },
  { v: 13, s: ' km', l: 'chiều dài, rộng 3 km' },
  { v: 2, s: ' tỷ năm', l: 'tuổi hình thành' },
  { v: 1300, s: '+', l: 'cá thể voọc chà vá chân nâu' },
];

export const PEAKS = [
  { name: 'Hòn Nghê', where: 'phía đông nam', text: 'Hình dáng như con nghê có cái đầu quay vào vách núi, thân mình chồm ra biển — nên dân gian gọi là hòn Nghê.' },
  { name: 'Mỏ Diều', where: 'phía tây', text: 'Hình dạng như cái mỏ chim diều hâu, nên được gọi là ngọn Mỏ Diều.' },
  { name: 'Cổ Ngựa', where: 'phía bắc', text: 'Ngự ở phía bắc, vươn về phía ngọn Ngự Hải bên kia cửa biển, dáng dài như cổ của con ngựa.' },
];

export const NAMES = [
  { name: 'Sơn Chà', era: 'Trước thế kỷ XV', text: 'Sơn Trà là hải đảo, bốn bề nước bao bọc, giống như cái chà của ngư dân thả gần bờ dụ cá vào để bắt, nên dân địa phương gọi là “Sơn Chà”.' },
  { name: 'Sơn Trà', era: 'Tên gọi ngày nay', text: 'Sơn có nghĩa là núi. Sơn Trà có nghĩa là núi có nhiều cây bụi mọc thấp như cây trà.' },
  { name: 'Tiên Sa', era: 'Thời Pháp', text: 'Tên người Pháp dùng để chỉ bán đảo. Ngày nay Tiên Sa là tên một bãi biển của Sơn Trà và là tên một cảng biển quan trọng của Đà Nẵng.' },
  { name: 'Núi Khỉ', era: '1965 – 1975', text: 'Lính Mỹ đóng quân ở Sơn Trà gọi nơi đây là “Monkey Mountain” (Núi Khỉ) vì rất ấn tượng với sự phong phú về số lượng các loài linh trưởng.' },
];

export const SEASONS = [
  { t: 'Mùa xuân', c: '#d9533f', text: 'Rừng ngập tràn sắc đỏ của lá chò non.' },
  { t: 'Hè và thu', c: '#9b6bc4', text: 'Rừng khoác tấm áo sặc sỡ tím, cam, vàng, đỏ của hoa rừng xen lẫn bạt ngàn sắc xanh của cây lá.' },
  { t: 'Chớm đông', c: '#4f7f6a', text: 'Lá rừng chuyển hết sang màu xanh đậm và chìm vào nhiều ngày mù sương.' },
];

export const ROLES = [
  { id: 'phoi', ico: '🌿', t: 'Lá phổi xanh của Đà Nẵng', short: 'Cung cấp oxy cho khoảng 4 triệu người, điều hoà khí hậu.',
    body: ['Rừng Sơn Trà có khả năng cung cấp oxy cho khoảng 4 triệu người nên được xem là lá phổi xanh quý giá của riêng thành phố Đà Nẵng. Lá phổi xanh này còn có chức năng điều hòa khí hậu. Mùa nóng, thành phố mát hơn nhờ thảm thực vật rừng có nhiệt độ bình quân thấp hơn nhiệt độ bên ngoài khoảng 10℃; còn vào mùa lạnh, Sơn Trà chắn bớt gió mùa góp phần giữ ấm cho Đà Nẵng.',
      'Bán đảo có khoảng 20 con suối chảy quanh năm hoặc theo mùa; đặc biệt là Suối Đá và Hồ Xanh — nguồn sống của các loài vật và nguồn cung cấp nước ngọt quan trọng cho người dân địa phương.'] },
  { id: 'binhphong', ico: '⚓', t: 'Bức bình phong che bão', short: 'Che chắn Đà Nẵng trước bão, nơi neo đậu an toàn của tàu thuyền.', img: 5, cap: 'Tàu thuyền neo đậu an toàn dưới chân núi Sơn Trà. Ảnh: Internet',
    body: ['Với vị trí địa lý đặc biệt, Sơn Trà được ví như bức bình phong che chắn xứ Đà Thành trước các cơn bão hay áp thấp nhiệt đới đổ bộ vào bờ. “Ngọn núi che chắn cho biết bao cuộc đời” này là nơi nghỉ ngơi, neo đậu an toàn cho tàu thuyền, góp phần hình thành nên Cảng cá Thọ Quang — cảng cá lớn nhất miền Trung.'] },
  { id: 'vanhoa', ico: '🏯', t: 'Văn hoá, lịch sử, tâm linh', short: 'Quả cầu radar, Bảo tàng Đồng Đình, Chùa Linh Ứng… — “Núi Thiêng”.',
    body: ['Sơn Trà lưu giữ nhiều giá trị về văn hóa lịch sử cũng như đời sống tinh thần – tâm linh của người dân Đà Nẵng với các địa điểm như Quả cầu radar, sân bay trực thăng, Bảo tàng Đồng Đình, Chùa Linh Ứng… Nhiều ngư dân còn gọi đây là Núi Thiêng, một cách gọi tôn kính cho ngọn núi bảo vệ họ.'] },
  { id: 'quocphong', ico: '🛡️', t: 'An ninh quốc phòng', short: 'Án ngữ cửa ngõ đường không, đường bộ và đường thủy vào thành phố.',
    body: ['Sơn Trà án ngữ cửa ngõ vào thành phố Đà Nẵng, cả đường không, đường bộ và đường thủy. Vì vậy, Sơn Trà luôn được xem là một địa điểm chiến lược quân sự ở Đông Dương và biển Đông mà các nhà chiến lược quân sự đều hết sức chú ý.'] },
  { id: 'tainguyen', ico: '🦧', t: 'Tài nguyên thiên nhiên', short: 'Hơn 4.000 ha rừng; khu bảo tồn duy nhất nằm trong nội thành một thành phố lớn.', img: 6, cap: 'Sơn Trà là nhà của Nữ hoàng linh trưởng quý hiếm. Ảnh: Võ Đáng',
    body: ['Sơn Trà có hệ thống tự nhiên gồm rừng ven biển, cồn đụn cát, đồng bằng, đồi núi, thủy vực cửa sông suối và vùng vịnh — nguồn tài nguyên cảnh quan đa dạng, tiềm năng phát triển cảng, du lịch sinh thái, khai thác nước mặt…',
      'Với hơn 4.000 ha rừng, trong đó một phần đất đồi là nơi giao lưu giữa hai hệ động thực vật tiêu biểu của hai miền Nam – Bắc, đây là vùng có tính đa dạng sinh học cao, sớm trở thành 1 trong 10 khu rừng cấm đầu tiên của nước ta (gồm toàn bộ bán đảo và vùng xung quanh chân núi kéo dài ra 500 m). Năm 1992, khu rừng cấm trở thành Khu Bảo tồn Thiên nhiên Bán đảo Sơn Trà — KBTTN duy nhất nằm trong nội thành của một thành phố lớn ở Việt Nam.',
      'Sơn Trà cũng là “vương quốc linh trưởng”, nơi trú ngụ của loài voọc quý hiếm chà vá chân nâu và là địa điểm có thể quan sát tập tính thường ngày của loài này bằng mắt thường dễ dàng nhất trên thế giới. Ngoài ra còn có nhiều rạn san hô, cỏ biển, thảm rong biển — nơi kiếm ăn, sinh sản của nhiều loài thủy sinh vật và nơi sinh cư ưa thích của cá Dìa đặc sản.'] },
  { id: 'dulich', ico: '🏞️', t: 'Du lịch sinh thái', short: 'Suối Đá, bãi Bắc, bãi Bụt, Hòn Nghê, rừng Hố Sâu, cây đa đại thụ…',
    body: ['Sơn Trà có nhiều cảnh quan lý tưởng để tổ chức du lịch sinh thái và nghỉ dưỡng như Suối Đá, bãi Bắc, bãi Tiên Sa, bãi Bụt, bãi Nam, Hòn Nghê, khu rừng Hố Sâu, cây Đa đại thụ…',
      'Đến với rừng Sơn Trà, bạn có thể ngắm cảnh quan tuyệt đẹp kết hợp giữa rừng và biển, ngắm thành phố từ trên cao, khám phá khu rừng nguyên sinh với thảm động thực vật phong phú — đặc biệt là quan sát voọc chà vá chân nâu, “nữ hoàng linh trưởng” và là biểu tượng về đa dạng sinh học của thành phố Đà Nẵng.'] },
  { id: 'nghiencuu', ico: '🔬', t: 'Nghiên cứu & giáo dục', short: 'Địa điểm lý tưởng cho nghiên cứu khoa học và học tập trải nghiệm thiên nhiên.',
    body: ['Với hệ sinh thái rừng và biển đa dạng và phong phú, Sơn Trà là địa điểm lý tưởng để thực hiện các hoạt động nghiên cứu khoa học và học tập trải nghiệm thiên nhiên cho cả trẻ em và người lớn.'], link: ['https://greenviet.org/', 'Trung tâm Giáo dục Trải nghiệm Thiên nhiên GreenViet'] },
];

// Báo cáo hiện trạng đa dạng sinh học KBTTN Sơn Trà, lần thứ ba (giai đoạn 2023 – 2025)
export const FOREST = [
  { l: 'Rừng tự nhiên trung bình', v: 521.2, c: '#2f7d4f' },
  { l: 'Rừng tự nhiên nghèo', v: 2080.34, c: '#5aa469' },
  { l: 'Rừng tự nhiên nghèo kiệt', v: 599.53, c: '#9ccb86' },
  { l: 'Rừng trồng', v: 115.67, c: '#c9a227' },
  { l: 'Đất chưa có rừng', v: 175.18, c: '#c9b79c' },
];
export const VEG = ['Thảm thực vật thân gỗ (rừng kín lá rộng thường xanh nhiệt đới)', 'Trảng cỏ, trảng cây bụi', 'Thảm thực vật ven biển', 'Thảm thực vật nhân tác'];
export const ECOSYSTEMS = [
  { t: 'Hệ sinh thái trên cạn', text: 'Tổng diện tích rừng và đất quy hoạch phát triển rừng: 3.491,92 ha, trong đó đất có rừng (năm 2025) là 3.316,74 ha.' },
  { t: 'Hệ sinh thái nông nghiệp', text: 'Toàn bộ diện tích đất sản xuất nông nghiệp thuộc khu vực tiếp giáp với khu bảo tồn.' },
  { t: 'Hệ sinh thái đất ngập nước', text: 'Hệ thống suối trên bán đảo, hồ nước ngọt tự nhiên (Hồ Xanh) và vùng biển thềm lục địa ven chân bán đảo.' },
];
export const FAUNA = { total: 572, families: 148, orders: 48, classes: 6, rare: 181, rows: [['Sách đỏ Việt Nam 2024', 37], ['Danh lục đỏ IUCN', 152], ['Nhóm IB, IIB', 66], ['Phụ lục CITES I, II, III', 61], ['Loài đặc hữu', 1]] };
export const FLORA = { total: 1451, families: 162, classes: 8, phyla: 4, rare: 173, rows: [['Sách đỏ Việt Nam 2024', 75], ['Danh lục đỏ IUCN', 67], ['Nhóm IA, IIA', 56], ['Phụ lục CITES I, II, III', 53], ['Loài đặc hữu', 16]] };

export const SPECIES = [
  { k: 'animal', n: 'Chà vá chân nâu', q: 'chà vá chân nâu', img: 7, cap: 'Ảnh: Đào Định Công Trung', tag: 'Nữ hoàng linh trưởng · Nguy cấp (Sách đỏ VN, IUCN)',
    text: 'Voọc chà vá chân nâu rất giống người: một gia đình có cả bố, mẹ, các dì và anh chị em. Chúng sống chủ yếu trên cây, giỏi leo trèo, có biệt tài nhảy xa đến 6 m, ăn lá và thức ăn giàu chất xơ (lá chò, quả sung, hạt dẻ). Lúc nhỏ có màu vàng cam; đến 2 tuổi mới “trổ mã” với sắc đen, xám, trắng, nâu đỏ và cam. Chỉ sống ở Đông Dương; Sơn Trà hiện là nhà của hơn 1.300 cá thể — quần thể lớn nhất, bền vững nhất của loài.' },
  { k: 'animal', n: 'Khỉ vàng', q: 'khỉ vàng', img: 8, cap: 'Ba mẹ con nhà khỉ vàng. Ảnh: Nguyễn Công Hưng', tag: 'Vì thế Sơn Trà còn gọi là Núi Khỉ',
    text: 'Một gia đình khỉ vàng khá đông đúc, khoảng 10–50 thành viên; phần lớn thời gian ở dưới đất nhưng cũng giỏi leo trèo. “Vàng” ở đây là “quý như vàng”: nhờ chúng mà con người điều chế được vắc xin chống bại liệt cho trẻ em. Cho khỉ ăn hoa quả, bánh kẹo là hành động RẤT KHÔNG NÊN: chúng có thể mắc bệnh của người và sinh lười kiếm ăn.' },
  { k: 'animal', n: 'Dơi chó tai ngắn', q: 'dơi chó tai ngắn', img: 9, cap: 'Ảnh: SIE', tag: 'Loài thú duy nhất biết bay',
    text: 'Các ngón tay được nối liền bởi màng da mỏng tạo thành cánh; có thể bay 100 km kiếm ăn trong một đêm. Chúng ăn côn trùng, quả, phấn hoa và kiếm ăn nhờ chiếc mũi rất tinh, đóng vai trò lớn trong việc giúp cây thụ phấn và phát tán hạt.' },
  { k: 'animal', n: 'Sóc bụng đỏ', q: 'sóc bụng đỏ', img: 10, cap: 'Ảnh: Hoàng Quốc Huy', tag: 'Chiếc đuôi che mưa che nắng',
    text: 'Bộ lông màu nâu với phần bụng chuyển đỏ, đuôi to dài giúp giữ thăng bằng khi chuyền cành và che mưa che nắng. Leo trèo rất giỏi; ăn quả, hạt cây, ngoài ra còn có hoa, lá và côn trùng.' },
  { k: 'animal', n: 'Hút mật đỏ', q: 'hút mật đỏ', img: 11, cap: 'Ảnh: GreenViet', tag: 'Chim nhỏ chỉ 10–11 cm',
    text: 'Có chiếc mỏ dài để thọc vào ống hoa lấy mật, thỉnh thoảng ăn thêm sâu bọ. Chim trống màu nâu đậm, ngực đỏ thẫm, đuôi xanh đậm; chim mái màu xanh ô liu, ngực vàng và chóp đuôi trắng.' },
  { k: 'plant', n: 'Đa cao', q: 'đa núi cao', img: 12, cap: 'Cây đa ngàn năm. Ảnh: Nhật Nghĩa', tag: 'Cổ thụ vài nghìn tuổi',
    text: 'Cho tán lá xòe có khi đến vài trăm mét vuông, tuổi thọ có thể lên đến vài nghìn năm. Có thể nảy mầm cả trên đất lẫn trên thân cây khác; rễ phát triển, bám và bao quanh cây chủ, khi chạm đất sẽ lớn thành thân cây thực thụ.' },
  { k: 'plant', n: 'Dẻ quả dẹt (Dẻ bánh xe)', q: 'dẻ bánh xe', img: 13, cap: 'Ảnh: Trần Ngọc Toàn', tag: 'Loài cây đặc trưng của Sơn Trà',
    text: 'Quả dẹt hai mặt trông giống bánh xe ô tô. Thân to, cao đến 20 m, tán xòe rộng; vỏ nứt thành từng miếng chữ nhật như bộ áo giáp giúp cách nhiệt khi nắng nóng.' },
  { k: 'plant', n: 'Chò đen', q: 'chò đen', img: 14, cap: 'Ảnh: Nguyễn Hữu Thọ', tag: 'Loài chiếm ưu thế, tạo tán rừng',
    text: 'Cây thân gỗ cao 20–25 m, tạo tán rừng và mái nhà cho các loài động vật. Quả có năm cánh xoay như chong chóng theo gió để gieo hạt đi xa. Mùa xuân thay lá non màu đỏ rực. Nhựa mủ được ngư dân nấu thành dầu rái quét đáy tàu chống hà ăn và mục.' },
  { k: 'plant', n: 'Thàn mát', q: 'thàn mát', img: 15, cap: 'Chà vá chân nâu giữa mùa hoa tím Thàn mát. Ảnh: Tan Nguyen', tag: 'Rừng khoác áo tím tháng 5',
    text: 'Thân gỗ nhỏ, tán dày, lá xanh mướt, chỉ ưa rừng mưa nhiệt đới. Hoa tím nở 2–3 tuần trong tháng 5 hằng năm khiến rừng Sơn Trà khoác áo tím — và cũng là thức ăn của chà vá chân nâu.' },
  { k: 'plant', n: 'Dương xỉ cổ', q: 'dương xỉ', img: 16, cap: 'Ảnh: Nguyễn Thị Tịnh', tag: 'Hơi thở của rừng nhiệt đới',
    text: 'Khác dương xỉ thông thường chỉ cao dưới 2 m, dương xỉ cổ có thân to, hóa gỗ, cao đến 10 m; lá dài như chiếc lông chim tập trung trên ngọn như chiếc ô xanh khổng lồ. Thường mọc nơi ẩm ướt gần suối, gợi nhớ những khu rừng nguyên sinh cổ đại.' },
];

export const SEA = [
  { v: 191, s: '', l: 'loài san hô cứng tạo rạn', n: '104,6 ha' },
  { v: 74, s: '', l: 'loài cá rạn san hô', n: '30+ loài có giá trị kinh tế cao' },
  { v: 72, s: '', l: 'loài rong biển', n: '26,2 ha' },
  { v: 3, s: '', l: 'loài cỏ biển', n: '10 ha' },
];

export const THREATS = [
  { t: 'Rừng tự nhiên bị thu hẹp', img: 18, cap: 'Phá rừng xây resort. Ảnh: Mai Nguyên', lead: 'Đến năm 2008, rừng đặc dụng ưu tiên bảo vệ chỉ còn 2.591,1 ha, giảm 41% so với diện tích khu bảo tồn được công nhận năm 1992.',
    more: 'Là hệ sinh thái tự nhiên nằm cạnh bờ biển và độc lập với các khu hệ tự nhiên khác, rừng Sơn Trà không có khả năng mở rộng. Công trình giao thông, các khu resort cất lên trong rừng tự nhiên đã chia cắt sinh cảnh sống của các loài, có thể dẫn đến sự biến mất vĩnh viễn mà không có khả năng phục hồi.' },
  { t: 'Sinh vật xâm lấn', img: 19, cap: 'Bìm hoa trắng xâm hại tại Bán đảo Sơn Trà. Ảnh: Lê Bửu Thạch', lead: 'Bìm bìm hoa trắng và bìm bìm hoa vàng leo cao đến 10 m, che kín tán lá khiến thảm thực vật bên dưới chết vì thiếu ánh sáng.',
    more: 'Bìm bìm hoa trắng (Decalobanthus eberhardtii) và bìm bìm hoa vàng (Merremia boisiana) là loài thực vật xâm lấn nguy hại. Nếu không có giải pháp hạn chế, tiêu diệt thì dây leo sẽ tiếp tục xâm chiếm phần lớn diện tích bán đảo; hiện vẫn chưa có biện pháp hữu hiệu.' },
  { t: 'Xói mòn và sạt lở', img: 20, cap: 'Đất đá sạt lở xuống một góc đường. Ảnh: Hoài Thu', lead: 'Rừng mỏng đi, thảm thực vật mất dần: mưa xối xả cuốn đi tất cả và gây xói mòn, thậm chí sạt lở từng mảng lớn.',
    more: 'Khi rừng còn hoang sơ với nhiều tầng tán, nước mưa thấm sâu vào lòng đất tạo nên những bể nước ngầm lưu trữ quanh năm, nuôi các con suối. Vì các công trình xây dựng và hoạt động khai thác làm tán rừng mỏng đi, nước mưa xối xả lên mặt đất dốc cuốn đi tất cả.' },
  { t: 'Nguồn nước ô nhiễm và suy kiệt', lead: 'Nguồn nước trên núi đã suy kiệt, nhất là mùa khô; nhiều con suối không còn nước và bị ô nhiễm bởi nước thải, rác thải.',
    more: 'Từ năm 1986, Đà Nẵng đã khai thác nước cấp từ Suối Đá, sau đó mở rộng qua Hồ Xanh — từng có thời kỳ nguồn nước sinh hoạt của cả quận Sơn Trà lấy từ đây. Nay lượng khách ngày càng đông, nhiều nhà hàng quán xá khai thác nước suối, nước ngầm rồi để lại nước thải và rác thải.' },
  { t: 'Săn bắn và chọc phá động vật hoang dã', img: 21, cap: 'Giải cứu “Nữ hoàng linh trưởng” bị bắt. Ảnh: GreenViet', lead: 'Việc ra vào khu bảo tồn chưa được kiểm soát chặt; săn bắn vẫn còn, cùng thói quen cho ăn, trêu ghẹo thú.',
    more: 'Lực lượng bảo vệ rừng có hạn trong khi mỗi ngày có rất đông người dân và du khách vào rừng. Săn bắn, chọc phá và thức ăn do con người mang cho thú vô tình làm thay đổi tập tính, ảnh hưởng đến hệ sinh thái và tiềm ẩn rủi ro dịch bệnh khó lường.' },
  { t: 'Nguy cơ sụp đổ núi Sơn Trà', img: 22, cap: 'Cỏ biển hiếm hoi bị rác và trầm tích bao vây tại Đầm Già. Ảnh: Hoàng Xuân Bền', lead: 'Rạn san hô và cỏ biển ví như “cái lợi” giữ cho hàm răng — ngọn núi — vững chắc; cái lợi đang tổn thương.',
    more: 'Du lịch lặn ngắm san hô “không chuyên nghiệp”, chất thải sinh hoạt, dầu mỡ, chất rửa trôi bề mặt… đã làm suy giảm 42% rạn san hô và 90% thảm cỏ biển (từ 10 ha xuống chưa đến 1 ha) sau hơn 10 năm đô thị hoá và khai thác du lịch.' },
];
export const LOSS = [
  { v: 41, l: 'rừng đặc dụng ưu tiên bảo vệ đã mất (so với 1992)', c: '#c8574f' },
  { v: 42, l: 'rạn san hô suy giảm sau hơn 10 năm', c: '#d9703a' },
  { v: 90, l: 'thảm cỏ biển biến mất (10 ha → chưa đến 1 ha)', c: '#b36b8a' },
];

export const SOURCES = [
  'Đinh Hữu Quốc Bảo, Hiện trạng đa dạng sinh học KBTTN Sơn Trà, thành phố Đà Nẵng, Tạp chí Khoa học và phát triển.',
  'Lê Anh Thắng, Nghiên cứu tài nguyên thiên nhiên khu vực Đà Nẵng phục vụ phát triển bền vững, ĐH KHTN Hà Nội, 2009.',
  'Đà Nẵng, Bút ký 1997 – 2010, Hội nhà văn Đà Nẵng, NXB Đà Nẵng.',
  'Sách Thế giới các loài vật trong KBTTN Sơn Trà, Trung tâm Bảo tồn Đa dạng Sinh học Nước Việt Xanh – GreenViet, NXB Đà Nẵng, 2020.',
  'Nguyễn Xuân Hòa, Hiện trạng đa dạng sinh học ở vùng biển ven bờ bán đảo Sơn Trà, Viện Hải dương học Nha Trang, 2017.',
];
