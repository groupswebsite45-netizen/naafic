export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { endpoint, keys } = body

    if (!endpoint || !keys) {
      return NextResponse.json({ detail: 'Invalid subscription payload' }, { status: 400 })
    }

    const existing = await prisma.pushSubscription.findUnique({
      where: { endpoint }
    })

    if (!existing) {
      await prisma.pushSubscription.create({
        data: {
          endpoint,
          p256dh: keys.p256dh || '',
          auth: keys.auth || ''
        }
      })
    }

    const total = await prisma.pushSubscription.count()
    return NextResponse.json({ status: 'subscribed', total }, { status: 201 })
  } catch (err: any) {
    console.error('Push subscribe error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
