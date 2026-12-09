export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import { POST as purchasesPOST } from '../route'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const syntheticReq = new NextRequest(req.url, {
      method: 'POST',
      body: JSON.stringify({ ...body, action: 'approve_receive' }),
      headers: req.headers
    })
    return purchasesPOST(syntheticReq)
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Server error' }, { status: 500 })
  }
}
