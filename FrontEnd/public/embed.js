/*
 * Nhúng giao diện vào trang cổng sontra.danang.gov.vn (hoặc bất kỳ trang nào):
 *
 *   <div id="dasinhhoc-sontra" data-src="https://<tên-miền-triển-khai>/"></div>
 *   <script src="https://<tên-miền-triển-khai>/embed.js" async></script>
 *
 * Có thể thêm data-page="loai" | "ban-do" | "so-lieu" | "gui-ghi-nhan" để mở thẳng một trang.
 * iframe tự co giãn theo chiều cao nội dung (giao diện báo chiều cao qua postMessage).
 */
(function () {
  var host = document.getElementById('dasinhhoc-sontra');
  if (!host) return;
  var src = (host.getAttribute('data-src') || '').replace(/#.*$/, '');
  var page = host.getAttribute('data-page');
  var f = document.createElement('iframe');
  f.src = src + (page ? '#/' + page : '');
  f.title = 'Phần mềm quản lý đa dạng sinh học Sơn Trà trực tuyến';
  f.style.cssText = 'width:100%;border:0;display:block;min-height:600px';
  f.setAttribute('loading', 'lazy');
  f.setAttribute('allow', 'geolocation');
  host.appendChild(f);
  var origin = new URL(f.src, location.href).origin;
  window.addEventListener('message', function (e) {
    if (e.origin !== origin || e.source !== f.contentWindow || !e.data) return;
    if (e.data.type === 'sontra-bio:height') f.style.height = Math.max(400, e.data.height) + 'px';
    if (e.data.type === 'sontra-bio:navigate') f.scrollIntoView && host.getBoundingClientRect().top < 0 && host.scrollIntoView();
  });
})();
