# HMS Database Setup Guide

This folder contains the complete SQL database dump for the **Integrated Hospital Management System (HMS)**.

---

## 📁 File

- `hms_db.sql`: Complete database schema and initial seed data (users, patients, wards, ward beds, appointments, queue visits, lab tests, prescriptions, radiology scans, notices, and payments).

---

## 🛠️ How to Import

### Method 1: Command Line (MySQL / MariaDB)

```bash
mysql -u root -p < hms_db.sql
```

*(If using default XAMPP root with no password):*

```bash
mysql -u root hms_db < hms_db.sql
```

---

### Method 2: phpMyAdmin

1. Open phpMyAdmin (`http://localhost/phpmyadmin`).
2. Click **Import** tab at the top.
3. Choose `hms_db.sql` from this folder.
4. Click **Import / Go**.

---

### 🔑 Default System Accounts

| Role | Email | Default Password |
| :--- | :--- | :--- |
| **General Admin** | `admin@hms.com` | `adminpassword` |
| **Doctor** | `doctor@hms.com` | `doctorpassword` |
| **Receptionist** | `reception@hms.com` | `receptionpassword` |
| **Lab Technician** | `lab@hms.com` | `labpassword` |
| **Pharmacist** | `pharmacy@hms.com` | `pharmacypassword` |
| **Radiologist** | `xray@hms.com` | `xraypassword` |
