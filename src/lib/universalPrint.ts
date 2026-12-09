/**
 * Universal Hospital Printing Engine
 * NAAFIC Specialist Hospital Management System
 *
 * Centralized, high-fidelity print engine guaranteeing:
 * - Inlined Base64 NAAFIC Specialist Hospital logo (never breaks in iframes, popups, or PDFs)
 * - Single-fire print execution (zero duplicate print dialogs)
 * - Image + font readiness wait before triggering print
 * - Consistent executive NAAFIC branding across all cards, slips, receipts, prescriptions, and A4 reports
 */

export interface PrintDocumentOptions {
  title: string
  subtitle?: string
  documentType?: 'PRESCRIPTION' | 'INVOICE' | 'RECEIPT' | 'LAB_RESULT' | 'RADIOLOGY' | 'MEDICAL_RECORD' | 'STATEMENT' | 'REPORT'
  referenceNo: string
  patientName?: string
  patientId?: string
  doctorName?: string
  department?: string
  date?: string
  printedBy?: string
  orientation?: 'portrait' | 'landscape'
  paperSize?: 'A4' | 'Letter'
  contentHtml: string
  qrData?: string
}

export interface PaymentReceiptCardData {
  invoiceNo?: string
  patientName: string
  patientId?: string | number | null
  doctorName?: string | null
  department?: string | null
  serviceSummary?: string | null
  items?: Array<{ label: string; amount: number }>
  amount: number
  subtotal?: number
  discount?: number
  paymentMethod?: string | null
  status?: string | null
  date?: string | Date | null
  cashierName?: string | null
  patientPhone?: string | null
}

export const HOSPITAL_INFO = {
  name: 'NAAFIC SPECIALIST HOSPITAL',
  tagline: 'Specialized Medical & Diagnostic Centre',
  address: 'Ceelsacudi, Horseed, Abudwak, Somalia',
  phone: '+252 61 555 0123 / +252 61 777 0456',
  email: 'info@naafichospital.so',
  website: 'www.naafichospital.so',
  licenseNo: 'MOH-HS-2024-8892',
  logoPath: '/hospital-logo-color.png',
  brandPrimary: '#7A1638',
  brandNavy: '#0F2D59',
  brandSky: '#0284C7',
}

let cachedLogoDataUri: string | null = null
let logoFetchPromise: Promise<string> | null = null

/**
 * Returns an absolute origin URL for the hospital logo in browser contexts.
 */
