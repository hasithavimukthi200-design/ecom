-- LUMIERE SOFT Ecom MySQL Schema (InfinityFree / MariaDB / MySQL 5.7+)
-- Note: api.php also creates these tables automatically on first run.

CREATE TABLE IF NOT EXISTS `lse_store` (
  `id` INT NOT NULL PRIMARY KEY,
  `data` LONGTEXT NOT NULL,
  `updated_at` DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lse_backups` (
  `name` VARCHAR(120) NOT NULL PRIMARY KEY,
  `data` LONGTEXT NOT NULL,
  `size_bytes` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lse_sessions` (
  `token` VARCHAR(64) NOT NULL PRIMARY KEY,
  `user_id` INT NOT NULL,
  `expires_at` INT NOT NULL,
  INDEX `idx_exp` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lse_login_fails` (
  `login_key` VARCHAR(120) NOT NULL PRIMARY KEY,
  `fails` INT NOT NULL DEFAULT 0,
  `last_at` INT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
