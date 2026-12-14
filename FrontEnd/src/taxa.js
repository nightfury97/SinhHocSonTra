// Màu nhóm là màu dữ liệu (chấm, cột biểu đồ): vừa đủ phân biệt, không chói để hợp trang cổng.
export const GROUPS = [
  { value: 'MAMMAL', label: 'Thú', color: '#b9783f' },
  { value: 'BIRD', label: 'Chim', color: '#3f86c8' },
  { value: 'REPTILE', label: 'Bò sát', color: '#6f9a3a' },
  { value: 'AMPHIBIAN', label: 'Lưỡng cư', color: '#2f9a8f' },
  { value: 'PLANT', label: 'Thực vật', color: '#3f9a5c' },
  { value: 'INSECT', label: 'Côn trùng', color: '#c9a227' },
  { value: 'FUNGI', label: 'Nấm', color: '#8a6bb0' },
  { value: 'CORAL', label: 'San hô', color: '#e07a6d' },
  { value: 'MARINE_FISH', label: 'Cá biển', color: '#2f8fbf' },
  { value: 'FRESHWATER_FISH', label: 'Cá nước ngọt', color: '#4aa3a0' },
  { value: 'MARINE_OTHER', label: 'Sinh vật biển khác', color: '#5c7fc2' },
  { value: 'INVERTEBRATE', label: 'Động vật không xương sống khác', color: '#8c9a4a' },
  { value: 'CRUSTACEAN', label: 'Giáp xác nước ngọt', color: '#b36b8a' },
];
export const GROUP = Object.fromEntries(GROUPS.map((g) => [g.value, g]));

export const STATUS = {
  CR: { label: 'Cực kỳ nguy cấp', cls: 'st-red', threatened: true },
  EN: { label: 'Nguy cấp', cls: 'st-red', threatened: true },
  VU: { label: 'Sắp nguy cấp', cls: 'st-orange', threatened: true },
  NT: { label: 'Sắp bị đe doạ', cls: 'st-amber' },
  LC: { label: 'Ít quan ngại', cls: 'st-green' },
  DD: { label: 'Thiếu dữ liệu', cls: 'st-grey' },
  NE: { label: 'Chưa đánh giá', cls: 'st-grey' },
  EW: { label: 'Tuyệt chủng ngoài tự nhiên', cls: 'st-red', threatened: true },
  EX: { label: 'Tuyệt chủng', cls: 'st-dark' },
  HERITAGE: { label: 'Cây di sản', cls: 'st-heritage' },
};
export const BASIS = {
  HUMAN_OBSERVATION: 'Quan sát trực tiếp',
  PRESERVED_SPECIMEN: 'Mẫu vật lưu giữ',
  MACHINE_OBSERVATION: 'Thiết bị ghi nhận',
  OTHER: 'Khác',
};
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('vi-VN') : '');
export const fmtNum = (n) => (n == null ? '—' : Number(n).toLocaleString('vi-VN'));

export const RECORD = {
  CONFIRMED: { label: 'Đã xác nhận', cls: 'st-green', hint: 'Có ảnh hoặc mẫu vật thu tại Sơn Trà, nguồn rõ.' },
  LITERATURE: { label: 'Theo tài liệu', cls: 'st-grey', hint: 'Có trong tài liệu đã công bố, chưa có bằng chứng để đối chiếu.' },
  VERIFY: { label: 'Cần xác minh', cls: 'st-amber', hint: 'Ghi nhận còn nghi vấn, chưa coi là có chắc chắn.' },
  GBIF: { label: 'Chưa có hồ sơ', cls: 'st-grey', hint: 'Tên loài lấy từ GBIF theo khung toạ độ bán đảo; chưa có hồ sơ biên tập.' },
};
export const ROLE_TAG = { qh: 'Quý hiếm', dh: 'Đặc hữu', de: 'Dễ quan sát', ct: 'Loài chỉ thị', xl: 'Xâm lấn', doc: 'Có độc', mt: 'Mối đe doạ' };
export const USER_ROLE = { ADMIN: 'Quản trị', RANGER: 'Kiểm lâm', EDITOR: 'Biên tập viên', EXPERT: 'Chuyên gia', VIEWER: 'Người xem' };
export const isStaff = (u) => !!u && ['ADMIN', 'RANGER', 'EDITOR', 'EXPERT'].includes(u.role);
export const isReviewer = (u) => !!u && ['ADMIN', 'RANGER', 'EXPERT'].includes(u.role);
export const DATASET_STATUS = {
  DRAFT: ['Nháp', 'st-grey'], PENDING: ['Chờ duyệt', 'st-amber'], PUBLISHED: ['Đã công bố', 'st-green'],
  RETURNED: ['Trả lại', 'st-orange'], ARCHIVED: ['Lưu trữ', 'st-dark'],
};
export const POST_STATUS = {
  DRAFT: ['Nháp', 'st-grey'], PENDING_EXPERT: ['Chờ chuyên môn', 'st-amber'], PENDING_PUBLISH: ['Chờ duyệt đăng', 'st-amber'],
  PUBLISHED: ['Đã đăng', 'st-green'], RETURNED: ['Trả lại', 'st-orange'], TAKEN_DOWN: ['Đã gỡ', 'st-dark'],
};
export const FIELD_LABEL = {
  name: 'Tên Việt', enName: 'Tên tiếng Anh', synonyms: 'Tên khác / đồng nghĩa', authorship: 'Tác giả định danh', description: 'Mô tả', habitat: 'Sinh cảnh',
  identification: 'Đặc điểm nhận dạng', ecology: 'Sinh thái, tập tính', uses: 'Giá trị sử dụng', visitNote: 'Lưu ý tham quan', populationLabel: 'Quy mô quần thể',
  status: 'Hạng IUCN', iucnText: 'Ghi chú IUCN', redBook: 'Sách Đỏ Việt Nam', redBookText: 'Ghi chú Sách Đỏ', decree85: 'Thông tư 85/2025', fisheries: 'Thuỷ sản nguy cấp',
  cites: 'CITES', threats: 'Đe doạ chính',
};
