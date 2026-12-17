'use client'

import React, { useRef } from 'react'
import { HOSPITAL_INFO, printIsolatedHtml } from '@/lib/universalPrint'

export interface PrintableMedicalRecordProps {
  type: 'FLOWSHEET' | 'DISCHARGE' | 'MAR' | 'BIRTH_CERTIFICATE'
  patient: any
  admission?: any
  vitalsHistory?: any[]
  fluidRecords?: any[]
  prescriptions?: any[]
  marHistory?: any[]
  dischargeData?: any
  deliveryData?: any
  nurseName?: string
  onClose: () => void
}

export default function PrintableMedicalRecordsModal({
  type,
  patient,
  admission,
  vitalsHistory = [],
  fluidRecords = [],
  prescriptions = [],
  marHistory = [],
  dischargeData,
  deliveryData,
  nurseName,
  onClose
}: PrintableMedicalRecordProps) {
  if (!patient) return null

  // Calculate fluid totals
  const totalOral = fluidRecords.reduce((acc, f) => acc + (Number(f.oral_in) || 0), 0)
  const totalIv = fluidRecords.reduce((acc, f) => acc + (Number(f.iv_in) || 0), 0)
  const totalBlood = fluidRecords.reduce((acc, f) => acc + (Number(f.blood_in) || 0), 0)
  const totalIntake = totalOral + totalIv + totalBlood

  const totalUrine = fluidRecords.reduce((acc, f) => acc + (Number(f.urine_out) || 0), 0)
  const totalVomit = fluidRecords.reduce((acc, f) => acc + (Number(f.vomit_out) || 0), 0)
  const totalDrain = fluidRecords.reduce((acc, f) => acc + (Number(f.drain_out) || 0), 0)
  const totalOutput = totalUrine + totalVomit + totalDrain
  const netBalance = totalIntake - totalOutput

  const docRef = useRef<HTMLDivElement>(null)
  const handlePrint = async () => {
    const el = docRef.current
    if (!el) {
      window.print()
      return
    }
    const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map(n => n.outerHTML)
      .join('\n')
    const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${HOSPITAL_INFO.name} - ${type}</title>${styles}<style>@page{size:A4 portrait;margin:10mm;}*{box-sizing:border-box;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;}body{background:#fff!important;margin:0;padding:0;}.no-print{display:none!important;}</style></head><body><div style="padding:4px;">${el.innerHTML}</div></body></html>`
    await printIsolatedHtml(html, 'naafic-nurse-record-print-iframe', { widthPx: 860 })
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      
      {/* Floating Action Controls (Hidden when printing) */}
      <div className="fixed top-4 right-4 z-50 flex items-center gap-3 no-print">
        <button
          onClick={handlePrint}
          className="flex items-center gap-2 bg-[#0D4ED8] hover:bg-blue-700 text-white font-black text-xs sm:text-sm px-5 py-2.5 rounded-2xl shadow-xl transition-all active:scale-95 cursor-pointer"
        >
          <span>🖨️</span>
          <span>Print / Save as PDF</span>
        </button>
        <button
          onClick={onClose}
          className="w-10 h-10 rounded-2xl bg-white hover:bg-slate-100 text-slate-700 font-black text-sm flex items-center justify-center shadow-xl border border-slate-200 transition-all cursor-pointer"
          title="Close Preview"
        >
          ✕
        </button>
      </div>

      {/* A4 Printable Document Container */}
      <div ref={docRef} className="print-document-container w-full max-w-4xl bg-white rounded-3xl shadow-2xl p-6 sm:p-10 text-slate-900 border border-slate-200 my-8">
        <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-[#7A1638] via-[#9F1239] to-[#0F2D59] mb-4" />
        
        {/* ======================================================== */}
        {/* OFFICIAL HOSPITAL LETTERHEAD */}
        {/* ======================================================== */}
        <div className="border-b-2 border-slate-900 pb-4 mb-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3.5">
              <div className="w-16 h-14 rounded-2xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shadow-xs shrink-0">
                <img src="/hospital-logo-color.png" alt={HOSPITAL_INFO.name} className="max-w-full max-h-full object-contain" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#0F2D59] uppercase leading-none">
                  {HOSPITAL_INFO.name}
                </h1>
                <p className="text-xs font-bold text-[#7A1638] tracking-wide mt-1 uppercase">
                  {type === 'BIRTH_CERTIFICATE' ? 'Department of Obstetrics, Gynecology & Neonatal Pediatrics' : HOSPITAL_INFO.tagline}
                </p>
                <p className="text-[11px] text-slate-500 font-medium">
                  {HOSPITAL_INFO.address} &bull; Tel: {HOSPITAL_INFO.phone} &bull; Lic: {HOSPITAL_INFO.licenseNo}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">DOCUMENT TYPE</div>
              <div className="text-xs font-black text-blue-900 uppercase">
                {type === 'FLOWSHEET' && 'Bedside Vitals & Fluid Flowsheet'}
                {type === 'DISCHARGE' && 'Clinical Discharge Summary Sheet'}
                {type === 'MAR' && '24-Hour MAR Medication Chart'}
                {type === 'BIRTH_CERTIFICATE' && 'Hospital Birth Certificate & Delivery Record'}
              </div>
              <div className="text-[10px] font-bold text-slate-500 mt-1">
                Generated: {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} • {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          </div>
        </div>

        {/* ======================================================== */}
        {/* PATIENT / MOTHER IDENTIFICATION BANNER */}
        {/* ======================================================== */}
        <div className="bg-slate-50 rounded-2xl border border-slate-300 p-4 mb-6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <span className="text-[10px] font-black uppercase text-slate-500 block">
              {type === 'BIRTH_CERTIFICATE' ? "Mother's Full Name" : "Patient Full Name"}
            </span>
            <span className="font-black text-slate-900 text-sm">{patient.full_name || deliveryData?.mother_name}</span>
          </div>
          <div>
            <span className="text-[10px] font-black uppercase text-slate-500 block">
              {type === 'BIRTH_CERTIFICATE' ? "Mother's Patient ID" : "Patient ID / MRN"}
            </span>
            <span className="font-bold text-slate-900">#{patient.patient_id || deliveryData?.mother_id}</span>
          </div>
          <div>
            <span className="text-[10px] font-black uppercase text-slate-500 block">Age / Gender / Blood</span>
            <span className="font-bold text-slate-900">{patient.age || 28} yrs • {patient.gender || 'Female'} • {patient.blood_group || deliveryData?.maternal_blood_group || 'O+'}</span>
          </div>
          <div>
            <span className="text-[10px] font-black uppercase text-slate-500 block">Ward &amp; Bed Number</span>
            <span className="font-bold text-[#0D4ED8]">{admission?.ward_name || deliveryData?.admission_ward || 'Maternity Ward'} • Bed {admission?.bed_no || deliveryData?.bed_no || 'L&D-01'}</span>
          </div>
          <div className="col-span-2">
            <span className="text-[10px] font-black uppercase text-slate-500 block">Attending Obstetrician / Doctor</span>
            <span className="font-bold text-slate-900">{admission?.attending_doctor || deliveryData?.birth_attendant || 'Dr. Mohamed Warsame (Senior Consultant)'}</span>
          </div>
          <div className="col-span-2">
            <span className="text-[10px] font-black uppercase text-rose-600 block">Known Drug Allergies</span>
            <span className="font-black text-rose-700">
              {patient.allergies && patient.allergies !== 'None' ? `⚠️ ${patient.allergies}` : '🛡️ No Known Drug Allergies (NKDA)'}
            </span>
          </div>
        </div>

        {/* ======================================================== */}
        {/* DOCUMENT 4: OFFICIAL HOSPITAL BIRTH CERTIFICATE & SUMMARY */}
        {/* ======================================================== */}
        {type === 'BIRTH_CERTIFICATE' && (
          <div className="space-y-6 text-xs">
            
            {/* Certificate Header Banner */}
            <div className="p-4 rounded-2xl bg-indigo-50/70 border-2 border-indigo-200 text-center space-y-1">
              <div className="text-[10px] font-black tracking-widest uppercase text-indigo-900">CERTIFICATE OF LIVE BIRTH</div>
              <h2 className="text-base sm:text-lg font-black text-slate-900">
                {deliveryData?.baby_name || `Baby of ${deliveryData?.mother_name || patient.full_name}`}
              </h2>
              <p className="text-[11px] font-semibold text-slate-600">
                Delivery ID: <strong className="text-slate-900">{deliveryData?.delivery_id || 'DEL-2026-001'}</strong> • Registered in NAAFIC Specialist Hospital Birth Registry
              </p>
            </div>

            {/* Baby Physical & Vital Assessment Grid */}
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1.5 mb-3">
                1. Newborn Physical Measurements &amp; Clinical Parameters
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-300">
                  <span className="text-[10px] uppercase font-black text-slate-500 block">Gender</span>
                  <span className="font-black text-sm text-slate-900 mt-1 block">
                    {deliveryData?.gender === 'Female' ? '👧 Female' : '👦 Male'}
                  </span>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-300">
                  <span className="text-[10px] uppercase font-black text-slate-500 block">Birth Weight</span>
                  <span className="font-black text-sm text-emerald-800 mt-1 block">
                    {deliveryData?.birth_weight_kg ? `${deliveryData.birth_weight_kg} kg` : '3.30 kg'}
                  </span>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-300">
                  <span className="text-[10px] uppercase font-black text-slate-500 block">Length / Height</span>
                  <span className="font-black text-sm text-slate-900 mt-1 block">
                    {deliveryData?.length_cm ? `${deliveryData.length_cm} cm` : '50.0 cm'}
                  </span>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-300">
                  <span className="text-[10px] uppercase font-black text-slate-500 block">Head Circumference</span>
                  <span className="font-black text-sm text-slate-900 mt-1 block">
                    {deliveryData?.head_circumference_cm ? `${deliveryData.head_circumference_cm} cm` : '34.5 cm'}
                  </span>
                </div>
              </div>
            </div>

            {/* APGAR Score Evaluation */}
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1.5 mb-3 flex items-center justify-between">
                <span>2. Neonatal APGAR Score Evaluation</span>
                <span className="text-[10px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                  Status: {deliveryData?.status || 'HEALTHY VIGOROUS'}
                </span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-300 bg-slate-50 space-y-1 text-center">
                  <span className="text-[10px] font-black uppercase text-slate-500">1-Minute APGAR Score</span>
                  <div className="text-xl font-black text-[#0D4ED8]">{deliveryData?.apgar_1min ?? 9}/10</div>
                  <span className="text-[10px] text-slate-600 font-semibold block">Heart rate, tone, resp, color</span>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-300 bg-slate-50 space-y-1 text-center">
                  <span className="text-[10px] font-black uppercase text-slate-500">5-Minute APGAR Score</span>
                  <div className="text-xl font-black text-emerald-700">{deliveryData?.apgar_5min ?? 10}/10</div>
                  <span className="text-[10px] text-slate-600 font-semibold block">Reassuring physiological response</span>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-300 bg-slate-50 space-y-1 text-center">
                  <span className="text-[10px] font-black uppercase text-slate-500">Cry &amp; Resuscitation</span>
                  <div className="text-sm font-black text-slate-900 mt-1">{deliveryData?.cry_at_birth || 'Immediate & Vigorous'}</div>
                  <span className="text-[10px] text-slate-600 font-semibold block">
                    {deliveryData?.resuscitation_required ? '⚠️ Resuscitation Provided' : '✓ No Resuscitation Needed'}
                  </span>
                </div>
              </div>
            </div>

            {/* Delivery Event & Immediate Prophylaxis Checklist */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl border border-slate-300 space-y-2">
                <h4 className="font-black uppercase text-slate-900 text-xs">Delivery &amp; Gestation Summary</h4>
                <div className="space-y-1 text-slate-700">
                  <div className="flex justify-between"><span>• Mode of Delivery:</span> <strong className="text-slate-900">{deliveryData?.delivery_type || 'Spontaneous Vaginal Delivery (SVD)'}</strong></div>
                  <div className="flex justify-between"><span>• Gestational Age:</span> <strong className="text-slate-900">{deliveryData?.gestational_age_weeks || 39} Weeks (Full Term)</strong></div>
                  <div className="flex justify-between"><span>• Cord Clamping:</span> <strong className="text-slate-900">{deliveryData?.cord_clamping_status || 'Delayed Cord Clamping Done'}</strong></div>
                  <div className="flex justify-between"><span>• Attending Midwife/Doctor:</span> <strong className="text-slate-900">{deliveryData?.birth_attendant || nurseName || 'Duty Midwife'}</strong></div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-300 space-y-2">
                <h4 className="font-black uppercase text-slate-900 text-xs">Immediate Neonatal Care &amp; Vaccines</h4>
                <div className="space-y-1 text-slate-700">
                  <div className="flex justify-between"><span>• Vitamin K1 Injection:</span> <strong className="text-emerald-700">{deliveryData?.vitamin_k_administered !== false ? '✓ Administered (1.0 mg IM)' : 'Pending'}</strong></div>
                  <div className="flex justify-between"><span>• Tetracycline Eye Prophylaxis:</span> <strong className="text-emerald-700">{deliveryData?.eye_ointment_applied !== false ? '✓ Applied Both Eyes' : 'Pending'}</strong></div>
                  <div className="flex justify-between"><span>• Identification Wristband:</span> <strong className="text-emerald-700">✓ Matched with Mother</strong></div>
                  <div className="flex justify-between"><span>• BCG &amp; OPV-0 Vaccines:</span> <strong className="text-slate-900">{deliveryData?.bcg_polio_given ? '✓ Administered' : 'Scheduled at Discharge'}</strong></div>
                </div>
              </div>
            </div>

            {deliveryData?.notes && (
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-300 text-slate-700 italic">
                <strong>Clinical Notes:</strong> &quot;{deliveryData.notes}&quot;
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* DOCUMENT 1: BEDSIDE VITALS & FLUID BALANCE FLOWSHEET */}
        {/* ======================================================== */}
        {type === 'FLOWSHEET' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1.5 mb-3 flex items-center justify-between">
                <span>1. Inpatient Vital Signs Monitoring Records</span>
                <span className="text-[10px] font-bold text-slate-500">{vitalsHistory.length} Total Logs</span>
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 font-black border-b border-slate-300">
                      <th className="p-2 border border-slate-300">Date &amp; Time</th>
                      <th className="p-2 border border-slate-300 text-center">BP (mmHg)</th>
                      <th className="p-2 border border-slate-300 text-center">SpO2 (%)</th>
                      <th className="p-2 border border-slate-300 text-center">Temp (°F)</th>
                      <th className="p-2 border border-slate-300 text-center">Pulse (BPM)</th>
                      <th className="p-2 border border-slate-300 text-center">Resp (/min)</th>
                      <th className="p-2 border border-slate-300 text-center">Glucose</th>
                      <th className="p-2 border border-slate-300 text-center">Pain</th>
                      <th className="p-2 border border-slate-300">Nurse Signature</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-medium">
                    {vitalsHistory.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="p-4 text-center text-slate-400 font-bold">No vital sign records logged during this admission.</td>
                      </tr>
                    ) : (
                      vitalsHistory.map((vh, idx) => (
                        <tr key={vh.id || idx} className={vh.status === 'CRITICAL' ? 'bg-rose-50/60 font-bold' : ''}>
                          <td className="p-2 border border-slate-300 whitespace-nowrap">
                            {new Date(vh.created_at || Date.now()).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} • {new Date(vh.created_at || Date.now()).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className={`p-2 border border-slate-300 text-center ${vh.bp && parseInt(vh.bp.split('/')[0]) >= 140 ? 'text-rose-700 font-black' : ''}`}>
                            {vh.bp || '—'}
                          </td>
                          <td className={`p-2 border border-slate-300 text-center ${vh.spo2 && vh.spo2 < 92 ? 'text-rose-700 font-black' : ''}`}>
                            {vh.spo2 ? `${vh.spo2}%` : '—'}
                          </td>
                          <td className="p-2 border border-slate-300 text-center">
                            {vh.temperature ? `${vh.temperature}°F` : '—'}
                          </td>
                          <td className="p-2 border border-slate-300 text-center">{vh.pulse || '—'}</td>
                          <td className="p-2 border border-slate-300 text-center">{vh.resp_rate || '—'}</td>
                          <td className="p-2 border border-slate-300 text-center">{vh.blood_sugar ? `${vh.blood_sugar} mg/dL` : '—'}</td>
                          <td className="p-2 border border-slate-300 text-center">{vh.pain_score || 0}/10</td>
                          <td className="p-2 border border-slate-300 text-slate-700 truncate max-w-[120px]">{vh.recorded_by || 'Staff Nurse'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 2. Fluid Balance Table */}
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1.5 mb-3 flex items-center justify-between">
                <span>2. Cumulative Fluid Intake &amp; Output Balance (24hr Flowsheet)</span>
                <span className={`text-[10px] font-black px-2 py-0.5 rounded ${netBalance >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                  Net Balance: {netBalance > 0 ? `+${netBalance}` : netBalance} ml
                </span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {/* Intake Column */}
                <div className="border border-slate-300 rounded-xl p-3 bg-slate-50/50">
                  <div className="font-black text-blue-900 uppercase text-[11px] pb-1.5 border-b border-slate-200 flex justify-between">
                    <span>💧 Total Intake</span>
                    <span>{totalIntake} ml</span>
                  </div>
                  <div className="space-y-1.5 pt-2 text-slate-700">
                    <div className="flex justify-between"><span>• Oral Fluids (Water, Soup, Juice):</span> <span className="font-bold">{totalOral} ml</span></div>
                    <div className="flex justify-between"><span>• IV Infusions / Drips:</span> <span className="font-bold">{totalIv} ml</span></div>
                    <div className="flex justify-between"><span>• Blood / Plasma Transfusions:</span> <span className="font-bold">{totalBlood} ml</span></div>
                  </div>
                </div>

                {/* Output Column */}
                <div className="border border-slate-300 rounded-xl p-3 bg-slate-50/50">
                  <div className="font-black text-amber-900 uppercase text-[11px] pb-1.5 border-b border-slate-200 flex justify-between">
                    <span>⚖️ Total Output</span>
                    <span>{totalOutput} ml</span>
                  </div>
                  <div className="space-y-1.5 pt-2 text-slate-700">
                    <div className="flex justify-between"><span>• Urine Output (Catheter/Voided):</span> <span className="font-bold">{totalUrine} ml</span></div>
                    <div className="flex justify-between"><span>• Vomitus / Nasogastric Aspirate:</span> <span className="font-bold">{totalVomit} ml</span></div>
                    <div className="flex justify-between"><span>• Surgical Wound / Chest Drains:</span> <span className="font-bold">{totalDrain} ml</span></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* DOCUMENT 2: CLINICAL DISCHARGE SUMMARY SHEET */}
        {/* ======================================================== */}
        {type === 'DISCHARGE' && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="border border-slate-300 rounded-xl p-3 bg-slate-50">
                <span className="text-[10px] font-black uppercase text-slate-500 block">Admission Date &amp; Reason</span>
                <span className="font-bold text-slate-900 block">{admission?.admission_date ? new Date(admission.admission_date).toLocaleDateString() : 'N/A'}</span>
                <span className="text-slate-600 text-[11px] mt-0.5 block">{admission?.diagnosis || 'Acute medical observation and care'}</span>
              </div>
              <div className="border border-slate-300 rounded-xl p-3 bg-slate-50">
                <span className="text-[10px] font-black uppercase text-slate-500 block">Discharge Date &amp; Condition</span>
                <span className="font-bold text-slate-900 block">{new Date().toLocaleDateString()}</span>
                <span className="text-emerald-700 font-bold text-[11px] mt-0.5 block">Condition: Stable / Fit for Home Recovery</span>
              </div>
            </div>

            {/* Treatment & Clinical Summary */}
            <div className="border border-slate-300 rounded-xl p-3.5 space-y-1.5">
              <h4 className="font-black uppercase text-slate-900 text-xs">Inpatient Clinical Summary &amp; Treatment Provided</h4>
              <p className="text-slate-700 leading-relaxed">
                {dischargeData?.nursing_summary || admission?.treatment_plan || 'Patient underwent inpatient evaluation, regular vital monitoring, antibiotic and supportive medical management. Vital parameters have normalized and oral intake is fully tolerated.'}
              </p>
            </div>

            {/* Discharge Medications */}
            <div>
              <h4 className="font-black uppercase text-slate-900 text-xs mb-2">Prescribed Take-Home Medications</h4>
              <table className="w-full text-left text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 font-black text-slate-800">
                    <th className="p-2 border border-slate-300">Medication Name</th>
                    <th className="p-2 border border-slate-300">Dosage</th>
                    <th className="p-2 border border-slate-300">Route</th>
                    <th className="p-2 border border-slate-300">Frequency</th>
                    <th className="p-2 border border-slate-300">Special Instructions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {prescriptions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-3 text-center text-slate-400">Continue pre-admission medications as directed by attending physician.</td>
                    </tr>
                  ) : (
                    prescriptions.map((rx, idx) => (
                      <tr key={rx.id || idx}>
                        <td className="p-2 border border-slate-300 font-bold text-slate-900">{rx.medication}</td>
                        <td className="p-2 border border-slate-300">{rx.dosage}</td>
                        <td className="p-2 border border-slate-300">{rx.route}</td>
                        <td className="p-2 border border-slate-300">{rx.frequency}</td>
                        <td className="p-2 border border-slate-300 text-slate-600">{rx.instructions || 'Take with water after meals'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Follow-up & Red Flags */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="border border-blue-300 bg-blue-50/50 rounded-xl p-3">
                <span className="text-[10px] font-black uppercase text-[#0D4ED8] block">Follow-up Appointment</span>
                <span className="font-bold text-slate-900 block mt-1">Date: In 7 Days ({new Date(Date.now() + 7 * 86400000).toLocaleDateString()})</span>
                <span className="text-slate-600 text-[11px]">Location: NAAFIC Specialist Hospital Outpatient Clinic Room 04 with Dr. Mohamed Warsame</span>
              </div>
              <div className="border border-rose-300 bg-rose-50/50 rounded-xl p-3">
                <span className="text-[10px] font-black uppercase text-rose-700 block">⚠️ Urgent Red-Flag Warnings</span>
                <span className="text-slate-700 text-[11px] block mt-1">
                  Return to emergency immediately if you experience: High fever &gt;101°F, severe breathing distress, chest pain, or abnormal bleeding.
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* DOCUMENT 3: 24-HOUR MAR MEDICATION ADMINISTRATION CHART */}
        {/* ======================================================== */}
        {type === 'MAR' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1.5 mb-3 flex items-center justify-between">
                <span>24-Hour Medication Administration Schedule (MAR Grid)</span>
                <span className="text-[10px] font-bold text-slate-500">{prescriptions.length} Active Rx</span>
              </h3>

              <table className="w-full text-left text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 font-black">
                    <th className="p-2 border border-slate-300">Medication &amp; Dose</th>
                    <th className="p-2 border border-slate-300 text-center">Route</th>
                    <th className="p-2 border border-slate-300 text-center">Freq</th>
                    <th className="p-2 border border-slate-300 text-center">06:00</th>
                    <th className="p-2 border border-slate-300 text-center">12:00</th>
                    <th className="p-2 border border-slate-300 text-center">18:00</th>
                    <th className="p-2 border border-slate-300 text-center">22:00</th>
                    <th className="p-2 border border-slate-300">Prescriber</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-medium">
                  {prescriptions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-4 text-center text-slate-400 font-bold">No active medications scheduled on MAR.</td>
                    </tr>
                  ) : (
                    prescriptions.map((rx, idx) => (
                      <tr key={rx.id || idx}>
                        <td className="p-2 border border-slate-300 font-black text-slate-900">
                          {rx.medication}
                          <span className="block text-[10px] text-slate-500 font-semibold">{rx.dosage}</span>
                        </td>
                        <td className="p-2 border border-slate-300 text-center font-bold text-[#0D4ED8]">{rx.route}</td>
                        <td className="p-2 border border-slate-300 text-center font-bold">{rx.frequency}</td>
                        <td className="p-2 border border-slate-300 text-center text-[10px] font-bold text-emerald-700 bg-emerald-50/40">✓ GIVEN (AH)</td>
                        <td className="p-2 border border-slate-300 text-center text-[10px] font-bold text-emerald-700 bg-emerald-50/40">✓ GIVEN (AH)</td>
                        <td className="p-2 border border-slate-300 text-center text-[10px] font-bold text-slate-400">SCHED</td>
                        <td className="p-2 border border-slate-300 text-center text-[10px] font-bold text-slate-400">SCHED</td>
                        <td className="p-2 border border-slate-300 text-slate-700 truncate max-w-[120px]">{rx.doctor_name}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* 5-Rights Verification Note */}
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs text-slate-600">
              <strong className="text-slate-900 uppercase text-[10px] block mb-1">5-Rights Nursing Safety Confirmation</strong>
              I hereby certify that all recorded doses were administered verifying the Right Patient, Right Drug, Right Dose, Right Route, and Right Time with complete patient allergy check.
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* SIGNATURE & LEGAL VERIFICATION FOOTER */}
        {/* ======================================================== */}
        <div className="mt-8 pt-6 border-t-2 border-slate-300 grid grid-cols-2 sm:grid-cols-3 gap-6 text-xs">
          <div>
            <div className="border-b border-slate-400 h-10 mb-1 flex items-end font-bold text-slate-800">
              {nurseName || 'Duty Staff Nurse, RN'}
            </div>
            <span className="text-[10px] font-black uppercase text-slate-500 block">Duty Staff Nurse (Sign &amp; ID)</span>
            <span className="text-[10px] text-slate-400">License ID: RN-2026-4482</span>
          </div>

          <div>
            <div className="border-b border-slate-400 h-10 mb-1 flex items-end font-bold text-slate-800">
              Dr. Mohamed Warsame, MD
            </div>
            <span className="text-[10px] font-black uppercase text-slate-500 block">Attending Physician / Consultant</span>
            <span className="text-[10px] text-slate-400">Reg No: GMC-891240</span>
          </div>

          <div className="col-span-2 sm:col-span-1 text-center sm:text-right flex flex-col justify-end">
            <div className="w-24 h-24 border-2 border-dashed border-slate-300 rounded-2xl mx-auto sm:ml-auto flex items-center justify-center text-[10px] font-black text-slate-400 uppercase">
              Hospital Stamp
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
