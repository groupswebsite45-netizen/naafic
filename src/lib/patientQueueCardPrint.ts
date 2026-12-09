/**
 * Patient Queue Card Printing Engine
 * NAAFIC Specialist Hospital Management System
 *
 * Executive compact card design matching the NAAFIC Appointment Slip and Payment Receipt cards.
 * Optimized for 80mm thermal printers and standard A4/A5 printers with inlined NAAFIC logo and QR verification.
 */

import { HOSPITAL_INFO, generateVerificationQR, printIsolatedHtml, resolveHospitalLogoUrl } from './universalPrint'

export interface PatientQueueCardData {
  hospitalName?: string
  hospitalLogoUrl?: string
  patientName: string
  patientId: string
  doctorName?: string | null
  phone?: string | null
  date?: string
  queueNumber: string
  department?: string
}

export function buildQueueCardHtml(data: PatientQueueCardData): string {
  const hospitalName = data.hospitalName || HOSPITAL_INFO.name
  const logoUrl = resolveHospitalLogoUrl(data.hospitalLogoUrl)

  const rawDate = data.date ? new Date(data.date) : new Date()
  const validDate = isNaN(rawDate.getTime()) ? new Date() : rawDate
  const day = String(validDate.getDate()).padStart(2, '0')
  const month = String(validDate.getMonth() + 1).padStart(2, '0')
  const year = validDate.getFullYear()
  const formattedDate = `${day}/${month}/${year}`
  const timeStr = validDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })

  const patientName = (data.patientName || 'Patient').trim()
  const rawPatientId = String(data.patientId || '101').trim().replace(/^#+/, '')
  const rawQueueNo = String(data.queueNumber || rawPatientId).trim().replace(/^#+/, '')

  const doctorName = (data.doctorName && !['unassigned', 'null', 'undefined'].includes(data.doctorName.toLowerCase()))
    ? data.doctorName.trim()
    : 'Attending Doctor'

  const phone = (data.phone && data.phone.trim() !== '' && data.phone !== 'null') ? data.phone.trim() : 'N/A'
  const department = (data.department && data.department.trim() !== '') ? data.department.trim().toUpperCase() : 'GENERAL OPD'
  const qrUrl = generateVerificationQR(`NAAFIC-QUEUE|#${rawQueueNo}|PAT-${rawPatientId}|${patientName}|${formattedDate}`)

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Queue_Card_${rawQueueNo}_${rawPatientId}</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    @page {
      size: auto;
      margin: 8mm;
    }

    html, body {
      width: 100%;
      background: #ffffff;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      font-size: 11px;
      line-height: 1.4;
      display: flex;
      align-items: flex-start;
      justify-content: center;
      padding: 12px;
    }

    .font-mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }

    .queue-card {
      width: 100%;
      max-width: 380px;
      background: #ffffff;
      border: 1.5px solid #cbd5e1;
      border-radius: 18px;
      overflow: hidden;
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.06);
      text-align: center;
      page-break-inside: avoid;
    }

    .top-accent {
      height: 5px;
      background: linear-gradient(90deg, #7A1638 0%, #9F1239 50%, #0F2D59 100%);
    }

    .card-body {
      padding: 18px 18px 16px;
    }

    .hospital-header {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      margin-bottom: 10px;
    }

    .hospital-logo {
      height: 44px;
      max-width: 170px;
      object-fit: contain;
      display: block;
      margin-bottom: 3px;
    }

    .hospital-name {
      font-size: 13.5px;
      font-weight: 900;
      color: #0F2D59;
      text-transform: uppercase;
      letter-spacing: 0.35px;
      line-height: 1.2;
    }

    .hospital-tagline {
      font-size: 8.5px;
      font-weight: 600;
      color: #64748b;
    }

    .card-title {
      font-size: 9px;
      font-weight: 900;
      color: #7A1638;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      margin-top: 5px;
      padding: 3px 13px;
      background: #FDF2F5;
      border: 1px solid #F3C6D3;
      border-radius: 999px;
      display: inline-block;
    }

    .divider {
      border: none;
      border-top: 1.5px dashed #cbd5e1;
      margin: 11px 0;
    }

    .queue-box {
      margin-bottom: 11px;
      padding: 11px 10px;
      background: #f8fafc;
      border: 2px solid #0F2D59;
      border-radius: 13px;
      text-align: center;
    }

    .queue-label {
      font-size: 8.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 1.4px;
      color: #64748b;
    }

    .queue-number {
      font-size: 36px;
      font-weight: 900;
      line-height: 1.1;
      color: #0F2D59;
      margin: 3px 0;
      letter-spacing: 1px;
    }

    .queue-dept {
      display: inline-block;
      margin-top: 2px;
      padding: 2px 10px;
      border-radius: 999px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      font-size: 9.5px;
      font-weight: 800;
      color: #1d4ed8;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .details-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 13px;
      padding: 10px 12px;
      text-align: left;
    }

    .details-table {
      width: 100%;
      border-collapse: collapse;
    }

    .details-table tr {
      border-bottom: 1px dotted #cbd5e1;
    }

    .details-table tr:last-child {
      border-bottom: none;
    }

    .details-label {
      padding: 5.5px 4px 5.5px 0;
      font-size: 9px;
      font-weight: 800;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      white-space: nowrap;
    }

    .details-val {
      padding: 5.5px 0 5.5px 6px;
      font-size: 11px;
      font-weight: 700;
      color: #0f172a;
      text-align: right;
    }

    .card-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      text-align: left;
    }

    .qr-img {
      width: 52px;
      height: 52px;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
      padding: 2px;
      background: #ffffff;
      flex-shrink: 0;
    }

    .footer-info {
      flex: 1;
      font-size: 8.5px;
      color: #475569;
      line-height: 1.4;
    }

    .footer-alert {
      font-size: 9px;
      font-weight: 900;
      color: #0F2D59;
      text-transform: uppercase;
      letter-spacing: 0.35px;
      margin-bottom: 2px;
    }

    .footer-info strong {
      color: #0F2D59;
    }
  </style>
