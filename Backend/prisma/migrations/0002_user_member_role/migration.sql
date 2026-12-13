-- AlterTable
ALTER TABLE `users` MODIFY `role` ENUM('admin', 'member') NOT NULL DEFAULT 'member';
