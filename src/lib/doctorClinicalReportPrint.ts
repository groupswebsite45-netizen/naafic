/**
 * Doctor Clinical Activity Report Printing Engine
 * Somali American Hospital Management System
 * 
 * Generates an administrative A4 Portrait printable report for the Doctor Portal.
 * Summarizes the doctor's actual clinical activity based strictly on real database data.
 */

import { HOSPITAL_INFO, printIsolatedHtml, resolveHospitalLogoUrl } from './universalPrint'

export interface DoctorClinicalReportData {
  hospitalName?: string
  hospitalLogoUrl?: string
  doctorName: string
  doctorDepartment: string
  reportingPeriod: string
  generatedTimestamp: string
  summary: {
    totalConsultations: number
    completedVisits: number
    prescriptionsIssued: number
    diagnosticOrders: number
    specialistReferrals: number
  }
  visitTypes: {
    outpatient: number
    inpatient: number
    emergency: number
    total: number
  }
  diagnostics: {
    total: number
    labCount: number
    radCount: number
    completedCount: number
    pendingCount: number
    items: Array<{ name: string; type: 'LAB' | 'RADIOLOGY'; count: number; urgency?: string }>
  }
  prescriptions: {
    total: number
    dispensedCount: number
    pendingCount: number
    topMeds: Array<{ name: string; count: number }>
  }
  referrals: {
    total: number
    byDept: Array<{ department: string; count: number }>
  }
  recentActivities: Array<{
    timeStr: string
    patientName: string
    patientId: string
    activityType: string
    details: string
    status: string
  }>
}

