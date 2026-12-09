/**
 * Patient Prescription Print Sheet Engine (Official ℞ Document)
 * NAAFIC Specialist Hospital Management System
 *
 * Generates an executive, high-fidelity A4 Portrait official clinical prescription sheet
 * with NAAFIC Specialist Hospital letterhead, inlined logo, classic ℞ emblem, structured
 * patient demographics card, clinical medication table, doctor instructions, signature stamp,
 * and scannable digital verification QR code.
 */

import { HOSPITAL_INFO, generateVerificationQR, printIsolatedHtml, resolveHospitalLogoUrl } from './universalPrint'

export interface PrescriptionMedicineItem {
  id?: number | string
  medicine_name?: string
  medication?: string
  name?: string
  strength?: string | null
  dose?: string | null
  dosage?: string | null
  frequency?: string | null
  duration?: string | null
  instructions?: string | null
  notes?: string | null
  route?: string | null
  quantity?: number | string | null
  dispense_status?: string | null
  isExternal?: boolean
}

export interface PatientPrescriptionPrintData {
  hospitalName?: string
  hospitalLogoUrl?: string

  prescriptionNo: string
  date?: string

  patientName: string
  patientId: string
  age?: string | number | null
  sex?: string | null
  gender?: string | null

  doctorName?: string | null
  department?: string | null
  specialty?: string | null

  medications: PrescriptionMedicineItem[]

  doctorInstructions?: string | null
  followUp?: string | null
  notes?: string | null
  isExternalPharmacy?: boolean
  externalReason?: string | null
}

function formatPrescriptionDate(rawDate?: string | Date | null): string {
  if (!rawDate) {
    const now = new Date()
    const day = String(now.getDate()).padStart(2, '0')
    const month = String(now.getMonth() + 1).padStart(2, '0')
    const year = now.getFullYear()
    return `${day}/${month}/${year}`
  }
  const d = new Date(rawDate)
  if (isNaN(d.getTime())) return String(rawDate)
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const year = d.getFullYear()
  return `${day}/${month}/${year}`
}

export function extractDoctorClinicalNotes(rawNotes?: string | null): {
  doctorInstructions?: string | null
  followUp?: string | null
} {
  if (!rawNotes || typeof rawNotes !== 'string') {
    return { doctorInstructions: null, followUp: null }
  }

  const trimmed = rawNotes.trim()
  if (!trimmed) return { doctorInstructions: null, followUp: null }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed)
      const docInst = parsed.doctorInstructions || parsed.doctor_instructions || parsed.instructions || parsed.clinical_notes || parsed.advice || null
      const follow = parsed.followUp || parsed.follow_up || parsed.review_date || parsed.next_visit || null
      return {
        doctorInstructions: docInst ? String(docInst).trim() : null,
        followUp: follow ? String(follow).trim() : null
      }
    } catch {
      // Fall through
    }
  }

  const followUpMatch = trimmed.match(/(?:follow[-\s]?up|review|next visit)[:\s]+([^.\n]+)/i)
  let followUp: string | null = null
  let doctorInstructions: string | null = trimmed

  if (followUpMatch && followUpMatch[1]) {
    followUp = followUpMatch[1].trim()
    doctorInstructions = trimmed.replace(followUpMatch[0], '').trim()
    if (!doctorInstructions) doctorInstructions = null
  }

  return { doctorInstructions, followUp }
}

/**
 * Builds the standalone executive A4 printable HTML document for NAAFIC Patient Prescription (℞)
 */
