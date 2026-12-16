-- Ảnh bìa cho tin bài (đường dẫn /api/media/posts/<khoá>.webp)
ALTER TABLE `Post` ADD COLUMN `cover` VARCHAR(191) NULL;
