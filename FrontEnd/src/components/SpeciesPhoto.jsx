
/**
 * Ảnh đại diện thu nhỏ của loài. Chưa có ảnh → ô giữ chỗ tô nhạt theo màu nhóm,
 * ghi rõ là chưa có ảnh (không dùng ảnh minh hoạ giả).
 */
export function SpeciesThumb({ species, size = 40, reserve = false }) {
  const img = species.primaryImage;
  if (img) {
    return (
      <img
        className="thumb"
        src={img.thumbUrl}
        alt={species.name}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        style={{ width: size, height: size }}
      />
    );
  }
  // Chưa có ảnh thì không vẽ ô giữ chỗ (hàng trăm ô giống nhau chỉ gây rối mắt).
  // Chỉ chừa một ô trống phẳng khi danh sách đã có ảnh ở các dòng khác, để các dòng thẳng hàng.
  if (!reserve) return null;
  return <span className="thumb thumb--empty" style={{ width: size, height: size }} title="Chưa có ảnh" role="img" aria-label={`${species.name}, chưa có ảnh`} />;
}

export function PhotoCredit({ image }) {
  if (!image.caption && !image.credit && !image.license) return null;
  return (
    <p className="photo-credit">
      {image.caption && <span>{image.caption}</span>}
      {(image.credit || image.license) && (
        <span className="faint">
          {image.credit ? `Ảnh: ${image.credit}` : ''}
          {image.credit && image.license ? ' · ' : ''}
          {image.license ?? ''}
        </span>
      )}
    </p>
  );
}
