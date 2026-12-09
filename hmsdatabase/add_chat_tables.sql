-- =====================================================
-- HMS Chat Tables Migration
-- Run this to add missing chat/messaging tables
-- =====================================================

USE hospital_db;

-- 1. chat_groups table
CREATE TABLE IF NOT EXISTS `chat_groups` (
  `id` VARCHAR(191) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `avatar_url` VARCHAR(500) NULL,
  `created_by` INT NOT NULL,
  `creator_name` VARCHAR(255) NOT NULL,
  `members_json` LONGTEXT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `chat_groups_created_by_idx` (`created_by`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. call_logs table
CREATE TABLE IF NOT EXISTS `call_logs` (
  `id` VARCHAR(191) NOT NULL,
  `conversation_id` VARCHAR(100) NOT NULL,
  `caller_id` INT NOT NULL,
  `caller_name` VARCHAR(255) NOT NULL,
  `caller_role` VARCHAR(50) NULL,
  `caller_dept` VARCHAR(100) NULL,
  `receiver_id` INT NULL,
  `receiver_name` VARCHAR(255) NULL,
  `receiver_role` VARCHAR(50) NULL,
  `call_type` VARCHAR(20) NOT NULL DEFAULT 'VOICE',
  `status` VARCHAR(50) NOT NULL DEFAULT 'CALLING',
  `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `connected_at` DATETIME(3) NULL,
  `ended_at` DATETIME(3) NULL,
  `duration_seconds` INT NOT NULL DEFAULT 0,
  `offer_sdp` LONGTEXT NULL,
  `answer_sdp` LONGTEXT NULL,
  `ice_candidates` LONGTEXT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `call_logs_conversation_id_idx` (`conversation_id`),
  INDEX `call_logs_caller_id_idx` (`caller_id`),
  INDEX `call_logs_receiver_id_idx` (`receiver_id`),
  INDEX `call_logs_status_idx` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. conversation_preferences table
CREATE TABLE IF NOT EXISTS `conversation_preferences` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `conversation_id` VARCHAR(100) NOT NULL,
  `user_id` INT NOT NULL,
  `is_pinned` TINYINT(1) NOT NULL DEFAULT 0,
  `is_archived` TINYINT(1) NOT NULL DEFAULT 0,
  `is_muted` TINYINT(1) NOT NULL DEFAULT 0,
  `mute_until` DATETIME(3) NULL,
  `draft_text` TEXT NULL,
  `last_read_message_id` INT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `conversation_preferences_conversation_id_user_id_key` (`conversation_id`, `user_id`),
  INDEX `conversation_preferences_user_id_idx` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. user_presence table
CREATE TABLE IF NOT EXISTS `user_presence` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `user_name` VARCHAR(255) NULL,
  `is_online` TINYINT(1) NOT NULL DEFAULT 1,
  `last_seen` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `user_presence_user_id_key` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
