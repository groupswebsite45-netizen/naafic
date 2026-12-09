export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import { promises as fs } from 'fs'
import path from 'path'
import { requireAdmin } from '@/lib/auth'

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf'
]

export async function POST(req: Request) {
  try {
    const user = await requireAdmin(req)
    const formData = await req.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ detail: 'No file provided' }, { status: 400 })
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json({
        detail: 'Invalid file type. Allowed formats: PNG, JPG, WEBP, PDF.'
      }, { status: 400 })
    }

    // Limit size to 10MB
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ detail: 'File size exceeds maximum allowed limit (10MB).' }, { status: 400 })
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'expenses')
    await fs.mkdir(uploadDir, { recursive: true })

    const ext = path.extname(file.name) || (file.type === 'application/pdf' ? '.pdf' : '.jpg')
    const sanitizedOriginal = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 50)
    const cleanFilename = `expense_${user.id}_${Date.now()}_${sanitizedOriginal}`
    const filePath = path.join(uploadDir, cleanFilename)

    await fs.writeFile(filePath, buffer)

    const fileUrl = `/uploads/expenses/${cleanFilename}`

    return NextResponse.json({
      url: fileUrl,
      filename: file.name,
      message: 'Attachment uploaded successfully'
    }, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Expense upload error:', err)
    return NextResponse.json({ detail: err.message || 'Upload failed' }, { status: 500 })
  }
}
