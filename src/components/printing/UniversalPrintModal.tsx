'use client'

import React, { useState } from 'react'
import { PrintDocumentOptions, executeUniversalPrint, HOSPITAL_INFO, generateVerificationQR } from '@/lib/universalPrint'

interface UniversalPrintModalProps {
  isOpen: boolean
  onClose: () => void
  options: PrintDocumentOptions
}

export default function UniversalPrintModal({
  isOpen,
  onClose,
  options
}: UniversalPrintModalProps) {
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(options.orientation || 'portrait')
  const [paperSize, setPaperSize] = useState<'A4' | 'Letter'>(options.paperSize || 'A4')
  const [isPrinting, setIsPrinting] = useState(false)

  if (!isOpen) return null

  const handlePrint = async () => {
    setIsPrinting(true)
    await executeUniversalPrint({
      ...options,
      orientation,
      paperSize
    })
    setIsPrinting(false)
  }

  const qrUrl = generateVerificationQR(`NAAFIC-DOC|${options.referenceNo}|${options.patientId || 'PAT'}|${options.date || new Date().toISOString()}`)
  const dateStr = options.date || new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-6 bg-slate-900/70 backdrop-blur-xs overflow-y-auto animate-fade-in">
      <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto sm:my-6 flex flex-col max-h-[94vh]">
        
        {/* Modal Toolbar Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 to-sky-50/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#0091EA] text-white flex items-center justify-center text-lg font-bold shadow-md shadow-[#0091EA]/25">
              🖨
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900">
                  Universal Print Preview
                </h3>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#0091EA] bg-sky-100 px-2 py-0.5 rounded-md font-mono">
                  {options.referenceNo}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {options.title} • {options.documentType || 'Official Document'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Paper Size Selector */}
            <select
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value as any)}
              className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 shadow-2xs"
            >
              <option value="A4">A4 Paper</option>
              <option value="Letter">US Letter</option>
            </select>

            {/* Orientation */}
            <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5 shadow-2xs text-xs font-bold">
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  orientation === 'portrait' ? 'bg-[#0091EA] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Portrait
              </button>
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  orientation === 'landscape' ? 'bg-[#0091EA] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Landscape
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-xs font-bold cursor-pointer transition-colors"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Modal Body: A4 Paper Preview Container */}
        <div className="p-6 overflow-y-auto bg-slate-100/90 flex justify-center items-start">
          <div className={`bg-white shadow-xl rounded-lg p-8 border border-slate-200 text-slate-900 transition-all ${
            orientation === 'portrait' ? 'w-full max-w-[700px] min-h-[900px]' : 'w-full max-w-[950px] min-h-[600px]'
          }`}>
            
            <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-[#7A1638] via-[#9F1239] to-[#0F2D59] mb-4" />
            {/* Letterhead */}
            <div className="border-b-2 border-[#0F2D59] pb-3 mb-4 flex items-start justify-between">
              <div className="flex items-center gap-3">
                <img
                  src="/hospital-logo-color.png"
                  alt="Hospital Logo"
                  className="w-12 h-12 object-contain rounded-xl"
                  onError={(e) => {
                    (e.currentTarget as HTMLElement).style.display = 'none';
                    const fallback = e.currentTarget.nextElementSibling as HTMLElement;
                    if (fallback) fallback.style.display = 'flex';
                  }}
                />
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-sky-600 to-sky-800 text-white hidden items-center justify-center text-2xl font-black shadow-md">
                  ✚
                </div>
                <div>
                  <h1 className="text-base font-black text-slate-900 uppercase tracking-tight">
                    {HOSPITAL_INFO.name}
                  </h1>
                  <p className="text-[10px] text-slate-500 font-semibold">{HOSPITAL_INFO.tagline}</p>
                  <p className="text-[9px] text-slate-400 font-medium">
                    {HOSPITAL_INFO.address} • Tel: {HOSPITAL_INFO.phone}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="inline-block bg-sky-50 border border-sky-200 text-sky-700 px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider">
                  {options.documentType || 'OFFICIAL RECORD'}
                </span>
                <div className="font-mono text-xs font-bold text-slate-800 mt-1">
                  {options.referenceNo}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 font-medium">
                  {dateStr}
                </div>
              </div>
            </div>

            {/* Metadata Grid */}
            {(options.patientName || options.patientId || options.doctorName || options.department) && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 mb-4 text-xs">
                <div>
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Patient Name</span>
                  <span className="font-bold text-slate-900 block truncate">{options.patientName || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Patient ID</span>
                  <span className="font-mono font-bold text-sky-700 block truncate">{options.patientId || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Attending Doctor</span>
                  <span className="font-bold text-slate-800 block truncate">{options.doctorName || 'Hospital Specialist'}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Department</span>
                  <span className="font-bold text-slate-800 block truncate">{options.department || 'Pharmacy Unit'}</span>
                </div>
              </div>
            )}

            {/* Injected Content Body */}
            <div 
              className="printable-dynamic-content prose prose-sm max-w-none text-xs"
              dangerouslySetInnerHTML={{ __html: options.contentHtml }}
            />

            {/* Signatures */}
            <div className="grid grid-cols-3 gap-4 pt-8 mt-6 border-t border-slate-200/80 text-center">
              <div className="border-t border-dashed border-slate-300 pt-1.5">
                <span className="text-[10px] font-bold text-slate-700 block">Pharmacist / Issuer</span>
                <span className="text-[9px] text-slate-400 block">{options.printedBy || 'Staff Pharmacist'}</span>
              </div>
              <div className="border-t border-dashed border-slate-300 pt-1.5">
                <span className="text-[10px] font-bold text-slate-700 block">Doctor Signature</span>
                <span className="text-[9px] text-slate-400 block">{options.doctorName || 'Medical Staff'}</span>
              </div>
              <div className="border-t border-dashed border-slate-300 pt-1.5">
                <span className="text-[10px] font-bold text-slate-700 block">Patient Signature</span>
                <span className="text-[9px] text-slate-400 block">Acknowledgement</span>
              </div>
            </div>

            {/* Footer */}
            <div className="pt-4 mt-6 border-t border-slate-200 flex items-center justify-between text-[9px] text-slate-400">
              <div className="flex items-center gap-2">
                <img src={qrUrl} alt="QR Code" className="w-9 h-9 rounded" />
                <div>
                  <span className="font-bold text-slate-600 block">Digitally Verified Document</span>
                  <span>Ref: {options.referenceNo} • Moh Lic: {HOSPITAL_INFO.licenseNo}</span>
                </div>
              </div>
              <div className="text-right">
                <span>Official Health Document generated by {HOSPITAL_INFO.name}</span>
                <span className="block mt-0.5">Confidential Medical Record • Page 1 of 1</span>
              </div>
            </div>

          </div>
        </div>

        {/* Modal Action Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
          >
            Cancel
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isPrinting}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md shadow-emerald-600/25 flex items-center gap-2 cursor-pointer transition-all hover:scale-105 active:scale-95 disabled:opacity-50"
            >
              <span>🖨</span>
              <span>{isPrinting ? 'Sending to Printer...' : 'Print Document Now'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}