</head>
<body>
  <div class="queue-card">
    <div class="top-accent"></div>
    <div class="card-body">
      <div class="hospital-header">
        <img src="${logoUrl}" alt="${hospitalName}" class="hospital-logo" />
        <h1 class="hospital-name">${hospitalName}</h1>
        <div class="hospital-tagline">${HOSPITAL_INFO.tagline}</div>
        <span class="card-title">Patient Queue Card</span>
      </div>

      <hr class="divider" />

      <div class="queue-box">
        <div class="queue-label">Queue Token Number</div>
        <div class="queue-number font-mono">#${rawQueueNo}</div>
        <div class="queue-dept">${department}</div>
      </div>

      <div class="details-card">
        <table class="details-table">
          <tbody>
            <tr>
              <td class="details-label">Patient:</td>
              <td class="details-val" style="font-weight: 900;">${patientName}</td>
            </tr>
            <tr>
              <td class="details-label">Patient ID / MRN:</td>
              <td class="details-val font-mono" style="color: #1d4ed8; font-weight: 900;">#${rawPatientId}</td>
            </tr>
            <tr>
              <td class="details-label">Doctor:</td>
              <td class="details-val">${doctorName}</td>
            </tr>
            <tr>
              <td class="details-label">Phone:</td>
              <td class="details-val font-mono">${phone}</td>
            </tr>
            <tr>
              <td class="details-label">Date &amp; Time:</td>
              <td class="details-val font-mono">${formattedDate} &bull; ${timeStr}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <hr class="divider" />

      <div class="card-footer">
        <img src="${qrUrl}" alt="Verification QR" class="qr-img" />
        <div class="footer-info">
          <div class="footer-alert">Please Wait For Your Token Call</div>
          <div>${HOSPITAL_INFO.address}</div>
          <div>Helpline: <strong class="font-mono">${HOSPITAL_INFO.phone}</strong></div>
          <div>Lic: <span class="font-mono">${HOSPITAL_INFO.licenseNo}</span></div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`
}

/**
 * Pure isolated printer for NAAFIC Patient Queue Card.
 */
export function printPatientQueueCardPure(data: PatientQueueCardData): Promise<boolean> {
  const htmlContent = buildQueueCardHtml(data)
  return printIsolatedHtml(htmlContent, 'naafic-patient-queue-card-iframe', { widthPx: 440 })
}

export default printPatientQueueCardPure
