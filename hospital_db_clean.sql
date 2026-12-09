-- MariaDB dump 10.19  Distrib 10.4.32-MariaDB, for Win64 (AMD64)
--
-- Host: localhost    Database: hospital_db
-- ------------------------------------------------------
-- Server version	10.4.32-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `admissions`
--

DROP TABLE IF EXISTS `admissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `admissions` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `admission_id` varchar(50) NOT NULL,
  `patient_id` varchar(50) NOT NULL,
  `patient_name` varchar(255) NOT NULL,
  `visit_id` varchar(50) DEFAULT NULL,
  `ward_name` varchar(100) NOT NULL,
  `room_no` varchar(50) DEFAULT 'Room 1',
  `bed_no` varchar(50) NOT NULL,
  `attending_doctor` varchar(255) NOT NULL,
  `admission_date` varchar(100) NOT NULL,
  `admission_reason` text NOT NULL,
  `diagnosis` varchar(255) DEFAULT NULL,
  `treatment_plan` text DEFAULT NULL,
  `daily_notes` text DEFAULT NULL,
  `daily_rate` double DEFAULT 25,
  `last_billed_date` varchar(100) DEFAULT NULL,
  `invoice_no` varchar(100) DEFAULT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'ADMITTED',
  `discharge_date` varchar(100) DEFAULT NULL,
  `discharge_summary` text DEFAULT NULL,
  `discharge_notes` text DEFAULT NULL,
  `discharged_by` varchar(255) DEFAULT NULL,
  `final_diagnosis` varchar(255) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `admissions_admission_id_key` (`admission_id`),
  KEY `admissions_patient_id_idx` (`patient_id`),
  KEY `admissions_status_idx` (`status`),
  KEY `admissions_ward_name_idx` (`ward_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `admissions`
--

