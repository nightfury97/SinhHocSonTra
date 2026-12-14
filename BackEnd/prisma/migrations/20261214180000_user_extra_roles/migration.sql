-- Tài khoản có thể giữ nhiều vai trò: `role` là vai trò chính, `extraRoles` là các vai trò bổ sung (cách nhau bằng dấu phẩy).
ALTER TABLE `User` ADD COLUMN `extraRoles` VARCHAR(191) NOT NULL DEFAULT '';
