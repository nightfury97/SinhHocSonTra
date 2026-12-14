-- AlterTable
ALTER TABLE `Dataset` ADD COLUMN `license` VARCHAR(191) NULL,
    ADD COLUMN `reviewNote` TEXT NULL,
    ADD COLUMN `reviewedAt` DATETIME(3) NULL,
    ADD COLUMN `reviewedById` VARCHAR(191) NULL,
    ADD COLUMN `status` ENUM('DRAFT', 'PENDING', 'PUBLISHED', 'RETURNED', 'ARCHIVED') NOT NULL DEFAULT 'PUBLISHED',
    ADD COLUMN `submittedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `Observation` ADD COLUMN `area` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Species` ADD COLUMN `cites` VARCHAR(8) NULL,
    ADD COLUMN `dataSource` VARCHAR(191) NULL,
    ADD COLUMN `decree85` VARCHAR(191) NULL,
    ADD COLUMN `ecology` TEXT NULL,
    ADD COLUMN `enName` VARCHAR(191) NULL,
    ADD COLUMN `fisheries` VARCHAR(191) NULL,
    ADD COLUMN `identification` TEXT NULL,
    ADD COLUMN `iucnText` VARCHAR(191) NULL,
    ADD COLUMN `kingdom` VARCHAR(191) NULL,
    ADD COLUMN `phylum` VARCHAR(191) NULL,
    ADD COLUMN `protectionLevel` INTEGER NOT NULL DEFAULT 3,
    ADD COLUMN `protectionReason` VARCHAR(191) NULL,
    ADD COLUMN `published` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `recordSource` TEXT NULL,
    ADD COLUMN `recordStatus` ENUM('CONFIRMED', 'LITERATURE', 'VERIFY', 'GBIF') NOT NULL DEFAULT 'LITERATURE',
    ADD COLUMN `redBook` VARCHAR(8) NULL,
    ADD COLUMN `redBookText` VARCHAR(191) NULL,
    ADD COLUMN `refs` JSON NOT NULL,
    ADD COLUMN `roles` JSON NOT NULL,
    ADD COLUMN `synonyms` TEXT NULL,
    ADD COLUMN `uses` TEXT NULL,
    ADD COLUMN `visitNote` TEXT NULL,
    MODIFY `group` ENUM('MAMMAL', 'BIRD', 'REPTILE', 'AMPHIBIAN', 'PLANT', 'INSECT', 'FUNGI', 'CORAL', 'MARINE_FISH', 'FRESHWATER_FISH', 'MARINE_OTHER', 'INVERTEBRATE', 'CRUSTACEAN') NOT NULL;

-- AlterTable
ALTER TABLE `User` MODIFY `role` ENUM('ADMIN', 'RANGER', 'EDITOR', 'EXPERT', 'VIEWER') NOT NULL DEFAULT 'VIEWER';

-- CreateTable
CREATE TABLE `CoordGrant` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `speciesId` VARCHAR(191) NOT NULL,
    `purpose` TEXT NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'REVOKED') NOT NULL DEFAULT 'PENDING',
    `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `decisionNote` TEXT NULL,
    `expiresAt` DATETIME(3) NULL,

    INDEX `CoordGrant_userId_status_idx`(`userId`, `status`),
    INDEX `CoordGrant_speciesId_idx`(`speciesId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuditLog` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `action` VARCHAR(191) NOT NULL,
    `speciesId` VARCHAR(191) NULL,
    `count` INTEGER NOT NULL DEFAULT 0,
    `detail` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AuditLog_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `AuditLog_action_createdAt_idx`(`action`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SpeciesProposal` (
    `id` VARCHAR(191) NOT NULL,
    `speciesId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `changes` JSON NOT NULL,
    `reason` TEXT NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `decisionNote` TEXT NULL,

    INDEX `SpeciesProposal_speciesId_status_idx`(`speciesId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Post` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `summary` TEXT NULL,
    `body` LONGTEXT NOT NULL,
    `scientific` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('DRAFT', 'PENDING_EXPERT', 'PENDING_PUBLISH', 'PUBLISHED', 'RETURNED', 'TAKEN_DOWN') NOT NULL DEFAULT 'DRAFT',
    `authorId` VARCHAR(191) NOT NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewNote` TEXT NULL,
    `publishedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Post_slug_key`(`slug`),
    INDEX `Post_status_publishedAt_idx`(`status`, `publishedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Species_protectionLevel_idx` ON `Species`(`protectionLevel`);

-- AddForeignKey
ALTER TABLE `CoordGrant` ADD CONSTRAINT `CoordGrant_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CoordGrant` ADD CONSTRAINT `CoordGrant_speciesId_fkey` FOREIGN KEY (`speciesId`) REFERENCES `Species`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CoordGrant` ADD CONSTRAINT `CoordGrant_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AuditLog` ADD CONSTRAINT `AuditLog_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SpeciesProposal` ADD CONSTRAINT `SpeciesProposal_speciesId_fkey` FOREIGN KEY (`speciesId`) REFERENCES `Species`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SpeciesProposal` ADD CONSTRAINT `SpeciesProposal_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SpeciesProposal` ADD CONSTRAINT `SpeciesProposal_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Post` ADD CONSTRAINT `Post_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Post` ADD CONSTRAINT `Post_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
