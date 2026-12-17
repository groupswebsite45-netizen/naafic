/**
 * Unified Patient Take-Home Clinical Package Printer
 * NAAFIC Specialist Hospital Management System
 *
 * Prints the patient's complete discharge / checkout clinical folder in one clean A4 document:
 *   1. Official Doctor's Prescription (Rx) — supports External Pharmacy Purchase ($0 hospital fee)
 *   2. Laboratory Investigation Results (structured parameters or summary)
 *   3. Radiology & Imaging Report (findings, impression, recommendations)
 */

import { HOSPITAL_INFO, generateVerificationQR, printIsolatedHtml, resolveHospitalLogoUrl } from './universalPrint'
import { extractDoctorClinicalNotes } from './patientPrescriptionPrint'
import { getTabToken } from './tabAuthStorage'

export interface TakeHomePacketOptions {
  patientId?: string | number | null
  patientName?: string | null
  prescriptionId?: string | number | null
  isExternalPharmacy?: boolean
  includeRx?: boolean
  includeLab?: boolean
  includeRad?: boolean
  fallbackRx?: any
}

function escapeHtml(val: any): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function fmtDate(raw?: string | Date | null): string {
  if (!raw) {
    const d = new Date()
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
  }
  const d = new Date(raw)
  if (isNaN(d.getTime())) return String(raw)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

function renderLabPanelOrSummary(lab: any): string {
  let structuredRows = ''
  try {
    if (lab.test_prices_json) {
      const parsed = typeof lab.test_prices_json === 'string' ? JSON.parse(lab.test_prices_json) : lab.test_prices_json
      if (Array.isArray(parsed) && parsed.some((it: any) => it && (it.value !== undefined || it.result !== undefined))) {
        const rows = parsed
          .filter((it: any) => it && (it.label || it.name || it.parameter) && String(it.value ?? it.result ?? '').trim() !== '')
          .map((it: any) => {
            const label = escapeHtml(it.label || it.name || it.parameter)
            const val = escapeHtml(it.value ?? it.result ?? '')
            const unit = escapeHtml(it.unit || '')
            const ref = escapeHtml(it.referenceRange || it.reference_range || it.refRange || '—')
            const flag = escapeHtml(it.flag || it.status || 'Normal')
            const isAbn = ['high', 'low', 'positive', 'abnormal', 'critical'].some((k) => flag.toLowerCase().includes(k))
            return `<tr>
              <td style="font-weight:700;color:#0f172a;">${label}</td>
              <td style="font-family:monospace;font-weight:800;color:${isAbn ? '#b91c1c' : '#0f172a'};">${val} ${unit}</td>
              <td style="color:#475569;">${ref}</td>
              <td><span style="display:inline-block;padding:2px 7px;border-radius:999px;font-size:10px;font-weight:800;background:${isAbn ? '#fee2e2' : '#dcfce7'};color:${isAbn ? '#991b1b' : '#166534'};">${flag}</span></td>
            </tr>`
          })
          .join('')
        if (rows) {
          structuredRows = `
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:36%">Parameter / Test</th>
                  <th style="width:24%">Result</th>
                  <th style="width:24%">Reference Range</th>
                  <th style="width:16%">Status</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>`
        }
      }
    }
  } catch {
    // Fallback to results_summary
  }

  if (structuredRows) return structuredRows

  const summaryText = String(lab.results_summary || lab.notes || 'Results verified and completed by Laboratory.').trim()
  const cleanLines = summaryText
    .replace(/\uFFFD/g, '•')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<div style="margin-bottom:4px;">${escapeHtml(line)}</div>`)
    .join('')

  return `<div class="summary-box">${cleanLines || escapeHtml(summaryText)}</div>`
}

export function buildPatientTakeHomeHtml(payload: {
  patient: any
  prescription?: any | null
  labResults?: any[]
  radiologyResults?: any[]
  medicalNote?: any | null
  isExternalPharmacy?: boolean
  includeRx?: boolean
  includeLab?: boolean
  includeRad?: boolean
}): string {
  const {
    patient,
    prescription,
    labResults = [],
    radiologyResults = [],
    medicalNote,
    isExternalPharmacy = false,
    includeRx = true,
    includeLab = true,
    includeRad = true
  } = payload

  const logoUrl = resolveHospitalLogoUrl()
  const pName = escapeHtml(patient?.full_name || prescription?.patient_name || 'Patient')
  const pId = escapeHtml(patient?.patient_id || prescription?.patient_id || 'PAT')
  const pAge = escapeHtml(patient?.age_display || (patient?.age != null ? `${patient.age} ${patient.age_unit || 'Years'}` : '—'))
  const pGender = escapeHtml(patient?.gender || '—')
  const pPhone = escapeHtml(patient?.phone || '—')
  const todayStr = fmtDate(prescription?.created_at || new Date())

  const rawDoctor = String(
    prescription?.doctor_name ||
      labResults[0]?.doctor_name ||
      radiologyResults[0]?.doctor_name ||
      medicalNote?.doctor_name ||
      'Attending Physician'
  ).trim()
  const doctorName = escapeHtml(rawDoctor.toLowerCase().startsWith('dr.') ? rawDoctor : `Dr. ${rawDoctor}`)
  const diagnosis = medicalNote?.diagnosis ? escapeHtml(medicalNote.diagnosis) : ''

  const rxCode = prescription ? escapeHtml(prescription.prescription_id || `RX-${prescription.id}`) : 'CLINICAL-PACKET'
  const isExt = Boolean(
    isExternalPharmacy ||
      (prescription?.payment_status || '').toUpperCase().includes('EXTERNAL') ||
      (prescription?.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY' ||
      (prescription?.status || '').toUpperCase().includes('EXTERNAL')
  )

  const qrUrl = generateVerificationQR(`NAAFIC-PACKET|${rxCode}|PAT-${pId}|${pName}|${todayStr}`)

  // Section 1: Prescription
  let rxSectionHtml = ''
  if (includeRx && prescription) {
    const rawItems =
      Array.isArray(prescription.items) && prescription.items.length > 0
        ? prescription.items
        : [
            {
              medicine_name: prescription.medication || 'Prescribed Medication',
              strength: prescription.strength || '—',
              dose: prescription.dosage || '1 unit',
              frequency: prescription.frequency || 'As directed',
              duration: prescription.duration || '7 Days',
              quantity: prescription.quantity || 1,
              instructions: prescription.instructions || 'Take as prescribed'
            }
          ]

    const medRows = rawItems
      .map((m: any, idx: number) => {
        const mExt = Boolean(isExt || (m.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY')
        return `<tr>
          <td style="text-align:center;font-weight:800;color:#0369a1;">${idx + 1}</td>
          <td>
            <div style="font-weight:800;color:#0f172a;">${escapeHtml(m.medicine_name || m.medication || m.name || 'Medication')}</div>
            ${m.strength ? `<div style="font-size:10px;color:#475569;">${escapeHtml(m.strength)} ${escapeHtml(m.dosage_form || '')}</div>` : ''}
            ${mExt ? `<span class="ext-pill">Buy at External Pharmacy</span>` : ''}
          </td>
          <td style="font-weight:700;">${escapeHtml(m.dose || m.dosage || 'As directed')}</td>
          <td>${escapeHtml(m.frequency || 'Regular')}</td>
          <td>${escapeHtml(m.duration || '7 Days')}</td>
          <td style="text-align:center;font-weight:800;">${escapeHtml(m.quantity || 1)}</td>
          <td style="font-size:11px;color:#334155;">${escapeHtml(m.instructions || m.notes || 'Take as directed')}</td>
        </tr>`
      })
      .join('')

    const notesExtracted = extractDoctorClinicalNotes(prescription.notes || prescription.instructions)
    rxSectionHtml = `
      <section class="clinical-section">
        <div class="section-header rx-header">
          <div class="section-title"><span class="rx-symbol">&#8478;</span> 1. DOCTOR&apos;S PRESCRIPTION (${rxCode})</div>
          <div class="section-badge">${isExt ? 'EXTERNAL PHARMACY AUTHORIZED ($0 HOSPITAL FEE)' : escapeHtml(prescription.payment_status || 'Prescribed')}</div>
        </div>
        ${
          isExt
            ? `<div class="external-banner">
                 <strong>EXTERNAL PHARMACY AUTHORIZATION:</strong> The patient is authorized to purchase the prescribed medication(s) listed below from any licensed outside pharmacy without paying NAAFIC Hospital Pharmacy.
               </div>`
            : ''
        }
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:5%;text-align:center">#</th>
              <th style="width:27%">Medication</th>
              <th style="width:14%">Dosage</th>
              <th style="width:14%">Frequency</th>
              <th style="width:11%">Duration</th>
              <th style="width:7%;text-align:center">Qty</th>
              <th style="width:22%">Instructions</th>
            </tr>
          </thead>
          <tbody>${medRows}</tbody>
        </table>
        ${
          notesExtracted.doctorInstructions
            ? `<div class="note-strip"><strong>Physician Advice:</strong> ${escapeHtml(notesExtracted.doctorInstructions)}</div>`
            : ''
        }
      </section>`
  }

  // Section 2: Laboratory Results
  let labSectionHtml = ''
  if (includeLab && labResults.length > 0) {
    const labBlocks = labResults
      .map((lab: any, i: number) => {
        const tests = escapeHtml(lab.test_names || 'Laboratory Panel')
        const perf = escapeHtml(lab.performed_by || 'Laboratory Technologist')
        const dt = fmtDate(lab.created_at || lab.requested_date)
        return `
          <div class="sub-card">
            <div class="sub-card-head">
              <div><strong>${i + 1}. ${tests}</strong></div>
              <div class="sub-meta">Date: ${dt} &bull; Performed by: <strong>${perf}</strong></div>
            </div>
            ${renderLabPanelOrSummary(lab)}
          </div>`
      })
      .join('')

    labSectionHtml = `
      <section class="clinical-section">
        <div class="section-header lab-header">
          <div class="section-title">2. LABORATORY INVESTIGATION RESULTS (${labResults.length})</div>
          <div class="section-badge">Verified Pathology Report</div>
        </div>
        ${labBlocks}
      </section>`
  }

  // Section 3: Radiology Results
  let radSectionHtml = ''
  if (includeRad && radiologyResults.length > 0) {
    const radBlocks = radiologyResults
      .map((rad: any, i: number) => {
        const scan = escapeHtml(rad.scan_type || 'Radiology Imaging')
        const part = rad.body_part ? ` (${escapeHtml(rad.body_part)})` : ''
        const perf = escapeHtml(rad.performed_by || 'Consultant Radiologist')
        const dt = fmtDate(rad.created_at || rad.requested_date)
        return `
          <div class="sub-card">
            <div class="sub-card-head">
              <div><strong>${i + 1}. ${scan}${part}</strong></div>
              <div class="sub-meta">Date: ${dt} &bull; Radiologist: <strong>${perf}</strong></div>
            </div>
            <div class="summary-box">
              ${rad.findings ? `<div style="margin-bottom:5px;"><strong>Findings:</strong> ${escapeHtml(rad.findings)}</div>` : ''}
              ${rad.impression ? `<div style="margin-bottom:5px;"><strong>Impression / Conclusion:</strong> ${escapeHtml(rad.impression)}</div>` : ''}
              ${rad.recommendations ? `<div><strong>Recommendations:</strong> ${escapeHtml(rad.recommendations)}</div>` : ''}
              ${!rad.findings && !rad.impression ? `<div>${escapeHtml(rad.clinical_reason || 'Imaging completed.')}</div>` : ''}
            </div>
          </div>`
      })
      .join('')

    radSectionHtml = `
      <section class="clinical-section">
        <div class="section-header rad-header">
          <div class="section-title">3. RADIOLOGY &amp; IMAGING REPORT (${radiologyResults.length})</div>
          <div class="section-badge">Verified Imaging Report</div>
        </div>
        ${radBlocks}
      </section>`
  }

  const includedLabels = [
    rxSectionHtml ? 'Prescription (Rx)' : null,
    labSectionHtml ? `Laboratory (${labResults.length})` : null,
    radSectionHtml ? `Radiology (${radiologyResults.length})` : null
  ]
    .filter(Boolean)
    .join(' + ')

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>NAAFIC_TakeHome_${pId}_${rxCode}</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 0;
    font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
    color: #0f172a;
    background: #fff;
    font-size: 12px;
    line-height: 1.45;
  }
  .page { max-width: 794px; margin: 0 auto; }
  .letterhead {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 3px solid #0a192f;
    padding-bottom: 10px;
    margin-bottom: 14px;
  }
  .brand-left { display: flex; align-items: center; gap: 12px; }
  .brand-logo { width: 58px; height: 58px; object-fit: contain; border-radius: 10px; border: 1px solid #e2e8f0; padding: 3px; }
  .hospital-name { font-size: 18px; font-weight: 900; color: #0a192f; letter-spacing: 0.4px; }
  .hospital-sub { font-size: 10.5px; color: #475569; margin-top: 2px; }
  .doc-tag {
    text-align: right;
  }
  .doc-title {
    display: inline-block;
    background: #0a192f;
    color: #fff;
    font-weight: 900;
    font-size: 11px;
    padding: 5px 11px;
    border-radius: 6px;
    letter-spacing: 0.5px;
  }
  .doc-included { font-size: 10px; color: #0369a1; font-weight: 800; margin-top: 4px; }
  .patient-card {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px 14px;
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-radius: 10px;
    padding: 10px 14px;
    margin-bottom: 14px;
  }
  .meta-label { font-size: 9.5px; text-transform: uppercase; color: #64748b; font-weight: 800; letter-spacing: 0.4px; }
  .meta-val { font-size: 12px; font-weight: 800; color: #0f172a; margin-top: 1px; }
  .clinical-section { margin-bottom: 14px; page-break-inside: avoid; }
  .section-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 7px 12px;
    border-radius: 8px 8px 0 0;
    color: #fff;
    font-weight: 900;
    font-size: 11.5px;
    letter-spacing: 0.4px;
  }
  .rx-header { background: linear-gradient(90deg, #0a192f, #0369a1); }
  .lab-header { background: linear-gradient(90deg, #065f46, #0d9488); }
  .rad-header { background: linear-gradient(90deg, #4c1d95, #7c3aed); }
  .rx-symbol { font-size: 15px; margin-right: 4px; }
  .section-badge {
    background: rgba(255,255,255,0.18);
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 9.5px;
    font-weight: 800;
  }
  .external-banner {
    background: #eef2ff;
    border: 1.5px solid #6366f1;
    border-top: none;
    color: #312e81;
    padding: 8px 12px;
    font-size: 11px;
  }
  .ext-pill {
    display: inline-block;
    margin-top: 3px;
    padding: 1px 6px;
    border-radius: 999px;
    background: #e0e7ff;
    color: #3730a3;
    font-size: 9.5px;
    font-weight: 800;
  }
  .data-table {
    width: 100%;
    border-collapse: collapse;
    border: 1px solid #cbd5e1;
    border-top: none;
  }
  .data-table th {
    background: #f1f5f9;
    color: #334155;
    font-size: 10px;
    text-transform: uppercase;
    font-weight: 800;
    padding: 6px 8px;
    text-align: left;
    border-bottom: 1px solid #cbd5e1;
  }
  .data-table td {
    padding: 7px 8px;
    border-bottom: 1px solid #e2e8f0;
    vertical-align: top;
    font-size: 11.5px;
  }
  .sub-card {
    border: 1px solid #cbd5e1;
    border-top: none;
    padding: 10px 12px;
    background: #fff;
  }
  .sub-card-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 7px;
    font-size: 12px;
    color: #0f172a;
  }
  .sub-meta { font-size: 10.5px; color: #475569; }
  .summary-box {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 8px 10px;
    font-size: 11.5px;
    color: #1e293b;
  }
  .note-strip {
    border: 1px solid #cbd5e1;
    border-top: none;
    background: #fffbeb;
    color: #78350f;
    padding: 7px 12px;
    font-size: 11px;
  }
  .footer {
    margin-top: 18px;
    padding-top: 12px;
    border-top: 2px solid #e2e8f0;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    page-break-inside: avoid;
  }
  .qr-box { display: flex; align-items: center; gap: 10px; }
  .qr-box img { width: 64px; height: 64px; border: 1px solid #cbd5e1; border-radius: 6px; padding: 2px; }
  .sig-box { text-align: center; min-width: 210px; }
  .sig-line { border-bottom: 1.5px solid #0f172a; height: 28px; margin-bottom: 5px; }
  .sig-name { font-weight: 900; font-size: 12px; color: #0a192f; }
  .sig-role { font-size: 10px; color: #64748b; }
  .disclaimer {
    margin-top: 10px;
    font-size: 9.5px;
    color: #64748b;
    display: flex;
    justify-content: space-between;
    border-top: 1px dashed #cbd5e1;
    padding-top: 6px;
  }
</style>
</head>
<body>
  <div class="page">
    <header class="letterhead">
      <div class="brand-left">
        <img src="${logoUrl}" alt="NAAFIC Hospital" class="brand-logo" />
        <div>
          <div class="hospital-name">${escapeHtml(HOSPITAL_INFO.name)}</div>
          <div class="hospital-sub">${escapeHtml(HOSPITAL_INFO.address)} &bull; Tel: ${escapeHtml(HOSPITAL_INFO.phone)}</div>
          <div class="hospital-sub">License: ${escapeHtml(HOSPITAL_INFO.licenseNo)} &bull; ${escapeHtml(HOSPITAL_INFO.website)}</div>
        </div>
      </div>
      <div class="doc-tag">
        <div class="doc-title">PATIENT TAKE-HOME CLINICAL PACKET</div>
        <div class="doc-included">${escapeHtml(includedLabels || 'Clinical Summary')}</div>
      </div>
    </header>

    <div class="patient-card">
      <div><div class="meta-label">Patient Name</div><div class="meta-val">${pName}</div></div>
      <div><div class="meta-label">Patient ID</div><div class="meta-val" style="font-family:monospace;">${pId}</div></div>
      <div><div class="meta-label">Age / Gender</div><div class="meta-val">${pAge} &bull; ${pGender}</div></div>
      <div><div class="meta-label">Date Issued</div><div class="meta-val">${todayStr}</div></div>
      <div><div class="meta-label">Attending Doctor</div><div class="meta-val">${doctorName}</div></div>
      <div><div class="meta-label">Phone</div><div class="meta-val">${pPhone}</div></div>
      <div style="grid-column: span 2;"><div class="meta-label">Confirmed Diagnosis</div><div class="meta-val">${diagnosis || 'Clinical Evaluation Completed'}</div></div>
    </div>

    ${rxSectionHtml}
    ${labSectionHtml}
    ${radSectionHtml}

    <footer class="footer">
      <div class="qr-box">
        <img src="${qrUrl}" alt="Verification QR" />
        <div style="font-size:10px;color:#475569;">
          <div style="font-weight:900;color:#0f172a;">Digitally Verified Hospital Packet</div>
          <div>Ref: <strong>${rxCode}</strong> &bull; Patient: <strong>${pId}</strong></div>
          <div>Includes: ${escapeHtml(includedLabels || 'Prescription')}</div>
        </div>
      </div>
      <div class="sig-box">
        <div class="sig-line"></div>
        <div class="sig-name">${doctorName}</div>
        <div class="sig-role">Authorized Physician Signature &amp; Hospital Stamp</div>
      </div>
    </footer>

    <div class="disclaimer">
      <span>${escapeHtml(HOSPITAL_INFO.name)} &bull; Patient Copy</span>
      <span>Bring this clinical packet on your next follow-up visit.</span>
    </div>
  </div>
</body>
</html>`
}

export async function fetchAndPrintPatientTakeHomePacket(opts: TakeHomePacketOptions): Promise<boolean> {
  const params = new URLSearchParams()
  if (opts.patientId) params.set('patient_id', String(opts.patientId))
  if (opts.patientName) params.set('patient_name', String(opts.patientName))
  if (opts.prescriptionId) params.set('prescription_id', String(opts.prescriptionId))

  const token = typeof window !== 'undefined' ? getTabToken() : null
  let summary: any = null
  try {
    const res = await fetch(`/api/v1/patients/take-home-summary?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
    if (res.ok) {
      summary = await res.json()
    }
  } catch (e) {
    console.warn('Could not load take-home summary, using fallback prescription:', e)
  }

  const html = buildPatientTakeHomeHtml({
    patient: summary?.patient || {
      full_name: opts.patientName || opts.fallbackRx?.patient_name || 'Patient',
      patient_id: opts.patientId || opts.fallbackRx?.patient_id || 'PAT'
    },
    prescription: summary?.prescription || opts.fallbackRx || null,
    labResults: Array.isArray(summary?.labResults) ? summary.labResults : [],
    radiologyResults: Array.isArray(summary?.radiologyResults) ? summary.radiologyResults : [],
    medicalNote: summary?.medicalNote || null,
    isExternalPharmacy: opts.isExternalPharmacy,
    includeRx: opts.includeRx !== false,
    includeLab: opts.includeLab !== false,
    includeRad: opts.includeRad !== false
  })

  return printIsolatedHtml(html, 'naafic-patient-takehome-iframe', {
    widthPx: 840,
    documentTitle: `NAAFIC_TakeHome_${opts.patientId || 'Patient'}`
  })
}
