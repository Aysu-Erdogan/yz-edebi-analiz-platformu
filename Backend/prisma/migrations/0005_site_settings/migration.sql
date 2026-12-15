-- CreateTable
CREATE TABLE `site_settings` (
    `key` VARCHAR(40) NOT NULL,
    `value` VARCHAR(400) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
