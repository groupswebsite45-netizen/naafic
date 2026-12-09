# NAAFIC Hospital Management System (HMS) — Architecture & Directory Structure

## 🌟 Technology Stack

- **Frontend Framework**: Next.js (App Router)
- **UI Component Library**: React
- **Programming Language**: TypeScript
- **Styling & Design System**: Tailwind CSS
- **Backend & API Layer**: Next.js API Routes / Route Handlers
- **Database Access & ORM**: Prisma ORM
- **Database System**: MySQL

---

## 📁 Repository Overview

```
HOSPITAL-MANAGEMENT-SYSTEM/
├── src/                      # Unified Next.js Application Source
│   ├── app/                  # App Router: Pages & Route Handlers
│   │   ├── (auth)/           # Authentication views (Login & Register)
│   │   ├── admin/            # General Admin Dashboard & Staff Management
│   │   ├── doctor/           # Doctor Consultation, EMR & Queue Portal
│   │   ├── reception/        # Reception Desk, Triage, Queue & Billing
│   │   ├── lab/              # Laboratory Workstation & Result Diagnostics
│   │   ├── pharmacy/         # Pharmacy Queue, Dispensing & Inventory
│   │   ├── radiology/        # Radiology / X-Ray Workstation & Reporting
│   │   └── api/v1/           # Next.js Server-side Route Handlers (REST API)
│   │       ├── auth/         # Login, Register, Current User verification
│   │       ├── users/        # Staff user management & role controls
│   │       ├── patients/     # Master Patient Index & Full Profile API
│   │       ├── queue/        # Daily queue tokens & triage vitals
│   │       ├── appointments/ # Outpatient appointment scheduling
│   │       ├── lab-requests/ # Pathology orders & critical result alerts
│   │       ├── radiology/    # Imaging scan orders & formal reports
│   │       ├── prescriptions/# Pharmacy orders & automatic inventory sync
│   │       ├── pharmacy/     # Medicine inventory CRUD & stock alerts
│   │       ├── payments/     # Invoicing & downstream payment gates
│   │       ├── medical-notes/# Clinical notes & diagnosis EMR
│   │       └── notifications/# Real-time cross-department alerts
│   ├── components/           # Reusable UI & Modal components
│   ├── lib/                  # Auth context, Prisma client & utilities
│   ├── services/             # Axios API client services for all departments
│   └── types/                # TypeScript type definitions for all entities
├── prisma/
│   ├── schema.prisma         # Prisma database schema definition (MySQL)
│   └── seed.ts               # Production-ready seed data for all roles
├── public/                   # Static assets & public media
├── start_app.bat             # One-click Windows startup script
├── start_app.cmd             # Alternative CMD startup script
├── package.json              # Project dependencies & npm scripts
└── tsconfig.json             # TypeScript configuration
```

---

## 🚀 Running the System

```bash
npm run dev
```

The system will start on **http://localhost:3000**.
