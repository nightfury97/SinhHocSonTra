/**
 * Tạo tài khoản mẫu từ tệp văn bản (mỗi dòng: Nhãn | Email | Mật khẩu | Họ tên | Vai trò chính | Vai trò bổ sung).
 * Chỉ THÊM tài khoản chưa có (theo email); không sửa, không xoá, không đổi mật khẩu tài khoản đã tồn tại.
 *   npm run seed:accounts -- ../tai-khoan-mau.txt [--apply]
 * Không có --apply: chỉ liệt kê việc sẽ làm.
 */
import fs from 'node:fs';
import { prisma } from '../lib/prisma';
import { hashPassword } from '../utils/password';
import { ROLES } from '../utils/roles';

async function main() {
  const file = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const apply = process.argv.includes('--apply');
  if (!file) throw new Error('Cần đường dẫn tệp tài khoản.');
  const rows = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#')).map((l) => l.split('|').map((s) => s.trim()));
  let created = 0;
  for (const [label, email, password, name, role, extra = ''] of rows) {
    if (!email || !password || !name || !ROLES.includes(role as (typeof ROLES)[number])) throw new Error(`Dòng không hợp lệ: ${label}`);
    if (password.length < 8) throw new Error(`Mật khẩu quá ngắn: ${email}`);
    const extraRoles = extra.split(',').map((s) => s.trim()).filter((r) => r && r !== role);
    for (const r of extraRoles) if (!ROLES.includes(r as (typeof ROLES)[number])) throw new Error(`Vai trò không hợp lệ: ${r}`);
    if (await prisma.user.findUnique({ where: { email } })) { console.log(`bỏ qua (đã có): ${email}`); continue; }
    console.log(`${apply ? 'tạo' : 'sẽ tạo'}: ${email} · ${role}${extraRoles.length ? ` + ${extraRoles.join(',')}` : ''}`);
    if (apply) {
      await prisma.user.create({ data: { email, name, role: role as never, extraRoles: extraRoles.join(','), passwordHash: await hashPassword(password) } });
      created++;
    }
  }
  console.log(apply ? `Đã tạo ${created} tài khoản.` : 'Chưa ghi gì (thêm --apply để tạo).');
}
main().catch((e) => { console.error(e.message); process.exit(1); }).finally(() => prisma.$disconnect());
