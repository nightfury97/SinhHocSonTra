// Hiệu ứng 3D nhẹ cho các trang người dùng: nghiêng thẻ theo con trỏ (chỉ thiết bị có chuột, tôn trọng "giảm chuyển động").
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const FINE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const SEL = '.sp-card, .news-card, .stat-card, .card.tilt3d';

if (FINE && !REDUCED) {
  let cur = null;
  let raf = 0;
  const reset = (el) => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); el.classList.remove('t3-on'); };
  document.addEventListener('pointermove', (e) => {
    const el = e.target instanceof Element ? e.target.closest(SEL) : null;
    if (cur && cur !== el) { reset(cur); cur = null; }
    if (!el) return;
    cur = el;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.classList.add('t3-on');
      el.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${(-y * 10).toFixed(2)}deg`);
      el.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(0)}%`);
      el.style.setProperty('--gy', `${((y + 0.5) * 100).toFixed(0)}%`);
    });
  }, { passive: true });
  document.addEventListener('pointerleave', () => { if (cur) { reset(cur); cur = null; } }, true);
}
