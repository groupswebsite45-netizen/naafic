export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import { promises as fs } from 'fs'
import path from 'path'
import { getCurrentUser } from '@/lib/auth'

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 })
    }

    const formData = await req.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ detail: 'No file provided' }, { status: 400 })
    }

    // Validate mime type
    if (!file.type.startsWith('image/')) {
      return NextResponse.json({ detail: 'Only image files are allowed' }, { status: 400 })
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    const uploadDir = path.join(process.cwd(), 'public', 'uploads')
    await fs.mkdir(uploadDir, { recursive: true })

    const ext = path.extname(file.name) || '.jpg'
    const cleanFilename = `avatar_${user.id}_${Date.now()}${ext}`
    const filePath = path.join(uploadDir, cleanFilename)

    await fs.writeFile(filePath, buffer)

    const fileUrl = `/uploads/${cleanFilename}`

    return NextResponse.json({
      url: fileUrl,
      filename: cleanFilename,
      message: 'Image uploaded successfully'
    })
  } catch (err: any) {
    console.error('Upload error:', err)
    return NextResponse.json({ detail: err.message || 'Upload failed' }, { status: 500 })
  }
}
