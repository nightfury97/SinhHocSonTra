-- AlterTable
ALTER TABLE `Reference` ADD COLUMN `fileBytes` INTEGER NULL,
    ADD COLUMN `fileKey` VARCHAR(191) NULL,
    ADD COLUMN `fileName` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Species` ADD COLUMN `bestMonths` VARCHAR(40) NULL,
    ADD COLUMN `flowerMonths` VARCHAR(40) NULL,
    ADD COLUMN `fruitMonths` VARCHAR(40) NULL;

