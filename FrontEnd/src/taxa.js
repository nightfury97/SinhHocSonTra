export const GROUPS = [
  { value: 'MAMMAL', label: 'Thú', color: '#b45309' },
  { value: 'BIRD', label: 'Chim', color: '#0f6abe' },
  { value: 'REPTILE', label: 'Bò sát', color: '#4d7c0f' },
  { value: 'AMPHIBIAN', label: 'Lưỡng cư', color: '#0e9488' },
  { value: 'PLANT', label: 'Thực vật', color: '#15803d' },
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
