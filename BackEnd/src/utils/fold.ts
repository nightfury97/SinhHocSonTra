/** Chữ thường, bỏ dấu tiếng Việt, gộp khoảng trắng — dùng để tìm kiếm không phân biệt dấu. */
export const fold = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
