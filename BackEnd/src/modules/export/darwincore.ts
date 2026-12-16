import { prisma } from '../../lib/prisma';

/**
 * Darwin Core (occurrence) ở MỨC CÔNG KHAI. Luôn như vậy, kể cả khi người tải có quyền xem toạ độ:
 * loài mức bảo vệ 1, 2 không có toạ độ, chỉ có `locality` (khu vực) và `informationWithheld`.
 * Không xuất `recordedBy`, `occurrenceRemarks` (có thể chứa tên người hoặc toạ độ tự do).
 */
export const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  // Chống "CSV injection" khi mở bằng Excel: ô bắt đầu bằng = + - @ bị Excel hiểu là công thức.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

const DWC_BASIS = { HUMAN_OBSERVATION: 'HumanObservation', PRESERVED_SPECIMEN: 'PreservedSpecimen', MACHINE_OBSERVATION: 'MachineObservation', OTHER: 'Occurrence' } as const;
const KINGDOM_BY_GROUP: Record<string, string> = { PLANT: 'Plantae', FUNGI: 'Fungi' };

export const DWC_COLUMNS = [
  'occurrenceID', 'basisOfRecord', 'eventDate', 'year', 'month', 'day', 'scientificName', 'kingdom', 'phylum', 'class', 'order', 'family', 'genus',
  'specificEpithet', 'taxonRank', 'scientificNameAuthorship', 'decimalLatitude', 'decimalLongitude', 'geodeticDatum', 'country', 'countryCode',
  'stateProvince', 'locality', 'individualCount', 'informationWithheld', 'datasetName', 'institutionCode', 'license',
] as const;

export async function buildDarwinCore(): Promise<{ csv: string; rows: number; withheld: number }> {
  const rows = await prisma.observation.findMany({
    where: {
      status: 'APPROVED',
      species: { published: true },
      OR: [{ datasetId: null }, { dataset: { status: 'PUBLISHED' } }],
    },
    orderBy: [{ observedAt: 'asc' }, { createdAt: 'asc' }],
    include: { species: true, dataset: { select: { name: true, publisher: true, license: true } } },
  });
  const lines: string[] = [DWC_COLUMNS.join(',')];
  let withheld = 0;
  for (const o of rows) {
    const d = o.observedAt;
    const [, epithet = ''] = o.species.scientificName.split(/\s+/);
    const hide = o.species.protectionLevel < 3 || o.lat == null || o.lng == null;
    if (o.species.protectionLevel < 3) withheld++;
    const cells: Record<(typeof DWC_COLUMNS)[number], unknown> = {
      occurrenceID: o.externalId ?? o.id,
      basisOfRecord: DWC_BASIS[o.basisOfRecord],
      eventDate: d ? d.toISOString().slice(0, 10) : (o.dateLabel ?? ''),
      year: d ? d.getUTCFullYear() : '',
      month: d ? d.getUTCMonth() + 1 : '',
      day: d ? d.getUTCDate() : '',
      scientificName: o.species.scientificName,
      kingdom: o.species.kingdom ?? KINGDOM_BY_GROUP[o.species.group] ?? 'Animalia',
      phylum: o.species.phylum,
      class: o.species.taxonClass,
      order: o.species.taxonOrder,
      family: o.species.family,
      genus: o.species.genus ?? o.species.scientificName.split(/\s+/)[0],
      specificEpithet: epithet,
      taxonRank: 'species',
      scientificNameAuthorship: o.species.authorship,
      decimalLatitude: hide ? '' : o.lat,
      decimalLongitude: hide ? '' : o.lng,
      geodeticDatum: hide ? '' : 'WGS84',
      country: 'Vietnam',
      countryCode: 'VN',
      stateProvince: 'Da Nang',
      locality: o.species.protectionLevel < 3 ? (o.area ?? 'Sơn Trà') : o.place,
      individualCount: o.count,
      informationWithheld: o.species.protectionLevel < 3 ? 'Toạ độ không công bố để bảo vệ loài; chỉ ghi khu vực' : '',
      datasetName: o.dataset?.name,
      institutionCode: o.dataset?.publisher,
      license: o.dataset?.license,
    };
    lines.push(DWC_COLUMNS.map((c) => csvCell(cells[c])).join(','));
  }
  return { csv: '﻿' + lines.join('\r\n') + '\r\n', rows: rows.length, withheld };
}
