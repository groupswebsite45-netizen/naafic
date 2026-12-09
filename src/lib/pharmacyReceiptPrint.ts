/**
 * Pure Pharmacy Receipt Printing Engine
 * Somali American General Hospital
 * 
 * Generates an isolated, professional, high-fidelity receipt for:
 * 1. Prescription Dispensation & Payment
 * 2. OTC Pharmacy POS Sales
 * 3. Pharmacy Ledger Transactions
 * 
 * Features:
 * - 100% pure print (isolates receipt from dashboard, zero background bleeding)
 * - Detailed financial breakdown (Subtotal, Total Paid, Balance)
 * - Payment reason / Sababta loo bixiyay
 * - Payment date & time (Taariikhda & Waqtiga)
 * - Complete patient & doctor details
 * - Itemized medicines table with quantities and unit prices
 * - Official hospital branding, license, verification barcode/QR & stamp area
 */

import { HOSPITAL_INFO, generateVerificationQR, printIsolatedHtml, resolveHospitalLogoUrl } from './universalPrint'

export interface PharmacyReceiptItem {
  medication?: string
  name?: string
  medicine_name?: string
  strength?: string
  dosage_form?: string
  quantity?: number
  quantity_dispensed?: number
  unit_price?: number
  subtotal?: number
  price?: number
}

export interface PharmacyReceiptData {
  invoice_no?: string
  receipt_no?: string
  invoice?: string
  date?: string | Date
  created_at?: string | Date
  patient_name?: string
  customer_name?: string
  patient_id?: string
  customer_id?: string
  doctor_name?: string
  pharmacist_name?: string
  cashier?: string
  payment_method?: string
  reason?: string
  notes?: string
  prescription_id?: string | number
  prescription_number?: string
  rx_number?: string
  items?: PharmacyReceiptItem[]
  amount?: number
  total_amount?: number
  subtotal?: number
  discount?: number
  tax?: number
  remaining_balance?: number
  status?: string
  payment_status?: string
}

