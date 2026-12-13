# Frontend — Đa dạng sinh học Sơn Trà

React + Vite, giao diện công khai theo phong cách trang sontra.danang.gov.vn (xanh #0f6abe, Roboto),
tham khảo bản mẫu `TaiLieu/DDSH Son Tra`. Dùng API sẵn có của BackEnd, không cần sửa backend.

| Trang | Route (hash) | API |
|---|---|---|
| Trang chủ | `#/` | `/dashboard/summary`, `/map/filters`, `/species?featured=true`, `/dashboard/recent-observations` |
| Danh lục loài / chi tiết | `#/loai`, `#/loai/:id` | `/species`, `/species/:id` |
| Bản đồ | `#/ban-do` | `/map/observations` |
| Số liệu | `#/so-lieu` | `/dashboard/charts`, `/dashboard/env-stations` |
| Gửi ghi nhận | `#/gui-ghi-nhan` | `/auth/login`, `/auth/me`, `/observations` |

Chạy: `npm run dev` (proxy `/api` → `VITE_API_PROXY` hoặc `localhost:7000`). Build: `npm run build`; Docker/nginx như cũ.

## Ghép vào sontra.danang.gov.vn
- **Nhúng iframe** (khuyến nghị cho trang ASP.NET): chèn vào bài/trang của cổng
  ```html
  <div id="dasinhhoc-sontra" data-src="https://<tên-miền-triển-khai>/"></div>
  <script src="https://<tên-miền-triển-khai>/embed.js" async></script>
  ```
  Khi chạy trong iframe (hoặc `?embed=1`) giao diện tự bỏ đầu/chân trang, chỉ giữ thanh tab; iframe tự co giãn chiều cao.
  `data-page="ban-do"` mở thẳng một trang.
- Router dùng hash và `base: './'` nên có thể đặt ở bất kỳ thư mục con nào.
- Nếu trang cổng gọi API khác origin: đặt `window.SONTRA_API_BASE` trước khi tải app và thêm domain cổng vào `CORS_ORIGIN` của backend.
- Bản đồ dùng `VITE_MAP_STYLE_URL` (mặc định map.qk4.baga.vn).

Bản FrontEnd cũ (đầy đủ trang quản trị): `backups/FrontEnd-cu-20261213.tar.gz` hoặc `git checkout backup/frontend-cu-20261213 -- FrontEnd`.