export function buildPatientPrescriptionHtml(data: PatientPrescriptionPrintData): string {
  const hospitalName = data.hospitalName || HOSPITAL_INFO.name
  const logoUrl = resolveHospitalLogoUrl(data.hospitalLogoUrl)

  const rawRxId = String(data.prescriptionNo || 'RX-10025').trim()
  const prescriptionNo = rawRxId.startsWith('RX-')
    ? rawRxId
    : (rawRxId.startsWith('#') ? `RX-${rawRxId.replace('#', '')}` : (/^\d+$/.test(rawRxId) ? `RX-${rawRxId}` : rawRxId))
  const formattedDate = formatPrescriptionDate(data.date)

  const patientName = (data.patientName || 'Patient Name').trim()
  const patientId = String(data.patientId || 'PAT-001').trim().replace(/^#+/, '')
  const age = data.age ? `${data.age} yrs` : '—'
  const sex = data.sex || data.gender || '—'

  const rawDoctor = data.doctorName ? data.doctorName.trim() : 'Attending Physician'
  const doctorName = rawDoctor.toLowerCase().startsWith('dr.') ? rawDoctor : `Dr. ${rawDoctor}`
  const department = (data.department || data.specialty || 'Outpatient Department').trim()

  const notesExtraction = extractDoctorClinicalNotes(data.notes || data.doctorInstructions)
  const finalDoctorInstructions = (data.doctorInstructions && !data.doctorInstructions.startsWith('{'))
    ? data.doctorInstructions.trim()
    : notesExtraction.doctorInstructions
  const finalFollowUp = data.followUp ? data.followUp.trim() : notesExtraction.followUp

  const meds = Array.isArray(data.medications) && data.medications.length > 0
    ? data.medications
    : [{
        medicine_name: 'Prescribed Medication',
        strength: '—',
        dose: '1 unit',
        frequency: 'As prescribed',
        duration: '7 Days',
        instructions: 'Take as directed by physician'
      }]

  const qrUrl = generateVerificationQR(`NAAFIC-RX|${prescriptionNo}|PAT-${patientId}|${patientName}|${formattedDate}`)

  const medRowsHtml = meds.map((m, idx) => {
    const medName = (m.medicine_name || m.medication || m.name || 'Prescription Medicine').trim()
    const strength = (m.strength && m.strength !== 'Standard' && m.strength !== 'null') ? m.strength.trim() : '—'
    const dose = (m.dose || m.dosage || '1 dose').trim()
    const frequency = (m.frequency && m.frequency !== 'null') ? m.frequency.trim() : 'Regular'
    const duration = (m.duration && m.duration !== 'null') ? m.duration.trim() : 'As directed'
    const qtyText = m.quantity ? `<span class="qty-pill">Qty: ${m.quantity}</span>` : ''
    const isExtItem = Boolean(m.isExternal || (m.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY')
    const extPill = isExtItem ? `<span class="ext-pill">Buy at External Pharmacy</span>` : ''
    const instructions = (m.instructions || m.notes || m.route || 'Take after meals with water').trim()

    return `
      <tr>
        <td class="col-num font-mono">${idx + 1}</td>
        <td class="col-med">
          <div class="med-name">${medName}</div>
          ${qtyText} ${extPill}
        </td>
        <td class="col-strength font-mono">${strength}</td>
        <td class="col-dose">${dose}</td>
        <td class="col-freq">${frequency}</td>
        <td class="col-dur font-mono">${duration}</td>
        <td class="col-inst">${instructions}</td>
      </tr>
    `
  }).join('')

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Prescription_${prescriptionNo}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 10mm 12mm 12mm 12mm;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    html, body {
      width: 100%;
      background: #ffffff;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      font-size: 10.5pt;
      line-height: 1.45;
    }

    .font-mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }

    .rx-sheet {
      width: 100%;
      max-width: 790px;
      margin: 0 auto;
      background: #ffffff;
    }

    .top-ribbon {
      height: 5px;
      background: linear-gradient(90deg, #7A1638 0%, #9F1239 45%, #0F2D59 100%);
      border-radius: 4px;
      margin-bottom: 12px;
    }

    /* Official Letterhead */
    .rx-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      padding-bottom: 12px;
      border-bottom: 2px solid #0F2D59;
      margin-bottom: 14px;
    }

    .brand-left {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .logo-frame {
      width: 68px;
      height: 54px;
      padding: 4px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .logo-frame img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }

    .brand-text h1 {
      font-size: 16pt;
      font-weight: 900;
      color: #0F2D59;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      line-height: 1.15;
    }

    .brand-text .tagline {
      font-size: 8.5pt;
      font-weight: 800;
      color: #7A1638;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-top: 2px;
    }

    .brand-text .contact {
      font-size: 8pt;
      color: #475569;
      margin-top: 2px;
    }

    .doc-badge-col {
      text-align: right;
      flex-shrink: 0;
    }

    .rx-badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 999px;
      background: #FDF2F5;
      border: 1.5px solid #F3C6D3;
      color: #7A1638;
      font-size: 8.5pt;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }

    .rx-number {
      font-size: 11pt;
      font-weight: 900;
      color: #0F2D59;
      margin-top: 5px;
    }

    .rx-date {
      font-size: 8.5pt;
      color: #64748b;
      margin-top: 2px;
    }

    /* Patient Demographics Card */
    .patient-card {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px 14px;
      background: #f8fafc;
      border: 1.5px solid #e2e8f0;
      border-left: 4px solid #7A1638;
      border-radius: 12px;
      padding: 12px 15px;
      margin-bottom: 16px;
    }

    .p-field .lbl {
      display: block;
      font-size: 7pt;
      font-weight: 800;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .p-field .val {
      display: block;
      font-size: 10pt;
      font-weight: 800;
      color: #0f172a;
      margin-top: 2px;
    }

    /* Rx Section Header */
    .rx-symbol-bar {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 10px;
    }

    .rx-emblem {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: #7A1638;
      color: #ffffff;
      font-family: Georgia, 'Times New Roman', serif;
      font-size: 22px;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .rx-section-title {
      font-size: 11pt;
      font-weight: 900;
      color: #0F2D59;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .rx-section-sub {
      font-size: 8pt;
      color: #64748b;
    }

    /* Medications Table */
    table.meds-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      overflow: hidden;
    }

    table.meds-table th {
      background: #0F2D59;
      color: #ffffff;
      font-size: 8pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 8px 9px;
      text-align: left;
      border: 1px solid #0F2D59;
    }

    table.meds-table td {
      padding: 9px;
      border: 1px solid #e2e8f0;
      font-size: 9.5pt;
      color: #1e293b;
      vertical-align: top;
    }

    table.meds-table tbody tr:nth-child(even) {
      background: #f8fafc;
    }

    .col-num { width: 32px; text-align: center; font-weight: 800; color: #64748b; }
    .med-name { font-weight: 900; color: #0F2D59; font-size: 10pt; }
    .qty-pill {
      display: inline-block;
      margin-top: 3px;
      padding: 1px 6px;
      border-radius: 999px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1d4ed8;
      font-size: 7.5pt;
      font-weight: 800;
    }

    /* Clinical Notes & Follow-Up */
    .clinical-notes-section {
      background: #fffbeb;
      border: 1.5px solid #fde68a;
      border-left: 4px solid #d97706;
      border-radius: 10px;
      padding: 11px 14px;
      margin-bottom: 18px;
      page-break-inside: avoid;
    }

    .notes-title {
      font-size: 8.5pt;
      font-weight: 900;
      color: #92400e;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      margin-bottom: 4px;
    }

    .notes-content {
      font-size: 9.5pt;
      color: #1e293b;
      line-height: 1.5;
    }

    .followup-box {
      margin-top: 8px;
      padding-top: 7px;
      border-top: 1px dashed #fcd34d;
      font-size: 9pt;
    }

    .followup-label {
      font-weight: 900;
      color: #92400e;
      text-transform: uppercase;
      margin-right: 6px;
    }

    .followup-value {
      font-weight: 700;
      color: #0f172a;
    }

    /* Signature & Footer */
    .prescription-footer {
      margin-top: 26px;
      page-break-inside: avoid;
    }

    .signature-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 20px;
      padding-bottom: 14px;
    }

    .rx-qr-block {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .rx-qr-block img {
      width: 58px;
      height: 58px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 2px;
      background: #ffffff;
    }

    .rx-footer-meta {
      font-size: 8.5pt;
      color: #475569;
      line-height: 1.5;
    }

    .rx-id-bold {
      font-weight: 900;
      color: #0F2D59;
    }

    .doctor-signature-box {
      width: 240px;
      text-align: center;
    }

    .signature-line {
      border-bottom: 1.5px solid #0F2D59;
      height: 36px;
      margin-bottom: 6px;
    }

    .sig-doctor-name {
      font-size: 10pt;
      font-weight: 900;
      color: #0F2D59;
    }

    .sig-doctor-dept {
      font-size: 8.5pt;
      font-weight: 700;
      color: #7A1638;
    }

    .sig-caption {
      font-size: 7.5pt;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-top: 2px;
    }

    .bottom-disclaimer {
      border-top: 1.5px dashed #cbd5e1;
      padding-top: 8px;
      display: flex;
      justify-content: space-between;
      font-size: 7.5pt;
      color: #64748b;
    }

    .ext-banner {
      margin: 10px 0 12px 0;
      padding: 9px 12px;
      border-radius: 10px;
      background: #fffbeb;
      border: 1.5px solid #f59e0b;
      border-left: 5px solid #b45309;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
    }
    .ext-banner-title {
      font-size: 8.5pt;
      font-weight: 900;
      color: #92400e;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .ext-banner-sub {
      font-size: 7.8pt;
      color: #78350f;
      margin-top: 2px;
      font-weight: 600;
    }
    .ext-pill {
      display: inline-block;
      margin-top: 2px;
      padding: 1.5px 6px;
      border-radius: 999px;
      font-size: 7pt;
      font-weight: 800;
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fcd34d;
    }
  </style>
</head>
<body>
  <div class="rx-sheet">
    <div class="top-ribbon"></div>

    <!-- 1. OFFICIAL HOSPITAL LETTERHEAD -->
    <header class="rx-header">
      <div class="brand-left">
        <div class="logo-frame">
          <img src="${logoUrl}" alt="${hospitalName}" />
        </div>
        <div class="brand-text">
          <h1>${hospitalName}</h1>
          <div class="tagline">${HOSPITAL_INFO.tagline}</div>
          <div class="contact">${HOSPITAL_INFO.address} &bull; Tel: ${HOSPITAL_INFO.phone}</div>
          <div class="contact">Email: ${HOSPITAL_INFO.email} &bull; MOH Lic: ${HOSPITAL_INFO.licenseNo}</div>
        </div>
      </div>

      <div class="doc-badge-col">
        <span class="rx-badge">${data.isExternalPharmacy ? 'External Pharmacy Rx' : 'Medical Prescription'}</span>
        <div class="rx-number font-mono">${prescriptionNo}</div>
        <div class="rx-date">Date: <strong>${formattedDate}</strong></div>
      </div>
    </header>

    ${data.isExternalPharmacy ? `
    <div class="ext-banner">
      <div>
        <div class="ext-banner-title">External Pharmacy Authorization — Out of Stock in Hospital Pharmacy</div>
        <div class="ext-banner-sub">${data.externalReason || 'Prescribed medication(s) are currently unavailable in NAAFIC Hospital Pharmacy. Patient is authorized to purchase the listed medication(s) from any licensed external pharmacy.'}</div>
      </div>
    </div>
    ` : ''}

    <!-- 2. PATIENT DEMOGRAPHICS -->
    <section class="patient-card">
      <div class="p-field">
        <span class="lbl">Patient Full Name</span>
        <span class="val">${patientName}</span>
      </div>
      <div class="p-field">
        <span class="lbl">Patient ID / MRN</span>
        <span class="val font-mono" style="color:#1d4ed8;">#${patientId}</span>
      </div>
      <div class="p-field">
        <span class="lbl">Age / Sex</span>
        <span class="val">${age} &bull; ${sex}</span>
      </div>
      <div class="p-field">
        <span class="lbl">Prescribing Physician</span>
        <span class="val">${doctorName}</span>
      </div>
      <div class="p-field">
        <span class="lbl">Department / Specialty</span>
        <span class="val">${department}</span>
      </div>
      <div class="p-field">
        <span class="lbl">Prescription Reference</span>
        <span class="val font-mono">${prescriptionNo}</span>
      </div>
    </section>

    <!-- 3. RX MEDICATION LIST -->
    <div class="rx-symbol-bar">
      <div class="rx-emblem">&#8478;</div>
      <div>
        <div class="rx-section-title">Prescribed Medication Regimen</div>
        <div class="rx-section-sub">Dispense strictly as ordered by the attending physician</div>
      </div>
    </div>

    <table class="meds-table">
      <thead>
        <tr>
          <th class="col-num">#</th>
          <th>Medication Name</th>
          <th>Strength</th>
          <th>Dosage</th>
          <th>Frequency</th>
          <th>Duration</th>
          <th>Instructions</th>
        </tr>
      </thead>
      <tbody>
        ${medRowsHtml}
      </tbody>
    </table>

    <!-- 4. CLINICAL INSTRUCTIONS & FOLLOW-UP -->
    ${(finalDoctorInstructions || finalFollowUp) ? `
      <section class="clinical-notes-section">
        ${finalDoctorInstructions ? `
          <div class="notes-title">Physician Instructions &amp; Advice</div>
          <p class="notes-content">${finalDoctorInstructions}</p>
        ` : ''}
        ${finalFollowUp ? `
          <div class="followup-box">
            <span class="followup-label">Follow-up Review:</span>
            <span class="followup-value">${finalFollowUp}</span>
          </div>
        ` : ''}
      </section>
    ` : ''}

    <!-- 5. SIGNATURE, QR & FOOTER -->
    <footer class="prescription-footer">
      <div class="signature-row">
        <div class="rx-qr-block">
          <img src="${qrUrl}" alt="Verification QR" />
          <div class="rx-footer-meta">
            <div><strong>Digitally Verified Prescription</strong></div>
            <div>Rx No: <span class="rx-id-bold font-mono">${prescriptionNo}</span></div>
            <div>Issued: <strong>${formattedDate}</strong> &bull; Lic: ${HOSPITAL_INFO.licenseNo}</div>
          </div>
        </div>

        <div class="doctor-signature-box">
          <div class="signature-line"></div>
          <div class="sig-doctor-name">${doctorName}</div>
          <div class="sig-doctor-dept">${department}</div>
          <div class="sig-caption">Authorized Physician Signature &amp; Stamp</div>
        </div>
      </div>

      <div class="bottom-disclaimer">
        <span>${hospitalName} &bull; ${HOSPITAL_INFO.website}</span>
        <span>Valid only with official hospital authorization &bull; Confidential Clinical Document</span>
      </div>
    </footer>
  </div>
</body>
</html>`
}

/**
 * Pure isolated printer for NAAFIC Patient Prescription Sheet.
 */
export function printPatientPrescriptionPure(data: PatientPrescriptionPrintData): Promise<boolean> {
  const htmlContent = buildPatientPrescriptionHtml(data)
  return printIsolatedHtml(htmlContent, 'naafic-patient-prescription-iframe', {
    widthPx: 840,
    documentTitle: `Prescription_${data.prescriptionNo || 'RX'}`,
  })
}

export default printPatientPrescriptionPure
