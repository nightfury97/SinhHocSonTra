-- AlterTable
ALTER TABLE `Reference` ADD COLUMN `indexed` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `pageCount` INTEGER NULL,
    ADD COLUMN `topic` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `ReferencePage` (
    `id` VARCHAR(191) NOT NULL,
    `referenceId` VARCHAR(191) NOT NULL,
    `page` INTEGER NOT NULL,
    `text` LONGTEXT NOT NULL,
    `folded` LONGTEXT NOT NULL,

    UNIQUE INDEX `ReferencePage_referenceId_page_key`(`referenceId`, `page`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PhenologySuggestion` (
    `id` VARCHAR(191) NOT NULL,
    `speciesId` VARCHAR(191) NOT NULL,
    `referenceId` VARCHAR(191) NOT NULL,
    `page` INTEGER NOT NULL,
    `kind` VARCHAR(191) NOT NULL,
    `months` VARCHAR(40) NOT NULL,
    `quote` TEXT NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PhenologySuggestion_status_idx`(`status`),
    UNIQUE INDEX `PhenologySuggestion_speciesId_referenceId_page_kind_months_key`(`speciesId`, `referenceId`, `page`, `kind`, `months`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ReferencePage` ADD CONSTRAINT `ReferencePage_referenceId_fkey` FOREIGN KEY (`referenceId`) REFERENCES `Reference`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PhenologySuggestion` ADD CONSTRAINT `PhenologySuggestion_speciesId_fkey` FOREIGN KEY (`speciesId`) REFERENCES `Species`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PhenologySuggestion` ADD CONSTRAINT `PhenologySuggestion_referenceId_fkey` FOREIGN KEY (`referenceId`) REFERENCES `Reference`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