LOCK TABLES `admissions` WRITE;
/*!40000 ALTER TABLE `admissions` DISABLE KEYS */;
/*!40000 ALTER TABLE `admissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `appointments`
--

DROP TABLE IF EXISTS `appointments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `appointments` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_name` varchar(255) NOT NULL,
  `patient_id` varchar(50) DEFAULT NULL,
  `doctor_name` varchar(255) NOT NULL,
  `appointment_time` varchar(100) NOT NULL,
  `appointment_type` varchar(100) DEFAULT 'General Consultation',
  `department` varchar(100) DEFAULT 'General Medicine',
  `status` varchar(50) NOT NULL DEFAULT 'Scheduled',
  `notes` text DEFAULT NULL,
  `fee` double DEFAULT 0,
  `payment_status` varchar(50) DEFAULT 'Unpaid',
  `payment_method` varchar(100) DEFAULT NULL,
  `invoice_no` varchar(100) DEFAULT NULL,
  `transaction_id` varchar(100) DEFAULT NULL,
  `paid_amount` double DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `appointments`
--

LOCK TABLES `appointments` WRITE;
/*!40000 ALTER TABLE `appointments` DISABLE KEYS */;
INSERT INTO `appointments` VALUES (1,'mire',NULL,'Dr. Ahmed Ali','2026-09-30 09:00 AM','General Consultation','General Medicine','Waiting',NULL,10,'Paid','Cash','INV-APT-293816178','TXN-APT-293816762',10,'2026-09-24 07:18:13.823');
/*!40000 ALTER TABLE `appointments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `audit_logs`
--

DROP TABLE IF EXISTS `audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `audit_logs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `user_name` varchar(255) NOT NULL,
  `user_role` varchar(50) NOT NULL,
  `action` varchar(100) NOT NULL,
  `entity` varchar(100) NOT NULL,
  `entity_id` varchar(100) DEFAULT NULL,
  `details` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=49 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_logs`
--

LOCK TABLES `audit_logs` WRITE;
/*!40000 ALTER TABLE `audit_logs` DISABLE KEYS */;
INSERT INTO `audit_logs` VALUES (1,'Sarah Johnson','RECEPTIONIST','REGISTER_PATIENT','Patient','1','Registered patient: moah (1), Type: OUTPATIENT','2026-09-24 06:13:03.142'),(2,'Sarah Johnson','RECEPTIONIST','CREATE_PAYMENT','Payment','1','Collected payment of $5.00 (EVC Plus) for moah [INV-REG-383150]','2026-09-24 06:13:03.222'),(3,'Sarah Johnson','RECEPTIONIST','CREATE_PAYMENT','Payment','2','Collected payment of $5.00 (Cash) for moah [INV-CHK-554928]','2026-09-24 06:15:54.985'),(4,'Sarah Johnson','RECEPTIONIST','CHECKIN_QUEUE','QueueVisit','1','Queued patient: moah (A-101) for Dr. Ahmed Ali [Cardiology]','2026-09-24 06:15:55.193'),(5,'Sarah Johnson','RECEPTIONIST','REGISTER_PATIENT','Patient','2','Registered patient: gu (2), Type: OUTPATIENT','2026-09-24 06:19:40.875'),(6,'Sarah Johnson','RECEPTIONIST','CREATE_PAYMENT','Payment','3','Collected payment of $5.00 (EVC Plus) for gu [INV-REG-780883]','2026-09-24 06:19:40.940'),(7,'Sarah Johnson','RECEPTIONIST','CHECKIN_QUEUE','QueueVisit','2','Queued patient: gu (A-102) for Dr. Ahmed Ali [Cardiology]','2026-09-24 06:23:29.365'),(8,'Sarah Johnson','RECEPTIONIST','REGISTER_PATIENT','Patient','3','Registered patient: hy (3), Type: OUTPATIENT','2026-09-24 06:25:28.148'),(9,'Sarah Johnson','RECEPTIONIST','CREATE_PAYMENT','Payment','4','Collected payment of $5.00 (EVC Plus) for hy [INV-REG-128172]','2026-09-24 06:25:28.295'),(10,'Sarah Johnson','RECEPTIONIST','CHECKIN_QUEUE','QueueVisit','3','Queued patient: hy (A-103) for Dr. Ahmed Ali [Cardiology]','2026-09-24 06:25:30.296'),(11,'Sarah Johnson','RECEPTIONIST','REGISTER_PATIENT','Patient','4','Registered patient: mohamed ali (4), Type: OUTPATIENT','2026-09-24 06:43:25.076'),(12,'Sarah Johnson','RECEPTIONIST','CREATE_PAYMENT','Payment','5','Collected payment of $5.00 (EVC Plus) for mohamed ali [INV-REG-205086]','2026-09-24 06:43:25.136'),(13,'Sarah Johnson','RECEPTIONIST','UPDATE_PATIENT','Patient','4','Patient 4 (mohamed ali) classification updated to OUTPATIENT','2026-09-24 06:43:35.232'),(14,'Sarah Johnson','RECEPTIONIST','CHECKIN_QUEUE','QueueVisit','4','Queued patient: mohamed ali (Queue No #4) for Dr. Ahmed Ali [Cardiology]','2026-09-24 07:08:49.688'),(15,'Sarah Johnson','RECEPTIONIST','REGISTER_PATIENT','Patient','5','Registered patient: moha (5), Type: OUTPATIENT','2026-09-24 07:14:42.986'),(16,'Sarah Johnson','RECEPTIONIST','CREATE_PAYMENT','Payment','6','Collected payment of $5.00 (EVC Plus) for moha [INV-REG-082993]','2026-09-24 07:14:43.056'),(17,'Sarah Johnson','RECEPTIONIST','CHECKIN_QUEUE','QueueVisit','5','Queued patient: moha (Queue No #5) for Unassigned [General OPD]','2026-09-24 07:14:48.760'),(18,'Sarah Johnson','RECEPTIONIST','REGISTER_PATIENT','Patient','6','Registered patient: mire (6), Type: OUTPATIENT','2026-09-24 07:15:52.761'),(19,'Sarah Johnson','RECEPTIONIST','CREATE_PAYMENT','Payment','7','Collected payment of $5.00 (EVC Plus) for mire [INV-REG-152766]','2026-09-24 07:15:52.818'),(20,'Sarah Johnson','RECEPTIONIST','REGISTER_PATIENT','Patient','7','Registered patient: hure mire (7), Type: OUTPATIENT','2026-09-24 07:16:19.081'),(21,'Sarah Johnson','RECEPTIONIST','CREATE_PAYMENT','Payment','8','Collected payment of $5.00 (EVC Plus) for hure mire [INV-REG-179087]','2026-09-24 07:16:19.183'),(22,'Sarah Johnson','RECEPTIONIST','CHECKIN_QUEUE','QueueVisit','6','Queued patient: hure mire (Queue No #7) for Unassigned [General OPD]','2026-09-24 07:16:22.418'),(23,'Sarah Johnson','RECEPTIONIST','BOOK_APPOINTMENT','Appointment','1','Booked appointment for mire with Dr. Ahmed Ali at 2026-09-30 09:00 AM (Fee: $10.00, Status: Paid)','2026-09-24 07:18:13.845'),(24,'Dr. Ahmed Ali','DOCTOR','CALL_QUEUE','QueueVisit','1','Called patient: moah (Token #A-101)','2026-09-24 08:45:16.554'),(25,'Dr. Ahmed Ali','DOCTOR','STATUS_CHANGE_QUEUE','QueueVisit','1','Queue token #A-101 status changed from Called to In Room','2026-09-24 08:45:21.620'),(26,'Dr. Ahmed Ali','DOCTOR','STATUS_CHANGE_QUEUE','QueueVisit','1','Queue token #A-101 status changed from In Room to In Room','2026-09-24 08:45:31.962'),(27,'Dr. Ahmed Ali','DOCTOR','STATUS_CHANGE_QUEUE','QueueVisit','1','Queue token #A-101 status changed from In Room to In Room','2026-09-24 08:45:54.820'),(28,'Dr. Ahmed Ali','DOCTOR','STATUS_CHANGE_QUEUE','QueueVisit','1','Queue token #A-101 status changed from In Room to Completed','2026-09-24 08:45:56.781'),(29,'Dr. Ahmed Ali','DOCTOR','STATUS_CHANGE_QUEUE','QueueVisit','1','Queue token #A-101 status changed from Completed to Completed','2026-09-24 08:45:56.897'),(30,'Dr. Ahmed Ali','DOCTOR','UPDATE_PATIENT','Patient','1','Patient 1 (moah) classification updated to OUTPATIENT','2026-09-24 08:45:58.084'),(31,'Dr. Ahmed Ali','DOCTOR','CALL_QUEUE','QueueVisit','2','Called patient: gu (Token #A-102)','2026-09-24 08:49:29.172'),(32,'Dr. Ahmed Ali','DOCTOR','STATUS_CHANGE_QUEUE','QueueVisit','2','Queue token #A-102 status changed from Called to In Room','2026-09-24 08:49:41.062'),(33,'Dr. Ahmed Ali','DOCTOR','STATUS_CHANGE_QUEUE','QueueVisit','2','Queue token #A-102 status changed from In Room to In Room','2026-09-24 08:50:18.430'),(34,'Dr. Ahmed Ali','DOCTOR','STATUS_CHANGE_QUEUE','QueueVisit','2','Queue token #A-102 status changed from In Room to In Room','2026-09-24 08:50:32.165'),(35,'Dr. Ahmed Ali','DOCTOR','STATUS_CHANGE_QUEUE','QueueVisit','2','Queue token #A-102 status changed from In Room to In Progress','2026-09-24 08:50:41.789'),(36,'Dr. Ahmed Ali','DOCTOR','STATUS_CHANGE_QUEUE','QueueVisit','2','Queue token #A-102 status changed from In Progress to In Progress','2026-09-24 08:50:41.903'),(37,'Dr. Ahmed Ali','DOCTOR','UPDATE_PATIENT','Patient','2','Patient 2 (gu) classification updated to OUTPATIENT','2026-09-24 08:50:42.768'),(38,'Sarah Johnson','RECEPTIONIST','CALCULATE_DIAGNOSTIC_TOTAL','DIAGNOSTICS','2','Calculated total diagnostic fee: Lab: $38.00, Radiology: $35.00, Grand Total: $73.00 for gu. Status: Calculated (Unpaid).','2026-09-24 08:54:59.131'),(39,'Sarah Johnson','RECEPTIONIST','CREATE_PAYMENT','Payment','10','Collected payment of $73.00 (Cash) for gu [INV-DIAG-107954]','2026-09-24 08:55:11.219'),(40,'Sarah Johnson','RECEPTIONIST','APPROVE_UNIFIED_DIAGNOSTIC_PAYMENT','PAYMENT','INV-DIAG-107954','Approved Diagnostic Payment: Invoice INV-DIAG-107954, Receipt REC-107954, Grand Total: $73.00 (Lab: $38.00, Rad: $35.00) for gu. Dispatched to Lab and Radiology.','2026-09-24 08:55:11.797'),(41,'Dr. Ahmed Ali','DOCTOR','STATUS_CHANGE_QUEUE','QueueVisit','2','Queue token #A-102 status changed from In Progress to Completed','2026-09-24 09:01:38.458'),(42,'Dr. Ahmed Ali','DOCTOR','UPDATE_PATIENT','Patient','2','Patient 2 (gu) classification updated to OUTPATIENT','2026-09-24 09:01:39.592'),(43,'Sarah Johnson','RECEPTIONIST','REGISTER_PATIENT','Patient','8','Registered patient: kiroole biyoole (8), Type: OUTPATIENT','2026-09-24 10:47:31.293'),(44,'Sarah Johnson','RECEPTIONIST','CREATE_PAYMENT','Payment','12','Collected payment of $5.00 (EVC Plus) for kiroole biyoole [INV-REG-851306]','2026-09-24 10:47:31.363'),(45,'Sarah Johnson','RECEPTIONIST','CHECKIN_QUEUE','QueueVisit','7','Queued patient: kiroole biyoole (Queue No #8) for Unassigned [General OPD]','2026-09-24 10:47:37.349'),(46,'System Administrator','ADMIN','CREATE_EXPENSE','Expense','1','Admin recorded Water expense #EXP-802340-417 for $5.00 (Paid) paid to \"h\"','2026-09-24 11:03:22.411'),(47,'System Administrator','ADMIN','UPDATE_STAFF_BASE_SALARY','User','5','Updated base salary for Fatima Warsame (ID: 5) from $0.00 to $12.00.','2026-09-24 11:04:33.522'),(48,'System Administrator','ADMIN','PAY_STAFF_SALARY','Expense','2','Admin paid September 2026 Salary to Fatima Warsame: $12.00 from Cash. Txn: #TXN-SAL-2-3872','2026-09-24 11:04:43.903');
/*!40000 ALTER TABLE `audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bed_transfers`
--

DROP TABLE IF EXISTS `bed_transfers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `bed_transfers` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_id` varchar(50) NOT NULL,
  `patient_name` varchar(255) NOT NULL,
  `admission_id` varchar(50) DEFAULT NULL,
  `from_ward` varchar(100) NOT NULL,
  `from_room` varchar(50) DEFAULT NULL,
  `from_bed` varchar(50) NOT NULL,
  `to_ward` varchar(100) NOT NULL,
  `to_room` varchar(50) DEFAULT NULL,
  `to_bed` varchar(50) NOT NULL,
  `reason` text DEFAULT NULL,
  `transferred_by` varchar(255) DEFAULT NULL,
  `transfer_date` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `bed_transfers_patient_id_idx` (`patient_id`),
  KEY `bed_transfers_admission_id_idx` (`admission_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bed_transfers`
--

LOCK TABLES `bed_transfers` WRITE;
/*!40000 ALTER TABLE `bed_transfers` DISABLE KEYS */;
/*!40000 ALTER TABLE `bed_transfers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `call_logs`
--

DROP TABLE IF EXISTS `call_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `call_logs` (
  `id` varchar(191) NOT NULL,
  `conversation_id` varchar(100) NOT NULL,
  `caller_id` int(11) NOT NULL,
  `caller_name` varchar(255) NOT NULL,
  `caller_role` varchar(50) DEFAULT NULL,
  `caller_dept` varchar(100) DEFAULT NULL,
  `receiver_id` int(11) DEFAULT NULL,
  `receiver_name` varchar(255) DEFAULT NULL,
  `receiver_role` varchar(50) DEFAULT NULL,
  `call_type` varchar(20) NOT NULL DEFAULT 'VOICE',
  `status` varchar(50) NOT NULL DEFAULT 'CALLING',
  `started_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `connected_at` datetime(3) DEFAULT NULL,
  `ended_at` datetime(3) DEFAULT NULL,
  `duration_seconds` int(11) NOT NULL DEFAULT 0,
  `offer_sdp` longtext DEFAULT NULL,
  `answer_sdp` longtext DEFAULT NULL,
  `ice_candidates` longtext DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `call_logs_conversation_id_idx` (`conversation_id`),
  KEY `call_logs_caller_id_idx` (`caller_id`),
  KEY `call_logs_receiver_id_idx` (`receiver_id`),
  KEY `call_logs_status_idx` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `call_logs`
--

LOCK TABLES `call_logs` WRITE;
/*!40000 ALTER TABLE `call_logs` DISABLE KEYS */;
/*!40000 ALTER TABLE `call_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `chat_groups`
--

DROP TABLE IF EXISTS `chat_groups`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `chat_groups` (
  `id` varchar(191) NOT NULL,
  `name` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `avatar_url` varchar(500) DEFAULT NULL,
  `created_by` int(11) NOT NULL,
  `creator_name` varchar(255) NOT NULL,
  `members_json` longtext NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `chat_groups_created_by_idx` (`created_by`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `chat_groups`
--

LOCK TABLES `chat_groups` WRITE;
/*!40000 ALTER TABLE `chat_groups` DISABLE KEYS */;
/*!40000 ALTER TABLE `chat_groups` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `chat_messages`
--

DROP TABLE IF EXISTS `chat_messages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `chat_messages` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `sender_id` int(11) DEFAULT NULL,
  `sender_name` varchar(255) NOT NULL,
  `sender_role` varchar(50) NOT NULL,
  `sender_dept` varchar(100) DEFAULT NULL,
  `target_dept` varchar(100) NOT NULL,
  `recipient_id` int(11) DEFAULT NULL,
  `recipient_name` varchar(255) DEFAULT NULL,
  `recipient_role` varchar(50) DEFAULT NULL,
  `conversation_id` varchar(100) DEFAULT NULL,
  `msg_type` varchar(50) NOT NULL DEFAULT 'DEPARTMENT',
  `patient_id` varchar(50) DEFAULT NULL,
  `patient_name` varchar(255) DEFAULT NULL,
  `message` text NOT NULL,
  `is_urgent` tinyint(1) NOT NULL DEFAULT 0,
  `status` varchar(50) NOT NULL DEFAULT 'SENT',
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `read_at` datetime(3) DEFAULT NULL,
  `attachment_url` longtext DEFAULT NULL,
  `attachment_name` varchar(255) DEFAULT NULL,
  `attachment_type` varchar(100) DEFAULT NULL,
  `attachment_size` varchar(50) DEFAULT NULL,
  `reply_to_id` int(11) DEFAULT NULL,
  `reply_to_snippet` varchar(255) DEFAULT NULL,
  `reply_to_sender` varchar(255) DEFAULT NULL,
  `reactions_json` text DEFAULT NULL,
  `call_id` varchar(100) DEFAULT NULL,
  `delivered_at` datetime(3) DEFAULT NULL,
  `deleted_for_everyone` tinyint(1) NOT NULL DEFAULT 0,
  `deleted_by_users` longtext DEFAULT NULL,
  `is_forwarded` tinyint(1) NOT NULL DEFAULT 0,
  `is_edited` tinyint(1) NOT NULL DEFAULT 0,
  `edited_at` datetime(3) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `chat_messages_target_dept_idx` (`target_dept`),
  KEY `chat_messages_sender_dept_idx` (`sender_dept`),
  KEY `chat_messages_conversation_id_idx` (`conversation_id`),
  KEY `chat_messages_recipient_id_idx` (`recipient_id`),
  KEY `chat_messages_sender_id_idx` (`sender_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `chat_messages`
--

LOCK TABLES `chat_messages` WRITE;
/*!40000 ALTER TABLE `chat_messages` DISABLE KEYS */;
/*!40000 ALTER TABLE `chat_messages` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `conversation_preferences`
--

DROP TABLE IF EXISTS `conversation_preferences`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `conversation_preferences` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `conversation_id` varchar(100) NOT NULL,
  `user_id` int(11) NOT NULL,
  `is_pinned` tinyint(1) NOT NULL DEFAULT 0,
  `is_archived` tinyint(1) NOT NULL DEFAULT 0,
  `is_muted` tinyint(1) NOT NULL DEFAULT 0,
  `mute_until` datetime(3) DEFAULT NULL,
  `draft_text` text DEFAULT NULL,
  `last_read_message_id` int(11) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `conversation_preferences_conversation_id_user_id_key` (`conversation_id`,`user_id`),
  KEY `conversation_preferences_user_id_idx` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `conversation_preferences`
--

LOCK TABLES `conversation_preferences` WRITE;
/*!40000 ALTER TABLE `conversation_preferences` DISABLE KEYS */;
/*!40000 ALTER TABLE `conversation_preferences` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `dispensing_records`
--

DROP TABLE IF EXISTS `dispensing_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `dispensing_records` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `dispense_id` varchar(50) NOT NULL,
  `prescription_id` varchar(50) DEFAULT NULL,
  `patient_id` varchar(50) NOT NULL,
  `patient_name` varchar(255) NOT NULL,
  `doctor_name` varchar(255) NOT NULL,
  `medicine_name` varchar(255) NOT NULL,
  `dosage` varchar(100) DEFAULT NULL,
  `batch_number` varchar(100) NOT NULL,
  `quantity` int(11) NOT NULL,
  `pharmacist_name` varchar(255) NOT NULL,
  `reception_staff` varchar(255) DEFAULT NULL,
  `dispensed_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `status` varchar(50) NOT NULL DEFAULT 'Completed',
  PRIMARY KEY (`id`),
  UNIQUE KEY `dispensing_records_dispense_id_key` (`dispense_id`),
  KEY `dispensing_records_patient_id_idx` (`patient_id`),
  KEY `dispensing_records_prescription_id_idx` (`prescription_id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `dispensing_records`
--

LOCK TABLES `dispensing_records` WRITE;
/*!40000 ALTER TABLE `dispensing_records` DISABLE KEYS */;
INSERT INTO `dispensing_records` VALUES (1,'DSP-263199','RX-10025','2','gu','Dr. Ahmed Ali','Amoxicillin + Clavulanic Acid 625mg','1 Tablet','BAT-2026-01',9,'Fatima Warsame','Sarah Johnson','2026-09-24 10:54:23.199','Partial'),(2,'DSP-429558','RX-10025','2','gu','Dr. Ahmed Ali','Amoxicillin + Clavulanic Acid 625mg','1 Tablet','BAT-2026-01',4,'Fatima Warsame','Sarah Johnson','2026-09-24 10:57:09.558','Completed');
/*!40000 ALTER TABLE `dispensing_records` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `email_verifications`
--

DROP TABLE IF EXISTS `email_verifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `email_verifications` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `email` varchar(255) NOT NULL,
  `token_hash` varchar(255) NOT NULL,
  `expires_at` datetime(3) NOT NULL,
  `is_verified` tinyint(1) NOT NULL DEFAULT 0,
  `is_used` tinyint(1) NOT NULL DEFAULT 0,
  `attempts` int(11) NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `email_verifications_email_idx` (`email`),
  KEY `email_verifications_token_hash_idx` (`token_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `email_verifications`
--

LOCK TABLES `email_verifications` WRITE;
/*!40000 ALTER TABLE `email_verifications` DISABLE KEYS */;
/*!40000 ALTER TABLE `email_verifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `expenses`
--

DROP TABLE IF EXISTS `expenses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `expenses` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `expense_no` varchar(50) NOT NULL,
  `category` varchar(100) NOT NULL,
  `sub_category` varchar(100) DEFAULT NULL,
  `title` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `amount` double NOT NULL,
  `expense_date` datetime(3) NOT NULL,
  `paid_to` varchar(255) NOT NULL,
  `employee_id` int(11) DEFAULT NULL,
  `employee_name` varchar(255) DEFAULT NULL,
  `department` varchar(100) DEFAULT NULL,
  `salary_month` varchar(50) DEFAULT NULL,
  `basic_salary` double DEFAULT 0,
  `allowance` double DEFAULT 0,
  `bonus` double DEFAULT 0,
  `deduction` double DEFAULT 0,
  `net_salary` double DEFAULT 0,
  `payment_method` varchar(50) NOT NULL DEFAULT 'Cash',
  `payment_status` varchar(50) NOT NULL DEFAULT 'Paid',
  `payment_date` datetime(3) DEFAULT NULL,
  `reference_no` varchar(100) DEFAULT NULL,
  `transaction_id` varchar(100) DEFAULT NULL,
  `payment_id` int(11) DEFAULT NULL,
  `batch_ref` varchar(100) DEFAULT NULL,
  `attachment_url` text DEFAULT NULL,
  `attachment_name` varchar(255) DEFAULT NULL,
  `created_by_id` int(11) DEFAULT NULL,
  `created_by_name` varchar(255) DEFAULT NULL,
  `updated_by_id` int(11) DEFAULT NULL,
  `updated_by_name` varchar(255) DEFAULT NULL,
  `is_void` tinyint(1) NOT NULL DEFAULT 0,
  `void_reason` text DEFAULT NULL,
  `voided_at` datetime(3) DEFAULT NULL,
  `voided_by` varchar(255) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `expenses_expense_no_key` (`expense_no`),
  KEY `expenses_category_idx` (`category`),
  KEY `expenses_sub_category_idx` (`sub_category`),
  KEY `expenses_expense_date_idx` (`expense_date`),
  KEY `expenses_employee_id_idx` (`employee_id`),
  KEY `expenses_payment_status_idx` (`payment_status`),
  KEY `expenses_transaction_id_idx` (`transaction_id`),
  KEY `expenses_payment_id_idx` (`payment_id`),
  KEY `expenses_batch_ref_idx` (`batch_ref`),
  KEY `expenses_created_at_idx` (`created_at`),
  KEY `expenses_is_void_idx` (`is_void`),
  CONSTRAINT `expenses_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `expenses`
--

LOCK TABLES `expenses` WRITE;
/*!40000 ALTER TABLE `expenses` DISABLE KEYS */;
INSERT INTO `expenses` VALUES (1,'EXP-802340-417','Water',NULL,'water',NULL,5,'2026-09-24 00:00:00.000','h',NULL,NULL,NULL,NULL,0,0,0,0,0,'Cash','Paid','2026-09-24 00:00:00.000',NULL,'TXN-EXP-1-2361',13,NULL,NULL,NULL,1,'System Administrator',NULL,NULL,0,NULL,NULL,NULL,'2026-09-24 11:03:22.346','2026-09-24 11:03:22.404'),(2,'EXP-SAL-883858-817','Staff Salaries',NULL,'September 2026 Salary - Fatima Warsame','Staff Salary for September 2026 - Fatima Warsame',12,'2026-09-24 00:00:00.000','Fatima Warsame',5,'Fatima Warsame','Pharmacy','September 2026',12,0,0,0,12,'Cash','Paid','2026-09-24 00:00:00.000','SAL-September2026-5-9616','TXN-SAL-2-3872',14,NULL,NULL,NULL,1,'System Administrator',NULL,NULL,0,NULL,NULL,NULL,'2026-09-24 11:04:43.860','2026-09-24 11:04:43.885');
/*!40000 ALTER TABLE `expenses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `finance_transactions`
--

DROP TABLE IF EXISTS `finance_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `finance_transactions` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `transaction_no` varchar(100) NOT NULL,
  `patient_id` varchar(100) DEFAULT NULL,
  `patient_name` varchar(255) NOT NULL,
  `type` varchar(50) NOT NULL,
  `action_performed` varchar(255) NOT NULL,
  `reference_no` varchar(100) DEFAULT NULL,
  `debit` double NOT NULL DEFAULT 0,
  `credit` double NOT NULL DEFAULT 0,
  `net_amount` double NOT NULL DEFAULT 0,
  `payment_method` varchar(50) DEFAULT NULL,
  `staff_id` int(11) DEFAULT NULL,
  `staff_name` varchar(255) NOT NULL,
  `staff_role` varchar(50) NOT NULL,
  `notes` text DEFAULT NULL,
  `department` varchar(100) DEFAULT 'General',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `finance_transactions_transaction_no_key` (`transaction_no`),
  KEY `finance_transactions_patient_id_idx` (`patient_id`),
  KEY `finance_transactions_type_idx` (`type`),
  KEY `finance_transactions_created_at_idx` (`created_at`),
  KEY `finance_transactions_staff_id_idx` (`staff_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `finance_transactions`
--

LOCK TABLES `finance_transactions` WRITE;
/*!40000 ALTER TABLE `finance_transactions` DISABLE KEYS */;
INSERT INTO `finance_transactions` VALUES (1,'TXN-APT-293816762','PAT-APT-1','mire','PAYMENT_RECEIVED','Appointment Fee Paid (Dr. Ahmed Ali - $10.00)','INV-APT-293816178',10,0,10,'Cash',NULL,'Sarah Johnson','RECEPTIONIST','Appointment #1 fee of $10.00 (Paid)','General Medicine','2026-09-24 07:18:13.841','2026-09-24 07:18:13.841'),(2,'TXN-EXP-1-2361',NULL,'h','EXPENSE_PAYMENT','Expense Paid: water (Water) - $5.00','EXP-802340-417',0,5,-5,'Cash',1,'System Administrator','ADMIN','Paid to h. Expense #EXP-802340-417.','Administration','2026-09-24 11:03:22.364','2026-09-24 11:03:22.364'),(3,'TXN-SAL-2-3872','EMP-5','Fatima Warsame','Staff Salary','Staff Salary Paid to Fatima Warsame (September 2026) - $12.00','SAL-September2026-5-9616',0,12,-12,'Cash',1,'System Administrator','ADMIN','Staff Salary disbursement for September 2026. Paid from Cash. Ref: SAL-September2026-5-9616','Pharmacy','2026-09-24 11:04:43.874','2026-09-24 11:04:43.874');
/*!40000 ALTER TABLE `finance_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `fluid_balances`
--

DROP TABLE IF EXISTS `fluid_balances`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `fluid_balances` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_id` varchar(50) NOT NULL,
  `admission_id` varchar(50) DEFAULT NULL,
  `record_date` varchar(100) NOT NULL,
  `record_time` varchar(100) NOT NULL,
  `nurse_id` int(11) DEFAULT NULL,
  `nurse_name` varchar(255) NOT NULL,
  `oral_in` int(11) NOT NULL DEFAULT 0,
  `iv_in` int(11) NOT NULL DEFAULT 0,
  `blood_in` int(11) NOT NULL DEFAULT 0,
  `other_in` int(11) NOT NULL DEFAULT 0,
  `total_intake` int(11) NOT NULL DEFAULT 0,
  `urine_out` int(11) NOT NULL DEFAULT 0,
  `vomit_out` int(11) NOT NULL DEFAULT 0,
  `drain_out` int(11) NOT NULL DEFAULT 0,
  `stool_out` int(11) NOT NULL DEFAULT 0,
  `other_out` int(11) NOT NULL DEFAULT 0,
  `total_output` int(11) NOT NULL DEFAULT 0,
  `fluid_balance` int(11) NOT NULL DEFAULT 0,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `fluid_balances_patient_id_idx` (`patient_id`),
  KEY `fluid_balances_admission_id_idx` (`admission_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `fluid_balances`
--

LOCK TABLES `fluid_balances` WRITE;
/*!40000 ALTER TABLE `fluid_balances` DISABLE KEYS */;
/*!40000 ALTER TABLE `fluid_balances` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `incident_reports`
--

DROP TABLE IF EXISTS `incident_reports`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `incident_reports` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_id` varchar(50) DEFAULT NULL,
  `patient_name` varchar(255) DEFAULT NULL,
  `admission_id` varchar(50) DEFAULT NULL,
  `incident_type` varchar(100) NOT NULL,
  `incident_date` varchar(100) NOT NULL,
  `incident_time` varchar(100) NOT NULL,
  `location` varchar(255) NOT NULL,
  `description` text NOT NULL,
  `immediate_action` text NOT NULL,
  `nurse_id` int(11) DEFAULT NULL,
  `nurse_name` varchar(255) NOT NULL,
  `supervisor_notified` tinyint(1) NOT NULL DEFAULT 1,
  `supervisor_name` varchar(255) DEFAULT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'REPORTED',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `incident_reports_incident_type_idx` (`incident_type`),
  KEY `incident_reports_status_idx` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `incident_reports`
--

LOCK TABLES `incident_reports` WRITE;
/*!40000 ALTER TABLE `incident_reports` DISABLE KEYS */;
/*!40000 ALTER TABLE `incident_reports` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_categories`
--

DROP TABLE IF EXISTS `inventory_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_categories` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `color` varchar(20) DEFAULT '#0091EA',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_categories`
--

LOCK TABLES `inventory_categories` WRITE;
/*!40000 ALTER TABLE `inventory_categories` DISABLE KEYS */;
INSERT INTO `inventory_categories` VALUES (1,'Medicines','All pharmaceutical drugs, antibiotics, IV infusions','#0091EA','2026-09-21 21:22:32.545','2026-09-21 21:22:32.545'),(2,'Surgical Supplies','Surgical sutures, blades, drapes, and tools','#7C3AED','2026-09-21 21:22:32.545','2026-09-21 21:22:32.545'),(3,'Laboratory Supplies','Analyzer reagents, collection tubes, slides','#059669','2026-09-21 21:22:32.545','2026-09-21 21:22:32.545'),(4,'Medical Equipment','Diagnostic, patient monitors, infusion pumps','#D97706','2026-09-21 21:22:32.545','2026-09-21 21:22:32.545'),(5,'PPE','Masks, gloves, isolation gowns, face shields','#DC2626','2026-09-21 21:22:32.545','2026-09-21 21:22:32.545'),(6,'Cleaning Supplies','Hospital grade sanitizers, biocides, detergents','#4B5563','2026-09-21 21:22:32.545','2026-09-21 21:22:32.545');
/*!40000 ALTER TABLE `inventory_categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_items`
--

DROP TABLE IF EXISTS `inventory_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `item_code` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `category_id` int(11) DEFAULT NULL,
  `category_name` varchar(100) NOT NULL DEFAULT 'Other',
  `item_type` varchar(50) NOT NULL DEFAULT 'Other',
  `description` text DEFAULT NULL,
  `unit` varchar(50) NOT NULL DEFAULT 'Units',
  `quantity` double NOT NULL DEFAULT 0,
  `min_stock` double NOT NULL DEFAULT 0,
  `reorder_level` double DEFAULT 10,
  `purchase_price` double NOT NULL DEFAULT 0,
  `selling_price` double DEFAULT 0,
  `supplier_id` int(11) DEFAULT NULL,
  `supplier_name` varchar(255) DEFAULT NULL,
  `batch_number` varchar(100) DEFAULT NULL,
  `mfg_date` varchar(30) DEFAULT NULL,
  `expiry_date` varchar(30) DEFAULT NULL,
  `location` varchar(255) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'In Stock',
  `generic_name` varchar(255) DEFAULT NULL,
  `brand` varchar(100) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `inventory_items_item_code_key` (`item_code`),
  KEY `inventory_items_category_id_idx` (`category_id`),
  KEY `inventory_items_supplier_id_idx` (`supplier_id`),
  KEY `inventory_items_status_idx` (`status`),
  KEY `inventory_items_item_type_idx` (`item_type`),
  CONSTRAINT `inventory_items_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `inventory_categories` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `inventory_items_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `inventory_suppliers` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=31 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_items`
--

LOCK TABLES `inventory_items` WRITE;
/*!40000 ALTER TABLE `inventory_items` DISABLE KEYS */;
INSERT INTO `inventory_items` VALUES (1,'MED-001','Amoxicillin + Clavulanic Acid 625mg',NULL,'Antibiotics','Medicine','Co-Amoxiclav (625mg)','Boxes',150,30,40,1.5,3.5,NULL,'MedPharma Ltd','BAT-2026-01',NULL,'2028-06-30','Shelf A-2','In Stock','Co-Amoxiclav','Augmentin','2026-09-23 11:50:54.926','2026-09-23 11:50:54.926'),(2,'MED-002','Ceftriaxone 1g Injection Vial',NULL,'Antibiotics','Medicine','Ceftriaxone Sodium (1g)','Vials',80,20,30,3,6,NULL,'MedPharma Ltd','BAT-2026-02',NULL,'2027-12-15','Shelf A-3','In Stock','Ceftriaxone Sodium','Rocephin','2026-09-23 11:50:55.012','2026-09-23 11:50:55.012'),(3,'MED-003','Azithromycin 500mg',NULL,'Antibiotics','Medicine','Azithromycin (500mg)','Boxes',120,25,35,1.2,3,NULL,'MedPharma Ltd','BAT-2026-03',NULL,'2028-04-20','Shelf A-4','In Stock','Azithromycin','Zithromax','2026-09-23 11:50:55.070','2026-09-23 11:50:55.070'),(4,'MED-004','Ciprofloxacin 500mg',NULL,'Antibiotics','Medicine','Ciprofloxacin HCl (500mg)','Boxes',140,30,40,0.8,2,NULL,'Apex Medical Corp','BAT-2026-04',NULL,'2028-08-10','Shelf A-5','In Stock','Ciprofloxacin HCl','Cipro','2026-09-23 11:50:55.141','2026-09-23 11:50:55.141'),(5,'MED-005','Metronidazole 400mg',NULL,'Antibiotics','Medicine','Metronidazole (400mg)','Boxes',200,40,50,0.4,1.2,NULL,'Apex Medical Corp','BAT-2026-05',NULL,'2028-09-15','Shelf A-6','In Stock','Metronidazole','Flagyl','2026-09-23 11:50:55.201','2026-09-23 11:50:55.201'),(6,'MED-006','Doxycycline 100mg',NULL,'Antibiotics','Medicine','Doxycycline Hyclate (100mg)','Boxes',110,25,35,0.6,1.8,NULL,'MedPharma Ltd','BAT-2026-06',NULL,'2028-03-25','Shelf B-1','In Stock','Doxycycline Hyclate','Vibramycin','2026-09-23 11:50:55.261','2026-09-23 11:50:55.261'),(7,'MED-007','Paracetamol 500mg',NULL,'Analgesics','Medicine','Acetaminophen (500mg)','Boxes',500,100,110,0.15,0.5,NULL,'Apex Medical Corp','BAT-2026-07',NULL,'2029-01-01','Shelf B-2','In Stock','Acetaminophen','Panadol','2026-09-23 11:50:55.313','2026-09-23 11:50:55.313'),(8,'MED-008','Paracetamol IV Infusion 1000mg/100ml',NULL,'Analgesics','Medicine','Acetaminophen IV (1000mg/100ml)','Bottles',90,20,30,2.5,5,NULL,'MedPharma Ltd','BAT-2026-08',NULL,'2027-11-30','Shelf B-3','In Stock','Acetaminophen IV','Perfalgan','2026-09-23 11:50:55.364','2026-09-23 11:50:55.364'),(9,'MED-009','Ibuprofen 400mg',NULL,'NSAIDs','Medicine','Ibuprofen (400mg)','Boxes',250,50,60,0.3,1,NULL,'Apex Medical Corp','BAT-2026-09',NULL,'2028-10-15','Shelf B-4','In Stock','Ibuprofen','Brufen','2026-09-23 11:50:55.416','2026-09-23 11:50:55.416'),(10,'MED-010','Diclofenac Sodium 50mg',NULL,'NSAIDs','Medicine','Diclofenac Sodium (50mg)','Boxes',180,40,50,0.35,1.2,NULL,'Apex Medical Corp','BAT-2026-10',NULL,'2028-07-20','Shelf B-5','In Stock','Diclofenac Sodium','Voltaren','2026-09-23 11:50:55.469','2026-09-23 11:50:55.469'),(11,'MED-011','Tramadol HCl 50mg',NULL,'Analgesics','Medicine','Tramadol Hydrochloride (50mg)','Boxes',95,20,30,0.8,2.5,NULL,'MedPharma Ltd','BAT-2026-11',NULL,'2027-09-10','Shelf B-6','In Stock','Tramadol Hydrochloride','Ultram','2026-09-23 11:50:55.659','2026-09-23 11:50:55.659'),(12,'MED-012','Omeprazole 20mg',NULL,'Gastrointestinal','Medicine','Omeprazole (20mg)','Boxes',220,50,60,0.5,1.5,NULL,'Apex Medical Corp','BAT-2026-12',NULL,'2028-11-05','Shelf C-1','In Stock','Omeprazole','Losec','2026-09-23 11:50:55.710','2026-09-23 11:50:55.710'),(13,'MED-013','Pantoprazole 40mg',NULL,'Gastrointestinal','Medicine','Pantoprazole Sodium (40mg)','Boxes',160,35,45,0.7,2,NULL,'MedPharma Ltd','BAT-2026-13',NULL,'2028-05-18','Shelf C-2','In Stock','Pantoprazole Sodium','Controloc','2026-09-23 11:50:55.761','2026-09-23 11:50:55.761'),(14,'MED-014','Antacid Oral Suspension 200ml',NULL,'Gastrointestinal','Medicine','Magaldrate + Simethicone (200ml)','Bottles',65,15,25,1.8,4,NULL,'MedPharma Ltd','BAT-2026-14',NULL,'2027-10-01','Shelf C-3','In Stock','Magaldrate + Simethicone','Mucaine','2026-09-23 11:50:55.813','2026-09-23 11:50:55.813'),(15,'MED-015','Amlodipine 5mg',NULL,'Cardiovascular','Medicine','Amlodipine Besylate (5mg)','Boxes',180,40,50,0.4,1.5,NULL,'MedPharma Ltd','BAT-2026-15',NULL,'2028-12-31','Shelf C-4','In Stock','Amlodipine Besylate','Norvasc','2026-09-23 11:50:55.909','2026-09-23 11:50:55.909'),(16,'MED-016','Lisinopril 10mg',NULL,'Cardiovascular','Medicine','Lisinopril (10mg)','Boxes',150,30,40,0.5,1.8,NULL,'MedPharma Ltd','BAT-2026-16',NULL,'2028-08-15','Shelf C-5','In Stock','Lisinopril','Zestril','2026-09-23 11:50:56.063','2026-09-23 11:50:56.063'),(17,'MED-017','Losartan Potassium 50mg',NULL,'Cardiovascular','Medicine','Losartan (50mg)','Boxes',170,35,45,0.6,2,NULL,'Apex Medical Corp','BAT-2026-17',NULL,'2028-11-20','Shelf C-6','In Stock','Losartan','Cozaar','2026-09-23 11:50:56.115','2026-09-23 11:50:56.115'),(18,'MED-018','Atenolol 50mg',NULL,'Cardiovascular','Medicine','Atenolol (50mg)','Boxes',130,30,40,0.45,1.6,NULL,'MedPharma Ltd','BAT-2026-18',NULL,'2028-04-10','Shelf D-1','In Stock','Atenolol','Tenormin','2026-09-23 11:50:56.168','2026-09-23 11:50:56.168'),(19,'MED-019','Atorvastatin 20mg',NULL,'Cardiovascular','Medicine','Atorvastatin Calcium (20mg)','Boxes',160,35,45,0.8,2.5,NULL,'MedPharma Ltd','BAT-2026-19',NULL,'2028-10-25','Shelf D-2','In Stock','Atorvastatin Calcium','Lipitor','2026-09-23 11:50:56.220','2026-09-23 11:50:56.220'),(20,'MED-020','Metformin HCl 500mg',NULL,'Antidiabetics','Medicine','Metformin Hydrochloride (500mg)','Boxes',300,60,70,0.35,1.2,NULL,'Apex Medical Corp','BAT-2026-20',NULL,'2029-02-15','Shelf D-3','In Stock','Metformin Hydrochloride','Glucophage','2026-09-23 11:50:56.271','2026-09-23 11:50:56.271'),(21,'MED-021','Glibenclamide 5mg',NULL,'Antidiabetics','Medicine','Glibenclamide (5mg)','Boxes',140,30,40,0.25,0.9,NULL,'Apex Medical Corp','BAT-2026-21',NULL,'2028-06-12','Shelf D-4','In Stock','Glibenclamide','Daonil','2026-09-23 11:50:56.320','2026-09-23 11:50:56.320'),(22,'MED-022','Insulin Regular 100 IU/ml',NULL,'Antidiabetics','Medicine','Human Soluble Insulin (100IU/ml)','Vials',45,15,25,8,15,NULL,'MedPharma Ltd','BAT-2026-22',NULL,'2027-08-20','Shelf D-5','In Stock','Human Soluble Insulin','Actrapid','2026-09-23 11:50:56.384','2026-09-23 11:50:56.384'),(23,'MED-023','Salbutamol Inhaler 100mcg',NULL,'Respiratory','Medicine','Albuterol Sulfate (100mcg)','Bottles',55,15,25,3.5,7.5,NULL,'MedPharma Ltd','BAT-2026-23',NULL,'2028-01-30','Shelf D-6','In Stock','Albuterol Sulfate','Ventolin','2026-09-23 11:50:56.435','2026-09-23 11:50:56.435'),(24,'MED-024','Cetirizine HCl 10mg',NULL,'Antihistamines','Medicine','Cetirizine Hydrochloride (10mg)','Boxes',240,50,60,0.2,0.8,NULL,'Apex Medical Corp','BAT-2026-24',NULL,'2029-03-10','Shelf E-1','In Stock','Cetirizine Hydrochloride','Zyrtec','2026-09-23 11:50:56.485','2026-09-23 11:50:56.485'),(25,'MED-025','Loratadine 10mg',NULL,'Antihistamines','Medicine','Loratadine (10mg)','Boxes',190,40,50,0.3,1,NULL,'Apex Medical Corp','BAT-2026-25',NULL,'2028-12-10','Shelf E-2','In Stock','Loratadine','Claritin','2026-09-23 11:50:56.536','2026-09-23 11:50:56.536'),(26,'MED-026','Prednisolone 5mg',NULL,'Corticosteroids','Medicine','Prednisolone (5mg)','Boxes',160,35,45,0.25,0.9,NULL,'MedPharma Ltd','BAT-2026-26',NULL,'2028-07-05','Shelf E-3','In Stock','Prednisolone','Deltacortril','2026-09-23 11:50:56.587','2026-09-23 11:50:56.587'),(27,'MED-027','Hydrocortisone 100mg Injection',NULL,'Corticosteroids','Medicine','Hydrocortisone Sodium Succinate (100mg)','Vials',50,15,25,2,4.5,NULL,'MedPharma Ltd','BAT-2026-27',NULL,'2027-09-18','Shelf E-4','In Stock','Hydrocortisone Sodium Succinate','Solu-Cortef','2026-09-23 11:50:56.637','2026-09-23 11:50:56.637'),(28,'MED-028','Multivitamin Pediatric Syrup 100ml',NULL,'Supplements','Medicine','Multivitamins & Minerals (100ml)','Bottles',80,20,30,1.5,3.5,NULL,'MedPharma Ltd','BAT-2026-28',NULL,'2028-05-15','Shelf E-5','In Stock','Multivitamins & Minerals','Vi-Daylin','2026-09-23 11:50:56.688','2026-09-23 11:50:56.688'),(29,'MED-029','Oral Rehydration Salts (ORS) Sachet',NULL,'Gastrointestinal','Medicine','Sodium Chloride + Glucose (Sachet 20.5g)','Bottles',400,80,90,0.2,0.6,NULL,'Apex Medical Corp','BAT-2026-29',NULL,'2029-06-30','Shelf E-6','In Stock','Sodium Chloride + Glucose','Hydralyte','2026-09-23 11:50:56.738','2026-09-23 11:50:56.738'),(30,'MED-030','Normal Saline 0.9% 500ml IV',NULL,'IV Fluids','Medicine','Sodium Chloride 0.9% (500ml)','Bottles',180,40,50,1,2.5,NULL,'Apex Medical Corp','BAT-2026-30',NULL,'2028-11-30','Shelf F-1','In Stock','Sodium Chloride 0.9%','Baxter','2026-09-23 11:50:56.788','2026-09-23 11:50:56.788');
/*!40000 ALTER TABLE `inventory_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_purchase_order_items`
--

DROP TABLE IF EXISTS `inventory_purchase_order_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_purchase_order_items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `po_id` varchar(191) NOT NULL,
  `item_id` int(11) DEFAULT NULL,
  `item_name` varchar(255) NOT NULL,
  `category` varchar(100) DEFAULT 'General',
  `quantity_ordered` double NOT NULL DEFAULT 1,
  `quantity_received` double DEFAULT 0,
  `quantity_damaged` double DEFAULT 0,
  `quantity` double NOT NULL DEFAULT 1,
  `unit` varchar(50) NOT NULL,
  `unit_price` double NOT NULL,
  `selling_price` double DEFAULT 0,
  `total` double NOT NULL DEFAULT 0,
  `batch_number` varchar(100) DEFAULT NULL,
  `expiry_date` varchar(30) DEFAULT NULL,
  `status` varchar(50) DEFAULT 'Pending',
  PRIMARY KEY (`id`),
  KEY `inventory_purchase_order_items_po_id_idx` (`po_id`),
  CONSTRAINT `inventory_purchase_order_items_po_id_fkey` FOREIGN KEY (`po_id`) REFERENCES `inventory_purchase_orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_purchase_order_items`
--

LOCK TABLES `inventory_purchase_order_items` WRITE;
/*!40000 ALTER TABLE `inventory_purchase_order_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `inventory_purchase_order_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_purchase_orders`
--

DROP TABLE IF EXISTS `inventory_purchase_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_purchase_orders` (
  `id` varchar(191) NOT NULL,
  `po_number` varchar(50) NOT NULL,
  `invoice_no` varchar(100) DEFAULT NULL,
  `supplier_id` int(11) DEFAULT NULL,
  `supplier_name` varchar(255) NOT NULL,
  `order_date` varchar(30) NOT NULL,
  `expected_delivery` varchar(30) DEFAULT NULL,
  `received_date` varchar(30) DEFAULT NULL,
  `total_amount` double NOT NULL DEFAULT 0,
  `amount_paid` double DEFAULT 0,
  `debt_balance` double DEFAULT 0,
  `payment_method` varchar(50) DEFAULT 'Credit',
  `payment_status` varchar(50) DEFAULT 'UNPAID',
  `due_date` varchar(30) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'Draft',
  `created_by` varchar(255) NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `inventory_purchase_orders_po_number_key` (`po_number`),
  KEY `inventory_purchase_orders_supplier_id_idx` (`supplier_id`),
  KEY `inventory_purchase_orders_status_idx` (`status`),
  KEY `inventory_purchase_orders_payment_status_idx` (`payment_status`),
  CONSTRAINT `inventory_purchase_orders_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `inventory_suppliers` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_purchase_orders`
--

LOCK TABLES `inventory_purchase_orders` WRITE;
/*!40000 ALTER TABLE `inventory_purchase_orders` DISABLE KEYS */;
/*!40000 ALTER TABLE `inventory_purchase_orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_stock_adjustments`
--

DROP TABLE IF EXISTS `inventory_stock_adjustments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_stock_adjustments` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `item_id` int(11) NOT NULL,
  `item_name` varchar(255) NOT NULL,
  `current_qty` double NOT NULL,
  `actual_qty` double NOT NULL,
  `adjustment` double NOT NULL,
  `reason` varchar(255) NOT NULL,
  `adjusted_by` varchar(255) NOT NULL,
  `date` varchar(30) NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `inventory_stock_adjustments_item_id_idx` (`item_id`),
  CONSTRAINT `inventory_stock_adjustments_item_id_fkey` FOREIGN KEY (`item_id`) REFERENCES `inventory_items` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_stock_adjustments`
--

LOCK TABLES `inventory_stock_adjustments` WRITE;
/*!40000 ALTER TABLE `inventory_stock_adjustments` DISABLE KEYS */;
/*!40000 ALTER TABLE `inventory_stock_adjustments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_stock_in`
--

DROP TABLE IF EXISTS `inventory_stock_in`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_stock_in` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `ref_no` varchar(50) NOT NULL,
  `item_id` int(11) NOT NULL,
  `item_name` varchar(255) NOT NULL,
  `quantity` double NOT NULL,
  `unit` varchar(50) NOT NULL,
  `supplier_id` int(11) DEFAULT NULL,
  `supplier_name` varchar(255) DEFAULT NULL,
  `batch_number` varchar(100) DEFAULT NULL,
  `purchase_price` double NOT NULL DEFAULT 0,
  `expiry_date` varchar(30) DEFAULT NULL,
  `location` varchar(255) DEFAULT NULL,
  `received_by` varchar(255) NOT NULL,
  `date_received` varchar(30) NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `inventory_stock_in_item_id_idx` (`item_id`),
  KEY `inventory_stock_in_supplier_id_idx` (`supplier_id`),
  CONSTRAINT `inventory_stock_in_item_id_fkey` FOREIGN KEY (`item_id`) REFERENCES `inventory_items` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `inventory_stock_in_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `inventory_suppliers` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_stock_in`
--

LOCK TABLES `inventory_stock_in` WRITE;
/*!40000 ALTER TABLE `inventory_stock_in` DISABLE KEYS */;
/*!40000 ALTER TABLE `inventory_stock_in` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_stock_out`
--

DROP TABLE IF EXISTS `inventory_stock_out`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_stock_out` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `ref_no` varchar(50) NOT NULL,
  `item_id` int(11) NOT NULL,
  `item_name` varchar(255) NOT NULL,
  `quantity` double NOT NULL,
  `unit` varchar(50) NOT NULL,
  `department` varchar(100) NOT NULL,
  `reason` varchar(255) NOT NULL,
  `issued_by` varchar(255) NOT NULL,
  `date` varchar(30) NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `inventory_stock_out_item_id_idx` (`item_id`),
  CONSTRAINT `inventory_stock_out_item_id_fkey` FOREIGN KEY (`item_id`) REFERENCES `inventory_items` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_stock_out`
--

LOCK TABLES `inventory_stock_out` WRITE;
/*!40000 ALTER TABLE `inventory_stock_out` DISABLE KEYS */;
/*!40000 ALTER TABLE `inventory_stock_out` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_suppliers`
--

DROP TABLE IF EXISTS `inventory_suppliers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_suppliers` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `company` varchar(255) DEFAULT NULL,
  `phone` varchar(50) DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `contact_person` varchar(255) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'Active',
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_suppliers`
--

LOCK TABLES `inventory_suppliers` WRITE;
/*!40000 ALTER TABLE `inventory_suppliers` DISABLE KEYS */;
INSERT INTO `inventory_suppliers` VALUES (1,'MedPharma Ltd','MedPharma East Africa Co.','+252 61 555 1234','orders@medpharma.so','Mogadishu Port Road, Mogadishu','Ahmed Nur','Active','Primary pharmaceutical supplier with cold chain logistics','2026-09-21 21:22:32.588','2026-09-21 21:22:32.588'),(2,'Apex Medical Corp','Apex Healthcare Distribution','+252 61 888 5678','sales@apexmedical.so','KM4 Junction, Wadajir, Mogadishu','Fatima Hassan','Active','Distributor of surgical supplies, PPE and sterile sutures','2026-09-21 21:22:32.588','2026-09-21 21:22:32.588'),(3,'BioLab Diagnostic','BioLab Equipment & Reagents','+252 61 222 9012','contact@biolab.so','Hodan District, Mogadishu','Dr. Khalid Omar','Active','{\"country\":\"Somalia\",\"products\":\"\",\"payment_terms\":\"Net 30 Days\",\"text_notes\":\"Sysmex and Roche authorized reagent importer\"}','2026-09-21 21:22:32.588','2026-09-21 22:23:01.441'),(4,'SomaTech Med Supply','SomaTech Biomedicals','+252 61 777 3456','info@somatechmed.so','Airport Road, Mogadishu','Maryan Ali','Active','ICU monitors, syringe drivers, hospital hardware','2026-09-21 21:22:32.588','2026-09-21 21:22:32.588');
/*!40000 ALTER TABLE `inventory_suppliers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_transactions`
--

DROP TABLE IF EXISTS `inventory_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_transactions` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `transaction_id` varchar(50) NOT NULL,
  `medicine_id` int(11) DEFAULT NULL,
  `medicine_name` varchar(255) NOT NULL,
  `batch_id` varchar(50) DEFAULT NULL,
  `batch_number` varchar(100) DEFAULT NULL,
  `transaction_type` varchar(50) NOT NULL,
  `quantity` int(11) NOT NULL,
  `previous_stock` int(11) NOT NULL,
  `remaining_stock` int(11) NOT NULL,
  `reference_id` varchar(100) DEFAULT NULL,
  `user_name` varchar(255) NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `inventory_transactions_transaction_id_key` (`transaction_id`),
  KEY `inventory_transactions_medicine_name_idx` (`medicine_name`),
  KEY `inventory_transactions_transaction_type_idx` (`transaction_type`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_transactions`
--

LOCK TABLES `inventory_transactions` WRITE;
/*!40000 ALTER TABLE `inventory_transactions` DISABLE KEYS */;
INSERT INTO `inventory_transactions` VALUES (1,'TXN-263213-2',NULL,'Amoxicillin + Clavulanic Acid 625mg',NULL,'BAT-2026-01','DISPENSE',9,149,140,'RX-10025','Fatima Warsame','Visit 2: Dispensed 9 units for gu (2). Remaining: 4','2026-09-24 10:54:23.214'),(2,'TXN-429577-3',NULL,'Amoxicillin + Clavulanic Acid 625mg',NULL,'BAT-2026-01','DISPENSE',4,140,136,'RX-10025','Fatima Warsame','Visit 3: Dispensed 4 units for gu (2). Remaining: 0','2026-09-24 10:57:09.578');
/*!40000 ALTER TABLE `inventory_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `invoice_items`
--

DROP TABLE IF EXISTS `invoice_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `invoice_items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `invoice_id` int(11) NOT NULL,
  `item_name` varchar(255) NOT NULL,
  `description` varchar(500) DEFAULT NULL,
  `quantity` double NOT NULL DEFAULT 1,
  `unit_price` double NOT NULL DEFAULT 0,
  `amount` double NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `invoice_items_invoice_id_idx` (`invoice_id`),
  CONSTRAINT `invoice_items_invoice_id_fkey` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `invoice_items`
--

LOCK TABLES `invoice_items` WRITE;
/*!40000 ALTER TABLE `invoice_items` DISABLE KEYS */;
INSERT INTO `invoice_items` VALUES (1,1,'Doctor Consultation Fee - Dr. Ahmed Ali','Appointment #1 (General Consultation) on 2026-09-30',1,10,10,'2026-09-24 07:18:13.833');
/*!40000 ALTER TABLE `invoice_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `invoices`
--

DROP TABLE IF EXISTS `invoices`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `invoices` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `invoice_no` varchar(100) NOT NULL,
  `patient_id` varchar(100) DEFAULT NULL,
  `patient_name` varchar(255) NOT NULL,
  `department` varchar(100) DEFAULT 'Reception',
  `service_type` varchar(100) DEFAULT 'General',
  `issue_date` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `due_date` datetime(3) DEFAULT NULL,
  `subtotal` double NOT NULL DEFAULT 0,
  `discount` double NOT NULL DEFAULT 0,
  `tax` double NOT NULL DEFAULT 0,
  `total_amount` double NOT NULL DEFAULT 0,
  `amount_paid` double NOT NULL DEFAULT 0,
  `balance_due` double NOT NULL DEFAULT 0,
  `status` varchar(50) NOT NULL DEFAULT 'UNPAID',
  `notes` text DEFAULT NULL,
  `created_by_id` int(11) DEFAULT NULL,
  `created_by_name` varchar(255) NOT NULL DEFAULT 'System Staff',
  `created_by_role` varchar(50) NOT NULL DEFAULT 'Staff',
  `cancelled_at` datetime(3) DEFAULT NULL,
  `cancelled_by` varchar(255) DEFAULT NULL,
  `cancel_reason` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `invoices_invoice_no_key` (`invoice_no`),
  KEY `invoices_patient_id_idx` (`patient_id`),
  KEY `invoices_issue_date_idx` (`issue_date`),
  KEY `invoices_status_idx` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `invoices`
--

LOCK TABLES `invoices` WRITE;
/*!40000 ALTER TABLE `invoices` DISABLE KEYS */;
INSERT INTO `invoices` VALUES (1,'INV-APT-293816178','PAT-APT-1','mire','General Medicine','Appointment Consultation','2026-09-24 07:18:13.833',NULL,10,0,0,10,10,0,'PAID','Appointment consultation fee for Dr. Ahmed Ali (General Consultation) on 2026-09-30',NULL,'Sarah Johnson','RECEPTIONIST',NULL,NULL,NULL,'2026-09-24 07:18:13.833','2026-09-24 07:18:13.833');
/*!40000 ALTER TABLE `invoices` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `iv_monitorings`
--

DROP TABLE IF EXISTS `iv_monitorings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `iv_monitorings` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_id` varchar(50) NOT NULL,
  `admission_id` varchar(50) DEFAULT NULL,
  `fluid_name` varchar(255) NOT NULL,
  `fluid_type` varchar(100) DEFAULT 'Crystalloid',
  `volume_ml` int(11) NOT NULL,
  `rate_ml_hr` int(11) NOT NULL,
  `start_time` varchar(100) NOT NULL,
  `expected_completion` varchar(100) DEFAULT NULL,
  `actual_completion` varchar(100) DEFAULT NULL,
  `iv_site` varchar(100) DEFAULT 'Left Forearm',
  `site_condition` varchar(255) DEFAULT 'Clean & Intact, No Phlebitis',
  `nurse_id` int(11) DEFAULT NULL,
  `nurse_name` varchar(255) NOT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'RUNNING',
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `iv_monitorings_patient_id_idx` (`patient_id`),
  KEY `iv_monitorings_admission_id_idx` (`admission_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `iv_monitorings`
--

LOCK TABLES `iv_monitorings` WRITE;
/*!40000 ALTER TABLE `iv_monitorings` DISABLE KEYS */;
/*!40000 ALTER TABLE `iv_monitorings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `lab_requests`
--

DROP TABLE IF EXISTS `lab_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `lab_requests` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `request_id` varchar(50) DEFAULT NULL,
  `patient_name` varchar(255) NOT NULL,
  `patient_id` varchar(50) NOT NULL,
  `visit_id` varchar(50) DEFAULT NULL,
  `doctor_name` varchar(255) NOT NULL DEFAULT 'Dr. Ahmed Ali',
  `test_names` varchar(500) NOT NULL,
  `requested_date` varchar(100) NOT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'Pending',
  `urgency` varchar(50) DEFAULT 'Normal',
  `payment_status` varchar(50) NOT NULL DEFAULT 'PENDING',
  `sample_id` varchar(100) DEFAULT NULL,
  `sample_type` varchar(100) DEFAULT NULL,
  `results_summary` varchar(1000) DEFAULT NULL,
  `reference_range` varchar(255) DEFAULT NULL,
  `is_abnormal` tinyint(1) NOT NULL DEFAULT 0,
  `is_critical` tinyint(1) NOT NULL DEFAULT 0,
  `notes` varchar(500) DEFAULT NULL,
  `performed_by` varchar(255) DEFAULT NULL,
  `attachment_url` longtext DEFAULT NULL,
  `total_fee` double DEFAULT 0,
  `test_prices_json` text DEFAULT NULL,
  `calculated_at` datetime(3) DEFAULT NULL,
  `paid_at` datetime(3) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `lab_requests_request_id_key` (`request_id`),
  KEY `lab_requests_patient_id_idx` (`patient_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `lab_requests`
--

LOCK TABLES `lab_requests` WRITE;
/*!40000 ALTER TABLE `lab_requests` DISABLE KEYS */;
INSERT INTO `lab_requests` VALUES (1,NULL,'gu','2',NULL,'Dr. Ahmed Ali','malaria, Liver Function Test (LFT)','Sep 24, 2026','Prescribed','Normal','PAID',NULL,NULL,'--- INFLAMMATION / IMMUNOLOGY ---\n• Malaria Blood Film / Microscopy: Positive (P. falciparum ring forms seen) Blood Smear (Ref: Negative) [Positive]\n\n--- BIOCHEMISTRY & CLINICAL CHEMISTRY ---\n• ALT (SGPT): 8 U/L (Ref: 7 – 56) [Normal]',NULL,0,0,'','Liban Ali','',38,'[{\"key\":\"malaria_microscopy\",\"label\":\"Malaria Blood Film / Microscopy\",\"category\":\"INFLAMMATION / IMMUNOLOGY\",\"inputType\":\"select\",\"unit\":\"Blood Smear\",\"referenceRange\":\"Negative\",\"options\":[\"Negative (No parasites seen)\",\"Positive (P. falciparum ring forms seen)\",\"Positive (P. vivax seen)\"],\"normalDefault\":\"Negative (No parasites seen)\",\"value\":\"Positive (P. falciparum ring forms seen)\",\"flag\":\"Positive\",\"comment\":\"\"},{\"key\":\"alt\",\"label\":\"ALT (SGPT)\",\"category\":\"BIOCHEMISTRY\",\"inputType\":\"number\",\"unit\":\"U/L\",\"referenceRange\":\"7 – 56\",\"normalDefault\":\"28\",\"value\":\"8\",\"flag\":\"Normal\",\"comment\":\"\"},{\"key\":\"ast\",\"label\":\"AST (SGOT)\",\"category\":\"BIOCHEMISTRY\",\"inputType\":\"number\",\"unit\":\"U/L\",\"referenceRange\":\"10 – 40\",\"normalDefault\":\"24\",\"value\":\"\",\"flag\":\"\",\"comment\":\"\"},{\"key\":\"alp\",\"label\":\"ALP (Alkaline Phosphatase)\",\"category\":\"BIOCHEMISTRY\",\"inputType\":\"number\",\"unit\":\"U/L\",\"referenceRange\":\"44 – 147\",\"normalDefault\":\"85\",\"value\":\"\",\"flag\":\"\",\"comment\":\"\"},{\"key\":\"bilirubin\",\"label\":\"Bilirubin (Total)\",\"category\":\"BIOCHEMISTRY\",\"inputType\":\"number\",\"unit\":\"mg/dL\",\"referenceRange\":\"0.2 – 1.2\",\"normalDefault\":\"0.7\",\"value\":\"\",\"flag\":\"\",\"comment\":\"\"},{\"key\":\"bilirubin_direct\",\"label\":\"Bilirubin (Direct)\",\"category\":\"BIOCHEMISTRY\",\"inputType\":\"number\",\"unit\":\"mg/dL\",\"referenceRange\":\"0.0 – 0.3\",\"normalDefault\":\"0.1\",\"value\":\"\",\"flag\":\"\",\"comment\":\"\"},{\"key\":\"albumin\",\"label\":\"Albumin\",\"category\":\"BIOCHEMISTRY\",\"inputType\":\"number\",\"unit\":\"g/dL\",\"referenceRange\":\"3.5 – 5.0\",\"normalDefault\":\"4.2\",\"value\":\"\",\"flag\":\"\",\"comment\":\"\"},{\"key\":\"total_protein\",\"label\":\"Total Protein\",\"category\":\"BIOCHEMISTRY\",\"inputType\":\"number\",\"unit\":\"g/dL\",\"referenceRange\":\"6.0 – 8.3\",\"normalDefault\":\"7.2\",\"value\":\"\",\"flag\":\"\",\"comment\":\"\"}]','2026-09-24 08:55:08.084','2026-09-24 08:55:08.084','2026-09-24 08:50:18.148');
/*!40000 ALTER TABLE `lab_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `lab_test_master`
--

DROP TABLE IF EXISTS `lab_test_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `lab_test_master` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `test_code` varchar(50) DEFAULT NULL,
  `test_name` varchar(255) NOT NULL,
  `category` varchar(100) DEFAULT 'Hematology',
  `price` double NOT NULL DEFAULT 10,
  `sample_type` varchar(100) DEFAULT 'Blood',
  `turnaround_time` varchar(100) DEFAULT '2 Hours',
  `reference_range` varchar(255) DEFAULT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'Active',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `lab_test_master_test_name_key` (`test_name`),
  UNIQUE KEY `lab_test_master_test_code_key` (`test_code`),
  KEY `lab_test_master_test_name_idx` (`test_name`),
  KEY `lab_test_master_category_idx` (`category`)
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `lab_test_master`
--

LOCK TABLES `lab_test_master` WRITE;
/*!40000 ALTER TABLE `lab_test_master` DISABLE KEYS */;
INSERT INTO `lab_test_master` VALUES (1,'LAB-001','CBC','Hematology',10,'Whole Blood (EDTA)','1 Hour','Standard Hematology','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(2,'LAB-002','Blood Sugar','Biochemistry',5,'Serum / Plasma','30 Mins','70 - 110 mg/dL','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(3,'LAB-003','Malaria','Parasitology',8,'Whole Blood','45 Mins','Negative','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(4,'LAB-004','HIV','Serology',12,'Serum','1 Hour','Non-Reactive','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(5,'LAB-005','Urine Analysis','Clinical Pathology',7,'Clean Catch Urine','30 Mins','Normal','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(6,'LAB-006','Lipid Profile','Biochemistry',25,'Fasting Serum','2 Hours','Standard Lipid','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(7,'LAB-007','Liver Function Test (LFT)','Biochemistry',30,'Serum','2 Hours','Standard Hepatic','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(8,'LAB-008','Renal Function Test (KFT)','Biochemistry',28,'Serum','2 Hours','Standard Renal','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(9,'LAB-009','Stool Analysis','Parasitology',8,'Fresh Stool','45 Mins','Normal','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(10,'LAB-010','Widal Test (Typhoid)','Serology',10,'Serum','1 Hour','< 1:80 Titre','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(11,'LAB-011','Electrolytes (Na/K/Cl)','Biochemistry',20,'Serum','1 Hour','Standard Electrolytes','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(12,'LAB-012','Thyroid Panel (TSH)','Endocrinology',22,'Serum','3 Hours','0.4 - 4.0 mIU/L','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(13,'LAB-013','Pregnancy Test (HCG)','Serology',6,'Urine / Serum','20 Mins','Negative','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(14,'LAB-014','Hemoglobin (Hb)','Hematology',5,'Whole Blood','20 Mins','12 - 16 g/dL','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(15,'LAB-015','Blood Grouping & Rh','Immunohematology',6,'Whole Blood','20 Mins','ABO / Rh Type','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(16,'LAB-016','Hepatitis B (HBsAg)','Serology',12,'Serum','1 Hour','Negative','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(17,'LAB-017','Hepatitis C (HCV)','Serology',12,'Serum','1 Hour','Negative','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000'),(18,'LAB-018','COVID-19 Rapid Antigen','Microbiology',15,'Nasopharyngeal Swab','20 Mins','Negative','Active','2026-09-22 03:17:05.000','2026-09-22 03:17:05.000');
/*!40000 ALTER TABLE `lab_test_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `labor_partographs`
--

DROP TABLE IF EXISTS `labor_partographs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `labor_partographs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `mother_id` varchar(50) NOT NULL,
  `mother_name` varchar(255) NOT NULL,
  `cervical_dilation_cm` double DEFAULT 4,
  `fetal_heart_rate_bpm` int(11) DEFAULT 140,
  `contractions_per_10min` int(11) DEFAULT 3,
  `contraction_duration_sec` int(11) DEFAULT 40,
  `membrane_status` varchar(50) DEFAULT 'Intact',
  `liquor_color` varchar(50) DEFAULT 'Clear',
  `moulding` varchar(50) DEFAULT '0',
  `descent_of_head` varchar(50) DEFAULT '4/5',
  `maternal_bp` varchar(50) DEFAULT '120/80',
  `maternal_pulse` int(11) DEFAULT 80,
  `oxytocin_drops_min` int(11) DEFAULT 0,
  `recorded_by` varchar(255) DEFAULT 'Midwife / Nurse',
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `labor_partographs_mother_id_idx` (`mother_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `labor_partographs`
--

LOCK TABLES `labor_partographs` WRITE;
/*!40000 ALTER TABLE `labor_partographs` DISABLE KEYS */;
/*!40000 ALTER TABLE `labor_partographs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `medical_notes`
--

DROP TABLE IF EXISTS `medical_notes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `medical_notes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_name` varchar(255) NOT NULL,
  `patient_id` varchar(50) NOT NULL,
  `visit_id` varchar(50) DEFAULT NULL,
  `doctor_name` varchar(255) NOT NULL DEFAULT 'Dr. Ahmed Ali',
  `author_role` varchar(50) DEFAULT 'DOCTOR',
  `chief_complaint` text DEFAULT NULL,
  `symptoms` text DEFAULT NULL,
  `examination` text DEFAULT NULL,
  `assessment` text DEFAULT NULL,
  `diagnosis` varchar(255) NOT NULL,
  `treatment_plan` text DEFAULT NULL,
  `follow_up` text DEFAULT NULL,
  `clinical_notes` text NOT NULL,
  `referral_dept` varchar(100) DEFAULT NULL,
  `priority` varchar(50) DEFAULT 'Normal',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `medical_notes_patient_id_idx` (`patient_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `medical_notes`
--

LOCK TABLES `medical_notes` WRITE;
/*!40000 ALTER TABLE `medical_notes` DISABLE KEYS */;
INSERT INTO `medical_notes` VALUES (1,'moah','1','1','Dr. Ahmed Ali','DOCTOR',NULL,NULL,NULL,NULL,'Clinical Consultation',NULL,NULL,'Consultation recorded for moah',NULL,'Normal','2026-09-24 08:45:56.640'),(2,'gu','2','2','Dr. Ahmed Ali','DOCTOR',NULL,NULL,NULL,NULL,'Clinical Consultation','{\"chief_complaint\":\"Clinical evaluation\",\"clinical_notes\":\"Consultation recorded for gu\",\"diagnosis\":\"Clinical Consultation\",\"medications\":[{\"name\":\"Amoxicillin + Clavulanic Acid 625mg\",\"dosage\":\"1 Tablet twice daily (BD)\",\"duration\":\"7 Days\",\"notes\":\"Take after meals\",\"type\":\"Tablet\",\"dose\":\"1 Tablet\",\"frequency\":\"Twice daily (BD)\",\"route\":\"After meals\",\"strength\":\"625mg\",\"unit_price\":3.5,\"available_stock\":150}],\"lab_results\":{\"test_names\":\"malaria, Liver Function Test (LFT)\",\"summary\":\"--- INFLAMMATION / IMMUNOLOGY ---\\n• Malaria Blood Film / Microscopy: Positive (P. falciparum ring forms seen) Blood Smear (Ref: Negative) [Positive]\\n\\n--- BIOCHEMISTRY & CLINICAL CHEMISTRY ---\\n• ALT (SGPT): 8 U/L (Ref: 7 – 56) [Normal]\",\"performed_by\":\"Liban Ali\"},\"radiology_results\":null,\"completed_at\":\"2026-09-24T09:01:35.210Z\",\"doctor_name\":\"Dr. Ahmed Ali\"}',NULL,'Consultation recorded for gu',NULL,'Normal','2026-09-24 08:50:41.616'),(3,'gu','2',NULL,'Dr. Ahmed Ali','PHARMACIST','Prescription Regimen Completed',NULL,NULL,NULL,'Medication Completed: Amoxicillin + Clavulanic Acid 625mg','Amoxicillin + Clavulanic Acid 625mg 625mg — Total 14 units prescribed and fully dispensed.',NULL,'[PHARMACY DISPENSING ARCHIVE] Prescription RX-10025 fully completed on 9/24/2026, 1:57:09 PM. Regimen: 1 Tablet for 7 Days. Dispensed in 3 visit(s): Visit 1: 1 units on 9/24/2026; Visit 2: 9 units on 9/24/2026; Visit 3: 4 units on 9/24/2026. Dispensing Pharmacist: Fatima Warsame.',NULL,'Normal','2026-09-24 10:57:09.597');
/*!40000 ALTER TABLE `medical_notes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `medication_administrations`
--

DROP TABLE IF EXISTS `medication_administrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `medication_administrations` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_id` varchar(50) NOT NULL,
  `admission_id` varchar(50) DEFAULT NULL,
  `prescription_id` varchar(50) DEFAULT NULL,
  `medicine_name` varchar(255) NOT NULL,
  `dosage` varchar(100) NOT NULL,
  `route` varchar(50) DEFAULT 'Oral',
  `frequency` varchar(100) DEFAULT NULL,
  `scheduled_time` varchar(100) NOT NULL,
  `administered_time` varchar(100) DEFAULT NULL,
  `nurse_id` int(11) DEFAULT NULL,
  `nurse_name` varchar(255) NOT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'GIVEN',
  `reason_not_given` text DEFAULT NULL,
  `five_rights_verified` tinyint(1) NOT NULL DEFAULT 1,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `medication_administrations_patient_id_idx` (`patient_id`),
  KEY `medication_administrations_admission_id_idx` (`admission_id`),
  KEY `medication_administrations_status_idx` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `medication_administrations`
--

LOCK TABLES `medication_administrations` WRITE;
/*!40000 ALTER TABLE `medication_administrations` DISABLE KEYS */;
/*!40000 ALTER TABLE `medication_administrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `medicine_batches`
--

DROP TABLE IF EXISTS `medicine_batches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `medicine_batches` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `batch_id` varchar(50) NOT NULL,
  `medicine_id` int(11) DEFAULT NULL,
  `medicine_name` varchar(255) NOT NULL,
  `batch_number` varchar(100) NOT NULL,
  `quantity` int(11) NOT NULL DEFAULT 0,
  `initial_quantity` int(11) NOT NULL DEFAULT 0,
  `expiry_date` varchar(100) NOT NULL,
  `supplier` varchar(255) DEFAULT NULL,
  `purchase_price` double NOT NULL DEFAULT 0,
  `selling_price` double NOT NULL DEFAULT 0,
  `purchase_date` varchar(100) DEFAULT NULL,
  `received_date` varchar(100) NOT NULL,
  `notes` text DEFAULT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'Active',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `medicine_batches_batch_id_key` (`batch_id`),
  KEY `medicine_batches_medicine_name_idx` (`medicine_name`),
  KEY `medicine_batches_batch_number_idx` (`batch_number`),
  KEY `medicine_batches_expiry_date_idx` (`expiry_date`)
) ENGINE=InnoDB AUTO_INCREMENT=31 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `medicine_batches`
--

LOCK TABLES `medicine_batches` WRITE;
/*!40000 ALTER TABLE `medicine_batches` DISABLE KEYS */;
INSERT INTO `medicine_batches` VALUES (1,'BATCH-BAT-2026-01',1,'Amoxicillin + Clavulanic Acid 625mg','BAT-2026-01',136,150,'2028-06-30','MedPharma Ltd',1.5,3.5,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:54.904'),(2,'BATCH-BAT-2026-02',2,'Ceftriaxone 1g Injection Vial','BAT-2026-02',80,80,'2027-12-15','MedPharma Ltd',3,6,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:54.968'),(3,'BATCH-BAT-2026-03',3,'Azithromycin 500mg','BAT-2026-03',120,120,'2028-04-20','MedPharma Ltd',1.2,3,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:55.053'),(4,'BATCH-BAT-2026-04',4,'Ciprofloxacin 500mg','BAT-2026-04',140,140,'2028-08-10','Apex Medical Corp',0.8,2,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:55.114'),(5,'BATCH-BAT-2026-05',5,'Metronidazole 400mg','BAT-2026-05',200,200,'2028-09-15','Apex Medical Corp',0.4,1.2,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:55.173'),(6,'BATCH-BAT-2026-06',6,'Doxycycline 100mg','BAT-2026-06',110,110,'2028-03-25','MedPharma Ltd',0.6,1.8,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:55.245'),(7,'BATCH-BAT-2026-07',7,'Paracetamol 500mg','BAT-2026-07',500,500,'2029-01-01','Apex Medical Corp',0.15,0.5,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:55.295'),(8,'BATCH-BAT-2026-08',8,'Paracetamol IV Infusion 1000mg/100ml','BAT-2026-08',90,90,'2027-11-30','MedPharma Ltd',2.5,5,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:55.348'),(9,'BATCH-BAT-2026-09',9,'Ibuprofen 400mg','BAT-2026-09',250,250,'2028-10-15','Apex Medical Corp',0.3,1,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:55.399'),(10,'BATCH-BAT-2026-10',10,'Diclofenac Sodium 50mg','BAT-2026-10',180,180,'2028-07-20','Apex Medical Corp',0.35,1.2,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:55.452'),(11,'BATCH-BAT-2026-11',11,'Tramadol HCl 50mg','BAT-2026-11',95,95,'2027-09-10','MedPharma Ltd',0.8,2.5,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:55.509'),(12,'BATCH-BAT-2026-12',12,'Omeprazole 20mg','BAT-2026-12',220,220,'2028-11-05','Apex Medical Corp',0.5,1.5,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:55.693'),(13,'BATCH-BAT-2026-13',13,'Pantoprazole 40mg','BAT-2026-13',160,160,'2028-05-18','MedPharma Ltd',0.7,2,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:55.744'),(14,'BATCH-BAT-2026-14',14,'Antacid Oral Suspension 200ml','BAT-2026-14',65,65,'2027-10-01','MedPharma Ltd',1.8,4,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:55.796'),(15,'BATCH-BAT-2026-15',15,'Amlodipine 5mg','BAT-2026-15',180,180,'2028-12-31','MedPharma Ltd',0.4,1.5,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:55.848'),(16,'BATCH-BAT-2026-16',16,'Lisinopril 10mg','BAT-2026-16',150,150,'2028-08-15','MedPharma Ltd',0.5,1.8,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.045'),(17,'BATCH-BAT-2026-17',17,'Losartan Potassium 50mg','BAT-2026-17',170,170,'2028-11-20','Apex Medical Corp',0.6,2,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.098'),(18,'BATCH-BAT-2026-18',18,'Atenolol 50mg','BAT-2026-18',130,130,'2028-04-10','MedPharma Ltd',0.45,1.6,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.151'),(19,'BATCH-BAT-2026-19',19,'Atorvastatin 20mg','BAT-2026-19',160,160,'2028-10-25','MedPharma Ltd',0.8,2.5,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.203'),(20,'BATCH-BAT-2026-20',20,'Metformin HCl 500mg','BAT-2026-20',300,300,'2029-02-15','Apex Medical Corp',0.35,1.2,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.255'),(21,'BATCH-BAT-2026-21',21,'Glibenclamide 5mg','BAT-2026-21',140,140,'2028-06-12','Apex Medical Corp',0.25,0.9,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.304'),(22,'BATCH-BAT-2026-22',22,'Insulin Regular 100 IU/ml','BAT-2026-22',45,45,'2027-08-20','MedPharma Ltd',8,15,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.354'),(23,'BATCH-BAT-2026-23',23,'Salbutamol Inhaler 100mcg','BAT-2026-23',55,55,'2028-01-30','MedPharma Ltd',3.5,7.5,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.418'),(24,'BATCH-BAT-2026-24',24,'Cetirizine HCl 10mg','BAT-2026-24',240,240,'2029-03-10','Apex Medical Corp',0.2,0.8,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.469'),(25,'BATCH-BAT-2026-25',25,'Loratadine 10mg','BAT-2026-25',190,190,'2028-12-10','Apex Medical Corp',0.3,1,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.520'),(26,'BATCH-BAT-2026-26',26,'Prednisolone 5mg','BAT-2026-26',160,160,'2028-07-05','MedPharma Ltd',0.25,0.9,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.570'),(27,'BATCH-BAT-2026-27',27,'Hydrocortisone 100mg Injection','BAT-2026-27',50,50,'2027-09-18','MedPharma Ltd',2,4.5,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.621'),(28,'BATCH-BAT-2026-28',28,'Multivitamin Pediatric Syrup 100ml','BAT-2026-28',80,80,'2028-05-15','MedPharma Ltd',1.5,3.5,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.671'),(29,'BATCH-BAT-2026-29',29,'Oral Rehydration Salts (ORS) Sachet','BAT-2026-29',400,400,'2029-06-30','Apex Medical Corp',0.2,0.6,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.722'),(30,'BATCH-BAT-2026-30',30,'Normal Saline 0.9% 500ml IV','BAT-2026-30',180,180,'2028-11-30','Apex Medical Corp',1,2.5,'2026-08-25','2026-09-01',NULL,'Active','2026-09-23 11:50:56.772');
/*!40000 ALTER TABLE `medicine_batches` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `medicines`
--

DROP TABLE IF EXISTS `medicines`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `medicines` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `medicine_id` varchar(50) DEFAULT NULL,
  `normalized_key` varchar(255) DEFAULT NULL,
  `barcode` varchar(100) DEFAULT NULL,
  `image_url` text DEFAULT NULL,
  `name` varchar(255) NOT NULL,
  `generic_name` varchar(255) DEFAULT NULL,
  `brand` varchar(255) DEFAULT NULL,
  `strength` varchar(100) DEFAULT NULL,
  `dosage_form` varchar(100) DEFAULT 'Tablet',
  `category` varchar(100) NOT NULL DEFAULT 'General',
  `batch_no` varchar(100) DEFAULT NULL,
  `quantity` int(11) NOT NULL DEFAULT 0,
  `min_threshold` int(11) NOT NULL DEFAULT 20,
  `expiry_date` varchar(100) DEFAULT NULL,
  `supplier` varchar(255) DEFAULT NULL,
  `purchase_price` double NOT NULL DEFAULT 0,
  `selling_price` double NOT NULL DEFAULT 0,
  `status` varchar(50) NOT NULL DEFAULT 'In Stock',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `medicines_medicine_id_key` (`medicine_id`),
  UNIQUE KEY `medicines_normalized_key_key` (`normalized_key`),
  KEY `medicines_name_idx` (`name`),
  KEY `medicines_category_idx` (`category`),
  KEY `medicines_status_idx` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=31 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `medicines`
--

LOCK TABLES `medicines` WRITE;
/*!40000 ALTER TABLE `medicines` DISABLE KEYS */;
INSERT INTO `medicines` VALUES (1,'MED-001','amoxicillin + clavulanic acid 625mg|co-amoxiclav|625mg|tablet',NULL,NULL,'Amoxicillin + Clavulanic Acid 625mg','Co-Amoxiclav','Augmentin','625mg','Tablet','Antibiotics','BAT-2026-01',136,30,'2028-06-30','MedPharma Ltd',1.5,3.5,'In Stock','2026-09-23 11:50:54.877','2026-09-24 10:57:09.566'),(2,'MED-002','ceftriaxone 1g injection vial|ceftriaxone sodium|1g|injection',NULL,NULL,'Ceftriaxone 1g Injection Vial','Ceftriaxone Sodium','Rocephin','1g','Injection','Antibiotics','BAT-2026-02',80,20,'2027-12-15','MedPharma Ltd',3,6,'In Stock','2026-09-23 11:50:54.951','2026-09-23 11:50:54.951'),(3,'MED-003','azithromycin 500mg|azithromycin|500mg|tablet',NULL,NULL,'Azithromycin 500mg','Azithromycin','Zithromax','500mg','Tablet','Antibiotics','BAT-2026-03',120,25,'2028-04-20','MedPharma Ltd',1.2,3,'In Stock','2026-09-23 11:50:55.030','2026-09-23 11:50:55.030'),(4,'MED-004','ciprofloxacin 500mg|ciprofloxacin hcl|500mg|tablet',NULL,NULL,'Ciprofloxacin 500mg','Ciprofloxacin HCl','Cipro','500mg','Tablet','Antibiotics','BAT-2026-04',140,30,'2028-08-10','Apex Medical Corp',0.8,2,'In Stock','2026-09-23 11:50:55.086','2026-09-23 11:50:55.086'),(5,'MED-005','metronidazole 400mg|metronidazole|400mg|tablet',NULL,NULL,'Metronidazole 400mg','Metronidazole','Flagyl','400mg','Tablet','Antibiotics','BAT-2026-05',200,40,'2028-09-15','Apex Medical Corp',0.4,1.2,'In Stock','2026-09-23 11:50:55.157','2026-09-23 11:50:55.157'),(6,'MED-006','doxycycline 100mg|doxycycline hyclate|100mg|capsule',NULL,NULL,'Doxycycline 100mg','Doxycycline Hyclate','Vibramycin','100mg','Capsule','Antibiotics','BAT-2026-06',110,25,'2028-03-25','MedPharma Ltd',0.6,1.8,'In Stock','2026-09-23 11:50:55.228','2026-09-23 11:50:55.228'),(7,'MED-007','paracetamol 500mg|acetaminophen|500mg|tablet',NULL,NULL,'Paracetamol 500mg','Acetaminophen','Panadol','500mg','Tablet','Analgesics','BAT-2026-07',500,100,'2029-01-01','Apex Medical Corp',0.15,0.5,'In Stock','2026-09-23 11:50:55.278','2026-09-23 11:50:55.278'),(8,'MED-008','paracetamol iv infusion 1000mg/100ml|acetaminophen iv|1000mg/100ml|iv infusion',NULL,NULL,'Paracetamol IV Infusion 1000mg/100ml','Acetaminophen IV','Perfalgan','1000mg/100ml','IV Infusion','Analgesics','BAT-2026-08',90,20,'2027-11-30','MedPharma Ltd',2.5,5,'In Stock','2026-09-23 11:50:55.330','2026-09-23 11:50:55.330'),(9,'MED-009','ibuprofen 400mg|ibuprofen|400mg|tablet',NULL,NULL,'Ibuprofen 400mg','Ibuprofen','Brufen','400mg','Tablet','NSAIDs','BAT-2026-09',250,50,'2028-10-15','Apex Medical Corp',0.3,1,'In Stock','2026-09-23 11:50:55.381','2026-09-23 11:50:55.381'),(10,'MED-010','diclofenac sodium 50mg|diclofenac sodium|50mg|tablet',NULL,NULL,'Diclofenac Sodium 50mg','Diclofenac Sodium','Voltaren','50mg','Tablet','NSAIDs','BAT-2026-10',180,40,'2028-07-20','Apex Medical Corp',0.35,1.2,'In Stock','2026-09-23 11:50:55.434','2026-09-23 11:50:55.434'),(11,'MED-011','tramadol hcl 50mg|tramadol hydrochloride|50mg|capsule',NULL,NULL,'Tramadol HCl 50mg','Tramadol Hydrochloride','Ultram','50mg','Capsule','Analgesics','BAT-2026-11',95,20,'2027-09-10','MedPharma Ltd',0.8,2.5,'In Stock','2026-09-23 11:50:55.490','2026-09-23 11:50:55.490'),(12,'MED-012','omeprazole 20mg|omeprazole|20mg|capsule',NULL,NULL,'Omeprazole 20mg','Omeprazole','Losec','20mg','Capsule','Gastrointestinal','BAT-2026-12',220,50,'2028-11-05','Apex Medical Corp',0.5,1.5,'In Stock','2026-09-23 11:50:55.676','2026-09-23 11:50:55.676'),(13,'MED-013','pantoprazole 40mg|pantoprazole sodium|40mg|tablet',NULL,NULL,'Pantoprazole 40mg','Pantoprazole Sodium','Controloc','40mg','Tablet','Gastrointestinal','BAT-2026-13',160,35,'2028-05-18','MedPharma Ltd',0.7,2,'In Stock','2026-09-23 11:50:55.727','2026-09-23 11:50:55.727'),(14,'MED-014','antacid oral suspension 200ml|magaldrate + simethicone|200ml|syrup',NULL,NULL,'Antacid Oral Suspension 200ml','Magaldrate + Simethicone','Mucaine','200ml','Syrup','Gastrointestinal','BAT-2026-14',65,15,'2027-10-01','MedPharma Ltd',1.8,4,'In Stock','2026-09-23 11:50:55.778','2026-09-23 11:50:55.778'),(15,'MED-015','amlodipine 5mg|amlodipine besylate|5mg|tablet',NULL,NULL,'Amlodipine 5mg','Amlodipine Besylate','Norvasc','5mg','Tablet','Cardiovascular','BAT-2026-15',180,40,'2028-12-31','MedPharma Ltd',0.4,1.5,'In Stock','2026-09-23 11:50:55.830','2026-09-23 11:50:55.830'),(16,'MED-016','lisinopril 10mg|lisinopril|10mg|tablet',NULL,NULL,'Lisinopril 10mg','Lisinopril','Zestril','10mg','Tablet','Cardiovascular','BAT-2026-16',150,30,'2028-08-15','MedPharma Ltd',0.5,1.8,'In Stock','2026-09-23 11:50:56.025','2026-09-23 11:50:56.025'),(17,'MED-017','losartan potassium 50mg|losartan|50mg|tablet',NULL,NULL,'Losartan Potassium 50mg','Losartan','Cozaar','50mg','Tablet','Cardiovascular','BAT-2026-17',170,35,'2028-11-20','Apex Medical Corp',0.6,2,'In Stock','2026-09-23 11:50:56.081','2026-09-23 11:50:56.081'),(18,'MED-018','atenolol 50mg|atenolol|50mg|tablet',NULL,NULL,'Atenolol 50mg','Atenolol','Tenormin','50mg','Tablet','Cardiovascular','BAT-2026-18',130,30,'2028-04-10','MedPharma Ltd',0.45,1.6,'In Stock','2026-09-23 11:50:56.133','2026-09-23 11:50:56.133'),(19,'MED-019','atorvastatin 20mg|atorvastatin calcium|20mg|tablet',NULL,NULL,'Atorvastatin 20mg','Atorvastatin Calcium','Lipitor','20mg','Tablet','Cardiovascular','BAT-2026-19',160,35,'2028-10-25','MedPharma Ltd',0.8,2.5,'In Stock','2026-09-23 11:50:56.186','2026-09-23 11:50:56.186'),(20,'MED-020','metformin hcl 500mg|metformin hydrochloride|500mg|tablet',NULL,NULL,'Metformin HCl 500mg','Metformin Hydrochloride','Glucophage','500mg','Tablet','Antidiabetics','BAT-2026-20',300,60,'2029-02-15','Apex Medical Corp',0.35,1.2,'In Stock','2026-09-23 11:50:56.237','2026-09-23 11:50:56.237'),(21,'MED-021','glibenclamide 5mg|glibenclamide|5mg|tablet',NULL,NULL,'Glibenclamide 5mg','Glibenclamide','Daonil','5mg','Tablet','Antidiabetics','BAT-2026-21',140,30,'2028-06-12','Apex Medical Corp',0.25,0.9,'In Stock','2026-09-23 11:50:56.287','2026-09-23 11:50:56.287'),(22,'MED-022','insulin regular 100 iu/ml|human soluble insulin|100iu/ml|injection',NULL,NULL,'Insulin Regular 100 IU/ml','Human Soluble Insulin','Actrapid','100IU/ml','Injection','Antidiabetics','BAT-2026-22',45,15,'2027-08-20','MedPharma Ltd',8,15,'In Stock','2026-09-23 11:50:56.337','2026-09-23 11:50:56.337'),(23,'MED-023','salbutamol inhaler 100mcg|albuterol sulfate|100mcg|inhaler',NULL,NULL,'Salbutamol Inhaler 100mcg','Albuterol Sulfate','Ventolin','100mcg','Inhaler','Respiratory','BAT-2026-23',55,15,'2028-01-30','MedPharma Ltd',3.5,7.5,'In Stock','2026-09-23 11:50:56.401','2026-09-23 11:50:56.401'),(24,'MED-024','cetirizine hcl 10mg|cetirizine hydrochloride|10mg|tablet',NULL,NULL,'Cetirizine HCl 10mg','Cetirizine Hydrochloride','Zyrtec','10mg','Tablet','Antihistamines','BAT-2026-24',240,50,'2029-03-10','Apex Medical Corp',0.2,0.8,'In Stock','2026-09-23 11:50:56.452','2026-09-23 11:50:56.452'),(25,'MED-025','loratadine 10mg|loratadine|10mg|tablet',NULL,NULL,'Loratadine 10mg','Loratadine','Claritin','10mg','Tablet','Antihistamines','BAT-2026-25',190,40,'2028-12-10','Apex Medical Corp',0.3,1,'In Stock','2026-09-23 11:50:56.503','2026-09-23 11:50:56.503'),(26,'MED-026','prednisolone 5mg|prednisolone|5mg|tablet',NULL,NULL,'Prednisolone 5mg','Prednisolone','Deltacortril','5mg','Tablet','Corticosteroids','BAT-2026-26',160,35,'2028-07-05','MedPharma Ltd',0.25,0.9,'In Stock','2026-09-23 11:50:56.554','2026-09-23 11:50:56.554'),(27,'MED-027','hydrocortisone 100mg injection|hydrocortisone sodium succinate|100mg|injection',NULL,NULL,'Hydrocortisone 100mg Injection','Hydrocortisone Sodium Succinate','Solu-Cortef','100mg','Injection','Corticosteroids','BAT-2026-27',50,15,'2027-09-18','MedPharma Ltd',2,4.5,'In Stock','2026-09-23 11:50:56.603','2026-09-23 11:50:56.603'),(28,'MED-028','multivitamin pediatric syrup 100ml|multivitamins & minerals|100ml|syrup',NULL,NULL,'Multivitamin Pediatric Syrup 100ml','Multivitamins & Minerals','Vi-Daylin','100ml','Syrup','Supplements','BAT-2026-28',80,20,'2028-05-15','MedPharma Ltd',1.5,3.5,'In Stock','2026-09-23 11:50:56.654','2026-09-23 11:50:56.654'),(29,'MED-029','oral rehydration salts (ors) sachet|sodium chloride + glucose|sachet20.5g|powder',NULL,NULL,'Oral Rehydration Salts (ORS) Sachet','Sodium Chloride + Glucose','Hydralyte','Sachet 20.5g','Powder','Gastrointestinal','BAT-2026-29',400,80,'2029-06-30','Apex Medical Corp',0.2,0.6,'In Stock','2026-09-23 11:50:56.705','2026-09-23 11:50:56.705'),(30,'MED-030','normal saline 0.9% 500ml iv|sodium chloride 0.9%|500ml|iv infusion',NULL,NULL,'Normal Saline 0.9% 500ml IV','Sodium Chloride 0.9%','Baxter','500ml','IV Infusion','IV Fluids','BAT-2026-30',180,40,'2028-11-30','Apex Medical Corp',1,2.5,'In Stock','2026-09-23 11:50:56.755','2026-09-23 11:50:56.755');
/*!40000 ALTER TABLE `medicines` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `newborn_deliveries`
--

DROP TABLE IF EXISTS `newborn_deliveries`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `newborn_deliveries` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `delivery_id` varchar(50) NOT NULL,
  `mother_id` varchar(50) NOT NULL,
  `mother_name` varchar(255) NOT NULL,
  `baby_name` varchar(255) DEFAULT NULL,
  `gender` varchar(20) NOT NULL DEFAULT 'Male',
  `birth_datetime` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `gestational_age_weeks` int(11) DEFAULT 39,
  `delivery_type` varchar(100) NOT NULL DEFAULT 'Spontaneous Vaginal Delivery (SVD)',
  `birth_weight_kg` double NOT NULL DEFAULT 3.2,
  `head_circumference_cm` double DEFAULT 34.5,
  `length_cm` double DEFAULT 50,
  `apgar_1min` int(11) NOT NULL DEFAULT 9,
  `apgar_5min` int(11) NOT NULL DEFAULT 10,
  `apgar_10min` int(11) DEFAULT NULL,
  `resuscitation_required` tinyint(1) NOT NULL DEFAULT 0,
  `cry_at_birth` varchar(100) NOT NULL DEFAULT 'Immediate & Vigorous',
  `cord_clamping_status` varchar(100) DEFAULT 'Delayed Cord Clamping (DCC) Done',
  `vitamin_k_administered` tinyint(1) NOT NULL DEFAULT 1,
  `eye_ointment_applied` tinyint(1) NOT NULL DEFAULT 1,
  `bcg_polio_given` tinyint(1) NOT NULL DEFAULT 0,
  `birth_attendant` varchar(255) NOT NULL,
  `pediatrician_attending` varchar(255) DEFAULT NULL,
  `complications` varchar(500) DEFAULT 'None',
  `admission_ward` varchar(100) NOT NULL DEFAULT 'Maternity Ward (Rooming-in)',
  `bed_no` varchar(50) DEFAULT NULL,
  `maternal_blood_group` varchar(20) DEFAULT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'HEALTHY',
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `newborn_deliveries_delivery_id_key` (`delivery_id`),
  KEY `newborn_deliveries_mother_id_idx` (`mother_id`),
  KEY `newborn_deliveries_delivery_type_idx` (`delivery_type`),
  KEY `newborn_deliveries_status_idx` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `newborn_deliveries`
--

LOCK TABLES `newborn_deliveries` WRITE;
/*!40000 ALTER TABLE `newborn_deliveries` DISABLE KEYS */;
/*!40000 ALTER TABLE `newborn_deliveries` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notices`
--

DROP TABLE IF EXISTS `notices`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `notices` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `notice_type` varchar(50) NOT NULL DEFAULT 'Event',
  `content` text NOT NULL,
  `date_stamp` varchar(100) NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notices`
--

LOCK TABLES `notices` WRITE;
/*!40000 ALTER TABLE `notices` DISABLE KEYS */;
INSERT INTO `notices` VALUES (1,'Cardiology Ward Maintenance Notice','Alert','Room 4 cardiac monitoring equipment undergoing scheduled calibration between 2 PM - 4 PM.','Aug 01, 2026','2026-09-21 21:22:31.140'),(2,'Free Pediatrics Vaccination Drive','Event','Hospital hosting community child vaccination campaign at Ground Floor reception annex.','Aug 03, 2026','2026-09-21 21:22:31.140'),(3,'Staff Meeting at 4:30 PM','General','All reception & triage staff report to Main Conference Hall for operational briefing.','Aug 01, 2026','2026-09-21 21:22:31.140');
/*!40000 ALTER TABLE `notices` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notifications`
--

DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `notifications` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `message` text NOT NULL,
  `type` varchar(50) NOT NULL DEFAULT 'NOTIFICATION',
  `priority` varchar(50) NOT NULL DEFAULT 'NORMAL',
  `recipient_role` varchar(50) DEFAULT 'ALL',
  `recipient_email` varchar(255) DEFAULT NULL,
  `related_entity` varchar(100) DEFAULT NULL,
  `related_entity_id` varchar(100) DEFAULT NULL,
  `patient_id` varchar(50) DEFAULT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `notifications_recipient_role_idx` (`recipient_role`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notifications`
--

LOCK TABLES `notifications` WRITE;
/*!40000 ALTER TABLE `notifications` DISABLE KEYS */;
INSERT INTO `notifications` VALUES (1,'Hospital System Backup Completed','Automated electronic health record (EMR) database snapshot verified.','SYSTEM','LOW','ADMIN',NULL,'SYSTEM',NULL,NULL,0,'2026-09-23 11:50:53.977'),(2,'Pharmacy Formulary Inventory Audit','Quarterly medicine stock and revenue ledger verified.','INVENTORY','NORMAL','ADMIN',NULL,'MEDICINE',NULL,NULL,0,'2026-09-23 11:50:53.977'),(3,'New Patient Registration','Patient Dirir (NH-5866) registered in Reception Directory.','PATIENT','NORMAL','RECEPTIONIST',NULL,'PATIENT','NH-5866','NH-5866',0,'2026-09-23 11:50:53.977'),(4,'Scheduled Appointment Check-in','Amina Mohamed arrived for 09:30 AM Cardiology consultation.','QUEUE','NORMAL','RECEPTIONIST',NULL,'APPOINTMENT','101','NH-3557',0,'2026-09-23 11:50:53.977'),(5,'New Waiting Patient Checked In','Nimco Abshir Cali (NH-3557) checked in for Consultation in Cardiology.','QUEUE','HIGH','DOCTOR','doctor@hms.com','QUEUE_VISIT','1','NH-3557',0,'2026-09-23 11:50:53.977'),(6,'Diagnostic Lab Results Ready','Complete Blood Count (CBC) & Lipid Profile finalized for Patient Nimco Abshir Cali.','LAB','NORMAL','DOCTOR','doctor@hms.com','LAB_REQUEST','1','NH-3557',0,'2026-09-23 11:50:53.977'),(7,'New Inpatient Admission','Patient Nuur Mohamed admitted to General Ward, Room 2 - Bed 04.','INPATIENT','NORMAL','NURSE',NULL,'ADMISSION','1','NH-1002',0,'2026-09-23 11:50:53.977'),(8,'Bedside Vitals Check Scheduled','Post-op vital sign observations due for Ward Bed 04.','VITALS','HIGH','NURSE',NULL,'VITAL_SIGNS',NULL,'NH-1002',0,'2026-09-23 11:50:53.977'),(9,'New Lab Order Dispatched','Dr. Ahmed Ali requested Urgent Troponin & CBC diagnostics for Patient NH-3557.','LAB','HIGH','LAB_TECHNICIAN',NULL,'LAB_REQUEST','1','NH-3557',1,'2026-09-23 11:50:53.977'),(10,'New Electronic Prescription Dispatched','Rx #RX-8841 generated for Nimco Abshir Cali (Amoxicillin 500mg, Paracetamol).','PHARMACY','NORMAL','PHARMACIST',NULL,'PRESCRIPTION','1','NH-3557',0,'2026-09-23 11:50:53.977'),(11,'Pharmacy Inventory Stock Warning','Amoxicillin 500mg Capsules below minimum buffer threshold of 20 units.','INVENTORY','HIGH','PHARMACIST',NULL,'MEDICINE','1',NULL,0,'2026-09-23 11:50:53.977'),(12,'New Radiology Scan Ordered','Dr. Ahmed Ali ordered Chest Radiograph (PA View) for Patient Dirir.','RADIOLOGY','NORMAL','RADIOLOGIST',NULL,'RADIOLOGY_REQUEST','1','NH-5866',0,'2026-09-23 11:50:53.977');
/*!40000 ALTER TABLE `notifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `nurse_assignments`
--

DROP TABLE IF EXISTS `nurse_assignments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `nurse_assignments` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nurse_id` int(11) NOT NULL,
  `nurse_name` varchar(255) NOT NULL,
  `ward_name` varchar(100) NOT NULL,
  `shift` varchar(50) NOT NULL DEFAULT 'Morning',
  `patient_ids_json` text DEFAULT NULL,
  `assigned_date` varchar(100) NOT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'Active',
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `nurse_assignments_nurse_id_idx` (`nurse_id`),
  KEY `nurse_assignments_ward_name_idx` (`ward_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `nurse_assignments`
--

LOCK TABLES `nurse_assignments` WRITE;
/*!40000 ALTER TABLE `nurse_assignments` DISABLE KEYS */;
/*!40000 ALTER TABLE `nurse_assignments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `nurse_shifts`
--

DROP TABLE IF EXISTS `nurse_shifts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `nurse_shifts` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nurse_id` int(11) NOT NULL,
  `nurse_name` varchar(255) NOT NULL,
  `ward_name` varchar(100) NOT NULL,
  `shift` varchar(50) NOT NULL,
  `start_time` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `end_time` datetime(3) DEFAULT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'ACTIVE',
  `notes` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `nurse_shifts_nurse_id_idx` (`nurse_id`),
  KEY `nurse_shifts_ward_name_idx` (`ward_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `nurse_shifts`
--

LOCK TABLES `nurse_shifts` WRITE;
/*!40000 ALTER TABLE `nurse_shifts` DISABLE KEYS */;
/*!40000 ALTER TABLE `nurse_shifts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `nursing_assessments`
--

DROP TABLE IF EXISTS `nursing_assessments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `nursing_assessments` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_id` varchar(50) NOT NULL,
  `admission_id` varchar(50) DEFAULT NULL,
  `nurse_id` int(11) DEFAULT NULL,
  `nurse_name` varchar(255) NOT NULL,
  `assessment_type` varchar(50) NOT NULL DEFAULT 'INITIAL',
  `general_condition` varchar(100) DEFAULT NULL,
  `consciousness` varchar(100) DEFAULT 'Alert & Oriented',
  `pain_level` int(11) DEFAULT 0,
  `mobility` varchar(100) DEFAULT 'Independent',
  `nutrition` varchar(100) DEFAULT 'Normal Diet',
  `hydration` varchar(100) DEFAULT 'Adequate',
  `respiratory` varchar(255) DEFAULT 'Clear / Unlabored',
  `cardiovascular` varchar(255) DEFAULT 'Regular rhythm / Good pulses',
  `neurological` varchar(255) DEFAULT 'Intact / PERRLA',
  `skin_condition` varchar(255) DEFAULT 'Intact / Warm & Dry',
  `elimination` varchar(255) DEFAULT 'Normal bowel & bladder',
  `allergies` text DEFAULT NULL,
  `fall_risk` varchar(50) DEFAULT 'LOW',
  `infection_risk` varchar(50) DEFAULT 'LOW',
  `special_needs` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `nursing_assessments_patient_id_idx` (`patient_id`),
  KEY `nursing_assessments_admission_id_idx` (`admission_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `nursing_assessments`
--

LOCK TABLES `nursing_assessments` WRITE;
/*!40000 ALTER TABLE `nursing_assessments` DISABLE KEYS */;
/*!40000 ALTER TABLE `nursing_assessments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `nursing_discharges`
--

DROP TABLE IF EXISTS `nursing_discharges`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `nursing_discharges` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_id` varchar(50) NOT NULL,
  `admission_id` varchar(50) NOT NULL,
  `final_vitals_json` text DEFAULT NULL,
  `patient_condition` varchar(255) DEFAULT NULL,
  `med_instructions` text DEFAULT NULL,
  `wound_instructions` text DEFAULT NULL,
  `follow_up_instructions` text DEFAULT NULL,
  `belongings_checked` tinyint(1) NOT NULL DEFAULT 1,
  `nursing_summary` text NOT NULL,
  `nurse_id` int(11) DEFAULT NULL,
  `nurse_name` varchar(255) NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `nursing_discharges_patient_id_idx` (`patient_id`),
  KEY `nursing_discharges_admission_id_idx` (`admission_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `nursing_discharges`
--

LOCK TABLES `nursing_discharges` WRITE;
/*!40000 ALTER TABLE `nursing_discharges` DISABLE KEYS */;
/*!40000 ALTER TABLE `nursing_discharges` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `nursing_handovers`
--

DROP TABLE IF EXISTS `nursing_handovers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `nursing_handovers` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `ward_name` varchar(100) NOT NULL,
  `shift` varchar(50) NOT NULL,
  `from_nurse_id` int(11) DEFAULT NULL,
  `from_nurse_name` varchar(255) NOT NULL,
  `to_nurse_id` int(11) DEFAULT NULL,
  `to_nurse_name` varchar(255) DEFAULT NULL,
  `handover_date` varchar(100) NOT NULL,
  `handover_time` varchar(100) NOT NULL,
  `patient_summary_json` text DEFAULT NULL,
  `critical_notes` text DEFAULT NULL,
  `pending_tasks_notes` text DEFAULT NULL,
  `acknowledged` tinyint(1) NOT NULL DEFAULT 0,
  `acknowledged_at` datetime(3) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `nursing_handovers_ward_name_idx` (`ward_name`),
  KEY `nursing_handovers_shift_idx` (`shift`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `nursing_handovers`
--

LOCK TABLES `nursing_handovers` WRITE;
/*!40000 ALTER TABLE `nursing_handovers` DISABLE KEYS */;
/*!40000 ALTER TABLE `nursing_handovers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `nursing_notes`
--

DROP TABLE IF EXISTS `nursing_notes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `nursing_notes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_id` varchar(50) NOT NULL,
  `admission_id` varchar(50) DEFAULT NULL,
  `nurse_id` int(11) DEFAULT NULL,
  `nurse_name` varchar(255) NOT NULL,
  `note_type` varchar(50) NOT NULL DEFAULT 'PROGRESS',
  `patient_condition` varchar(100) DEFAULT NULL,
  `complaints` text DEFAULT NULL,
  `symptoms` text DEFAULT NULL,
  `observations` text DEFAULT NULL,
  `interventions` text DEFAULT NULL,
  `response_to_treatment` text DEFAULT NULL,
  `doctor_communicated` tinyint(1) NOT NULL DEFAULT 0,
  `education_given` text DEFAULT NULL,
  `notes` text NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `nursing_notes_patient_id_idx` (`patient_id`),
  KEY `nursing_notes_admission_id_idx` (`admission_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `nursing_notes`
--

LOCK TABLES `nursing_notes` WRITE;
/*!40000 ALTER TABLE `nursing_notes` DISABLE KEYS */;
/*!40000 ALTER TABLE `nursing_notes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `nursing_tasks`
--

DROP TABLE IF EXISTS `nursing_tasks`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `nursing_tasks` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_id` varchar(50) DEFAULT NULL,
  `patient_name` varchar(255) DEFAULT NULL,
  `admission_id` varchar(50) DEFAULT NULL,
  `ward_name` varchar(100) DEFAULT NULL,
  `bed_no` varchar(50) DEFAULT NULL,
  `task_type` varchar(100) NOT NULL,
  `title` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `priority` varchar(50) NOT NULL DEFAULT 'NORMAL',
  `due_date` varchar(100) NOT NULL,
  `due_time` varchar(100) DEFAULT NULL,
  `assigned_nurse_id` int(11) DEFAULT NULL,
  `assigned_nurse_name` varchar(255) DEFAULT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'PENDING',
  `completed_at` datetime(3) DEFAULT NULL,
  `completed_by` varchar(255) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `nursing_tasks_patient_id_idx` (`patient_id`),
  KEY `nursing_tasks_ward_name_idx` (`ward_name`),
  KEY `nursing_tasks_status_idx` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `nursing_tasks`
--

LOCK TABLES `nursing_tasks` WRITE;
/*!40000 ALTER TABLE `nursing_tasks` DISABLE KEYS */;
/*!40000 ALTER TABLE `nursing_tasks` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `patient_educations`
--

DROP TABLE IF EXISTS `patient_educations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `patient_educations` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_id` varchar(50) NOT NULL,
  `admission_id` varchar(50) DEFAULT NULL,
  `topic` varchar(255) NOT NULL,
  `education_details` text NOT NULL,
  `understanding_level` varchar(100) DEFAULT 'Good Comprehension',
  `recipient` varchar(100) DEFAULT 'Patient & Family',
  `nurse_id` int(11) DEFAULT NULL,
  `nurse_name` varchar(255) NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `patient_educations_patient_id_idx` (`patient_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `patient_educations`
--

LOCK TABLES `patient_educations` WRITE;
/*!40000 ALTER TABLE `patient_educations` DISABLE KEYS */;
/*!40000 ALTER TABLE `patient_educations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `patients`
--

DROP TABLE IF EXISTS `patients`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `patients` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_id` varchar(50) NOT NULL,
  `full_name` varchar(255) NOT NULL,
  `phone` varchar(50) DEFAULT NULL,
  `blood_group` varchar(20) DEFAULT 'Unknown',
  `age` int(11) DEFAULT NULL,
  `gender` varchar(20) DEFAULT 'Male',
  `address` varchar(255) DEFAULT NULL,
  `assigned_doctor` varchar(255) DEFAULT NULL,
  `patient_type` varchar(50) DEFAULT 'OUTPATIENT',
  `allergies` text DEFAULT NULL,
  `medical_history` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `patients_patient_id_key` (`patient_id`),
  KEY `patients_patient_id_idx` (`patient_id`),
  KEY `patients_full_name_idx` (`full_name`),
  KEY `patients_phone_idx` (`phone`),
  KEY `patients_created_at_idx` (`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `patients`
--

LOCK TABLES `patients` WRITE;
/*!40000 ALTER TABLE `patients` DISABLE KEYS */;
INSERT INTO `patients` VALUES (1,'1','moah','+252617887878','A+',67,'Male','Mogadishu',NULL,'OUTPATIENT',NULL,NULL,'2026-09-24 06:13:03.136','2026-09-24 08:45:58.070'),(2,'2','gu','+252612334335','Unknown',76,'Male','Mogadishu',NULL,'OUTPATIENT',NULL,'\n[9/24/2026] Completed Medication: Amoxicillin + Clavulanic Acid 625mg (14 units) prescribed by Dr. Ahmed Ali. Dispensed by Pharmacist Fatima Warsame.','2026-09-24 06:19:40.863','2026-09-24 10:57:09.610'),(3,'3','hy','+252613223336','A+',76,'Male','Mogadishu',NULL,'OUTPATIENT',NULL,NULL,'2026-09-24 06:25:28.143','2026-09-24 06:42:01.231'),(4,'4','mohamed ali','+252613433234','A-',87,'Male','Mogadishu','Dr. Ahmed Ali','OUTPATIENT',NULL,NULL,'2026-09-24 06:43:25.062','2026-09-24 06:43:35.225'),(5,'5','moha','+252617346477','Unknown',55,'Male','Mogadishu',NULL,'OUTPATIENT',NULL,NULL,'2026-09-24 07:14:42.980','2026-09-24 07:14:42.980'),(6,'6','mire','+252616222363','Unknown',43,'Male','Mogadishu',NULL,'OUTPATIENT',NULL,NULL,'2026-09-24 07:15:52.753','2026-09-24 07:15:52.753'),(7,'7','hure mire','+252614263366','Unknown',32,'Male','Mogadishu',NULL,'OUTPATIENT',NULL,NULL,'2026-09-24 07:16:19.070','2026-09-24 07:16:19.070'),(8,'8','kiroole biyoole','+252612434555','Unknown',43,'Male','Mogadishu',NULL,'OUTPATIENT',NULL,NULL,'2026-09-24 10:47:31.265','2026-09-24 10:47:31.265');
/*!40000 ALTER TABLE `patients` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payment_allocations`
--

DROP TABLE IF EXISTS `payment_allocations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `payment_allocations` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `payment_id` int(11) NOT NULL,
  `invoice_id` int(11) NOT NULL,
  `amount_allocated` double NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payment_allocations`
--

LOCK TABLES `payment_allocations` WRITE;
/*!40000 ALTER TABLE `payment_allocations` DISABLE KEYS */;
/*!40000 ALTER TABLE `payment_allocations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payments`
--

DROP TABLE IF EXISTS `payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `payments` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_name` varchar(255) NOT NULL,
  `patient_id` varchar(100) DEFAULT NULL,
  `visit_id` varchar(50) DEFAULT NULL,
  `doctor_name` varchar(255) DEFAULT NULL,
  `department` varchar(255) DEFAULT NULL,
  `invoice_no` varchar(100) DEFAULT NULL,
  `service_type` varchar(50) DEFAULT NULL,
  `related_id` varchar(100) DEFAULT NULL,
  `services_summary` varchar(500) DEFAULT NULL,
  `items_json` text DEFAULT NULL,
  `subtotal` double DEFAULT 0,
  `discount` double DEFAULT 0,
  `tax` double DEFAULT 0,
  `amount` double NOT NULL,
  `payment_method` varchar(50) NOT NULL DEFAULT 'Cash',
  `status` varchar(50) NOT NULL DEFAULT 'Paid',
  `receipt_no` varchar(100) DEFAULT NULL,
  `reference_no` varchar(100) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `received_by_id` int(11) DEFAULT NULL,
  `received_by_name` varchar(255) DEFAULT NULL,
  `received_by_role` varchar(50) DEFAULT NULL,
  `is_void` tinyint(1) NOT NULL DEFAULT 0,
  `void_reason` text DEFAULT NULL,
  `voided_at` datetime(3) DEFAULT NULL,
  `voided_by` varchar(255) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payments`
--

LOCK TABLES `payments` WRITE;
/*!40000 ALTER TABLE `payments` DISABLE KEYS */;
INSERT INTO `payments` VALUES (1,'moah','1',NULL,NULL,NULL,'INV-REG-383150','General',NULL,'Patient Registration & Master File Card (OUTPATIENT)',NULL,5,0,0,5,'EVC Plus','Paid',NULL,NULL,NULL,NULL,'Sarah Johnson','RECEPTIONIST',0,NULL,NULL,NULL,'2026-09-24 06:13:03.217'),(2,'moah','1',NULL,NULL,NULL,'INV-CHK-554928','General',NULL,'Consultation Check-In Fee (Cardiology - Dr. Ahmed Ali)',NULL,5,0,0,5,'Cash','Paid',NULL,NULL,NULL,NULL,'Sarah Johnson','RECEPTIONIST',0,NULL,NULL,NULL,'2026-09-24 06:15:54.981'),(3,'gu','2',NULL,NULL,NULL,'INV-REG-780883','General',NULL,'Patient Registration & Master File Card (OUTPATIENT)',NULL,5,0,0,5,'EVC Plus','Paid',NULL,NULL,NULL,NULL,'Sarah Johnson','RECEPTIONIST',0,NULL,NULL,NULL,'2026-09-24 06:19:40.937'),(4,'hy','3',NULL,NULL,NULL,'INV-REG-128172','General',NULL,'Patient Registration & Master File Card (OUTPATIENT)',NULL,5,0,0,5,'EVC Plus','Paid',NULL,NULL,NULL,NULL,'Sarah Johnson','RECEPTIONIST',0,NULL,NULL,NULL,'2026-09-24 06:25:28.276'),(5,'mohamed ali','4',NULL,NULL,NULL,'INV-REG-205086','General',NULL,'Patient Registration & Master File Card (OUTPATIENT)',NULL,5,0,0,5,'EVC Plus','Paid',NULL,NULL,NULL,NULL,'Sarah Johnson','RECEPTIONIST',0,NULL,NULL,NULL,'2026-09-24 06:43:25.133'),(6,'moha','5',NULL,NULL,NULL,'INV-REG-082993','General',NULL,'Patient Registration & Master File Card (OUTPATIENT)',NULL,5,0,0,5,'EVC Plus','Paid',NULL,NULL,NULL,NULL,'Sarah Johnson','RECEPTIONIST',0,NULL,NULL,NULL,'2026-09-24 07:14:43.048'),(7,'mire','6',NULL,NULL,NULL,'INV-REG-152766','General',NULL,'Patient Registration & Master File Card (OUTPATIENT)',NULL,5,0,0,5,'EVC Plus','Paid',NULL,NULL,NULL,NULL,'Sarah Johnson','RECEPTIONIST',0,NULL,NULL,NULL,'2026-09-24 07:15:52.815'),(8,'hure mire','7',NULL,NULL,NULL,'INV-REG-179087','General',NULL,'Patient Registration & Master File Card (OUTPATIENT)',NULL,5,0,0,5,'EVC Plus','Paid',NULL,NULL,NULL,NULL,'Sarah Johnson','RECEPTIONIST',0,NULL,NULL,NULL,'2026-09-24 07:16:19.174'),(9,'mire','PAT-APT-1','APT-1','Dr. Ahmed Ali','General Medicine','INV-APT-293816178','Appointment Fee','1','Consultation Fee (Dr. Ahmed Ali - General Consultation)','[{\"item_name\":\"Appointment Consultation Fee (Dr. Ahmed Ali)\",\"description\":\"General Consultation scheduled on 2026-09-30 at 09:00 AM\",\"quantity\":1,\"unit_price\":10,\"amount\":10}]',10,0,0,10,'Cash','Paid','TXN-APT-293816762',NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,'2026-09-24 07:18:13.831'),(10,'gu','2',NULL,'Dr. Ahmed Ali','Diagnostics (Lab & Rad)','INV-DIAG-107954','Diagnostics',NULL,'Lab: malaria, Liver Function Test (LFT) ($38.00) | Radiology: X-Ray: Lumbar Spine (AP/Lat) (Chest) ($35.00)','[{\"name\":\"malaria\",\"price\":8,\"department\":\"Laboratory\",\"notes\":\"\"},{\"name\":\"Liver Function Test (LFT)\",\"price\":30,\"department\":\"Laboratory\",\"notes\":\"\"},{\"name\":\"X-Ray: Lumbar Spine (AP/Lat) (Chest)\",\"price\":35,\"department\":\"Radiology\",\"notes\":\"Clinical Consultation\"}]',73,0,0,73,'Cash','Paid','REC-107954',NULL,NULL,NULL,'Sarah Johnson','RECEPTIONIST',0,NULL,NULL,NULL,'2026-09-24 08:55:11.202'),(11,'gu','2','2','Dr. Ahmed Ali','Pharmacy','INV-RX-982043','PRESCRIPTION_BILLING','1','Amoxicillin + Clavulanic Acid 625mg (x14)','{\"prescription_ids\":[1],\"cashier\":\"Sarah Johnson\",\"customer_type\":\"PRESCRIPTION_PATIENT\",\"payment_amount\":6.08,\"remaining_balance\":42.92,\"dispensed_quantity\":1,\"remaining_quantity\":13,\"items\":[{\"id\":1,\"medication\":\"Amoxicillin + Clavulanic Acid 625mg\",\"strength\":\"625mg\",\"dosage_form\":\"Tablet\",\"unit_price\":3.5,\"quantity_dispensed\":1,\"total_dispensed\":1,\"remaining_quantity\":13,\"subtotal\":3.5}],\"notes\":\"Partial/Full prescription payment: $6.08 received. Dispensed 1 units by Fatima Warsame.\"}',6.08,0,0,6.08,'Cash','Partial','INV-RX-982043',NULL,NULL,2,'Sarah Johnson','RECEPTIONIST',0,NULL,NULL,NULL,'2026-09-24 09:01:33.381'),(12,'kiroole biyoole','8',NULL,NULL,NULL,'INV-REG-851306','General',NULL,'Patient Registration & Master File Card (OUTPATIENT)',NULL,5,0,0,5,'EVC Plus','Paid',NULL,NULL,NULL,NULL,'Sarah Johnson','RECEPTIONIST',0,NULL,NULL,NULL,'2026-09-24 10:47:31.361'),(13,'h','HOSPITAL-EXPENSE',NULL,NULL,'Administration','EXP-802340-417','Hospital Expense','1','Hospital Expense - water [Water]',NULL,-5,0,0,-5,'Cash','Paid','TXN-EXP-1-2361',NULL,'Expense recorded: water (Water) via Cash',1,'System Administrator','ADMIN',0,NULL,NULL,NULL,'2026-09-24 11:03:22.386'),(14,'Fatima Warsame','EMP-5',NULL,NULL,'Pharmacy','EXP-SAL-883858-817','Staff Salary','2','Staff Salary (September 2026) - Fatima Warsame [Pharmacy]',NULL,-12,0,0,-12,'Cash','Paid','TXN-SAL-2-3872','SAL-September2026-5-9616','Staff Salary for September 2026 - Fatima Warsame',1,'System Administrator','ADMIN',0,NULL,NULL,NULL,'2026-09-24 11:04:43.880');
/*!40000 ALTER TABLE `payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `pharmacy_alerts`
--

DROP TABLE IF EXISTS `pharmacy_alerts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `pharmacy_alerts` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `alert_id` varchar(50) NOT NULL,
  `alert_type` varchar(50) NOT NULL,
  `medicine_name` varchar(255) NOT NULL,
  `batch_number` varchar(100) DEFAULT NULL,
  `message` text NOT NULL,
  `severity` varchar(50) NOT NULL DEFAULT 'WARNING',
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `pharmacy_alerts_alert_id_key` (`alert_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `pharmacy_alerts`
--

LOCK TABLES `pharmacy_alerts` WRITE;
/*!40000 ALTER TABLE `pharmacy_alerts` DISABLE KEYS */;
/*!40000 ALTER TABLE `pharmacy_alerts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `pharmacy_stock_requests`
--

DROP TABLE IF EXISTS `pharmacy_stock_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `pharmacy_stock_requests` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `request_no` varchar(50) NOT NULL,
  `item_id` int(11) DEFAULT NULL,
  `item_name` varchar(255) NOT NULL,
  `category` varchar(100) DEFAULT 'Medicine',
  `quantity_requested` double NOT NULL,
  `quantity_approved` double DEFAULT 0,
  `unit` varchar(50) DEFAULT 'Units',
  `urgency` varchar(50) DEFAULT 'Normal',
  `status` varchar(50) NOT NULL DEFAULT 'PENDING',
  `requested_by` varchar(255) NOT NULL,
  `approved_by` varchar(255) DEFAULT NULL,
  `fulfilled_by` varchar(255) DEFAULT NULL,
  `fulfilled_at` datetime(3) DEFAULT NULL,
  `reason` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `pharmacy_stock_requests_request_no_key` (`request_no`),
  KEY `pharmacy_stock_requests_status_idx` (`status`),
  KEY `pharmacy_stock_requests_item_name_idx` (`item_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `pharmacy_stock_requests`
--

LOCK TABLES `pharmacy_stock_requests` WRITE;
/*!40000 ALTER TABLE `pharmacy_stock_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `pharmacy_stock_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `postnatal_checks`
--

DROP TABLE IF EXISTS `postnatal_checks`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `postnatal_checks` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `mother_id` varchar(50) NOT NULL,
  `mother_name` varchar(255) NOT NULL,
  `baby_id` varchar(50) DEFAULT NULL,
  `hours_postpartum` int(11) DEFAULT 2,
  `fundal_height` varchar(100) DEFAULT 'At Umbilicus, Well Contracted',
  `lochia_amount` varchar(50) DEFAULT 'Moderate Rubra',
  `perineum_status` varchar(100) DEFAULT 'Intact / Healing Well',
  `pph_risk_level` varchar(50) DEFAULT 'LOW',
  `blood_pressure` varchar(50) DEFAULT '118/76',
  `pulse` int(11) DEFAULT 78,
  `temperature` double DEFAULT 98.4,
  `breast_condition` varchar(100) DEFAULT 'Soft / Colostrum Present',
  `voiding_status` varchar(100) DEFAULT 'Normal / Spontaneous',
  `emotional_status` varchar(100) DEFAULT 'Bonding Well / Calm',
  `newborn_feeding` varchar(100) DEFAULT 'Exclusive Breastfeeding',
  `examined_by` varchar(255) DEFAULT 'Midwife / Nurse',
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `postnatal_checks_mother_id_idx` (`mother_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `postnatal_checks`
--

LOCK TABLES `postnatal_checks` WRITE;
/*!40000 ALTER TABLE `postnatal_checks` DISABLE KEYS */;
/*!40000 ALTER TABLE `postnatal_checks` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `prescription_items`
--

DROP TABLE IF EXISTS `prescription_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `prescription_items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `prescription_id` int(11) NOT NULL,
  `medicine_name` varchar(255) NOT NULL,
  `strength` varchar(100) DEFAULT NULL,
  `dosage_form` varchar(100) DEFAULT 'Tablet',
  `quantity` int(11) NOT NULL DEFAULT 1,
  `dispensed_quantity` int(11) NOT NULL DEFAULT 0,
  `dose` varchar(100) DEFAULT NULL,
  `frequency` varchar(100) DEFAULT NULL,
  `duration` varchar(100) DEFAULT '7 Days',
  `route` varchar(50) DEFAULT 'Oral',
  `instructions` text DEFAULT NULL,
  `unit_price` double NOT NULL DEFAULT 5,
  `total_price` double NOT NULL DEFAULT 5,
  `dispense_status` varchar(50) NOT NULL DEFAULT 'PENDING',
  `dispensed_at` datetime(3) DEFAULT NULL,
  `dispensed_by` varchar(255) DEFAULT NULL,
  `batch_number` varchar(100) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `prescription_items_prescription_id_idx` (`prescription_id`),
  CONSTRAINT `prescription_items_prescription_id_fkey` FOREIGN KEY (`prescription_id`) REFERENCES `prescriptions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `prescription_items`
--

LOCK TABLES `prescription_items` WRITE;
/*!40000 ALTER TABLE `prescription_items` DISABLE KEYS */;
INSERT INTO `prescription_items` VALUES (1,1,'Amoxicillin + Clavulanic Acid 625mg','625mg','Tablet',14,1,'1 Tablet','Twice daily (BD)','7 Days','After meals','Take after meals',3.5,49,'DISPENSED','2026-09-24 10:57:09.558','Fatima Warsame','BAT-2026-01','2026-09-24 09:01:33.357');
/*!40000 ALTER TABLE `prescription_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `prescriptions`
--

DROP TABLE IF EXISTS `prescriptions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `prescriptions` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `prescription_id` varchar(50) DEFAULT NULL,
  `patient_name` varchar(255) NOT NULL,
  `patient_id` varchar(50) NOT NULL,
  `visit_id` varchar(50) DEFAULT NULL,
  `doctor_name` varchar(255) NOT NULL DEFAULT 'Dr. Ahmed Ali',
  `medication` varchar(255) DEFAULT NULL,
  `strength` varchar(100) DEFAULT NULL,
  `dosage` varchar(100) DEFAULT NULL,
  `frequency` varchar(100) DEFAULT NULL,
  `duration` varchar(100) DEFAULT '7 Days',
  `quantity` int(11) DEFAULT 1,
  `route` varchar(50) DEFAULT 'Oral',
  `instructions` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `total_amount` double NOT NULL DEFAULT 0,
  `paid_amount` double NOT NULL DEFAULT 0,
  `dispensed_quantity` int(11) NOT NULL DEFAULT 0,
  `payment_status` varchar(50) NOT NULL DEFAULT 'Pending Payment',
  `dispense_status` varchar(50) NOT NULL DEFAULT 'PENDING',
  `status` varchar(50) NOT NULL DEFAULT 'Pending Payment',
  `reception_verified` tinyint(1) NOT NULL DEFAULT 0,
  `reception_stamped` tinyint(1) NOT NULL DEFAULT 0,
  `reception_staff` varchar(255) DEFAULT NULL,
  `reception_verified_at` datetime(3) DEFAULT NULL,
  `dispensed_by` varchar(255) DEFAULT NULL,
  `dispensed_at` datetime(3) DEFAULT NULL,
  `batch_number` varchar(100) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `prescriptions_prescription_id_key` (`prescription_id`),
  KEY `prescriptions_patient_id_idx` (`patient_id`),
  KEY `prescriptions_prescription_id_idx` (`prescription_id`),
  KEY `prescriptions_status_idx` (`status`),
  KEY `prescriptions_payment_status_idx` (`payment_status`),
  KEY `prescriptions_dispense_status_idx` (`dispense_status`),
  KEY `prescriptions_created_at_idx` (`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `prescriptions`
--

LOCK TABLES `prescriptions` WRITE;
/*!40000 ALTER TABLE `prescriptions` DISABLE KEYS */;
INSERT INTO `prescriptions` VALUES (1,'RX-10025','gu','2','2','Dr. Ahmed Ali','Amoxicillin + Clavulanic Acid 625mg','625mg','1 Tablet','Twice daily (BD)','7 Days',14,'After meals','Take after meals','{\"total_quantity\":14,\"dispensed_quantity\":14,\"remaining_quantity\":0,\"paid_amount\":6.08,\"remaining_balance\":42.92,\"start_date\":\"2026-09-24\",\"expected_completion_date\":\"2026-10-01\",\"dispensing_history\":[{\"visit\":1,\"date\":\"2026-09-24T10:49:42.078Z\",\"payment_date\":\"2026-09-24T10:49:42.078Z\",\"pharmacist\":\"Sarah Johnson\",\"medicine\":\"Amoxicillin + Clavulanic Acid 625mg\",\"paid_amount\":6.08,\"payment_amount\":6.08,\"unit_price\":3.5,\"dispensed_today\":1,\"quantity\":1,\"already_dispensed\":1,\"remaining_quantity\":13,\"remaining_balance\":42.92,\"payment_method\":\"Cash\",\"reference_no\":\"INV-RX-982043\",\"invoice_no\":\"INV-RX-982043\",\"notes\":\"Partial/Full prescription payment: $6.08 received. Dispensed 1 units by Fatima Warsame.\"},{\"visit\":2,\"date\":\"2026-09-24T10:54:23.199Z\",\"quantity\":9,\"pharmacist\":\"Fatima Warsame\",\"batch_number\":\"BAT-2026-01\",\"payment_amount\":0,\"remaining_quantity\":4,\"remaining_balance\":0,\"notes\":\"Patient visit: Dose administered & tracked by Pharmacy\"},{\"visit\":3,\"date\":\"2026-09-24T10:57:09.558Z\",\"quantity\":4,\"pharmacist\":\"Fatima Warsame\",\"batch_number\":\"BAT-2026-01\",\"payment_amount\":0,\"remaining_quantity\":0,\"remaining_balance\":0,\"notes\":\"Patient visit: Dose administered & tracked by Pharmacy\"}],\"last_payment_at\":\"2026-09-24T10:49:42.079Z\",\"payment_invoice\":\"INV-RX-982043\",\"approved_by\":\"Sarah Johnson\",\"completion_date\":\"2026-09-24T10:57:09.558Z\",\"last_dispensed_at\":\"2026-09-24T10:57:09.558Z\",\"last_dispensed_by\":\"Fatima Warsame\"}',49,6.08,14,'Partially Paid','COMPLETED','Medication Completed',1,0,'Sarah Johnson','2026-09-24 10:49:42.079','Fatima Warsame','2026-09-24 10:57:09.558','BAT-2026-01','2026-09-24 09:01:33.357');
/*!40000 ALTER TABLE `prescriptions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `push_subscriptions`
--

DROP TABLE IF EXISTS `push_subscriptions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `push_subscriptions` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `endpoint` varchar(500) NOT NULL,
  `p256dh` text NOT NULL,
  `auth` text NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `push_subscriptions_endpoint_key` (`endpoint`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `push_subscriptions`
--

LOCK TABLES `push_subscriptions` WRITE;
/*!40000 ALTER TABLE `push_subscriptions` DISABLE KEYS */;
/*!40000 ALTER TABLE `push_subscriptions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `queue_visits`
--

DROP TABLE IF EXISTS `queue_visits`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `queue_visits` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `token_no` varchar(50) NOT NULL,
  `visit_id` varchar(50) DEFAULT NULL,
  `patient_name` varchar(255) NOT NULL,
  `patient_id` varchar(50) DEFAULT NULL,
  `patient_type` varchar(50) DEFAULT 'OUTPATIENT',
  `doctor_name` varchar(255) NOT NULL,
  `department` varchar(100) DEFAULT 'General',
  `visit_time` varchar(100) NOT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'Waiting',
  `bp` varchar(50) DEFAULT NULL,
  `temperature` varchar(50) DEFAULT NULL,
  `pulse` varchar(50) DEFAULT NULL,
  `spo2` varchar(50) DEFAULT NULL,
  `resp_rate` varchar(50) DEFAULT NULL,
  `weight` varchar(50) DEFAULT NULL,
  `height` varchar(50) DEFAULT NULL,
  `chief_complaint` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `queue_visits_token_no_idx` (`token_no`),
  KEY `queue_visits_patient_id_idx` (`patient_id`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `queue_visits`
--

LOCK TABLES `queue_visits` WRITE;
/*!40000 ALTER TABLE `queue_visits` DISABLE KEYS */;
INSERT INTO `queue_visits` VALUES (1,'A-101',NULL,'moah','1','OUTPATIENT','Dr. Ahmed Ali','Cardiology','09:15 AM','Completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-24 06:15:55.189'),(2,'A-102',NULL,'gu','2','OUTPATIENT','Dr. Ahmed Ali','Cardiology','09:23 AM','Completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-24 06:23:29.352'),(3,'A-103',NULL,'hy','3','OUTPATIENT','Dr. Ahmed Ali','Cardiology','09:25 AM','Waiting',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-24 06:25:30.293'),(4,'4',NULL,'mohamed ali','4','OUTPATIENT','Dr. Ahmed Ali','Cardiology','10:08 AM','Waiting',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-24 07:08:49.672'),(5,'5',NULL,'moha','5','OUTPATIENT','Unassigned','General OPD','10:14 AM','Waiting',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-24 07:14:48.758'),(6,'7',NULL,'hure mire','7','OUTPATIENT','Unassigned','General OPD','10:16 AM','Waiting',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-24 07:16:22.400'),(7,'8',NULL,'kiroole biyoole','8','OUTPATIENT','Unassigned','General OPD','01:47 PM','Waiting',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-24 10:47:37.336');
/*!40000 ALTER TABLE `queue_visits` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `radiology_requests`
--

DROP TABLE IF EXISTS `radiology_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `radiology_requests` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `request_id` varchar(50) DEFAULT NULL,
  `patient_name` varchar(255) NOT NULL,
  `patient_id` varchar(50) NOT NULL,
  `visit_id` varchar(50) DEFAULT NULL,
  `doctor_name` varchar(255) NOT NULL DEFAULT 'Dr. Ahmed Ali',
  `scan_type` varchar(255) NOT NULL,
  `body_part` varchar(255) DEFAULT NULL,
  `clinical_reason` text DEFAULT NULL,
  `requested_date` varchar(100) NOT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'Pending',
  `urgency` varchar(50) DEFAULT 'Normal',
  `payment_status` varchar(50) NOT NULL DEFAULT 'PENDING',
  `findings` text DEFAULT NULL,
  `impression` text DEFAULT NULL,
  `recommendations` text DEFAULT NULL,
  `performed_by` varchar(255) DEFAULT NULL,
  `attachment_url` longtext DEFAULT NULL,
  `total_fee` double DEFAULT 0,
  `test_prices_json` text DEFAULT NULL,
  `calculated_at` datetime(3) DEFAULT NULL,
  `paid_at` datetime(3) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `radiology_requests_request_id_key` (`request_id`),
  KEY `radiology_requests_patient_id_idx` (`patient_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `radiology_requests`
--

LOCK TABLES `radiology_requests` WRITE;
/*!40000 ALTER TABLE `radiology_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `radiology_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `rooms`
--

DROP TABLE IF EXISTS `rooms`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `rooms` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `room_no` varchar(50) NOT NULL,
  `room_name` varchar(100) DEFAULT NULL,
  `room_type` varchar(100) DEFAULT 'Standard',
  `capacity` int(11) NOT NULL DEFAULT 4,
  `daily_rate` double DEFAULT 25,
  `ward_id` int(11) DEFAULT NULL,
  `ward_name` varchar(100) NOT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'AVAILABLE',
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `rooms_ward_name_room_no_key` (`ward_name`,`room_no`),
  KEY `rooms_ward_id_idx` (`ward_id`),
  KEY `rooms_ward_name_idx` (`ward_name`),
  CONSTRAINT `rooms_ward_id_fkey` FOREIGN KEY (`ward_id`) REFERENCES `wards` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `rooms`
--

LOCK TABLES `rooms` WRITE;
/*!40000 ALTER TABLE `rooms` DISABLE KEYS */;
INSERT INTO `rooms` VALUES (1,'Room 101','Cardio & Respiratory Care','General Medical',4,25,1,'Medical Ward','AVAILABLE',NULL,'2026-09-21 21:22:31.296','2026-09-21 21:22:31.296'),(2,'Room 102','Gastroenterology & Renal','General Medical',4,25,1,'Medical Ward','AVAILABLE',NULL,'2026-09-21 21:22:31.399','2026-09-21 21:22:31.399'),(3,'Room 103','Stepdown Observation','Semi-Private',4,25,1,'Medical Ward','AVAILABLE',NULL,'2026-09-21 21:22:31.477','2026-09-21 21:22:31.477'),(4,'Room 201','Post-Op Recovery Room','Post-Surgery',4,25,2,'Surgical Ward','AVAILABLE',NULL,'2026-09-21 21:22:31.552','2026-09-21 21:22:31.552'),(5,'Room 202','Surgical Step-Down','Post-Surgery',4,25,2,'Surgical Ward','AVAILABLE',NULL,'2026-09-21 21:22:31.643','2026-09-21 21:22:31.643'),(6,'Room 203','Orthopedic Recovery','Specialized',4,25,2,'Surgical Ward','AVAILABLE',NULL,'2026-09-21 21:22:31.708','2026-09-21 21:22:31.708'),(7,'ICU-Bay 1','Critical Cardiac & Neuro','ICU',4,25,3,'Intensive Care Unit (ICU)','AVAILABLE',NULL,'2026-09-21 21:22:31.787','2026-09-21 21:22:31.787'),(8,'ICU-Bay 2','Trauma & Sepsis Pod','ICU',4,25,3,'Intensive Care Unit (ICU)','AVAILABLE',NULL,'2026-09-21 21:22:31.833','2026-09-21 21:22:31.833'),(9,'Room 301','Pediatric General Care','Pediatric',4,25,4,'Pediatric Ward','AVAILABLE',NULL,'2026-09-21 21:22:31.957','2026-09-21 21:22:31.957'),(10,'Room 302','Infant Observation Unit','Pediatric',4,25,4,'Pediatric Ward','AVAILABLE',NULL,'2026-09-21 21:22:32.094','2026-09-21 21:22:32.094'),(11,'Room 401','Postnatal Rooming-In','Maternity',4,25,5,'Maternity Ward','AVAILABLE',NULL,'2026-09-21 21:22:32.228','2026-09-21 21:22:32.228'),(12,'Room 402','High-Risk Antepartum','Maternity',4,25,5,'Maternity Ward','AVAILABLE',NULL,'2026-09-21 21:22:32.309','2026-09-21 21:22:32.309'),(13,'ER-Hold 1','Trauma Holding Unit','Emergency',4,25,6,'Emergency Ward','AVAILABLE',NULL,'2026-09-21 21:22:32.392','2026-09-21 21:22:32.392'),(14,'ER-Hold 2','Observation Bay','Emergency',4,25,6,'Emergency Ward','AVAILABLE',NULL,'2026-09-21 21:22:32.457','2026-09-21 21:22:32.457');
/*!40000 ALTER TABLE `rooms` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `supplier_payments`
--

DROP TABLE IF EXISTS `supplier_payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `supplier_payments` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `payment_no` varchar(50) NOT NULL,
  `po_id` varchar(191) DEFAULT NULL,
  `supplier_id` int(11) DEFAULT NULL,
  `supplier_name` varchar(255) NOT NULL,
  `amount` double NOT NULL DEFAULT 0,
  `payment_method` varchar(50) NOT NULL DEFAULT 'Cash',
  `payment_date` varchar(30) NOT NULL,
  `reference_no` varchar(100) DEFAULT NULL,
  `paid_by` varchar(255) NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `supplier_payments_payment_no_key` (`payment_no`),
  KEY `supplier_payments_po_id_idx` (`po_id`),
  KEY `supplier_payments_supplier_name_idx` (`supplier_name`),
  CONSTRAINT `supplier_payments_po_id_fkey` FOREIGN KEY (`po_id`) REFERENCES `inventory_purchase_orders` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `supplier_payments`
--

LOCK TABLES `supplier_payments` WRITE;
/*!40000 ALTER TABLE `supplier_payments` DISABLE KEYS */;
/*!40000 ALTER TABLE `supplier_payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `suppliers`
--

DROP TABLE IF EXISTS `suppliers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `suppliers` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `supplier_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `contact_person` varchar(255) DEFAULT NULL,
  `phone` varchar(50) DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'Active',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `suppliers_supplier_id_key` (`supplier_id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `suppliers`
--

LOCK TABLES `suppliers` WRITE;
/*!40000 ALTER TABLE `suppliers` DISABLE KEYS */;
INSERT INTO `suppliers` VALUES (1,'SUP-001','Apex Medical Corp','Abdi Hassan','+252 61 555 1010','sales@apexmedcorp.com','KM4 Medical District, Mogadishu','Active','2026-09-22 18:30:04.799'),(2,'SUP-002','MedPharma Ltd','Mariam Warsame','+252 61 555 2020','orders@medpharma.so','Waberi Commercial Zone, Mogadishu','Active','2026-09-22 18:30:04.817'),(3,'SUP-003','SomaTech Med Supply','Dr. Farah Ali','+252 61 555 3030','info@somatechsupply.com','Airport Road Plaza, Mogadishu','Active','2026-09-22 18:30:04.857'),(4,'SUP-004','BioLab Diagnostic & Pharma','Ahmed Nur','+252 61 555 4040','support@biolab.so','Hodan Pharma Hub, Mogadishu','Active','2026-09-22 18:30:04.878'),(5,'SUP-005','National Medical Distribution Co.','Khadija Osman','+252 61 555 5050','distribution@nmdc.so','Hamar Weyne Central, Mogadishu','Active','2026-09-22 18:30:04.902');
/*!40000 ALTER TABLE `suppliers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_presence`
--

DROP TABLE IF EXISTS `user_presence`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user_presence` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `user_id` int(11) NOT NULL,
  `user_name` varchar(255) DEFAULT NULL,
  `is_online` tinyint(1) NOT NULL DEFAULT 1,
  `last_seen` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_presence_user_id_key` (`user_id`),
  KEY `user_presence_user_id_idx` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_presence`
--

LOCK TABLES `user_presence` WRITE;
/*!40000 ALTER TABLE `user_presence` DISABLE KEYS */;
INSERT INTO `user_presence` VALUES (1,5,NULL,1,'2026-09-22 18:07:42.895','2026-09-22 18:07:42.898'),(2,4,NULL,1,'2026-09-23 06:15:32.205','2026-09-23 06:15:32.207'),(3,2,NULL,1,'2026-09-24 06:55:48.582','2026-09-24 06:55:48.584'),(4,3,NULL,1,'2026-09-24 09:31:22.272','2026-09-24 09:31:22.276');
/*!40000 ALTER TABLE `user_presence` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `users` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `email` varchar(255) NOT NULL,
  `hashed_password` varchar(255) NOT NULL,
  `full_name` varchar(255) NOT NULL,
  `role` enum('SUPER_ADMIN','ADMIN','DOCTOR','NURSE','PHARMACIST','LAB_TECHNICIAN','RADIOLOGIST','ACCOUNTANT','RECEPTIONIST','PATIENT') NOT NULL DEFAULT 'ADMIN',
  `department` varchar(100) DEFAULT 'Administration',
  `phone` varchar(50) DEFAULT NULL,
  `avatar_url` text DEFAULT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'Active',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `is_superuser` tinyint(1) NOT NULL DEFAULT 0,
  `email_verified_at` datetime(3) DEFAULT NULL,
  `email_verification_code_hash` varchar(255) DEFAULT NULL,
  `email_verification_expires_at` datetime(3) DEFAULT NULL,
  `email_verification_attempts` int(11) NOT NULL DEFAULT 0,
  `pwd_setup_token_hash` varchar(255) DEFAULT NULL,
  `pwd_setup_expires_at` datetime(3) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  `base_salary` double DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_email_key` (`email`),
  KEY `users_phone_idx` (`phone`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'admin@hms.com','$2a$10$DEEGf3UQw2gZCd/6Y49PJ.mWt6Gr8FOpWyHAAGfVN84Ii.dpw/kmW','System Administrator','ADMIN','Administration','+252 61 555 0100',NULL,'Active',1,1,NULL,NULL,NULL,0,NULL,NULL,'2026-09-21 21:22:30.238','2026-09-21 21:22:30.238',0),(2,'reception@hms.com','$2a$10$jSNlVKmCaNq2s0U7jbk8veYTcNo4BNyRqphoYu864iqYkQzQxLf4K','Sarah Johnson','RECEPTIONIST','Front Desk','+252 61 555 0200',NULL,'Active',1,0,NULL,NULL,NULL,0,NULL,NULL,'2026-09-21 21:22:30.365','2026-09-21 21:22:30.365',0),(3,'doctor@hms.com','$2a$10$FKkOEzu2X7CvjEpOfQdQFuc7USgXJ2fub8N2B9kOdS2WZJNyHo0ci','Dr. Ahmed Ali','DOCTOR','Cardiology','+252 61 555 0300',NULL,'Active',1,0,NULL,NULL,NULL,0,NULL,NULL,'2026-09-21 21:22:30.508','2026-09-21 21:22:30.508',0),(4,'lab@hms.com','$2a$10$q/M/hkT5xdjpqaItGFeU4ebDQpPuNzoCPL.AS2EfNsSK0a4RTXEcC','Liban Ali','LAB_TECHNICIAN','Laboratory','+252 61 555 0400',NULL,'Active',1,0,NULL,NULL,NULL,0,NULL,NULL,'2026-09-21 21:22:30.615','2026-09-21 21:22:30.615',0),(5,'pharmacy@hms.com','$2a$10$wHt.3jCIcpJEWIHZV7nrhO7l6Xkffw9clT5sTsfR0xzRFKpFAgxtK','Fatima Warsame','PHARMACIST','Pharmacy','+252 61 555 0500',NULL,'Active',1,0,NULL,NULL,NULL,0,NULL,NULL,'2026-09-21 21:22:30.720','2026-09-24 11:04:33.504',12),(6,'xray@hms.com','$2a$10$.KjIszPU5tLJsgegxJsSu.Cgb7a7fp/qISR2WSZtj.GSzzzDDbyn.','Dr. Jama Hassan','RADIOLOGIST','Radiology & X-Ray','+252 61 555 0600',NULL,'Active',1,0,NULL,NULL,NULL,0,NULL,NULL,'2026-09-21 21:22:30.874','2026-09-21 21:22:30.874',0),(7,'nurse@hms.com','$2a$10$vTwGPiWsoY9.UPBrkep.f.i9bw31omIR5AI7WX6HAyvo6yaavIjo6','Ayan Mohamud (RN)','NURSE','Inpatient & Triage Ward','+252 61 555 0700',NULL,'Active',1,0,NULL,NULL,NULL,0,NULL,NULL,'2026-09-21 21:22:31.000','2026-09-21 21:22:31.000',0),(8,'doctor2@hms.com','$2a$10$Ah.aVmNAUFgRf9fmVArVWeaC5JOmPc3QQO7jrQOyVx8TuChb7af.m','Dr. Amina Abdi','DOCTOR','General Medicine','+252 61 555 0100',NULL,'Active',1,0,NULL,NULL,NULL,0,NULL,NULL,'2026-09-23 11:43:04.273','2026-09-23 11:43:04.273',0);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `vital_signs`
--

DROP TABLE IF EXISTS `vital_signs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `vital_signs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_id` varchar(50) NOT NULL,
  `visit_id` varchar(50) DEFAULT NULL,
  `admission_id` varchar(50) DEFAULT NULL,
  `recorded_by` varchar(255) DEFAULT NULL,
  `bp` varchar(50) DEFAULT NULL,
  `temperature` varchar(50) DEFAULT NULL,
  `pulse` varchar(50) DEFAULT NULL,
  `spo2` varchar(50) DEFAULT NULL,
  `resp_rate` varchar(50) DEFAULT NULL,
  `weight` varchar(50) DEFAULT NULL,
  `height` varchar(50) DEFAULT NULL,
  `blood_sugar` varchar(50) DEFAULT NULL,
  `pain_score` int(11) DEFAULT 0,
  `consciousness` varchar(50) DEFAULT 'Alert',
  `status` varchar(50) DEFAULT 'NORMAL',
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `vital_signs_patient_id_idx` (`patient_id`),
  KEY `vital_signs_admission_id_idx` (`admission_id`),
  KEY `vital_signs_status_idx` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `vital_signs`
--

LOCK TABLES `vital_signs` WRITE;
/*!40000 ALTER TABLE `vital_signs` DISABLE KEYS */;
/*!40000 ALTER TABLE `vital_signs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ward_beds`
--

DROP TABLE IF EXISTS `ward_beds`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `ward_beds` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `bed_no` varchar(50) NOT NULL,
  `ward_name` varchar(100) NOT NULL,
  `room_id` int(11) DEFAULT NULL,
  `room_no` varchar(50) DEFAULT 'Room 1',
  `bed_type` varchar(100) DEFAULT 'Standard',
  `daily_rate` double DEFAULT 25,
  `status` varchar(50) NOT NULL DEFAULT 'AVAILABLE',
  `patient_id` varchar(50) DEFAULT NULL,
  `patient_name` varchar(255) DEFAULT NULL,
  `admission_id` varchar(50) DEFAULT NULL,
  `admission_date` varchar(100) DEFAULT NULL,
  `doctor_name` varchar(255) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `ward_beds_ward_name_bed_no_key` (`ward_name`,`bed_no`),
  KEY `ward_beds_ward_name_idx` (`ward_name`),
  KEY `ward_beds_room_no_idx` (`room_no`),
  KEY `ward_beds_room_id_idx` (`room_id`),
  KEY `ward_beds_status_idx` (`status`),
  CONSTRAINT `ward_beds_room_id_fkey` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=45 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ward_beds`
--

LOCK TABLES `ward_beds` WRITE;
/*!40000 ALTER TABLE `ward_beds` DISABLE KEYS */;
INSERT INTO `ward_beds` VALUES (1,'M-001','Medical Ward',1,'Room 101','General Medical',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.312'),(2,'M-002','Medical Ward',1,'Room 101','General Medical',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.330'),(3,'M-003','Medical Ward',1,'Room 101','General Medical',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.357'),(4,'M-004','Medical Ward',1,'Room 101','General Medical',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.383'),(5,'M-005','Medical Ward',2,'Room 102','General Medical',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.413'),(6,'M-006','Medical Ward',2,'Room 102','General Medical',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.429'),(7,'M-007','Medical Ward',2,'Room 102','General Medical',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.445'),(8,'M-008','Medical Ward',2,'Room 102','General Medical',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.461'),(9,'M-009','Medical Ward',3,'Room 103','Semi-Private',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.492'),(10,'M-010','Medical Ward',3,'Room 103','Semi-Private',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.509'),(11,'S-001','Surgical Ward',4,'Room 201','Post-Surgery',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.578'),(12,'S-002','Surgical Ward',4,'Room 201','Post-Surgery',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.595'),(13,'S-003','Surgical Ward',4,'Room 201','Post-Surgery',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.611'),(14,'S-004','Surgical Ward',4,'Room 201','Post-Surgery',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.627'),(15,'S-005','Surgical Ward',5,'Room 202','Post-Surgery',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.659'),(16,'S-006','Surgical Ward',5,'Room 202','Post-Surgery',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.677'),(17,'S-007','Surgical Ward',5,'Room 202','Post-Surgery',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.693'),(18,'S-008','Surgical Ward',6,'Room 203','Specialized',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.723'),(19,'S-009','Surgical Ward',6,'Room 203','Specialized',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.739'),(20,'S-010','Surgical Ward',6,'Room 203','Specialized',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.756'),(21,'ICU-001','Intensive Care Unit (ICU)',7,'ICU-Bay 1','ICU',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.801'),(22,'ICU-002','Intensive Care Unit (ICU)',7,'ICU-Bay 1','ICU',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.817'),(23,'ICU-003','Intensive Care Unit (ICU)',8,'ICU-Bay 2','ICU',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.859'),(24,'ICU-004','Intensive Care Unit (ICU)',8,'ICU-Bay 2','ICU',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.875'),(25,'PED-001','Pediatric Ward',9,'Room 301','Pediatric',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:31.995'),(26,'PED-002','Pediatric Ward',9,'Room 301','Pediatric',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.022'),(27,'PED-003','Pediatric Ward',9,'Room 301','Pediatric',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.038'),(28,'PED-004','Pediatric Ward',9,'Room 301','Pediatric',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.054'),(29,'PED-005','Pediatric Ward',10,'Room 302','Pediatric',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.110'),(30,'PED-006','Pediatric Ward',10,'Room 302','Pediatric',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.160'),(31,'PED-007','Pediatric Ward',10,'Room 302','Pediatric',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.197'),(32,'MAT-001','Maternity Ward',11,'Room 401','Maternity',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.242'),(33,'MAT-002','Maternity Ward',11,'Room 401','Maternity',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.258'),(34,'MAT-003','Maternity Ward',11,'Room 401','Maternity',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.274'),(35,'MAT-004','Maternity Ward',11,'Room 401','Maternity',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.292'),(36,'MAT-005','Maternity Ward',12,'Room 402','Maternity',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.324'),(37,'MAT-006','Maternity Ward',12,'Room 402','Maternity',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.344'),(38,'MAT-007','Maternity Ward',12,'Room 402','Maternity',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.360'),(39,'ER-001','Emergency Ward',13,'ER-Hold 1','Emergency',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.408'),(40,'ER-002','Emergency Ward',13,'ER-Hold 1','Emergency',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.423'),(41,'ER-003','Emergency Ward',13,'ER-Hold 1','Emergency',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.440'),(42,'ER-004','Emergency Ward',14,'ER-Hold 2','Emergency',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.472'),(43,'ER-005','Emergency Ward',14,'ER-Hold 2','Emergency',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.489'),(44,'ER-006','Emergency Ward',14,'ER-Hold 2','Emergency',25,'AVAILABLE',NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-21 21:22:32.508');
/*!40000 ALTER TABLE `ward_beds` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `wards`
--

DROP TABLE IF EXISTS `wards`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `wards` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `ward_code` varchar(50) NOT NULL,
  `ward_name` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `department` varchar(100) DEFAULT 'Inpatient',
  `status` varchar(50) NOT NULL DEFAULT 'ACTIVE',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `wards_ward_code_key` (`ward_code`),
  UNIQUE KEY `wards_ward_name_key` (`ward_name`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `wards`
--

LOCK TABLES `wards` WRITE;
/*!40000 ALTER TABLE `wards` DISABLE KEYS */;
INSERT INTO `wards` VALUES (1,'MED-W','Medical Ward','General inpatient care for acute and chronic internal medical conditions.','Internal Medicine','ACTIVE','2026-09-21 21:22:31.279','2026-09-21 21:22:31.279'),(2,'SURG-W','Surgical Ward','Post-operative monitoring, wound recovery, and surgical inpatient management.','General Surgery','ACTIVE','2026-09-21 21:22:31.525','2026-09-21 21:22:31.525'),(3,'ICU-W','Intensive Care Unit (ICU)','Advanced 24/7 hemodynamic monitoring, mechanical ventilation, and critical care.','Critical Care','ACTIVE','2026-09-21 21:22:31.772','2026-09-21 21:22:31.772'),(4,'PED-W','Pediatric Ward','Child-friendly inpatient facilities with dedicated guardian rooming.','Pediatrics','ACTIVE','2026-09-21 21:22:31.906','2026-09-21 21:22:31.906'),(5,'MAT-W','Maternity Ward','Antepartum monitoring, post-natal recovery, and mother-baby bonding rooms.','Obstetrics & Gynecology','ACTIVE','2026-09-21 21:22:32.213','2026-09-21 21:22:32.213'),(6,'ER-W','Emergency Ward','Rapid admission and stabilization unit for high-acuity emergency arrivals.','Emergency & Trauma','ACTIVE','2026-09-21 21:22:32.377','2026-09-21 21:22:32.377');
/*!40000 ALTER TABLE `wards` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `wound_care_records`
--

DROP TABLE IF EXISTS `wound_care_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `wound_care_records` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_id` varchar(50) NOT NULL,
  `admission_id` varchar(50) DEFAULT NULL,
  `wound_location` varchar(255) NOT NULL,
  `wound_condition` varchar(255) NOT NULL,
  `dressing_type` varchar(255) NOT NULL,
  `procedure_done` text DEFAULT NULL,
  `before_obs` text DEFAULT NULL,
  `after_obs` text DEFAULT NULL,
  `infection_signs` varchar(255) DEFAULT 'None',
  `next_due_date` varchar(100) DEFAULT NULL,
  `nurse_id` int(11) DEFAULT NULL,
  `nurse_name` varchar(255) NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `wound_care_records_patient_id_idx` (`patient_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `wound_care_records`
--

LOCK TABLES `wound_care_records` WRITE;
/*!40000 ALTER TABLE `wound_care_records` DISABLE KEYS */;
/*!40000 ALTER TABLE `wound_care_records` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-09-27 18:53:18