export function resolveHospitalLogoUrl(customUrl?: string | null): string {
  const path = (customUrl && customUrl.trim()) ? customUrl.trim() : HOSPITAL_INFO.logoPath
  if (path.startsWith('data:') || path.startsWith('http://') || path.startsWith('https://')) {
    return path
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`
  }
  return path
}

/**
 * Loads and caches the NAAFIC Hospital logo as an inline Base64 data URI
 * so it ALWAYS renders crisply inside isolated print iframes and Print-to-PDF output.
 */
export async function getInlineHospitalLogoDataUri(customUrl?: string | null): Promise<string> {
  if (customUrl && customUrl.startsWith('data:')) return customUrl
  const isDefault = !customUrl || customUrl === HOSPITAL_INFO.logoPath || customUrl === '/naafic-logo.png'
  if (isDefault && cachedLogoDataUri) return cachedLogoDataUri

  if (typeof window === 'undefined') return HOSPITAL_INFO.logoPath

  const fetchAsDataUri = async (url: string): Promise<string> => {
    try {
      const absUrl = resolveHospitalLogoUrl(url)
      const resp = await fetch(absUrl, { cache: 'force-cache' })
      if (!resp.ok) return absUrl
      const blob = await resp.blob()
      return await new Promise<string>((resolve) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : absUrl)
        reader.onerror = () => resolve(absUrl)
        reader.readAsDataURL(blob)
      })
    } catch {
      return resolveHospitalLogoUrl(url)
    }
  }

  if (isDefault) {
    if (!logoFetchPromise) {
      logoFetchPromise = fetchAsDataUri(HOSPITAL_INFO.logoPath).then((uri) => {
        if (uri.startsWith('data:')) cachedLogoDataUri = uri
        return uri
      })
    }
    return logoFetchPromise
  }

  return fetchAsDataUri(customUrl)
}

/**
 * Generates a scannable QR Code image URL for NAAFIC document verification.
 */
export function generateVerificationQR(dataStr: string): string {
  const encoded = encodeURIComponent(dataStr || 'NAAFIC-OFFICIAL-VERIFIED')
  return `https://api.qrserver.com/v1/create-qr-code/?size=120x120&margin=2&data=${encoded}`
}

/**
 * Bulletproof isolated iframe printer used by ALL NAAFIC print modules.
 * - Embeds Base64 hospital logo & <base href> automatically
 * - Uses full-width off-screen iframe so card/grid layouts never collapse
 * - Waits for all images (logo + QR) and fonts before calling print() EXACTLY ONCE
 */
export async function printIsolatedHtml(
  rawHtml: string,
  iframeId = 'naafic-isolated-print-iframe',
  options?: { widthPx?: number; documentTitle?: string }
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false

  try {
    const inlineLogo = await getInlineHospitalLogoDataUri()
    const origin = window.location.origin

    let htmlContent = rawHtml
    // Inject <base href> so any remaining relative asset paths resolve cleanly
    if (!/<base\s/i.test(htmlContent) && /<head[^>]*>/i.test(htmlContent)) {
      htmlContent = htmlContent.replace(/<head([^>]*)>/i, `<head$1><base href="${origin}/">`)
    }
    // Replace relative hospital logo references with guaranteed inline Base64 data URI
    if (inlineLogo.startsWith('data:')) {
      htmlContent = htmlContent
        .replace(/src=["']\/hospital-logo-color\.png["']/gi, `src="${inlineLogo}"`)
        .replace(/src=["']\/naafic-logo\.png["']/gi, `src="${inlineLogo}"`)
        .replace(/src=["']\/hospital-logo\.png["']/gi, `src="${inlineLogo}"`)
    }

    return await new Promise<boolean>((resolve) => {
      const existing = document.getElementById(iframeId)
      if (existing) existing.remove()

      const iframe = document.createElement('iframe')
      iframe.id = iframeId
      iframe.setAttribute('aria-hidden', 'true')
      iframe.style.position = 'fixed'
      iframe.style.left = '-10000px'
      iframe.style.top = '0'
      iframe.style.width = `${options?.widthPx || 840}px`
      iframe.style.height = '1px'
      iframe.style.border = 'none'
      iframe.style.opacity = '0'
      iframe.style.pointerEvents = 'none'
      document.body.appendChild(iframe)

      const win = iframe.contentWindow
      const doc = win?.document || iframe.contentDocument

      if (!win || !doc) {
        const popup = window.open('', '_blank', 'width=860,height=920')
        if (!popup) {
          resolve(false)
          return
        }
        popup.document.open()
        popup.document.write(htmlContent)
        popup.document.close()
        setTimeout(() => {
          try {
            popup.focus()
            popup.print()
            resolve(true)
          } catch {
            resolve(false)
          }
        }, 500)
        return
      }

      doc.open()
      doc.write(htmlContent)
      doc.close()

      if (options?.documentTitle !== undefined) {
        doc.title = options.documentTitle
      }

      let printed = false
      const triggerPrint = () => {
        if (printed) return
        printed = true
        try {
          win.focus()
          win.print()
          resolve(true)
        } catch (err) {
          console.error('Isolated print execution error:', err)
          resolve(false)
        }
        // Clean up iframe safely after print dialog settles
        setTimeout(() => {
          const el = document.getElementById(iframeId)
          if (el) el.remove()
        }, 60000)
      }

      const waitForAssets = async () => {
        try {
          const imgs = Array.from(doc.querySelectorAll('img'))
          await Promise.all(
            imgs.map((img) => {
              if (img.complete && img.naturalWidth > 0) return Promise.resolve()
              return new Promise<void>((res) => {
                const done = () => res()
                img.addEventListener('load', done, { once: true })
                img.addEventListener('error', done, { once: true })
                setTimeout(done, 1200)
              })
            })
          )
          if ((doc as any).fonts?.ready) {
            await Promise.race([(doc as any).fonts.ready, new Promise((r) => setTimeout(r, 500))])
          }
        } catch {
          // Proceed even if a secondary external asset (like QR) times out
        }
        setTimeout(triggerPrint, 120)
      }

      waitForAssets()
      // Hard safety ceiling (fires only if waitForAssets stalls)
      setTimeout(triggerPrint, 1800)
    })
  } catch (err) {
    console.error('printIsolatedHtml error:', err)
    return false
  }
}

/**
 * Builds an executive NAAFIC Specialist Hospital A4/Letter printable HTML document.
 */
export function buildPrintableHtml(options: PrintDocumentOptions): string {
  const dateStr = options.date || new Date().toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
  const printedBy = options.printedBy || 'Hospital Staff'
  const qrPayload = options.qrData || `NAAFIC-DOC|${options.referenceNo}|${options.patientId || 'PAT'}|${dateStr}`
  const qrUrl = generateVerificationQR(qrPayload)
  const orientation = options.orientation || 'portrait'
  const paperSize = options.paperSize || 'A4'
  const logoSrc = resolveHospitalLogoUrl()

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${options.title} - ${options.referenceNo}</title>
  <style>
    @page {
      size: ${paperSize} ${orientation};
      margin: 10mm 12mm 12mm 12mm;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      font-size: 10.5pt;
      line-height: 1.45;
      color: #0f172a;
      background: #ffffff;
    }

    .font-mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }

    .print-document {
      width: 100%;
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
    }

    /* Executive Top Brand Ribbon */
    .brand-ribbon {
      height: 5px;
      width: 100%;
      background: linear-gradient(90deg, #7A1638 0%, #9F1239 45%, #0F2D59 100%);
      border-radius: 4px;
      margin-bottom: 12px;
    }

    /* Hospital Letterhead Header */
    .hospital-header {
      border-bottom: 2px solid #0F2D59;
      padding-bottom: 12px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
    }

    .hospital-brand {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .hospital-logo-wrap {
      width: 66px;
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

    .hospital-logo-img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
      display: block;
    }

    .hospital-info h1 {
      margin: 0;
      font-size: 15.5pt;
      font-weight: 900;
      color: #0F2D59;
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }

    .hospital-info .tagline {
      margin: 2px 0 0 0;
      font-size: 8.5pt;
      color: #7A1638;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .hospital-info p {
      margin: 2px 0 0 0;
      font-size: 8pt;
      color: #475569;
      font-weight: 500;
    }

    .header-doc-meta {
      text-align: right;
      flex-shrink: 0;
    }

    .doc-type-badge {
      display: inline-block;
      background: #FDF2F5;
      border: 1.5px solid #F3C6D3;
      color: #7A1638;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 8.5pt;
      font-weight: 900;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .doc-ref-no {
      margin-top: 5px;
      font-size: 9.5pt;
      font-weight: 800;
      color: #0F2D59;
    }

    .doc-date {
      font-size: 8pt;
      color: #64748b;
      margin-top: 2px;
    }

    /* Patient Metadata Bar */
    .patient-meta-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      background: #f8fafc;
      border: 1.5px solid #e2e8f0;
      border-left: 4px solid #7A1638;
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 16px;
    }

    .meta-box span.label {
      display: block;
      font-size: 7pt;
      text-transform: uppercase;
      font-weight: 800;
      color: #64748b;
      letter-spacing: 0.05em;
    }

    .meta-box span.val {
      display: block;
      font-size: 9.5pt;
      font-weight: 800;
      color: #0f172a;
      margin-top: 2px;
    }

    /* Cards & Containers */
    .print-card {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
      margin-bottom: 14px;
      page-break-inside: avoid;
      background: #ffffff;
    }

    .print-card-title {
      font-size: 9.5pt;
      font-weight: 900;
      color: #0F2D59;
      margin: 0 0 8px 0;
      padding-bottom: 6px;
      border-bottom: 1px solid #e2e8f0;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    /* Tables */
    table.print-table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0;
      page-break-inside: auto;
    }

    table.print-table thead {
      display: table-header-group;
    }

    table.print-table tr {
      page-break-inside: avoid;
      page-break-after: auto;
    }

    table.print-table th {
      background: #0F2D59;
      color: #ffffff;
      font-size: 8pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 7px 9px;
      text-align: left;
      border: 1px solid #0F2D59;
    }

    table.print-table td {
      padding: 7px 9px;
      border: 1px solid #e2e8f0;
      font-size: 9pt;
      color: #1e293b;
      vertical-align: top;
    }

    table.print-table tbody tr:nth-child(even) {
      background: #f8fafc;
    }

    .badge-normal { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 7.5pt; font-weight: 800; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
    .badge-high { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 7.5pt; font-weight: 800; background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
    .badge-low { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 7.5pt; font-weight: 800; background: #fffbeb; color: #b45309; border: 1px solid #fde68a; }

    /* Signatures Section */
    .signatures-section {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
      margin-top: 26px;
      padding-top: 12px;
      page-break-inside: avoid;
    }

    .sig-box {
      text-align: center;
      border-top: 1.5px solid #475569;
      padding-top: 6px;
    }

    .sig-box .title {
      display: block;
      font-size: 8.5pt;
      font-weight: 800;
      color: #0F2D59;
    }

    .sig-box .sub {
      display: block;
      font-size: 7.5pt;
      color: #64748b;
      margin-top: 2px;
    }

    /* Official Footer */
    .hospital-footer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1.5px dashed #cbd5e1;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 7.5pt;
      color: #64748b;
      page-break-inside: avoid;
    }

    .footer-qr {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .footer-qr img {
      width: 48px;
      height: 48px;
      border-radius: 6px;
      border: 1px solid #e2e8f0;
      padding: 2px;
      background: #ffffff;
    }

    .footer-text {
      text-align: right;
      line-height: 1.45;
    }

    @media screen {
      body {
        background: #f1f5f9;
        padding: 20px;
      }
      .print-document {
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.10);
        padding: 28px;
        border-radius: 12px;
      }
    }
  </style>
</head>
<body>
  <div class="print-document">
    <div class="brand-ribbon"></div>

    <!-- Header -->
    <div class="hospital-header">
      <div class="hospital-brand">
        <div class="hospital-logo-wrap">
          <img src="${logoSrc}" alt="${HOSPITAL_INFO.name}" class="hospital-logo-img" />
        </div>
        <div class="hospital-info">
          <h1>${HOSPITAL_INFO.name}</h1>
          <div class="tagline">${HOSPITAL_INFO.tagline}</div>
          <p>${HOSPITAL_INFO.address} &bull; Tel: ${HOSPITAL_INFO.phone}</p>
          <p>Email: ${HOSPITAL_INFO.email} &bull; MOH License: ${HOSPITAL_INFO.licenseNo}</p>
        </div>
      </div>
      <div class="header-doc-meta">
        <span class="doc-type-badge">${options.documentType || 'OFFICIAL RECORD'}</span>
        <div class="doc-ref-no font-mono">${options.referenceNo}</div>
        <div class="doc-date">${dateStr}</div>
      </div>
    </div>

    <!-- Patient / Order Metadata -->
    ${(options.patientName || options.patientId || options.doctorName || options.department) ? `
    <div class="patient-meta-grid">
      <div class="meta-box">
        <span class="label">Patient Name</span>
        <span class="val">${options.patientName || 'N/A'}</span>
      </div>
      <div class="meta-box">
        <span class="label">Patient ID / MRN</span>
        <span class="val font-mono">${options.patientId || 'N/A'}</span>
      </div>
      <div class="meta-box">
        <span class="label">Attending Doctor</span>
        <span class="val">${options.doctorName || 'Hospital Specialist'}</span>
      </div>
      <div class="meta-box">
        <span class="label">Department / Unit</span>
        <span class="val">${options.department || 'Clinical Services'}</span>
      </div>
    </div>
    ` : ''}

    <!-- Main Content Body -->
    <div class="print-content-body">
      ${options.contentHtml}
    </div>

    <!-- Signatures Section -->
    <div class="signatures-section">
      <div class="sig-box">
        <span class="title">Authorized Hospital Officer</span>
        <span class="sub">${printedBy}</span>
      </div>
      <div class="sig-box">
        <span class="title">Attending Specialist</span>
        <span class="sub">${options.doctorName || 'Medical Officer'}</span>
      </div>
      <div class="sig-box">
        <span class="title">Official Hospital Stamp</span>
        <span class="sub">${HOSPITAL_INFO.name}</span>
      </div>
    </div>

    <!-- Footer -->
    <div class="hospital-footer">
      <div class="footer-qr">
        <img src="${qrUrl}" alt="Verification QR Code" />
        <div>
          <strong style="color:#0F2D59;">Digitally Verified Medical Document</strong><br/>
          Ref: <span class="font-mono">${options.referenceNo}</span> &bull; License: ${HOSPITAL_INFO.licenseNo}
        </div>
      </div>
      <div class="footer-text">
        <div><strong>${HOSPITAL_INFO.name}</strong> &bull; ${HOSPITAL_INFO.website}</div>
        <div>Printed on ${dateStr} by ${printedBy} &bull; Confidential Medical Record</div>
      </div>
    </div>
  </div>
</body>
</html>`
}

/**
 * Builds an executive compact card-style Official Payment Receipt for Reception & Billing.
 */
export function buildPaymentReceiptCardHtml(data: PaymentReceiptCardData): string {
  const invNo = (data.invoiceNo || `INV-${Date.now().toString().slice(-6)}`).trim()
  const logoSrc = resolveHospitalLogoUrl()
  const rawDate = data.date ? new Date(data.date) : new Date()
  const validDate = isNaN(rawDate.getTime()) ? new Date() : rawDate
  const dateFormatted = validDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  const timeFormatted = validDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
  const amountNum = Number(data.amount || 0)
  const subtotalNum = Number(data.subtotal !== undefined ? data.subtotal : amountNum)
  const discountNum = Number(data.discount || 0)
  const statusStr = (data.status || 'PAID').toUpperCase()
  const isPaid = statusStr.includes('PAID') || statusStr === 'COMPLETED'
  const methodStr = data.paymentMethod || 'Cash'
  const qrUrl = generateVerificationQR(`NAAFIC-PAY|${invNo}|${data.patientId || 'PAT'}|$${amountNum.toFixed(2)}`)

  const lineItems = (data.items && data.items.length > 0)
    ? data.items
    : [{ label: data.serviceSummary || 'Hospital Clinical Service', amount: subtotalNum }]

  const rowsHtml = lineItems.map((it) => `
    <tr>
      <td class="item-label">${it.label}</td>
      <td class="item-amt font-mono">$${Number(it.amount || 0).toFixed(2)}</td>
    </tr>
  `).join('')

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Payment_Receipt_${invNo}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    @page { size: auto; margin: 8mm; }
    html, body {
      width: 100%; background: #ffffff; color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      font-size: 11px; line-height: 1.4;
      display: flex; align-items: flex-start; justify-content: center; padding: 12px;
    }
    .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    .card {
      width: 100%; max-width: 390px; background: #ffffff;
      border: 1.5px solid #cbd5e1; border-radius: 18px; overflow: hidden;
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.06); page-break-inside: avoid;
    }
    .top-bar { height: 5px; background: linear-gradient(90deg, #7A1638 0%, #9F1239 50%, #0F2D59 100%); }
    .body { padding: 18px 18px 16px; text-align: center; }
    .logo { height: 42px; max-width: 165px; object-fit: contain; display: block; margin: 0 auto 4px; }
    .hosp-name { font-size: 13.5px; font-weight: 900; color: #0F2D59; letter-spacing: 0.3px; text-transform: uppercase; }
    .hosp-sub { font-size: 8.5px; color: #64748b; font-weight: 600; margin-top: 1px; }
    .pill {
      display: inline-block; margin-top: 7px; padding: 3px 12px; border-radius: 999px;
      font-size: 9px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.7px;
      background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0;
    }
    .divider { border: none; border-top: 1.5px dashed #cbd5e1; margin: 11px 0; }
    .hero-box {
      background: #f8fafc; border: 1.5px solid #0F2D59; border-radius: 12px;
      padding: 10px 12px; margin-bottom: 11px;
    }
    .hero-label { font-size: 8.5px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 1px; }
    .hero-amount { font-size: 26px; font-weight: 900; color: #047857; margin: 2px 0; letter-spacing: 0.4px; }
    .hero-inv { font-size: 9.5px; font-weight: 800; color: #0F2D59; }
    .info-box {
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px;
      padding: 9px 11px; text-align: left; margin-bottom: 10px;
    }
    .info-row { display: flex; justify-content: space-between; gap: 8px; padding: 3.5px 0; border-bottom: 1px dotted #e2e8f0; font-size: 10.5px; }
    .info-row:last-child { border-bottom: none; }
    .info-k { font-size: 9px; font-weight: 800; color: #64748b; text-transform: uppercase; }
    .info-v { font-weight: 700; color: #0f172a; text-align: right; }
    .items-tbl { width: 100%; border-collapse: collapse; margin-bottom: 8px; text-align: left; }
    .items-tbl th { font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #64748b; border-bottom: 1.5px solid #cbd5e1; padding: 4px 2px; }
    .items-tbl th:last-child { text-align: right; }
    .item-label { padding: 5px 2px; font-size: 10px; color: #1e293b; border-bottom: 1px dotted #e2e8f0; }
    .item-amt { padding: 5px 2px; font-size: 10.5px; font-weight: 800; color: #0f172a; text-align: right; border-bottom: 1px dotted #e2e8f0; }
    .total-bar {
      display: flex; justify-content: space-between; align-items: center;
      background: #0F2D59; color: #ffffff; border-radius: 10px; padding: 8px 12px;
      font-size: 11.5px; font-weight: 900; margin-top: 6px;
    }
    .footer-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; text-align: left; margin-top: 10px; }
    .qr-img { width: 52px; height: 52px; border: 1px solid #e2e8f0; border-radius: 8px; padding: 2px; background: #fff; flex-shrink: 0; }
    .footer-meta { font-size: 8.5px; color: #475569; line-height: 1.4; }
    .footer-meta strong { color: #0F2D59; font-weight: 800; }
  </style>
</head>
<body>
  <div class="card">
    <div class="top-bar"></div>
    <div class="body">
      <img src="${logoSrc}" alt="${HOSPITAL_INFO.name}" class="logo" />
      <div class="hosp-name">${HOSPITAL_INFO.name}</div>
      <div class="hosp-sub">${HOSPITAL_INFO.tagline}</div>
      <div class="pill">Official Payment Receipt</div>

      <hr class="divider" />

      <div class="hero-box">
        <div class="hero-label">${isPaid ? 'Amount Paid' : 'Amount Due'}</div>
        <div class="hero-amount font-mono">$${amountNum.toFixed(2)}</div>
        <div class="hero-inv font-mono">${invNo} &bull; ${statusStr} (${methodStr})</div>
      </div>

      <div class="info-box">
        <div class="info-row"><span class="info-k">Patient</span><span class="info-v">${data.patientName || 'Hospital Patient'}</span></div>
        ${data.patientId ? `<div class="info-row"><span class="info-k">Patient ID</span><span class="info-v font-mono">#${String(data.patientId).replace(/^#/, '')}</span></div>` : ''}
        ${data.doctorName ? `<div class="info-row"><span class="info-k">Doctor</span><span class="info-v">${data.doctorName}</span></div>` : ''}
        ${data.department ? `<div class="info-row"><span class="info-k">Department</span><span class="info-v">${data.department}</span></div>` : ''}
        <div class="info-row"><span class="info-k">Date &amp; Time</span><span class="info-v font-mono">${dateFormatted} ${timeFormatted}</span></div>
        ${data.cashierName ? `<div class="info-row"><span class="info-k">Cashier</span><span class="info-v">${data.cashierName}</span></div>` : ''}
      </div>

      <table class="items-tbl">
        <thead><tr><th>Service Description</th><th>Amount</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      ${discountNum > 0 ? `<div class="info-row" style="padding:2px 4px; color:#b91c1c;"><span class="info-k" style="color:#b91c1c;">Discount</span><span class="info-v font-mono">-$${discountNum.toFixed(2)}</span></div>` : ''}

      <div class="total-bar">
        <span>TOTAL ${isPaid ? 'PAID' : 'DUE'} (USD)</span>
        <span class="font-mono">$${amountNum.toFixed(2)}</span>
      </div>

      <hr class="divider" />

      <div class="footer-row">
        <img src="${qrUrl}" alt="Verification QR" class="qr-img" />
        <div class="footer-meta">
          <strong>${HOSPITAL_INFO.name}</strong><br/>
          ${HOSPITAL_INFO.address}<br/>
          Tel: <strong>${HOSPITAL_INFO.phone}</strong><br/>
          Lic: <span class="font-mono">${HOSPITAL_INFO.licenseNo}</span> &bull; Verified Receipt
        </div>
      </div>
    </div>
  </div>
</body>
</html>`
}

/**
 * Prints an executive Official Payment Receipt card cleanly via isolated iframe.
 */
export function printPaymentReceiptPure(data: PaymentReceiptCardData): Promise<boolean> {
  const html = buildPaymentReceiptCardHtml(data)
  return printIsolatedHtml(html, 'naafic-payment-receipt-iframe', { widthPx: 440 })
}

/**
 * Executes high-fidelity A4/Letter printing via the shared isolated iframe engine.
 */
export function executeUniversalPrint(options: PrintDocumentOptions): Promise<boolean> {
  const fullHtml = buildPrintableHtml(options)
  return printIsolatedHtml(fullHtml, 'naafic-universal-print-iframe', {
    widthPx: options.orientation === 'landscape' ? 1050 : 840,
  })
}