export function buildDoctorClinicalReportHtml(data: DoctorClinicalReportData): string {
  const hospitalName = data.hospitalName || HOSPITAL_INFO.name
  const logoUrl = resolveHospitalLogoUrl(data.hospitalLogoUrl)
  const doctorName = data.doctorName || 'Attending Doctor'
  const department = data.doctorDepartment || 'Cardiology'
  const reportingPeriod = data.reportingPeriod || 'Current Period'
  const generatedTimestamp = data.generatedTimestamp || new Date().toLocaleString()
  const s = data.summary

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Doctor Clinical Activity Report</title>
  <style>
    @media print {
      @page {
        size: A4 portrait;
        margin: 12mm;
      }

      html,
      body {
        margin: 0 !important;
        padding: 0 !important;
        width: 100%;
        background: #ffffff !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }

      .no-print {
        display: none !important;
      }

      .print-only {
        display: block !important;
      }

      tr {
        page-break-inside: avoid;
      }

      thead {
        display: table-header-group;
      }

      tfoot {
        display: table-footer-group;
      }
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      line-height: 1.35;
      font-size: 10px;
    }

    .print-report {
      width: 100%;
      max-width: 100%;
      margin: 0 auto;
      padding: 0;
    }

    /* ─── Header ─── */
    .report-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      border-bottom: 2px solid #0f2d59;
      padding-bottom: 8px;
      margin-bottom: 10px;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .header-logo {
      width: 44px;
      height: 44px;
      object-fit: contain;
      flex-shrink: 0;
    }

    .header-titles h1 {
      font-size: 14px;
      font-weight: 900;
      color: #0a192f;
      letter-spacing: 0.3px;
      text-transform: uppercase;
      line-height: 1.2;
      margin-bottom: 2px;
    }

    .header-titles h2 {
      font-size: 11.5px;
      font-weight: 800;
      color: #0284c7;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      line-height: 1.2;
    }

    .header-meta {
      text-align: right;
      font-size: 9px;
      color: #475569;
      line-height: 1.4;
    }

    .header-meta strong {
      color: #0f172a;
      font-weight: 700;
    }

    .meta-tag {
      display: inline-block;
      padding: 1.5px 6px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 3px;
      font-weight: 700;
      color: #0f2d59;
      font-size: 8px;
      margin-bottom: 2px;
      text-transform: uppercase;
    }

    /* ─── Doctor Badge Strip ─── */
    .doctor-strip {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 5px;
      padding: 6px 10px;
      margin-bottom: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 9.5px;
    }

    /* ─── Section Headings ─── */
    .section-title {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #0a192f;
      margin-top: 6px;
      margin-bottom: 5px;
      display: flex;
      align-items: center;
      gap: 5px;
    }

    .section-title::after {
      content: '';
      flex: 1;
      height: 1px;
      background: #e2e8f0;
      margin-left: 5px;
    }

    /* ─── KPI Cards Grid ─── */
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 6px;
      margin-bottom: 10px;
    }

    .summary-card {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 5px;
      padding: 6px 8px;
      text-align: left;
    }

    .summary-label {
      font-size: 8px;
      font-weight: 800;
      text-transform: uppercase;
      color: #475569;
      margin-bottom: 2px;
    }

    .summary-value {
      font-size: 14px;
      font-weight: 900;
      color: #0a192f;
      line-height: 1.1;
    }

    /* ─── Sub-grid sections ─── */
    .detail-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-bottom: 10px;
    }

    .panel {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 5px;
      padding: 8px;
    }

    .panel-title {
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      color: #1e40af;
      margin-bottom: 6px;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 3px;
    }

    .stat-row {
      display: flex;
      justify-content: space-between;
      padding: 3px 0;
      border-bottom: 1px dashed #f1f5f9;
      font-size: 9px;
    }

    .stat-row:last-child {
      border-bottom: none;
    }

    /* ─── Activity Table ─── */
    .ledger-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.5px;
      margin-bottom: 10px;
    }

    .ledger-table th {
      background: #0f2d59;
      color: #ffffff;
      font-weight: 800;
      text-transform: uppercase;
      font-size: 7.5px;
      letter-spacing: 0.3px;
      padding: 4px 6px;
      text-align: left;
      border: 1px solid #0f2d59;
    }

    .ledger-table td {
      padding: 4px 6px;
      border: 1px solid #cbd5e1;
      vertical-align: middle;
    }

    .ledger-table tbody tr:nth-child(even) {
      background-color: #f8fafc;
    }

    .badge {
      display: inline-block;
      padding: 1px 4px;
      border-radius: 3px;
      font-size: 7px;
      font-weight: 700;
      text-transform: uppercase;
    }

    .badge-completed { background: #dcfce7; color: #166534; }
    .badge-pending { background: #fef3c7; color: #92400e; }
    .badge-info { background: #e0f2fe; color: #075985; }

    .text-right { text-align: right; }
    .font-bold { font-weight: 700; }
    .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }

    /* ─── Signoff Footer ─── */
    .signoff-section {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-top: 1px solid #cbd5e1;
      padding-top: 12px;
      margin-top: 12px;
    }

    .stamp-box {
      text-align: center;
      width: 180px;
      border-top: 1px solid #0f2d59;
      padding-top: 4px;
      font-size: 8.5px;
      font-weight: 700;
    }
  </style>
</head>
<body>
  <div class="print-report">
    <!-- Header -->
    <header class="report-header">
      <div class="header-left">
        <img src="${logoUrl}" alt="Hospital Logo" class="header-logo" onerror="this.style.display='none'" />
        <div class="header-titles">
          <h1>${hospitalName}</h1>
          <h2>Doctor Clinical Activity Report</h2>
        </div>
      </div>
      <div class="header-meta">
        <div><span class="meta-tag">Physician Activity Summary</span></div>
        <div>Reporting Period: <strong>${reportingPeriod}</strong></div>
        <div>Generated: <strong>${generatedTimestamp}</strong></div>
      </div>
    </header>

    <!-- Doctor Details Strip -->
    <div class="doctor-strip">
      <div><strong>Attending Physician:</strong> ${doctorName}</div>
      <div><strong>Clinical Department:</strong> ${department}</div>
      <div><strong>Status:</strong> Authenticated Clinical Record</div>
    </div>

    <!-- 1. Clinical Overview KPI Summary -->
    <div class="section-title">Clinical Activity Summary</div>
    <div class="summary-grid">
      <div class="summary-card">
        <div class="summary-label">Total Consultations</div>
        <div class="summary-value">${s.totalConsultations}</div>
      </div>
      <div class="summary-card">
        <div class="summary-label">Completed Visits</div>
        <div class="summary-value">${s.completedVisits}</div>
      </div>
      <div class="summary-card">
        <div class="summary-label">Prescriptions Issued</div>
        <div class="summary-value">${s.prescriptionsIssued}</div>
      </div>
      <div class="summary-card">
        <div class="summary-label">Diagnostic Orders</div>
        <div class="summary-value">${s.diagnosticOrders}</div>
      </div>
      <div class="summary-card">
        <div class="summary-label">Specialist Referrals</div>
        <div class="summary-value">${s.specialistReferrals}</div>
      </div>
    </div>

    <!-- 2. Detailed Diagnostic & Prescription Breakdowns -->
    <div class="detail-grid">
      <!-- Diagnostics Panel -->
      <div class="panel">
        <div class="panel-title">Laboratory & Diagnostics Activity (${data.diagnostics.total} Orders)</div>
        <div class="stat-row">
          <span>Laboratory Test Requests:</span>
          <strong>${data.diagnostics.labCount}</strong>
        </div>
        <div class="stat-row">
          <span>Radiology Scans Requested:</span>
          <strong>${data.diagnostics.radCount}</strong>
        </div>
        <div class="stat-row">
          <span>Completed Diagnostic Results:</span>
          <strong style="color: #166534;">${data.diagnostics.completedCount}</strong>
        </div>
        <div class="stat-row">
          <span>Pending Diagnostic Orders:</span>
          <strong style="color: #92400e;">${data.diagnostics.pendingCount}</strong>
        </div>
      </div>

      <!-- Prescribing & Referrals Panel -->
      <div class="panel">
        <div class="panel-title">Prescriptions & Specialist Referrals</div>
        <div class="stat-row">
          <span>Total Prescriptions Issued:</span>
          <strong>${data.prescriptions.total}</strong>
        </div>
        <div class="stat-row">
          <span>Dispensed at Pharmacy:</span>
          <strong style="color: #166534;">${data.prescriptions.dispensedCount}</strong>
        </div>
        <div class="stat-row">
          <span>Awaiting Pharmacy Dispensation:</span>
          <strong style="color: #92400e;">${data.prescriptions.pendingCount}</strong>
        </div>
        <div class="stat-row">
          <span>Specialist Referrals Routed:</span>
          <strong>${data.referrals.total}</strong>
        </div>
      </div>
    </div>

    <!-- 3. Recent Clinical Activity Log -->
    <div class="section-title">Clinical Activity Log (${data.recentActivities.length} Records)</div>
    <table class="ledger-table">
      <thead>
        <tr>
          <th style="width: 14%;">Time</th>
          <th style="width: 25%;">Patient Name &amp; ID</th>
          <th style="width: 22%;">Activity Type</th>
          <th style="width: 27%;">Clinical Summary / Details</th>
          <th style="width: 12%; text-align: right;">Status</th>
        </tr>
      </thead>
      <tbody>
        ${data.recentActivities.length === 0 ? `
          <tr>
            <td colspan="5" class="text-center" style="padding: 12px; color: #94a3b8; text-align: center;">
              No clinical activity records found for the selected reporting period.
            </td>
          </tr>
        ` : data.recentActivities.slice(0, 15).map(item => `
          <tr>
            <td class="font-mono">${item.timeStr}</td>
            <td>
              <span class="font-bold">${item.patientName}</span>
              <span class="font-mono" style="font-size: 7.5px; color: #64748b; display: block;">${item.patientId}</span>
            </td>
            <td class="font-bold">${item.activityType}</td>
            <td>${item.details}</td>
            <td class="text-right">
              <span class="badge ${item.status === 'Completed' || item.status === 'Dispensed' || item.status === 'Saved' ? 'badge-completed' : 'badge-pending'}">
                ${item.status}
              </span>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>

    <!-- 4. Signoff Footer -->
    <div class="signoff-section">
      <div style="font-size: 8px; color: #64748b;">
        <div><strong>${hospitalName}</strong> • Official Clinical EMR Record</div>
        <div>Generated by: ${doctorName} (${department})</div>
      </div>
      <div class="stamp-box">
        <div style="font-style: italic; margin-bottom: 2px;">${doctorName}</div>
        Doctor's Signature &amp; Stamp
      </div>
    </div>
  </div>
</body>
</html>`
}

/**
 * Pure printer for Doctor Clinical Report.
 * Uses a clean hidden sandbox iframe with zero browser URL / header pollution.
 */
export function printDoctorClinicalReportPure(data: DoctorClinicalReportData): Promise<boolean> {
  const htmlContent = buildDoctorClinicalReportHtml(data)
  return printIsolatedHtml(htmlContent, 'naafic-doctor-report-iframe', {
    widthPx: 840,
    documentTitle: 'Doctor Clinical Activity Report'
  })
}

export default printDoctorClinicalReportPure
