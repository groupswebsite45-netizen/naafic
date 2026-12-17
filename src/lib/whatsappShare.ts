// WhatsApp & Social Sharing helper for NAAFIC Specialist Hospital patient records and appointments

export function sanitizeWhatsAppPhone(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '')
  if (!digits) return ''
  // Normalize 9-digit Somali local numbers (e.g. 615550000) to 252615550000
  if (digits.length === 9 && (digits.startsWith('6') || digits.startsWith('7') || digits.startsWith('9'))) {
    return `252${digits}`
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return `252${digits.slice(1)}`
  }
  return digits
}

export function openWhatsAppShare(message: string, phone?: string | null): void {
  const cleanPhone = sanitizeWhatsAppPhone(phone)
  const encoded = encodeURIComponent(message)
  const url = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`
  window.open(url, '_blank', 'noopener,noreferrer')
}

export function buildPatientRecordWhatsAppMessage(dossier: any): string {
  const p = dossier?.patient || {}
  const note = dossier?.medicalNote || dossier?.medicalNotes?.[0] || {}
  const rxs = Array.isArray(dossier?.prescriptions) ? dossier.prescriptions : []
  const labs = Array.isArray(dossier?.labRequests) ? dossier.labRequests : []
  const rads = Array.isArray(dossier?.radiologyRequests) ? dossier.radiologyRequests : []

  const lines: string[] = [
    '*NAAFIC SPECIALIST HOSPITAL — ABUDWAK*',
    'Official Patient Medical Record Summary',
    '──────────────────────────',
    `Patient: *${p.full_name || p.name || 'Patient'}*`,
    `Patient ID: ${p.patient_id || p.id || 'N/A'}`,
  ]

  if (p.age || p.gender) {
    lines.push(`Age / Gender: ${p.age ?? 'N/A'} / ${p.gender || 'N/A'}`)
  }
  if (note.doctor_name || note.doctor) {
    lines.push(`Attending Doctor: ${note.doctor_name || note.doctor}`)
  }
  if (note.diagnosis) {
    lines.push(`Diagnosis: ${note.diagnosis}`)
  }
  if (note.clinical_notes || note.notes) {
    const cleanNote = String(note.clinical_notes || note.notes).slice(0, 220)
    lines.push(`Clinical Notes: ${cleanNote}`)
  }

  if (rxs.length > 0) {
    lines.push('')
    lines.push('*Prescribed Medications:*')
    rxs.slice(0, 6).forEach((rx: any, i: number) => {
      const med = rx.medication || rx.medicine_name || 'Medication'
      const dose = [rx.dosage, rx.duration].filter(Boolean).join(' • ')
      lines.push(`${i + 1}. ${med}${dose ? ` (${dose})` : ''}`)
    })
  }

  if (labs.length > 0) {
    lines.push('')
    lines.push('*Laboratory Tests:*')
    labs.slice(0, 5).forEach((l: any, i: number) => {
      const tName = l.test_names || l.test_name || 'Lab Test'
      const res = l.results_summary ? ` — ${String(l.results_summary).slice(0, 90)}` : ` (${l.status || 'Recorded'})`
      lines.push(`${i + 1}. ${tName}${res}`)
    })
  }

  if (rads.length > 0) {
    lines.push('')
    lines.push('*Radiology / Imaging:*')
    rads.slice(0, 4).forEach((r: any, i: number) => {
      const scan = r.scan_type || 'Scan'
      const res = r.findings || r.report || r.status || 'Recorded'
      lines.push(`${i + 1}. ${scan} — ${String(res).slice(0, 90)}`)
    })
  }

  lines.push('──────────────────────────')
  lines.push('Shared securely from NAAFIC HMS')
  return lines.join('\n')
}

export function buildBookingWhatsAppMessage(conf: {
  reference: string
  patient_name: string
  doctor_name: string
  department: string
  date: string
  time: string
}): string {
  return [
    '*NAAFIC SPECIALIST HOSPITAL — ONLINE BOOKING*',
    '──────────────────────────',
    `Booking ID: *${conf.reference}*`,
    `Patient: ${conf.patient_name}`,
    `Doctor: ${conf.doctor_name}`,
    `Department: ${conf.department}`,
    `Date & Time: ${conf.date} • ${conf.time}`,
    '──────────────────────────',
    'Please show this Booking ID at NAAFIC Hospital Reception.',
  ].join('\n')
}
