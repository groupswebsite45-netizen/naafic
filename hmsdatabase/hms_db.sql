-- MariaDB dump 10.19  Distrib 10.4.32-MariaDB, for Win64 (AMD64)
--
-- Host: localhost    Database: hms_db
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
-- Current Database: `hms_db`
--

/*!40000 DROP DATABASE IF EXISTS `hms_db`*/;

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `hms_db` /*!40100 DEFAULT CHARACTER SET latin1 COLLATE latin1_swedish_ci */;

USE `hms_db`;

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
  `bed_no` varchar(50) NOT NULL,
  `attending_doctor` varchar(255) NOT NULL,
  `admission_date` varchar(100) NOT NULL,
  `admission_reason` text NOT NULL,
  `daily_notes` text DEFAULT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'ADMITTED',
  `discharge_date` varchar(100) DEFAULT NULL,
  `discharge_summary` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `final_diagnosis` varchar(255) DEFAULT NULL,
  `diagnosis` varchar(255) DEFAULT NULL,
  `discharge_notes` text DEFAULT NULL,
  `discharged_by` varchar(255) DEFAULT NULL,
  `treatment_plan` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `admissions_admission_id_key` (`admission_id`),
  KEY `admissions_patient_id_idx` (`patient_id`),
  KEY `admissions_status_idx` (`status`),
  KEY `admissions_ward_name_idx` (`ward_name`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `admissions`
--

LOCK TABLES `admissions` WRITE;
/*!40000 ALTER TABLE `admissions` DISABLE KEYS */;
INSERT INTO `admissions` VALUES (1,'ADM-2026-000001','PAT-2026-000003','Muna Ibrahim','VIS-2026-000003','General Female Ward','GF-01','Dr. Layla Ibrahim','8/24/2026','Acute asthma exacerbation with SpO2 93%, requiring nebulization and monitoring',NULL,'ADMITTED',NULL,NULL,'2026-08-24 17:52:43.919',NULL,NULL,NULL,NULL,NULL),(2,'ADM-2026-027598','PAT-2026-000002','Bashiir Dahir','VIS-2026-000002','General Female Ward','GF-02','Dr. Ahmed Ali','Aug 25, 2026','Doctor determined hospital admission and ward care is required.','Transferred from outpatient visit D-002 to General Female Ward [GF-02].','ADMITTED',NULL,NULL,'2026-08-24 23:44:27.164',NULL,'Blood sugar monitoring',NULL,NULL,'Inpatient observation and prescribed IV protocol.'),(3,'ADM-2026-037342','PAT-2026-000001','Sahra Hassan','VIS-2026-000001','General Female Ward','GF-03','Dr. Ahmed Ali','Aug 25, 2026','Doctor determined hospital admission and ward care is required.','Transferred from outpatient visit D-001 to General Female Ward [GF-03].','ADMITTED',NULL,NULL,'2026-08-25 07:36:37.093',NULL,'Headache and dizziness',NULL,NULL,'Inpatient observation and prescribed IV protocol.');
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
  `doctor_name` varchar(255) NOT NULL,
  `appointment_time` varchar(100) NOT NULL,
  `appointment_type` varchar(100) DEFAULT 'General Consultation',
  `status` varchar(50) NOT NULL DEFAULT 'Scheduled',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `patient_id` varchar(50) DEFAULT NULL,
  `department` varchar(100) DEFAULT 'General Medicine',
  `notes` text DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `appointments`
--

LOCK TABLES `appointments` WRITE;
/*!40000 ALTER TABLE `appointments` DISABLE KEYS */;
INSERT INTO `appointments` VALUES (5,'Yusuf Nur','Dr. Ahmed Ali','10:00 AM','Follow-Up','Scheduled','2026-08-24 17:52:43.445','PAT-2026-000004','General Medicine',NULL),(6,'Sahra Hassan','Dr. Ahmed Ali','11:00 AM','General Consultation','Completed','2026-08-24 17:52:43.445','PAT-2026-000001','General Medicine',NULL),(7,'Nimo Abdi','Dr. Layla Ibrahim','02:00 PM','New Patient','Scheduled','2026-08-24 17:52:43.445','PAT-2026-000005','Cardiology',NULL);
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
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_logs`
--

LOCK TABLES `audit_logs` WRITE;
/*!40000 ALTER TABLE `audit_logs` DISABLE KEYS */;
INSERT INTO `audit_logs` VALUES (3,'Farhan Omar','RECEPTIONIST','PATIENT_REGISTERED','Patient','PAT-2026-000001','New patient Sahra Hassan registered','2026-08-24 17:52:43.984'),(4,'Farhan Omar','RECEPTIONIST','PATIENT_REGISTERED','Patient','PAT-2026-000002','New patient Bashiir Dahir registered','2026-08-24 17:52:43.984'),(5,'Dr. Ahmed Ali','DOCTOR','LAB_REQUEST_CREATED','LabRequest','LAB-2026-000001','Lab request created: CBC, Blood Glucose, Malaria','2026-08-24 17:52:43.984'),(6,'Dr. Ahmed Ali','DOCTOR','PRESCRIPTION_CREATED','Prescription','RX-2026-000001','Prescription created: Metformin 500mg BD','2026-08-24 17:52:43.984'),(7,'System Administrator','ADMIN','DATABASE_SEEDED','System',NULL,'Database seeded with initial HMS data','2026-08-24 17:52:43.984'),(8,'Dr. Ahmed Ali','DOCTOR','PATIENT_ADMISSION','Admission','ADM-2026-027598','Admitted Bashiir Dahir (PAT-2026-000002) to General Female Ward, Bed: GF-02. Admission ID: ADM-2026-027598','2026-08-24 23:44:27.223'),(9,'Dr. Ahmed Ali','DOCTOR','PATIENT_ADMISSION','Admission','ADM-2026-037342','Admitted Sahra Hassan (PAT-2026-000001) to General Female Ward, Bed: GF-03. Admission ID: ADM-2026-037342','2026-08-25 07:36:37.173');
/*!40000 ALTER TABLE `audit_logs` ENABLE KEYS */;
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
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `dispensing_records`
--

LOCK TABLES `dispensing_records` WRITE;
/*!40000 ALTER TABLE `dispensing_records` DISABLE KEYS */;
INSERT INTO `dispensing_records` VALUES (1,'DSP-2026-0001','RX-10020','PAT-2026-000105','Ayan Mohamed Barre','Dr. Ahmed Ali','Atorvastatin Calcium 20mg','1 tablet at bedtime','LIP-2026-44',30,'Hassan Omar','Sarah Johnson','2026-08-24 14:35:00.000','Completed');
/*!40000 ALTER TABLE `dispensing_records` ENABLE KEYS */;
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
  `medicine_name` varchar(255) NOT NULL,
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
  UNIQUE KEY `inventory_transactions_transaction_id_key` (`transaction_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_transactions`
--

LOCK TABLES `inventory_transactions` WRITE;
/*!40000 ALTER TABLE `inventory_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `inventory_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `lab_requests`
--

DROP TABLE IF EXISTS `lab_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `lab_requests` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_name` varchar(255) NOT NULL,
  `patient_id` varchar(50) NOT NULL,
  `doctor_name` varchar(255) NOT NULL DEFAULT 'Dr. Ahmed Ali',
  `test_names` varchar(500) NOT NULL,
  `requested_date` varchar(100) NOT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'Pending',
  `urgency` varchar(50) DEFAULT 'Normal',
  `results_summary` varchar(1000) DEFAULT NULL,
  `notes` varchar(500) DEFAULT NULL,
  `performed_by` varchar(255) DEFAULT NULL,
  `attachment_url` longtext DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `is_abnormal` tinyint(1) NOT NULL DEFAULT 0,
  `is_critical` tinyint(1) NOT NULL DEFAULT 0,
  `reference_range` varchar(255) DEFAULT NULL,
  `request_id` varchar(50) DEFAULT NULL,
  `sample_id` varchar(100) DEFAULT NULL,
  `sample_type` varchar(100) DEFAULT NULL,
  `visit_id` varchar(50) DEFAULT NULL,
  `payment_status` varchar(50) NOT NULL DEFAULT 'PENDING',
  PRIMARY KEY (`id`),
  UNIQUE KEY `lab_requests_request_id_key` (`request_id`),
  KEY `lab_requests_patient_id_idx` (`patient_id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `lab_requests`
--

LOCK TABLES `lab_requests` WRITE;
/*!40000 ALTER TABLE `lab_requests` DISABLE KEYS */;
INSERT INTO `lab_requests` VALUES (5,'Sahra Hassan','PAT-2026-000001','Dr. Ahmed Ali','CBC, Blood Glucose, Malaria','8/24/2026','Pending','Normal',NULL,NULL,NULL,NULL,'2026-08-24 17:52:43.487',0,0,NULL,'LAB-2026-000001',NULL,NULL,'VIS-2026-000001','PENDING'),(6,'Bashiir Dahir','PAT-2026-000002','Dr. Ahmed Ali','HbA1c, Fasting Blood Glucose, Kidney Function','8/24/2026','Sample Collected','Normal',NULL,NULL,NULL,NULL,'2026-08-24 17:52:43.487',0,0,NULL,'LAB-2026-000002',NULL,NULL,'VIS-2026-000002','PAID');
/*!40000 ALTER TABLE `lab_requests` ENABLE KEYS */;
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
  `doctor_name` varchar(255) NOT NULL DEFAULT 'Dr. Ahmed Ali',
  `diagnosis` varchar(255) NOT NULL,
  `clinical_notes` text NOT NULL,
  `referral_dept` varchar(100) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `author_role` varchar(50) DEFAULT 'DOCTOR',
  `examination` text DEFAULT NULL,
  `priority` varchar(50) DEFAULT 'Normal',
  `symptoms` text DEFAULT NULL,
  `treatment_plan` text DEFAULT NULL,
  `visit_id` varchar(50) DEFAULT NULL,
  `assessment` text DEFAULT NULL,
  `chief_complaint` text DEFAULT NULL,
  `follow_up` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `medical_notes_patient_id_idx` (`patient_id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `medical_notes`
--

LOCK TABLES `medical_notes` WRITE;
/*!40000 ALTER TABLE `medical_notes` DISABLE KEYS */;
INSERT INTO `medical_notes` VALUES (3,'Sahra Hassan','PAT-2026-000001','Dr. Ahmed Ali','Hypertensive Urgency','Patient is a known hypertensive on medication. Blood pressure not optimally controlled.',NULL,'2026-08-24 17:52:43.566','Doctor','BP 130/85, alert and oriented. No papilledema.','Normal','Throbbing headache, blurred vision, lightheadedness','Amlodipine 5mg OD. Low salt diet. BP monitoring.','VIS-2026-000001',NULL,'Severe headache and dizziness for 2 days','Return in 2 weeks for BP check'),(4,'Bashiir Dahir','PAT-2026-000002','Dr. Ahmed Ali','Type 2 Diabetes Mellitus - Poorly Controlled','Patient not compliant with diet. Reinforced education.',NULL,'2026-08-24 17:52:43.566','Doctor','Random blood glucose 14.2 mmol/L. No foot ulcers.','Normal','Polydipsia, polyuria, fatigue','Increase Metformin to 500mg BD. Dietary counseling.','VIS-2026-000002',NULL,'Increased thirst and frequent urination','HbA1c in 3 months');
/*!40000 ALTER TABLE `medical_notes` ENABLE KEYS */;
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
  `received_date` varchar(100) NOT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'Active',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `medicine_batches_batch_id_key` (`batch_id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `medicine_batches`
--

LOCK TABLES `medicine_batches` WRITE;
/*!40000 ALTER TABLE `medicine_batches` DISABLE KEYS */;
INSERT INTO `medicine_batches` VALUES (1,'BAT-PARA-01',NULL,'Paracetamol','PARA-2026-A1',100,200,'2027-03-15','GSK East Africa & Horn Supply',0.08,0.15,'2025-10-12','Active','2026-08-25 09:18:35.387'),(2,'BAT-PARA-02',NULL,'Paracetamol','PARA-2026-B2',250,300,'2028-05-30','GSK East Africa & Horn Supply',0.08,0.15,'2026-03-01','Active','2026-08-25 09:18:35.413'),(3,'BAT-AMOX-01',NULL,'Amoxicillin + Clavulanic Acid','AUG-2026-77',140,200,'2027-11-15','GSK East Africa & Horn Supply',0.45,0.8,'2026-01-15','Active','2026-08-25 09:18:35.459'),(4,'BAT-CEFT-01',NULL,'Ceftriaxone Sodium Injection','CEFT-2026-09',18,100,'2026-09-15','MedTech Pharma & Hospital Solutions',3.5,6,'2025-09-10','Active','2026-08-25 09:18:35.478'),(5,'BAT-DOXY-EXP',NULL,'Doxycycline Hyclate (Expired Batch Demo)','DOX-2025-EXP',40,100,'2026-06-30','MedTech Pharma & Hospital Solutions',0.15,0.3,'2025-06-01','Expired','2026-08-25 09:18:35.496');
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
  `medicine_id` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `medicines_medicine_id_key` (`medicine_id`)
) ENGINE=InnoDB AUTO_INCREMENT=24 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `medicines`
--

LOCK TABLES `medicines` WRITE;
/*!40000 ALTER TABLE `medicines` DISABLE KEYS */;
INSERT INTO `medicines` VALUES (6,'Amoxicillin','Amoxicillin','Augmentin','500mg','Capsule','Antibiotics','BTH-2024-0001',240,50,'2026-12-31','MedSupply Ltd',8,15,'In Stock','2026-08-24 17:52:43.625','2026-08-24 17:52:43.625',NULL),(7,'Paracetamol','Paracetamol / Acetaminophen','Panadol Extra','500 mg','Tablet','Analgesics & Antipyretics','BTH-2024-0002',350,100,'2028-05-30','GSK East Africa & Horn Supply',0.08,0.15,'In Stock','2026-08-24 17:52:43.625','2026-08-25 09:18:35.200','MED-001'),(8,'Metformin','Metformin HCl','Glucophage','500mg','Tablet','Antidiabetic','BTH-2024-0003',180,30,'2026-08-31','GlobalMed',6,10,'In Stock','2026-08-24 17:52:43.625','2026-08-24 17:52:43.625',NULL),(9,'Amlodipine','Amlodipine Besylate','Norvasc','5mg','Tablet','Cardiovascular','BTH-2024-0004',120,20,'2027-02-28','CardioMed',10,18,'In Stock','2026-08-24 17:52:43.625','2026-08-24 17:52:43.625',NULL),(10,'Omeprazole','Omeprazole','Losec','20mg','Capsule','Gastrointestinal','BTH-2024-0005',200,40,'2027-01-31','GastroPharm',7,12,'In Stock','2026-08-24 17:52:43.625','2026-08-24 17:52:43.625',NULL),(11,'Azithromycin','Azithromycin','Zithromax','250mg','Tablet','Antibiotics','BTH-2024-0006',8,30,'2026-09-30','MedSupply Ltd',12,22,'Low Stock','2026-08-24 17:52:43.625','2026-08-24 17:52:43.625',NULL),(12,'Atorvastatin','Atorvastatin Calcium','Lipitor','20mg','Tablet','Cardiovascular','BTH-2024-0007',95,20,'2026-10-31','CardioMed',14,25,'In Stock','2026-08-24 17:52:43.625','2026-08-24 17:52:43.625',NULL),(13,'Ceftriaxone','Ceftriaxone Sodium','Rocephin','1g','Injection','Injectables','BTH-2024-0008',45,15,'2026-11-30','PharmaDist',10,18.5,'In Stock','2026-08-24 17:52:43.625','2026-08-24 17:52:43.625',NULL),(14,'Salbutamol','Albuterol','Ventolin','100mcg','Inhaler','Respiratory','BTH-2024-0009',0,10,'2027-03-31','RespiraMed',15,28,'Out of Stock','2026-08-24 17:52:43.625','2026-08-24 17:52:43.625',NULL),(15,'Ibuprofen','Ibuprofen','Brufen','400mg','Tablet','Analgesic','BTH-2024-0010',160,30,'2025-07-31','GlobalMed',3,6,'In Stock','2026-08-24 17:52:43.625','2026-08-24 17:52:43.625',NULL),(16,'Amoxicillin + Clavulanic Acid','Co-Amoxiclav','Augmentin','625 mg','Tablet','Antibiotics',NULL,140,50,'2027-11-15','GSK East Africa & Horn Supply',0.45,0.8,'In Stock','2026-08-25 09:18:35.227','2026-08-25 09:18:35.227','MED-002'),(17,'Ceftriaxone Sodium Injection','Ceftriaxone','Rocephin','1 g','Vial (IV/IM)','Emergency Injectables',NULL,18,30,'2026-09-15','MedTech Pharma & Hospital Solutions',3.5,6,'Low Stock','2026-08-25 09:18:35.245','2026-08-25 09:18:35.245','MED-003'),(18,'Insulin Glargine Solostar','Insulin Glargine (rDNA origin)','Lantus SoloStar','100 IU/ml (3ml)','Prefilled Pen','Endocrinology & Diabetes',NULL,0,20,'2026-12-31','Sanofi Aventis Pharmaceuticals',12,18.5,'Out of Stock','2026-08-25 09:18:35.263','2026-08-25 09:18:35.263','MED-004'),(19,'Omeprazole Delayed-Release','Omeprazole','Prilosec','20 mg','Capsule','Gastrointestinal',NULL,280,60,'2028-02-28','AstraZeneca Regional Depot',0.12,0.25,'In Stock','2026-08-25 09:18:35.283','2026-08-25 09:18:35.283','MED-005'),(20,'Salbutamol HFA Inhaler','Albuterol / Salbutamol','Ventolin Inhaler','100 mcg (200 doses)','Inhaler','Respiratory',NULL,14,25,'2027-04-30','GSK East Africa & Horn Supply',4.2,7.5,'Low Stock','2026-08-25 09:18:35.303','2026-08-25 09:18:35.303','MED-006'),(21,'Atorvastatin Calcium','Atorvastatin','Lipitor','20 mg','Tablet','Cardiovascular',NULL,190,50,'2027-09-30','MedTech Pharma & Hospital Solutions',0.3,0.6,'In Stock','2026-08-25 09:18:35.323','2026-08-25 09:18:35.323','MED-007'),(22,'Metformin Hydrochloride','Metformin','Glucophage','500 mg','Tablet','Endocrinology & Diabetes',NULL,420,100,'2028-08-31','Sanofi Aventis Pharmaceuticals',0.05,0.12,'In Stock','2026-08-25 09:18:35.343','2026-08-25 09:18:35.343','MED-008'),(23,'Doxycycline Hyclate (Expired Batch Demo)','Doxycycline','Vibramycin','100 mg','Capsule','Antibiotics',NULL,40,30,'2026-06-30','MedTech Pharma & Hospital Solutions',0.15,0.3,'In Stock','2026-08-25 09:18:35.366','2026-08-25 09:18:35.366','MED-009');
/*!40000 ALTER TABLE `medicines` ENABLE KEYS */;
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
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notices`
--

LOCK TABLES `notices` WRITE;
/*!40000 ALTER TABLE `notices` DISABLE KEYS */;
INSERT INTO `notices` VALUES (4,'New Pharmacy Stock Received','Announcement','A new batch of essential medicines has been received from MedSupply Ltd. Please update the inventory records.','8/24/2026','2026-08-24 17:52:43.966'),(5,'Staff Meeting ΓÇö All Departments','Event','Mandatory all-staff meeting scheduled for Friday at 2:00 PM in the main conference room. Attendance is compulsory.','8/24/2026','2026-08-24 17:52:43.966');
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
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `patient_id` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `notifications_recipient_role_idx` (`recipient_role`)
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notifications`
--

LOCK TABLES `notifications` WRITE;
/*!40000 ALTER TABLE `notifications` DISABLE KEYS */;
INSERT INTO `notifications` VALUES (4,'New Lab Request','Lab request LAB-2026-000001 created for Sahra Hassan (PAT-2026-000001). Tests: CBC, Blood Glucose, Malaria.','NOTIFICATION','NORMAL','LAB_TECHNICIAN',NULL,'lab_request','LAB-2026-000001',0,'2026-08-24 17:52:43.942','PAT-2026-000001'),(5,'X-Ray Request ΓÇö URGENT','Urgent X-Ray request XR-2026-000001 created for Muna Ibrahim (PAT-2026-000003). Chest X-Ray ΓÇö suspected pneumonia.','ALERT','HIGH','RADIOLOGIST',NULL,'radiology_request','XR-2026-000001',0,'2026-08-24 17:52:43.942','PAT-2026-000003'),(6,'New Prescription','Prescription RX-2026-000001 created for Bashiir Dahir (PAT-2026-000002). Metformin 500mg ΓÇö payment confirmed.','NOTIFICATION','NORMAL','PHARMACIST',NULL,'prescription','RX-2026-000001',0,'2026-08-24 17:52:43.942','PAT-2026-000002'),(7,'Lab Results Ready','Lab results for Bashiir Dahir (PAT-2026-000002) ΓÇö LAB-2026-000002 are being processed.','NOTIFICATION','NORMAL','DOCTOR',NULL,'lab_request','LAB-2026-000002',0,'2026-08-24 17:52:43.942','PAT-2026-000002'),(8,'ΓÜá∩╕Å Low Stock Alert','Paracetamol 500mg stock is critically low (14 units remaining, minimum: 100).','ALERT','HIGH','ADMIN',NULL,'medicine','Paracetamol',0,'2026-08-24 17:52:43.942',NULL),(9,'ΓÜá∩╕Å Low Stock Alert','Azithromycin 250mg stock is low (8 units remaining, minimum: 30).','ALERT','HIGH','PHARMACIST',NULL,'medicine','Azithromycin',0,'2026-08-24 17:52:43.942',NULL),(10,'≡ƒÜ¿ Out of Stock','Salbutamol 100mcg Inhaler is out of stock (0 units). Reorder immediately.','CRITICAL','CRITICAL','PHARMACIST',NULL,'medicine','Salbutamol',0,'2026-08-24 17:52:43.942',NULL),(11,'Inpatient Admitted','Muna Ibrahim (PAT-2026-000003) admitted to General Female Ward, Bed GF-01.','NOTIFICATION','NORMAL','ADMIN',NULL,'admission','ADM-2026-000001',0,'2026-08-24 17:52:43.942','PAT-2026-000003'),(12,'New Inpatient Admission','Bashiir Dahir (PAT-2026-000002) was admitted to General Female Ward [GF-02] under Dr. Ahmed Ali.','ADMISSION','NORMAL','ALL',NULL,'Admission','ADM-2026-027598',0,'2026-08-24 23:44:27.243','PAT-2026-000002'),(13,'New Inpatient Admission','Sahra Hassan (PAT-2026-000001) was admitted to General Female Ward [GF-03] under Dr. Ahmed Ali.','ADMISSION','NORMAL','ALL',NULL,'Admission','ADM-2026-037342',0,'2026-08-25 07:36:37.195','PAT-2026-000001');
/*!40000 ALTER TABLE `notifications` ENABLE KEYS */;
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
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  `allergies` text DEFAULT NULL,
  `medical_history` text DEFAULT NULL,
  `patient_type` varchar(50) DEFAULT 'OUTPATIENT',
  PRIMARY KEY (`id`),
  UNIQUE KEY `patients_patient_id_key` (`patient_id`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `patients`
--

LOCK TABLES `patients` WRITE;
/*!40000 ALTER TABLE `patients` DISABLE KEYS */;
INSERT INTO `patients` VALUES (7,'PAT-2026-000001','Sahra Hassan','+252 61 511 2233','A+',32,'Female','Wadajir District, Mogadishu','Dr. Ahmed Ali','2026-08-24 17:52:43.198','2026-08-25 07:36:37.127','Penicillin','Hypertension since 2022','INPATIENT'),(8,'PAT-2026-000002','Bashiir Dahir','+252 61 522 3344','O+',45,'Male','Hodan District, Mogadishu','Dr. Ahmed Ali','2026-08-24 17:52:43.217','2026-08-24 23:44:27.184',NULL,'Type 2 Diabetes','INPATIENT'),(9,'PAT-2026-000003','Muna Ibrahim','+252 61 533 4455','B+',28,'Female','Yaqshid District, Mogadishu','Dr. Layla Ibrahim','2026-08-24 17:52:43.238','2026-08-24 17:52:43.238','Sulfonamides','Asthma','INPATIENT'),(10,'PAT-2026-000004','Yusuf Nur','+252 61 544 5566','AB+',50,'Male','Dharkenley District, Mogadishu','Dr. Ahmed Ali','2026-08-24 17:52:43.295','2026-08-24 17:52:43.295',NULL,'High cholesterol','OUTPATIENT'),(11,'PAT-2026-000005','Nimo Abdi','+252 61 555 6677','O-',19,'Female','Heliwa District, Mogadishu','Dr. Layla Ibrahim','2026-08-24 17:52:43.319','2026-08-24 17:52:43.319',NULL,NULL,'OUTPATIENT'),(12,'NH-8218','ahmed mohamed ali','612435678','A-',40,'Male','abudwak','Dr. Hassan Ahmed','2026-08-24 22:15:40.636','2026-08-24 22:15:40.636',NULL,NULL,'OUTPATIENT');
/*!40000 ALTER TABLE `patients` ENABLE KEYS */;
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
  `doctor_name` varchar(255) DEFAULT NULL,
  `department` varchar(255) DEFAULT NULL,
  `invoice_no` varchar(100) DEFAULT NULL,
  `services_summary` varchar(500) DEFAULT NULL,
  `items_json` text DEFAULT NULL,
  `subtotal` double DEFAULT 0,
  `discount` double DEFAULT 0,
  `tax` double DEFAULT 0,
  `amount` double NOT NULL,
  `payment_method` varchar(50) NOT NULL DEFAULT 'Cash',
  `status` varchar(50) NOT NULL DEFAULT 'Paid',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `visit_id` varchar(50) DEFAULT NULL,
  `related_id` varchar(100) DEFAULT NULL,
  `service_type` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payments`
--

LOCK TABLES `payments` WRITE;
/*!40000 ALTER TABLE `payments` DISABLE KEYS */;
INSERT INTO `payments` VALUES (7,'Sahra Hassan','PAT-2026-000001','Dr. Ahmed Ali','General Medicine','INV-2026-000001','Consultation Fee',NULL,0,0,0,30,'EVC Plus','Paid','2026-08-24 17:52:43.594','VIS-2026-000001',NULL,'CONSULTATION'),(8,'Bashiir Dahir','PAT-2026-000002','Dr. Ahmed Ali','General Medicine','INV-2026-000002','HbA1c, Fasting Blood Glucose, Kidney Function',NULL,0,0,0,45,'Cash','Paid','2026-08-24 17:52:43.594','VIS-2026-000002',NULL,'LAB'),(9,'Bashiir Dahir','PAT-2026-000002','Dr. Ahmed Ali','Pharmacy','INV-2026-000003','Metformin 500mg x60',NULL,0,0,0,18,'EVC Plus','Paid','2026-08-24 17:52:43.594','VIS-2026-000002',NULL,'PHARMACY');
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
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `pharmacy_alerts`
--

LOCK TABLES `pharmacy_alerts` WRITE;
/*!40000 ALTER TABLE `pharmacy_alerts` DISABLE KEYS */;
INSERT INTO `pharmacy_alerts` VALUES (1,'ALT-001','OUT_OF_STOCK','Insulin Glargine Solostar','SNF-00392','Insulin Glargine Solostar is completely out of stock (0 Units). Pending patient prescriptions waiting.','CRITICAL',0,'2026-08-25 09:18:35.643'),(2,'ALT-002','LOW_STOCK','Salbutamol HFA Inhaler','GSK-VENT-09','Salbutamol Inhaler has only 14 units remaining (Minimum reorder threshold: 25).','WARNING',0,'2026-08-25 09:18:35.665'),(3,'ALT-003','EXPIRING_SOON','Ceftriaxone Sodium Injection','CEFT-2026-09','Batch CEFT-2026-09 (18 vials) expires on 15 Sep 2026 (within 21 days). First-Expiry dispatch prioritized.','WARNING',0,'2026-08-25 09:18:35.707'),(4,'ALT-004','EXPIRED','Doxycycline Hyclate','DOX-2025-EXP','Batch DOX-2025-EXP has expired on 30 Jun 2026. Batch automatically locked from dispensing.','CRITICAL',0,'2026-08-25 09:18:35.725');
/*!40000 ALTER TABLE `pharmacy_alerts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `prescriptions`
--

DROP TABLE IF EXISTS `prescriptions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `prescriptions` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `patient_name` varchar(255) NOT NULL,
  `patient_id` varchar(50) NOT NULL,
  `doctor_name` varchar(255) NOT NULL DEFAULT 'Dr. Ahmed Ali',
  `medication` varchar(255) NOT NULL,
  `dosage` varchar(100) NOT NULL,
  `duration` varchar(100) DEFAULT '7 Days',
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `frequency` varchar(100) DEFAULT NULL,
  `instructions` text DEFAULT NULL,
  `prescription_id` varchar(50) DEFAULT NULL,
  `quantity` int(11) DEFAULT 1,
  `status` varchar(50) NOT NULL DEFAULT 'Pending',
  `strength` varchar(100) DEFAULT NULL,
  `visit_id` varchar(50) DEFAULT NULL,
  `dispense_status` varchar(50) NOT NULL DEFAULT 'PENDING',
  `payment_status` varchar(50) NOT NULL DEFAULT 'PENDING',
  `route` varchar(50) DEFAULT 'Oral',
  `batch_number` varchar(100) DEFAULT NULL,
  `dispensed_at` datetime(3) DEFAULT NULL,
  `dispensed_by` varchar(255) DEFAULT NULL,
  `reception_staff` varchar(255) DEFAULT NULL,
  `reception_stamped` tinyint(1) NOT NULL DEFAULT 0,
  `reception_verified` tinyint(1) NOT NULL DEFAULT 0,
  `reception_verified_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `prescriptions_prescription_id_key` (`prescription_id`),
  KEY `prescriptions_patient_id_idx` (`patient_id`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `prescriptions`
--

LOCK TABLES `prescriptions` WRITE;
/*!40000 ALTER TABLE `prescriptions` DISABLE KEYS */;
INSERT INTO `prescriptions` VALUES (5,'Bashiir Dahir','PAT-2026-000002','Dr. Ahmed Ali','Metformin','1 tablet','30 Days',NULL,'2026-08-24 17:52:43.548','Twice daily','Take with meals. Monitor blood sugar regularly.','RX-2026-000001',60,'Pending','500 mg','VIS-2026-000002','PENDING','PAID','Oral',NULL,NULL,NULL,NULL,0,0,NULL),(6,'Sahra Hassan','PAT-2026-000001','Dr. Ahmed Ali','Amlodipine','1 tablet','30 Days',NULL,'2026-08-24 17:52:43.548','Once daily','Take in the morning. Avoid grapefruit.','RX-2026-000002',30,'Pending','5 mg','VIS-2026-000001','PENDING','PENDING','Oral',NULL,NULL,NULL,NULL,0,0,NULL),(7,'ahmed ali yusuf','NH-3557','Dr. Ahmed Ali','yeeyefdtd','333','30 Days',NULL,'2026-08-24 22:18:24.120',NULL,NULL,NULL,1,'Pending',NULL,NULL,'PENDING','PENDING','Oral',NULL,NULL,NULL,NULL,0,0,NULL),(8,'Ahmed Mohamed Jama','PAT-2026-000101','Dr. Ahmed Ali','Paracetamol','1 tablet 3 times daily','5 Days','Acute fever and headache relief following viral infection.','2026-08-25 09:18:35.524','TDS (Every 8 hours)','Take after meals with plenty of water. Do not exceed 8 tablets in 24 hours.','RX-10021',15,'SENT_TO_PHARMACY','500 mg','VST-2026-001','READY_TO_DISPENSE','PAID_AT_RECEPTION','Oral',NULL,NULL,NULL,'Sarah Johnson (Front Desk)',1,1,'2026-08-25 08:30:00.000'),(9,'Faduma Warsame Hassan','PAT-2026-000102','Dr. Maryan Nur','Amoxicillin + Clavulanic Acid','1 tablet twice daily','7 Days','Bacterial upper respiratory tract infection.','2026-08-25 09:18:35.546','BD (Every 12 hours)','Complete full 7-day course. Take at start of meal.','RX-10022',14,'SENT_TO_PHARMACY','625 mg','VST-2026-002','READY_TO_DISPENSE','PAID_AT_RECEPTION','Oral',NULL,NULL,NULL,'Sarah Johnson (Front Desk)',1,1,'2026-08-25 09:15:00.000'),(10,'Mustafa Hassan Abdi','PAT-2026-000103','Dr. Ahmed Ali','Insulin Glargine Solostar','18 Units once daily at bedtime','30 Days','Type 2 Diabetes glycemic optimization.','2026-08-25 09:18:35.565','Nightly','Rotate injection sites across abdomen. Keep refrigerated (2-8┬░C).','RX-10023',2,'SENT_TO_PHARMACY','100 IU/ml (3ml)','VST-2026-003','PENDING_STOCK','PAID_AT_RECEPTION','Subcutaneous',NULL,NULL,NULL,'Sarah Johnson (Front Desk)',1,1,'2026-08-25 10:00:00.000'),(11,'Khadija Osman Farah','PAT-2026-000104','Dr. Abdirashid Muse','Omeprazole Delayed-Release','1 capsule daily in the morning','14 Days','GERD and gastric acid reflux.','2026-08-25 09:18:35.583','OD (Morning)','Take 30 minutes before breakfast on an empty stomach.','RX-10024',14,'PENDING_RECEPTION','20 mg','VST-2026-004','BLOCKED','PENDING_RECEPTION','Oral',NULL,NULL,NULL,NULL,0,0,NULL),(12,'Ayan Mohamed Barre','PAT-2026-000105','Dr. Ahmed Ali','Atorvastatin Calcium','1 tablet at bedtime','30 Days','Hyperlipidemia management.','2026-08-25 09:18:35.603','Nightly','Take with evening meal.','RX-10020',30,'DISPENSED','20 mg','VST-2026-005','DISPENSED','PAID_AT_RECEPTION','Oral','LIP-2026-44','2026-08-24 14:35:00.000','Hassan Omar (Pharmacist)','Sarah Johnson (Front Desk)',1,1,'2026-08-24 14:20:00.000');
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
  UNIQUE KEY `push_subscriptions_endpoint_key` (`endpoint`(255))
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
  `patient_name` varchar(255) NOT NULL,
  `patient_id` varchar(50) DEFAULT NULL,
  `doctor_name` varchar(255) NOT NULL,
  `department` varchar(100) DEFAULT 'General',
  `visit_time` varchar(100) NOT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'Waiting',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `bp` varchar(50) DEFAULT NULL,
  `chief_complaint` text DEFAULT NULL,
  `height` varchar(50) DEFAULT NULL,
  `patient_type` varchar(50) DEFAULT 'OUTPATIENT',
  `pulse` varchar(50) DEFAULT NULL,
  `resp_rate` varchar(50) DEFAULT NULL,
  `spo2` varchar(50) DEFAULT NULL,
  `temperature` varchar(50) DEFAULT NULL,
  `visit_id` varchar(50) DEFAULT NULL,
  `weight` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `queue_visits_token_no_idx` (`token_no`),
  KEY `queue_visits_patient_id_idx` (`patient_id`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `queue_visits`
--

LOCK TABLES `queue_visits` WRITE;
/*!40000 ALTER TABLE `queue_visits` DISABLE KEYS */;
INSERT INTO `queue_visits` VALUES (10,'D-001','Sahra Hassan','PAT-2026-000001','Dr. Ahmed Ali','General Medicine','08:30','Admitted','2026-08-24 17:52:43.427','130/85','Headache and dizziness',NULL,'OUTPATIENT','88 bpm',NULL,'97%','37.2┬░C','VIS-2026-000001',NULL),(11,'D-002','Bashiir Dahir','PAT-2026-000002','Dr. Ahmed Ali','General Medicine','09:00','Admitted','2026-08-24 17:52:43.427','145/92','Blood sugar monitoring',NULL,'OUTPATIENT','76 bpm',NULL,NULL,'36.8┬░C','VIS-2026-000002',NULL),(12,'C-001','Nimo Abdi','PAT-2026-000005','Dr. Layla Ibrahim','Cardiology','09:30','Called','2026-08-24 17:52:43.427',NULL,'Chest tightness',NULL,'OUTPATIENT',NULL,NULL,NULL,NULL,'VIS-2026-000005',NULL);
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
  `findings` text DEFAULT NULL,
  `impression` text DEFAULT NULL,
  `recommendations` text DEFAULT NULL,
  `performed_by` varchar(255) DEFAULT NULL,
  `attachment_url` longtext DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `payment_status` varchar(50) NOT NULL DEFAULT 'PENDING',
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
INSERT INTO `radiology_requests` VALUES (1,'XR-2026-000001','Muna Ibrahim','PAT-2026-000003','VIS-2026-000003','Dr. Layla Ibrahim','Chest X-Ray','Chest','Shortness of breath, suspected pneumonia','8/24/2026','Pending','Urgent',NULL,NULL,NULL,NULL,NULL,'2026-08-24 17:52:43.506','PENDING');
/*!40000 ALTER TABLE `radiology_requests` ENABLE KEYS */;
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
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `suppliers`
--

LOCK TABLES `suppliers` WRITE;
/*!40000 ALTER TABLE `suppliers` DISABLE KEYS */;
INSERT INTO `suppliers` VALUES (1,'SUP-001','GSK East Africa & Horn Supply','David Kimani','+252 61 700 1122','orders@gsk-horn.com','Industrial Area Block 4, Mogadishu, Somalia','Active','2026-08-25 09:18:35.045'),(2,'SUP-002','Sanofi Aventis Pharmaceuticals','Fatima El-Sayed','+252 61 700 3344','supply@sanofi-me.com','Airport Road, Mogadishu, Somalia','Active','2026-08-25 09:18:35.065'),(3,'SUP-003','MedTech Pharma & Hospital Solutions','Ahmed Abdi','+252 61 555 9988','sales@medtech-som.com','KM4 Business Center, Mogadishu, Somalia','Active','2026-08-25 09:18:35.150'),(4,'SUP-004','AstraZeneca Regional Depot','Sarah Johnson','+252 61 888 4422','depot@astrazeneca-horn.com','Wadajir District, Mogadishu, Somalia','Active','2026-08-25 09:18:35.171');
/*!40000 ALTER TABLE `suppliers` ENABLE KEYS */;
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
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_email_key` (`email`)
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (7,'admin@hms.com','$2a$10$G/H.EcxlDzDaZLMYYvUyze6vFt7HMMh4StUxYXAm2NNGOWTdfzh5y','System Administrator','ADMIN','Administration','+252 61 555 0100',NULL,'Active',1,1,'2026-08-24 17:52:43.177','2026-08-25 08:43:43.895'),(8,'doctor@hms.com','$2a$10$W3OqS7ttIV8EKDZxGaFTNO74DvEstd9Y0J4jsplGNxVp2.rH/G2SK','Dr. Ahmed Ali','DOCTOR','General Medicine','+252 61 555 0300','','Active',1,0,'2026-08-24 17:52:43.177','2026-08-25 08:43:44.004'),(9,'reception@hms.com','$2a$10$HpHe5Bs3e5F5JfnzOyxp2OyqHgXFPrglTgq8dyHl5S8SZygsGa0Ba','Sarah Johnson','RECEPTIONIST','Front Desk','+252 61 555 0200',NULL,'Active',1,0,'2026-08-24 17:52:43.177','2026-08-25 08:43:44.107'),(10,'lab@hms.com','$2a$10$xqn.JBP9ixdYseWOi25NL.d7vhk/T9z0NQFCKnyuogz8CubwJWt3q','Amina Warsame','LAB_TECHNICIAN','Laboratory','+252 61 555 0400',NULL,'Active',1,0,'2026-08-24 17:52:43.177','2026-08-25 08:43:44.222'),(11,'pharmacy@hms.com','$2a$10$nNawibzhZbWzQ6U/AQxSluUng.cPzUWEjvYE1LPXBCk7S/rBQLZgO','Hassan Omar','PHARMACIST','Pharmacy','+252 61 555 0500',NULL,'Active',1,0,'2026-08-24 17:52:43.177','2026-08-25 08:43:44.319'),(12,'xray@hms.com','$2a$10$/lmIQg0V8J.HgAAFwYyyaeNYr1EyZZhC3KfbLpQ.D1h5arxUbiNMq','Mohamed Jama','RADIOLOGIST','Radiology','+252 61 555 0600',NULL,'Active',1,0,'2026-08-24 17:52:43.177','2026-08-25 08:43:44.429'),(13,'doctor2@hms.com','$2a$10$Cs87mxLGjl953GPE0SzcKOnVdzhhb1PpY.YmMw8ZJ8VNLoRQWla9i','Dr. Layla Ibrahim','DOCTOR','Cardiology','+252 61 100 0007',NULL,'Active',1,0,'2026-08-24 17:52:43.177','2026-08-24 17:52:43.177');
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
  `recorded_by` varchar(255) DEFAULT NULL,
  `bp` varchar(50) DEFAULT NULL,
  `temperature` varchar(50) DEFAULT NULL,
  `pulse` varchar(50) DEFAULT NULL,
  `spo2` varchar(50) DEFAULT NULL,
  `resp_rate` varchar(50) DEFAULT NULL,
  `weight` varchar(50) DEFAULT NULL,
  `height` varchar(50) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `vital_signs_patient_id_idx` (`patient_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `vital_signs`
--

LOCK TABLES `vital_signs` WRITE;
/*!40000 ALTER TABLE `vital_signs` DISABLE KEYS */;
INSERT INTO `vital_signs` VALUES (1,'PAT-2026-000001','VIS-2026-000001','Farhan Omar','130/85','37.2┬░C','88 bpm','97%','18/min','62 kg','165 cm',NULL,'2026-08-24 17:52:43.348'),(2,'PAT-2026-000002','VIS-2026-000002','Farhan Omar','145/92','36.8┬░C','76 bpm','98%','16/min','85 kg','172 cm',NULL,'2026-08-24 17:52:43.348'),(3,'PAT-2026-000003','VIS-2026-000003','Farhan Omar','118/75','37.8┬░C','102 bpm','93%','22/min','55 kg','158 cm',NULL,'2026-08-24 17:52:43.348');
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
  `bed_type` varchar(100) DEFAULT 'Standard',
  `status` varchar(50) NOT NULL DEFAULT 'AVAILABLE',
  `patient_id` varchar(50) DEFAULT NULL,
  `patient_name` varchar(255) DEFAULT NULL,
  `admission_date` varchar(100) DEFAULT NULL,
  `doctor_name` varchar(255) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `admission_id` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ward_beds_bed_no_key` (`bed_no`),
  KEY `ward_beds_ward_name_idx` (`ward_name`),
  KEY `ward_beds_status_idx` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ward_beds`
--

LOCK TABLES `ward_beds` WRITE;
/*!40000 ALTER TABLE `ward_beds` DISABLE KEYS */;
INSERT INTO `ward_beds` VALUES (7,'GM-01','General Male Ward','Standard','AVAILABLE',NULL,NULL,NULL,NULL,NULL,'2026-08-24 17:52:43.649',NULL),(8,'GM-02','General Male Ward','Standard','OCCUPIED','PAT-2026-000004','Yusuf Nur','8/24/2026','Dr. Ahmed Ali',NULL,'2026-08-24 17:52:43.692',NULL),(9,'GM-03','General Male Ward','Standard','AVAILABLE',NULL,NULL,NULL,NULL,NULL,'2026-08-24 17:52:43.712',NULL),(10,'GM-04','General Male Ward','Standard','MAINTENANCE',NULL,NULL,NULL,NULL,'Bed rail repair in progress','2026-08-24 17:52:43.732',NULL),(11,'GM-05','General Male Ward','Standard','AVAILABLE',NULL,NULL,NULL,NULL,NULL,'2026-08-24 17:52:43.752',NULL),(12,'GF-01','General Female Ward','Standard','OCCUPIED','PAT-2026-000003','Muna Ibrahim','8/24/2026','Dr. Layla Ibrahim',NULL,'2026-08-24 17:52:43.771',NULL),(13,'GF-02','General Female Ward','Standard','OCCUPIED','PAT-2026-000002','Bashiir Dahir','Aug 25, 2026','Dr. Ahmed Ali',NULL,'2026-08-24 23:44:27.202','ADM-2026-027598'),(14,'GF-03','General Female Ward','Standard','OCCUPIED','PAT-2026-000001','Sahra Hassan','Aug 25, 2026','Dr. Ahmed Ali',NULL,'2026-08-25 07:36:37.151','ADM-2026-037342'),(15,'GF-04','General Female Ward','Standard','RESERVED',NULL,NULL,NULL,NULL,NULL,'2026-08-24 17:52:43.831',NULL),(16,'ICU-01','ICU','ICU','AVAILABLE',NULL,NULL,NULL,NULL,NULL,'2026-08-24 17:52:43.849',NULL),(17,'ICU-02','ICU','ICU','AVAILABLE',NULL,NULL,NULL,NULL,NULL,'2026-08-24 17:52:43.879',NULL),(18,'ICU-03','ICU','ICU','AVAILABLE',NULL,NULL,NULL,NULL,NULL,'2026-08-24 17:52:43.899',NULL);
/*!40000 ALTER TABLE `ward_beds` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping events for database 'hms_db'
--

--
-- Dumping routines for database 'hms_db'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-08-25 12:22:18