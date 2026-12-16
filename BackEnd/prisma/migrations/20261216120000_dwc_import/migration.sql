-- AlterTable
ALTER TABLE `Observation` ADD COLUMN `coordSource` VARCHAR(191) NULL,
    ADD COLUMN `coordUncertaintyM` INTEGER NULL,
    ADD COLUMN `dateLabel` VARCHAR(191) NULL,
    ADD COLUMN `eventId` VARCHAR(191) NULL,
    ADD COLUMN `habitat` VARCHAR(191) NULL,
    ADD COLUMN `recordedBy` VARCHAR(191) NULL,
    ADD COLUMN `sensitive` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `sourceRef` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Species` ADD COLUMN `dwcSources` JSON NOT NULL,
    ADD COLUMN `dwcTaxonId` VARCHAR(191) NULL,
    ADD COLUMN `inDwc` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `lifeForm` VARCHAR(191) NULL,
    ADD COLUMN `taxonRank` VARCHAR(191) NOT NULL DEFAULT 'species',
    ADD COLUMN `tt27` VARCHAR(191) NULL,
    ADD COLUMN `useValue` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `SpeciesImage` ADD COLUMN `camera` VARCHAR(191) NULL,
    ADD COLUMN `mediaCode` VARCHAR(191) NULL,
    ADD COLUMN `observationId` VARCHAR(191) NULL,
    ADD COLUMN `takenAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `SurveyEvent` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `parentCode` VARCHAR(191) NULL,
    `type` VARCHAR(191) NOT NULL,
    `protocol` TEXT NULL,
    `dateLabel` VARCHAR(191) NULL,
    `startDate` DATETIME(3) NULL,
    `locality` VARCHAR(191) NULL,
    `sampleSize` DOUBLE NULL,
    `sampleUnit` VARCHAR(191) NULL,
    `lat` DOUBLE NULL,
    `lng` DOUBLE NULL,
    `datasetId` VARCHAR(191) NULL,

    UNIQUE INDEX `SurveyEvent_code_key`(`code`),
    INDEX `SurveyEvent_type_idx`(`type`),
    INDEX `SurveyEvent_parentCode_idx`(`parentCode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Measurement` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `observationId` VARCHAR(191) NULL,
    `eventId` VARCHAR(191) NULL,
    `type` VARCHAR(191) NOT NULL,
    `valueNum` DOUBLE NULL,
    `valueText` VARCHAR(191) NULL,
    `unit` VARCHAR(191) NULL,
    `method` VARCHAR(191) NULL,

    UNIQUE INDEX `Measurement_code_key`(`code`),
    INDEX `Measurement_observationId_idx`(`observationId`),
    INDEX `Measurement_eventId_idx`(`eventId`),
    INDEX `Measurement_type_idx`(`type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Reference` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `title` TEXT NOT NULL,
    `authors` TEXT NULL,
    `year` INTEGER NULL,
    `publisher` VARCHAR(191) NULL,
    `link` TEXT NULL,
    `fileType` VARCHAR(191) NULL,

    UNIQUE INDEX `Reference_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `QaFlag` (
    `id` VARCHAR(191) NOT NULL,
    `tableName` VARCHAR(191) NOT NULL,
    `recordCode` VARCHAR(191) NOT NULL,
    `flag` VARCHAR(191) NOT NULL,
    `detail` TEXT NOT NULL,

    INDEX `QaFlag_flag_idx`(`flag`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Observation_eventId_idx` ON `Observation`(`eventId`);

-- CreateIndex
CREATE UNIQUE INDEX `Species_dwcTaxonId_key` ON `Species`(`dwcTaxonId`);

-- CreateIndex
CREATE UNIQUE INDEX `SpeciesImage_mediaCode_key` ON `SpeciesImage`(`mediaCode`);

-- CreateIndex
CREATE INDEX `SpeciesImage_observationId_idx` ON `SpeciesImage`(`observationId`);

-- AddForeignKey
ALTER TABLE `SpeciesImage` ADD CONSTRAINT `SpeciesImage_observationId_fkey` FOREIGN KEY (`observationId`) REFERENCES `Observation`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Observation` ADD CONSTRAINT `Observation_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `SurveyEvent`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SurveyEvent` ADD CONSTRAINT `SurveyEvent_datasetId_fkey` FOREIGN KEY (`datasetId`) REFERENCES `Dataset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Measurement` ADD CONSTRAINT `Measurement_observationId_fkey` FOREIGN KEY (`observationId`) REFERENCES `Observation`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Measurement` ADD CONSTRAINT `Measurement_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `SurveyEvent`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- AlterTable
ALTER TABLE `Observation` MODIFY `observedAt` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3);


-- AlterTable
ALTER TABLE `Reference` ADD COLUMN `fileBytes` INTEGER NULL,
    ADD COLUMN `fileKey` VARCHAR(191) NULL,
    ADD COLUMN `fileName` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Species` ADD COLUMN `bestMonths` VARCHAR(40) NULL,
    ADD COLUMN `flowerMonths` VARCHAR(40) NULL,
    ADD COLUMN `fruitMonths` VARCHAR(40) NULL;

