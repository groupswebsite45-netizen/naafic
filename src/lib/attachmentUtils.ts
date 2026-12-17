// Shared helpers for Laboratory & Radiology image/PDF attachments

export function parseAttachmentUrls(raw: unknown): string[] {
  if (!raw) return []

  const extractUrl = (item: unknown): string => {
    if (typeof item === 'string') return item.trim()
    if (item && typeof item === 'object' && 'url' in (item as any) && typeof (item as any).url === 'string') {
      return (item as any).url.trim()
    }
    return ''
  }

  let items: string[] = []

  if (Array.isArray(raw)) {
    items = raw.map(extractUrl)
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return []

    if (trimmed.startsWith('[') || trimmed.startsWith('{') || trimmed.startsWith('"')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) {
          items = parsed.map(extractUrl)
        } else {
          const single = extractUrl(parsed)
          if (single) items = [single]
        }
      } catch {
        items = [trimmed]
      }
    } else {
      items = [trimmed]
    }
  } else {
    const single = extractUrl(raw)
    if (single) items = [single]
  }

  // Filter out empty strings and deduplicate while preserving order
  const seen = new Set<string>()
  const result: string[] = []
  for (const url of items) {
    if (!url || url === 'null' || url === 'undefined') continue
    if (seen.has(url)) continue
    seen.add(url)
    result.push(url)
  }
  return result
}

export function isPdfAttachment(url: string): boolean {
  if (!url) return false
  const lower = url.toLowerCase()
  return lower.startsWith('data:application/pdf') || lower.endsWith('.pdf')
}

export function isSampleStockUrl(url: string): boolean {
  if (!url) return false
  return url.includes('images.unsplash.com/photo-')
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Failed to read file as Data URL'))
      }
    }
    reader.onerror = () => reject(reader.error || new Error('FileReader error'))
    reader.readAsDataURL(file)
  })
}

/**
 * Compresses large image files (JPG/PNG/WEBP/camera photos) via HTML Canvas
 * so uploads stay fast (~80-250KB) and never fail with 413 Payload Too Large.
 * PDFs and non-image files are returned as standard Data URLs.
 */
export async function compressImageFileToDataUrl(
  file: File,
  maxDimension = 1400,
  quality = 0.82
): Promise<string> {
  const isImage =
    file.type.startsWith('image/') &&
    !file.type.includes('svg') &&
    !file.type.includes('gif')

  const rawDataUrl = await readFileAsDataUrl(file)

  if (!isImage || typeof window === 'undefined' || typeof document === 'undefined') {
    return rawDataUrl
  }

  // Already small (< 220KB base64) — keep original crisp bytes
  if (rawDataUrl.length < 220_000) {
    return rawDataUrl
  }

  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        let { width, height } = img
        if (width <= 0 || height <= 0) {
          resolve(rawDataUrl)
          return
        }

        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width)
            width = maxDimension
          } else {
            width = Math.round((width * maxDimension) / height)
            height = maxDimension
          }
        }

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(rawDataUrl)
          return
        }

        // White background in case of transparent PNGs
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, width, height)
        ctx.drawImage(img, 0, 0, width, height)

        const compressed = canvas.toDataURL('image/jpeg', quality)
        // Use compressed version if it actually saved space
        resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl)
      } catch {
        resolve(rawDataUrl)
      }
    }
    img.onerror = () => resolve(rawDataUrl)
    img.src = rawDataUrl
  })
}

/**
 * Strips bulky base64 attachment strings before sending over localStorage / BroadcastChannel / SSE
 * so realtime notifications never fail with QuotaExceededError or HTTP 413.
 * Receiving portals immediately fetch the complete record (with full attachments) from MySQL.
 */
export function stripLargeAttachmentsForRealtime<T extends Record<string, any>>(record: T): T {
  if (!record || typeof record !== 'object') return record
  const copy: Record<string, any> = { ...record }
  const att = copy.attachment_url ?? copy.attachmentUrl
  if (typeof att === 'string' && att.length > 2048) {
    copy.has_attachment = true
    delete copy.attachment_url
    delete copy.attachmentUrl
  }
  return copy as T
}
