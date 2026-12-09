/**
 * Reception Activity & Patient Flow Report Printing Engine
 * Somali American Hospital Management System
 * 
 * Generates an administrative A4 Portrait printable report for the Reception portal.
 * Adheres strictly to hospital administrative reporting standards.
 */

import { HOSPITAL_INFO, printIsolatedHtml, resolveHospitalLogoUrl } from './universalPrint'

export interface ReceptionReportSummaryData {
  totalRegistered: number
  newPatientsCount: number
  returningPatientsCount: number
  totalQueue: number
  queueSigned: number
  queueWaiting: number
  totalApts: number
  aptCompleted: number
  aptCompletionRate: number
  aptCancelled: number
  aptNoShow: number
  totalRevenue: number
  totalTransactions: number
}

export interface ReceptionReportLedgerItem {
  id?: string | number
  dateStr: string
  timeStr: string
  activityType: string
  patientName: string
  patientId: string
  isNew: boolean
  doctorName: string
  department: string
  status: string
  fee: number
}

export interface ReceptionReportPrintData {
  hospitalName?: string
  hospitalLogoUrl?: string
  reportingPeriod: string
  generatedTimestamp: string
  generatedBy?: string
  summary: ReceptionReportSummaryData
  items: ReceptionReportLedgerItem[]
}

