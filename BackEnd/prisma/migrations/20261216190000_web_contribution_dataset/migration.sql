-- Bộ dữ liệu hệ thống "Đóng góp từ website": gom các ghi nhận do người dùng gửi qua website (observerId có giá trị, chưa thuộc bộ nào).
INSERT INTO `Dataset` (`id`, `code`, `name`, `kind`, `publisher`, `description`, `importedAt`, `status`)
SELECT 'web-contribution', 'WEB-CONTRIBUTION', 'Đóng góp từ website', 'web', 'Cộng đồng đóng góp qua phần mềm',
       'Ghi nhận do cán bộ và cộng tác viên gửi trực tiếp trên website (kèm ảnh nếu có). Bộ dữ liệu hệ thống, tự cập nhật.', NOW(3), 'PUBLISHED'
WHERE NOT EXISTS (SELECT 1 FROM `Dataset` WHERE `code` = 'WEB-CONTRIBUTION');

UPDATE `Observation` o
JOIN `Dataset` d ON d.`code` = 'WEB-CONTRIBUTION'
SET o.`datasetId` = d.`id`
WHERE o.`observerId` IS NOT NULL AND o.`datasetId` IS NULL;
