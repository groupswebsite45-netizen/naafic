/**
 * Appointment Slip Printing Engine
 * NAAFIC Specialist Hospital Management System
 *
 * Executive compact card design optimized for both 80mm thermal printers and A4/A5 laser printers.
 * Features NAAFIC burgundy-navy branding, inlined hospital logo, structured appointment card,
 * scannable QR verification code, and official hospital contact footer.
 */

import { HOSPITAL_INFO, generateVerificationQR, printIsolatedHtml, resolveHospitalLogoUrl } from './universalPrint'

export interface AppointmentSlipData {
  hospitalName?: string
  hospitalLogoUrl?: string
  hospitalPhone?: string
  appointmentId: string | number
  patientName: string
  patientId?: string | number
  patientPhone?: string | null
  phone?: string | null
  doctorName?: string | null
  department?: string | null
  visitType?: string | null
  appointmentDate: string
  appointmentTime: string
  fee?: number | string | null
  paymentStatus?: string | null
  paymentMethod?: string | null
}

export function buildAppointmentSlipHtml(data: AppointmentSlipData): string {
  const hospitalName = data.hospitalName || HOSPITAL_INFO.name
  const logoUrl = resolveHospitalLogoUrl(data.hospitalLogoUrl)
  const hospitalPhone = data.hospitalPhone || HOSPITAL_INFO.phone

  const rawAptId = String(data.appointmentId || '1').replace(/^APT-?/i, '')
  const formattedAptId = !isNaN(Number(rawAptId))
    ? `APT-${String(rawAptId).padStart(4, '0')}`
    : `APT-${rawAptId}`

  const patientName = (data.patientName || 'Patient').trim()
  const patientPhone = (data.patientPhone || data.phone || '').trim()

  const doctorName = (data.doctorName && !['unassigned', 'null', 'undefined'].includes(data.doctorName.toLowerCase()))
    ? data.doctorName.replace(/^(👨‍⚕️|👩‍⚕️)\s*/, '').trim()
    : 'Attending Doctor'

  const department = (data.department || data.visitType || 'General Medicine').trim()
  const formattedDate = data.appointmentDate || new Date().toISOString().split('T')[0]
  const appointmentTime = data.appointmentTime || '10:00 AM'

  const feeNum = Number(data.fee) || 0
  const isFree = feeNum === 0 || (data.paymentStatus || '').toLowerCase() === 'free'
  const feeText = isFree ? 'Free (Complimentary)' : `$${feeNum.toFixed(2)}`

  let paymentStatusText = 'PAID'
  if (isFree) {
    paymentStatusText = 'FREE'
  } else if (data.paymentStatus) {
    const s = data.paymentStatus.toUpperCase()
    paymentStatusText = s === 'PAID' ? 'PAID' : (s === 'UNPAID' || s === 'CREDIT' ? 'UNPAID' : s)
  }

  const paymentMethod = data.paymentMethod && !['None', 'Free'].includes(data.paymentMethod)
    ? data.paymentMethod
    : null

  const paymentColor = paymentStatusText === 'PAID'
    ? '#047857'
    : (paymentStatusText === 'FREE' ? '#475569' : '#b45309')

  const qrUrl = generateVerificationQR(`NAAFIC-APT|${formattedAptId}|${patientName}|${formattedDate} ${appointmentTime}`)

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Appointment_Slip_${formattedAptId}</title>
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

    .appointment-slip {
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

    .slip-body {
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
      color: #0284c7;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      margin-top: 5px;
      padding: 3px 13px;
      background: #f0f9ff;
      border: 1px solid #bae6fd;
      border-radius: 999px;
      display: inline-block;
    }

    .divider {
      border: none;
      border-top: 1.5px dashed #cbd5e1;
      margin: 11px 0;
    }

    .id-hero-box {
      background: #f8fafc;
      border: 1.5px solid #0F2D59;
      border-radius: 13px;
      padding: 10px 12px;
      margin-bottom: 11px;
    }

    .id-label {
      font-size: 8.5px;
      font-weight: 800;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 1.2px;
    }

    .id-value {
      font-size: 23px;
      font-weight: 900;
      color: #0F2D59;
      letter-spacing: 1.2px;
      margin-top: 2px;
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

    .slip-footer {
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
      color: #7A1638;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      margin-bottom: 2px;
    }

    .footer-info strong {
      color: #0F2D59;
    }
  </style>
</head>
<body>
  <div class="appointment-slip">
    <div class="top-accent"></div>
    <div class="slip-body">
      <div class="hospital-header">
        <img src="${logoUrl}" alt="${hospitalName}" class="hospital-logo" />
        <h1 class="hospital-name">${hospitalName}</h1>
        <div class="hospital-tagline">${HOSPITAL_INFO.tagline}</div>
        <span class="card-title">Appointment Slip</span>
      </div>

      <hr class="divider" />

      <div class="id-hero-box">
        <div class="id-label">Appointment ID</div>
        <div class="id-value font-mono">${formattedAptId}</div>
      </div>

      <div class="details-card">
        <table class="details-table">
          <tbody>
            <tr>
              <td class="details-label">Patient:</td>
              <td class="details-val" style="font-weight: 900;">${patientName}</td>
            </tr>
            ${patientPhone ? `
            <tr>
              <td class="details-label">Phone:</td>
              <td class="details-val font-mono">${patientPhone}</td>
            </tr>` : ''}
            <tr>
              <td class="details-label">Doctor:</td>
              <td class="details-val">${doctorName}</td>
            </tr>
            <tr>
              <td class="details-label">Department:</td>
              <td class="details-val">${department}</td>
            </tr>
            <tr>
              <td class="details-label">Date:</td>
              <td class="details-val font-mono">${formattedDate}</td>
            </tr>
            <tr>
              <td class="details-label">Time:</td>
              <td class="details-val font-mono" style="color: #0284c7; font-weight: 900;">${appointmentTime}</td>
            </tr>
            <tr>
              <td class="details-label">Fee:</td>
              <td class="details-val font-mono">${feeText}</td>
            </tr>
            <tr>
              <td class="details-label">Payment:</td>
              <td class="details-val font-mono" style="font-weight: 900; color: ${paymentColor};">
                ${paymentStatusText}${paymentMethod ? ` (${paymentMethod})` : ''}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <hr class="divider" />

      <div class="slip-footer">
        <img src="${qrUrl}" alt="Verification QR" class="qr-img" />
        <div class="footer-info">
          <div class="footer-alert">Please Arrive 15 Minutes Early</div>
          <div>${HOSPITAL_INFO.address}</div>
          <div>Helpline: <strong class="font-mono">${hospitalPhone}</strong></div>
          <div>Lic: <span class="font-mono">${HOSPITAL_INFO.licenseNo}</span></div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`
}

/**
 * Pure isolated printer for NAAFIC Appointment Slip.
 */
export function printAppointmentSlipPure(data: AppointmentSlipData): Promise<boolean> {
  const htmlContent = buildAppointmentSlipHtml(data)
  return printIsolatedHtml(htmlContent, 'naafic-appointment-slip-iframe', { widthPx: 440 })
}

export default printAppointmentSlipPure
