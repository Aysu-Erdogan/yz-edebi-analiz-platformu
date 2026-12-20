-- AlterTable
ALTER TABLE `rubrics` ADD COLUMN `alive` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `trashed_at` DATETIME(3) NULL,
    ADD COLUMN `purge_at` DATETIME(3) NULL;
