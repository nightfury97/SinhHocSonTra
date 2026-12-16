import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { asyncHandler } from '../../middleware/asyncHandler';
import { optionalAuthenticate } from '../../middleware/auth';
import { canSeeCoords, createAuditor, loadAccess } from '../coords/access';
import { GEO_LAYERS, readLayer, type GeoLayer } from '../../utils/geo';
import { ApiError } from '../../utils/ApiError';
import { TAXON_GROUPS, parseEnumParam, parseIntParam } from '../../utils/enums';
import { IMAGE_ORDER, MEDIA_URL_PREFIX } from '../species/images';

const router = Router();

// Chỉ lấy dữ liệu của bộ đã công bố (hoặc bản ghi không thuộc bộ nào, ví dụ người dùng gửi lên).
const PUBLISHED_ONLY = { OR: [{ datasetId: null }, { dataset: { status: 'PUBLISHED' as const } }] };

router.get(
  '/pins',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const { group } = req.query as Record<string, string | undefined>;
    const parsedGroup = parseEnumParam(group, TAXON_GROUPS, 'group');
    const access = await loadAccess(req.user);
    const audit = createAuditor(access, 'coords.view.pins');

    const pins = await prisma.mapPin.findMany({
      where: parsedGroup ? { species: { group: parsedGroup } } : undefined,
      include: {
        zone: true,
        species: { select: { id: true, name: true, tag: true, group: true, protectionLevel: true } },
        station: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    const out = pins.filter((p) => {
      if (!p.species) return true;
      const ok = canSeeCoords(access, p.species.protectionLevel, p.species.id);
      if (ok) audit.note(p.species.id, p.species.protectionLevel);
      return ok;
    });
    await audit.flush();
    res.json(out);
  })
);

// Điểm ghi nhận đã duyệt (có toạ độ) để vẽ lên bản đồ. Máy chủ tự bỏ toạ độ loài được bảo vệ
// nếu người xem không có quyền; chỉ trả số lượng bị giữ lại theo khu vực.
router.get(
  '/observations',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const { group, speciesId, datasetId } = req.query as Record<string, string | undefined>;
    const parsedGroup = parseEnumParam(group, TAXON_GROUPS, 'group');
    const year = parseIntParam(req.query.year, 'year');
    const access = await loadAccess(req.user);

    const points = await prisma.observation.findMany({
      where: {
        status: 'APPROVED',
        lat: { not: null },
        lng: { not: null },
        speciesId: speciesId || undefined,
        datasetId: datasetId || undefined,
        species: { published: true, group: parsedGroup },
        observedAt: year ? { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } : undefined,
        ...PUBLISHED_ONLY,
      },
      select: {
        id: true,
        externalId: true,
        lat: true,
        lng: true,
        area: true,
        count: true,
        observedAt: true,
        dateLabel: true,
        recordedBy: true,
        coordSource: true,
        coordUncertaintyM: true,
        dataset: { select: { name: true } },
        basisOfRecord: true,
        place: true,
        species: {
          select: {
            id: true,
            name: true,
            scientificName: true,
            group: true,
            status: true,
            protectionLevel: true,
            images: { orderBy: IMAGE_ORDER, take: 1, select: { fileKey: true } },
          },
        },
      },
      take: 5000,
    });

    const audit = createAuditor(access, 'coords.view.map');
    const withheldByArea = new Map<string, number>();
    const visible: unknown[] = [];
    for (const { species: { images, ...species }, ...p } of points) {
      if (!canSeeCoords(access, species.protectionLevel, species.id)) {
        const a = p.area ?? 'Chưa xác định khu vực';
        withheldByArea.set(a, (withheldByArea.get(a) ?? 0) + 1);
        continue;
      }
      audit.note(species.id, species.protectionLevel);
      visible.push({ ...p, species: { ...species, thumbUrl: images[0] ? `${MEDIA_URL_PREFIX}/${images[0].fileKey}-thumb.webp` : null } });
    }
    await audit.flush();

    res.json({
      points: visible,
      withheld: { total: [...withheldByArea.values()].reduce((a, b) => a + b, 0), byArea: Object.fromEntries(withheldByArea) },
      // Có toạ độ được bảo vệ trong kết quả → giao diện in dấu chìm tên tài khoản lên bản đồ.
      watermark: audit.total > 0 ? { user: req.user?.id ?? null, at: new Date().toISOString() } : null,
    });
  })
);

/** Lớp bản đồ GeoJSON (ranh giới, tuyến, điểm tham quan...). Công khai: không chứa toạ độ loài. */
router.get(
  '/layers',
  (_req, res) => {
    res.json(GEO_LAYERS.map((id) => ({ id, features: readLayer(id).features.length })));
  }
);
router.get(
  '/layers/:id',
  (req, res) => {
    const id = req.params.id as GeoLayer;
    if (!GEO_LAYERS.includes(id)) throw ApiError.notFound('Layer not found');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json(readLayer(id));
  }
);

router.get(
  '/filters',
  asyncHandler(async (req, res) => {
    const groups = await prisma.species.groupBy({ by: ['group'], where: { published: true }, _count: { _all: true } });
    res.json(groups.map((g) => ({ group: g.group, count: g._count._all })));
  })
);

export default router;