export function buildReceptionReportHtml(data: ReceptionReportPrintData): string {
  const hospitalName = data.hospitalName || HOSPITAL_INFO.name
  const logoUrl = resolveHospitalLogoUrl(data.hospitalLogoUrl)
  const reportingPeriod = data.reportingPeriod || 'Current Period'
  const generatedTimestamp = data.generatedTimestamp || new Date().toLocaleString()
  const generatedBy = data.generatedBy || 'Reception Desk'
  const s = data.summary
  const items = data.items || []

  const totalFeeSum = items.reduce((sum, item) => sum + (Number(item.fee) || 0), 0)

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reception Activity & Patient Flow Report</title>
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
      font-size: 10.5px;
    }

    .print-report {
      width: 100%;
      max-width: 100%;
      margin: 0 auto;
      padding: 0;
    }

    /* ─── Hospital Header ─── */
    .report-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      border-bottom: 2px solid #0f2d59;
      padding-bottom: 10px;
      margin-bottom: 12px;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .header-logo {
      width: 48px;
      height: 48px;
      object-fit: contain;
      flex-shrink: 0;
    }

    .header-titles h1 {
      font-size: 15px;
      font-weight: 900;
      color: #0a192f;
      letter-spacing: 0.3px;
      text-transform: uppercase;
      line-height: 1.2;
      margin-bottom: 2px;
    }

    .header-titles h2 {
      font-size: 12px;
      font-weight: 800;
      color: #0284c7;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      line-height: 1.2;
    }

    .header-meta {
      text-align: right;
      font-size: 9.5px;
      color: #475569;
      line-height: 1.45;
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
      font-size: 8.5px;
      margin-bottom: 3px;
      text-transform: uppercase;
    }

    /* ─── Section Headings ─── */
    .section-title {
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #0a192f;
      margin-top: 4px;
      margin-bottom: 6px;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .section-title::after {
      content: '';
      flex: 1;
      height: 1px;
      background: #e2e8f0;
      margin-left: 6px;
    }

    /* ─── Executive Summary Grid ─── */
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 6px;
      margin-bottom: 12px;
    }

    .summary-card {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 5px;
      padding: 6px 7px;
      text-align: left;
    }

    .summary-card.highlight {
      background: #f0fdf4;
      border-color: #86efac;
    }

    .summary-label {
      font-size: 8.5px;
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
      margin-bottom: 1px;
    }

    .summary-card.highlight .summary-value {
      color: #166534;
    }

    .summary-subtext {
      font-size: 8px;
      color: #64748b;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* ─── Detailed Activity Table ─── */
    .ledger-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9px;
      margin-bottom: 10px;
    }

    .ledger-table th {
      background: #0f2d59;
      color: #ffffff;
      font-weight: 800;
      text-transform: uppercase;
      font-size: 8px;
      letter-spacing: 0.3px;
      padding: 5px 6px;
      text-align: left;
      border: 1px solid #0f2d59;
    }

    .ledger-table td {
      padding: 4.5px 6px;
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
      font-size: 7.5px;
      font-weight: 700;
      text-transform: uppercase;
    }

    .badge-reg { background: #dbeafe; color: #1e40af; border: 1px solid #bfdbfe; }
    .badge-queue { background: #f3e8ff; color: #6b21a8; border: 1px solid #e9d5ff; }
    .badge-apt { background: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd; }

    .badge-new { background: #dcfce7; color: #15803d; }
    .badge-return { background: #f1f5f9; color: #475569; }

    .badge-completed { background: #dcfce7; color: #166534; }
    .badge-waiting { background: #fef3c7; color: #92400e; }
    .badge-cancelled { background: #fee2e2; color: #991b1b; }
    .badge-scheduled { background: #e0f2fe; color: #075985; }

    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .font-bold { font-weight: 700; }
    .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }

    .table-footer-row td {
      background: #f1f5f9;
      font-weight: 800;
      border-top: 2px solid #0f2d59;
      color: #0f172a;
    }

    /* ─── Clean Administrative Footer ─── */
    .report-footer {
      border-top: 1px solid #cbd5e1;
      padding-top: 6px;
      margin-top: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 8px;
      color: #64748b;
    }

    .footer-stamp {
      font-weight: 700;
      color: #0f2d59;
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
          <h2>Reception Activity &amp; Patient Flow Report</h2>
        </div>
      </div>
      <div class="header-meta">
        <div><span class="meta-tag">Administrative Report</span></div>
        <div>Reporting Period: <strong>${reportingPeriod}</strong></div>
        <div>Generated: <strong>${generatedTimestamp}</strong></div>
        <div>Officer: <strong>${generatedBy}</strong></div>
      </div>
    </header>

    <!-- Executive Summary Section -->
    <div class="section-title">Executive Reception Summary</div>
    <div class="summary-grid">
      <div class="summary-card">
        <div class="summary-label">Registered</div>
        <div class="summary-value">${s.totalRegistered}</div>
        <div class="summary-subtext">${s.newPatientsCount} new • ${s.returningPatientsCount} return</div>
      </div>

      <div class="summary-card">
        <div class="summary-label">Queue Visits</div>
        <div class="summary-value">${s.totalQueue}</div>
        <div class="summary-subtext">${s.queueSigned} signed &amp; routed</div>
      </div>

      <div class="summary-card">
        <div class="summary-label">Waiting Lobby</div>
        <div class="summary-value">${s.queueWaiting}</div>
        <div class="summary-subtext">Awaiting room call</div>
      </div>

      <div class="summary-card">
        <div class="summary-label">Appointments</div>
        <div class="summary-value">${s.totalApts}</div>
        <div class="summary-subtext">${s.aptCompleted} completed (${s.aptCompletionRate}%)</div>
      </div>

      <div class="summary-card">
        <div class="summary-label">Missed / Cancel</div>
        <div class="summary-value">${s.aptCancelled + s.aptNoShow}</div>
        <div class="summary-subtext">${s.aptCancelled} cancel • ${s.aptNoShow} no-show</div>
      </div>

      <div class="summary-card highlight">
        <div class="summary-label">Revenue</div>
        <div class="summary-value">$${s.totalRevenue.toFixed(2)}</div>
        <div class="summary-subtext">${s.totalTransactions} transactions</div>
      </div>
    </div>

    <!-- Detailed Reception Activity Ledger -->
    <div class="section-title">Detailed Reception Activity Ledger (${items.length} Records)</div>
    <table class="ledger-table">
      <thead>
        <tr>
          <th style="width: 14%;">Date &amp; Time</th>
          <th style="width: 12%;">Activity Type</th>
          <th style="width: 20%;">Patient Name &amp; MRN</th>
          <th style="width: 11%;">Flow Category</th>
          <th style="width: 15%;">Doctor</th>
          <th style="width: 13%;">Department</th>
          <th style="width: 8%;">Status</th>
          <th style="width: 7%; text-align: right;">Fee ($)</th>
        </tr>
      </thead>
      <tbody>
        ${items.length === 0 ? `
          <tr>
            <td colspan="8" class="text-center" style="padding: 14px; color: #94a3b8;">
              No activity records found matching the specified report criteria.
            </td>
          </tr>
        ` : items.map(item => {
          const typeClass = item.activityType === 'Registration'
            ? 'badge-reg'
            : item.activityType === 'Queue Visit'
            ? 'badge-queue'
            : 'badge-apt'

          const statusLower = (item.status || '').toLowerCase()
          const statusClass = statusLower === 'completed' || statusLower === 'registered'
            ? 'badge-completed'
            : statusLower === 'waiting'
            ? 'badge-waiting'
            : statusLower === 'cancelled'
            ? 'badge-cancelled'
            : 'badge-scheduled'

          return `
            <tr>
              <td>
                <span class="font-bold">${item.dateStr}</span>
                <div style="font-size: 7.5px; color: #64748b;">${item.timeStr}</div>
              </td>
              <td>
                <span class="badge ${typeClass}">${item.activityType}</span>
              </td>
              <td>
                <span class="font-bold">${item.patientName}</span>
                <div class="font-mono" style="font-size: 7.5px; color: #64748b;">${item.patientId}</div>
              </td>
              <td>
                <span class="badge ${item.isNew ? 'badge-new' : 'badge-return'}">
                  ${item.isNew ? 'New Patient' : 'Returning'}
                </span>
              </td>
              <td>${item.doctorName}</td>
              <td>${item.department}</td>
              <td>
                <span class="badge ${statusClass}">${item.status}</span>
              </td>
              <td class="text-right font-mono font-bold">
                $${Number(item.fee || 0).toFixed(2)}
              </td>
            </tr>
          `
        }).join('')}
      </tbody>
      ${items.length > 0 ? `
        <tfoot>
          <tr class="table-footer-row">
            <td colspan="7" class="text-right font-bold">Total Activity Ledger Fee Revenue:</td>
            <td class="text-right font-mono font-bold">$${totalFeeSum.toFixed(2)}</td>
          </tr>
        </tfoot>
      ` : ''}
    </table>

    <!-- Clean Administrative Footer -->
    <footer class="report-footer">
      <div>
        <span class="footer-stamp">${hospitalName}</span> • Front Desk &amp; Patient Flow Department
      </div>
      <div>
        Total Records: ${items.length} • Official Administrative Report
      </div>
    </footer>
  </div>
</body>
</html>`
}

/**
 * Pure printer for Reception Report.
 * Uses a clean hidden sandbox iframe to ensure only the A4 administrative report is printed.
 */
export function printReceptionReportPure(data: ReceptionReportPrintData): Promise<boolean> {
  const htmlContent = buildReceptionReportHtml(data)
  return printIsolatedHtml(htmlContent, 'naafic-reception-report-iframe', {
    widthPx: 840,
    documentTitle: 'Reception Activity & Patient Flow Report'
  })
}

export default printReceptionReportPure
