export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateNonNumericText } from '@/lib/validation'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const skip = parseInt(searchParams.get('skip') || '0', 10)
    const limit = parseInt(searchParams.get('limit') || '500', 10)

    const notices = await prisma.notice.findMany({
      skip,
      take: limit,
      orderBy: { id: 'desc' }
    })

    return NextResponse.json(notices)
  } catch (err: any) {
    console.error('List notices error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { title, notice_type, type, content, date_stamp, date } = body

    const titleRes = validateNonNumericText(title, 'Notice title', 3, 150, true)
    if (!titleRes.valid) {
      return NextResponse.json({ detail: titleRes.error }, { status: 400 })
    }
    const contentRes = validateNonNumericText(content, 'Notice content', 3, 1000, true)
    if (!contentRes.valid) {
      return NextResponse.json({ detail: contentRes.error }, { status: 400 })
    }

    const dateStamp = date_stamp || date || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

    const newNotice = await prisma.notice.create({
      data: {
        title: titleRes.value,
        notice_type: notice_type || type || 'Event',
        content: contentRes.value,
        date_stamp: dateStamp
      }
    })

    return NextResponse.json(newNotice, { status: 201 })
  } catch (err: any) {
    console.error('Create notice error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
