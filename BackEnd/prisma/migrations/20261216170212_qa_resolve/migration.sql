-- AlterTable
ALTER TABLE `QaFlag` ADD COLUMN `resolution` TEXT NULL,
    ADD COLUMN `resolvedAt` DATETIME(3) NULL,
    ADD COLUMN `resolvedById` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `QaFlag_resolvedAt_idx` ON `QaFlag`(`resolvedAt`);
