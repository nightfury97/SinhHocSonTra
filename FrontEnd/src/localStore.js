// Lưu "Ghi nhận của tôi" trên máy: hàng đợi chưa gửi được (kèm ảnh) trong IndexedDB,
// và bản sao danh sách đã gửi (theo tài khoản) trong localStorage để xem lại khi mất mạng.
const DB = 'sontra-contrib';
const STORE = 'outbox';

function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no-idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'key' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
const run = async (mode, fn) => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const out = fn(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(out?.result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
};

/** Hàng đợi chưa gửi của một tài khoản (mới nhất trước). */
export const outboxList = (userId) => run('readonly', (s) => s.getAll())
  .then((all) => (all || []).filter((x) => x.userId === userId).sort((a, b) => b.createdAt - a.createdAt)).catch(() => []);
export const outboxPut = (item) => run('readwrite', (s) => s.put(item)).catch(() => undefined);
export const outboxDel = (key) => run('readwrite', (s) => s.delete(key)).catch(() => undefined);

const ck = (userId) => `sontra.mine.${userId}`;
export const readMine = (userId) => { try { return JSON.parse(localStorage.getItem(ck(userId)) || 'null'); } catch { return null; } };
export const writeMine = (userId, items) => { try { localStorage.setItem(ck(userId), JSON.stringify({ at: Date.now(), items })); } catch { /* đầy bộ nhớ */ } };

/** Thu ảnh về tối đa 1800 px (JPEG) trước khi lưu/gửi để tiết kiệm dung lượng và băng thông. */
export async function shrinkImage(file, max = 1800) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob((b) => res(b || file), 'image/jpeg', 0.85));
  } catch { return file; }
}