export function buildPureReceiptHtml(data: PharmacyReceiptData): string {
  const invoiceNo = data.invoice_no || data.receipt_no || data.invoice || `INV-RX-${Date.now().toString().slice(-6)}`
  
  // Format Date & Time
  const rawDate = data.created_at || data.date || new Date()
  const dateObj = rawDate instanceof Date ? rawDate : new Date(rawDate)
  const validDate = isNaN(dateObj.getTime()) ? new Date() : dateObj
  
  const formattedDate = validDate.toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  })
  const formattedTime = validDate.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  })

  // Patient / Customer info
  const patientName = data.patient_name || data.customer_name || 'Hospital Patient'
  const patientId = data.patient_id || data.customer_id || 'N/A'
  const doctorName = data.doctor_name || 'Staff Physician'
  const pharmacist = data.pharmacist_name || data.cashier || 'Hassan Omar (Pharmacist)'
  const rxId = data.prescription_id || data.prescription_number || data.rx_number || ''
  
  // Payment specifics
  const paymentMethod = data.payment_method || 'Cash'
  const amountPaid = Number(data.amount || 0)
  const totalAmount = Number(data.total_amount || data.subtotal || amountPaid)
  const discount = Number(data.discount || 0)
  const remainingBalance = Number(data.remaining_balance !== undefined ? data.remaining_balance : Math.max(0, totalAmount - amountPaid))
  const isPaidInFull = remainingBalance <= 0 || (data.status || data.payment_status || '').toLowerCase().includes('paid')

  // Reason / Sababta loo bixiyay
  const reasonText = data.reason || data.notes || (rxId ? `Prescription Dispensation & Medication Payment (${rxId})` : 'Prescription Dispensation & Medication Payment')

  // Parse items
  const items = (data.items && data.items.length > 0) ? data.items : [
    {
      medication: reasonText,
      strength: '',
      dosage_form: 'Prescription Item',
      quantity_dispensed: 1,
      unit_price: amountPaid,
      subtotal: amountPaid
    }
  ]

  const qrUrl = generateVerificationQR(`NAAFIC-RECEIPT|${invoiceNo}|${patientId}|${amountPaid.toFixed(2)}|${validDate.toISOString()}`)
  const logoSrc = resolveHospitalLogoUrl()

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Receipt_${invoiceNo}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@600;800&display=swap');

    @page {
      size: A4 portrait;
      margin: 15mm auto;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    html, body {
      width: 100%;
      min-height: 100%;
      margin: 0 auto;
      padding: 0;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 10.5px;
      line-height: 1.4;
      color: #0f172a;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
    }

    .print-wrapper {
      width: 100%;
      display: flex;
      justify-content: center;
      align-items: flex-start;
      padding: 10px 0;
      margin: 0 auto;
    }

    .receipt-container {
      width: 100%;
      max-width: 620px;
      margin: 0 auto;
      border: 1.5px solid #cbd5e1;
      border-radius: 12px;
      padding: 16px 20px;
      background: #ffffff;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
      box-sizing: border-box;
    }

    .font-mono {
      font-family: 'JetBrains Mono', monospace;
    }

    /* Header */
    .header {
      text-align: center;
      border-bottom: 1.5px dashed #94a3b8;
      padding-bottom: 8px;
      margin-bottom: 8px;
    }

    .logo-wrapper {
      text-align: center;
      margin-bottom: 4px;
    }

    .hospital-logo-img {
      height: 44px;
      max-width: 180px;
      object-fit: contain;
      margin: 0 auto 3px auto;
      display: block;
    }

    .hospital-logo {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 36px;
      border-radius: 8px;
      background: #0284c7;
      color: #ffffff;
      font-weight: 900;
      font-size: 18px;
      margin-bottom: 3px;
    }

    .hospital-title {
      font-size: 14px;
      font-weight: 900;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin: 0;
    }

    .hospital-sub {
      font-size: 9.5px;
      color: #475569;
      font-weight: 600;
      margin: 1.5px 0 0 0;
    }

    .hospital-contact {
      font-size: 8.5px;
      color: #64748b;
      margin-top: 1.5px;
    }

    .receipt-badge {
      display: inline-block;
      margin-top: 5px;
      padding: 2.5px 12px;
      border-radius: 9999px;
      background: #f0fdf4;
      border: 1px solid #86efac;
      color: #166534;
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.35px;
      text-transform: uppercase;
    }

    /* Metadata Table */
    .meta-grid {
      display: table;
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8px;
      background: #f8fafc;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
      overflow: hidden;
    }

    .meta-row {
      display: table-row;
    }

    .meta-cell {
      display: table-cell;
      padding: 4px 9px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 10px;
      vertical-align: middle;
    }

    .meta-label {
      color: #64748b;
      font-weight: 600;
      width: 32%;
    }

    .meta-val {
      color: #0f172a;
      font-weight: 700;
    }

    /* Purpose Box */
    .purpose-box {
      background: #f0f9ff;
      border-left: 3px solid #0284c7;
      padding: 5px 9px;
      margin-bottom: 8px;
      border-radius: 4px;
    }

    .purpose-title {
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      color: #0369a1;
      letter-spacing: 0.4px;
    }

    .purpose-desc {
      font-size: 10px;
      font-weight: 700;
      color: #0c4a6e;
      margin-top: 1.5px;
    }

    /* Items Table */
    table.items-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8px;
      font-size: 10px;
    }

    table.items-table th {
      background: #f1f5f9;
      color: #334155;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      padding: 4px 8px;
      border-top: 1px solid #cbd5e1;
      border-bottom: 1px solid #cbd5e1;
      text-align: left;
      font-size: 9.5px;
    }

    table.items-table td {
      padding: 4px 8px;
      border-bottom: 1px solid #f1f5f9;
      color: #1e293b;
    }

    .text-right { text-align: right; }
    .text-center { text-align: center; }

    /* Financial Breakdown Box */
    .totals-box {
      border-top: 1.5px solid #0f172a;
      padding-top: 5px;
      margin-top: 4px;
      margin-bottom: 8px;
    }

    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 2px 0;
      font-size: 10px;
    }

    .total-row.grand-paid {
      border-top: 1px dashed #cbd5e1;
      border-bottom: 1px dashed #cbd5e1;
      padding: 5px 8px;
      margin: 3px 0;
      font-size: 12px;
      font-weight: 900;
      color: #047857;
      background: #f0fdf4;
      border-radius: 4px;
    }

    /* Footer / Validation */
    .footer {
      border-top: 1.5px dashed #94a3b8;
      padding-top: 6px;
      margin-top: 6px;
      text-align: center;
    }

    .notice {
      font-size: 8.5px;
      color: #475569;
      font-weight: 600;
      margin-bottom: 5px;
      line-height: 1.3;
    }

    .stamp-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 6px;
      padding: 0 8px;
    }

    .stamp-box {
      text-align: center;
      font-size: 9px;
      color: #64748b;
    }

    .signature-line {
      width: 135px;
      border-bottom: 1px solid #475569;
      margin-bottom: 2px;
      height: 18px;
    }

    .qr-container {
      text-align: center;
    }

    .qr-container img {
      width: 48px;
      height: 48px;
    }

    @media print {
      @page {
        size: A4 portrait;
        margin: 15mm auto;
      }
      html, body {
        width: 100% !important;
        margin: 0 auto !important;
        padding: 0 !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: flex-start !important;
        background: #ffffff !important;
      }
      .print-wrapper {
        width: 100% !important;
        display: flex !important;
        justify-content: center !important;
        align-items: flex-start !important;
        margin: 0 auto !important;
        padding: 0 !important;
      }
      .receipt-container {
        width: 100% !important;
        max-width: 620px !important;
        margin: 0 auto !important;
        border: 1.5px solid #94a3b8 !important;
        border-radius: 10px !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
    }
  </style>
</head>
<body>
  <div class="print-wrapper">
    <div class="receipt-container" style="border-top: 5px solid #7A1638;">
    <!-- Header -->
    <div class="header">
      <div class="logo-wrapper">
        <img src="${logoSrc}" alt="NAAFIC Specialist Hospital Logo" class="hospital-logo-img" />
        <div class="hospital-logo" style="display: none;">✚</div>
      </div>
      <h1 class="hospital-title">${HOSPITAL_INFO.name}</h1>
      <p class="hospital-sub">Dispensary &amp; Pharmacy Services • MOH Lic: ${HOSPITAL_INFO.licenseNo}</p>
      <p class="hospital-contact">${HOSPITAL_INFO.address} • Tel: ${HOSPITAL_INFO.phone}</p>
      <div>
        <span class="receipt-badge">
          ${isPaidInFull ? '✓ OFFICIAL PAYMENT RECEIPT (PAID)' : '✓ PARTIAL DISPENSATION RECEIPT'}
        </span>
      </div>
    </div>

    <!-- Metadata Grid -->
    <div class="meta-grid">
      <div class="meta-row">
        <div class="meta-cell meta-label">Invoice / Receipt #:</div>
        <div class="meta-cell meta-val font-mono">${invoiceNo}</div>
      </div>
      <div class="meta-row">
        <div class="meta-cell meta-label">Date & Time:</div>
        <div class="meta-cell meta-val">${formattedDate} • ${formattedTime}</div>
      </div>
      <div class="meta-row">
        <div class="meta-cell meta-label">Patient:</div>
        <div class="meta-cell meta-val">${patientName} <span class="font-mono text-slate-500 font-normal">(${patientId})</span></div>
      </div>
      ${rxId ? `
      <div class="meta-row">
        <div class="meta-cell meta-label">Prescription Ref:</div>
        <div class="meta-cell meta-val font-mono">${rxId}</div>
      </div>` : ''}
      <div class="meta-row">
        <div class="meta-cell meta-label">Prescribing Doctor:</div>
        <div class="meta-cell meta-val">${doctorName}</div>
      </div>
      <div class="meta-row">
        <div class="meta-cell meta-label">Pharmacist / Cashier:</div>
        <div class="meta-cell meta-val">${pharmacist}</div>
      </div>
      <div class="meta-row">
        <div class="meta-cell meta-label">Payment Method:</div>
        <div class="meta-cell meta-val">${paymentMethod}</div>
      </div>
    </div>

    <!-- Purpose / Payment Reason -->
    <div class="purpose-box">
      <div class="purpose-title">Payment Reason / Purpose:</div>
      <div class="purpose-desc">${reasonText}</div>
    </div>

    <!-- Items Table -->
    <table class="items-table">
      <thead>
        <tr>
          <th style="width: 24px;" class="text-center">#</th>
          <th>Medication Description</th>
          <th style="width: 70px;" class="text-center">Quantity</th>
          <th style="width: 75px;" class="text-right">Unit Price</th>
          <th style="width: 75px;" class="text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        ${items.map((it, idx) => {
          const name = it.medication || it.medicine_name || it.name || 'Prescription Item'
          const strength = it.strength ? ` (${it.strength})` : ''
          const form = it.dosage_form ? ` • ${it.dosage_form}` : ''
          const qty = Number(it.quantity_dispensed ?? it.quantity ?? 1)
          const unit = Number(it.unit_price ?? it.price ?? (it.subtotal ? it.subtotal / qty : 0))
          const sub = Number(it.subtotal ?? (unit * qty))
          return `
            <tr>
              <td class="text-center font-mono">${idx + 1}</td>
              <td><strong>${name}</strong><span style="color: #64748b; font-size: 9px;">${strength}${form}</span></td>
              <td class="text-center font-mono font-bold">${qty}</td>
              <td class="text-right font-mono">$${unit.toFixed(2)}</td>
              <td class="text-right font-mono font-bold">$${sub.toFixed(2)}</td>
            </tr>
          `
        }).join('')}
      </tbody>
    </table>

    <!-- Financial Totals -->
    <div class="totals-box">
      <div class="total-row">
        <span style="color: #64748b; font-weight: 600;">Subtotal:</span>
        <span class="font-mono font-bold">$${totalAmount.toFixed(2)}</span>
      </div>
      ${discount > 0 ? `
      <div class="total-row" style="color: #dc2626;">
        <span style="font-weight: 600;">Discount:</span>
        <span class="font-mono font-bold">-$${discount.toFixed(2)}</span>
      </div>` : ''}
      <div class="total-row grand-paid">
        <span>TOTAL PAID:</span>
        <span class="font-mono">$${amountPaid.toFixed(2)}</span>
      </div>
      <div class="total-row" style="font-size: 11px; font-weight: 700; padding: 2px 6px;">
        <span style="color: #475569;">Remaining Balance:</span>
        <span class="font-mono" style="color: ${remainingBalance > 0 ? '#b91c1c' : '#166534'};">
          $${remainingBalance.toFixed(2)} ${remainingBalance <= 0 ? '✓ (FULLY PAID)' : ''}
        </span>
      </div>
    </div>

    <!-- Footer & Verification -->
    <div class="footer">
      <p class="notice">
        <strong>IMPORTANT NOTICE:</strong> Dispensed medications cannot be returned without authorized physician prescription approval.<br/>
        <em>Thank you for choosing NAAFIC SPECIALIST HOSPITAL.</em>
      </p>

      <div class="stamp-row">
        <div class="qr-container">
          <img src="${qrUrl}" alt="Verification QR" />
          <div style="font-size: 8px; color: #94a3b8; font-family: monospace; margin-top: 2px;">VERIFIED RECEIPT</div>
        </div>
        <div class="stamp-box">
          <div class="signature-line"></div>
          <div>Authorized Pharmacist Stamp / Signature</div>
          <div style="font-size: 8px; color: #94a3b8; margin-top: 1px;">${pharmacist}</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`
}

/**
 * Executes a pure print for the pharmacy receipt.
 * Opens a clean hidden iframe so only the receipt prints, with zero dashboard bleeding.
 */
export function printPharmacyReceiptPure(data: PharmacyReceiptData): Promise<boolean> {
  const htmlContent = buildPureReceiptHtml(data)
  return printIsolatedHtml(htmlContent, 'naafic-pharmacy-receipt-iframe', { widthPx: 680 })
}
