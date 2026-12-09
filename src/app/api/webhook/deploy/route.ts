export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { spawn } from 'child_process'
import path from 'path'

const WEBHOOK_SECRET = process.env.GITHUB_WEBHOOK_SECRET || 'SomaliAmerican2026SecOps!'

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text()
    const signature = req.headers.get('x-hub-signature-256') || ''
    const secretParam = req.nextUrl.searchParams.get('secret')

    let isAuthorized = false

    if (secretParam && secretParam === WEBHOOK_SECRET) {
      isAuthorized = true
    } else if (signature) {
      const hmac = crypto.createHmac('sha256', WEBHOOK_SECRET)
      const digest = 'sha256=' + hmac.update(rawBody).digest('hex')
      if (crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(digest))) {
        isAuthorized = true
      }
    }

    if (!isAuthorized) {
      return NextResponse.json({ error: 'Unauthorized webhook request' }, { status: 403 })
    }

    const payload = JSON.parse(rawBody || '{}')

    // Handle GitHub ping event
    if (payload.zen) {
      return NextResponse.json({ status: 'pong', zen: payload.zen })
    }

    // Only proceed on pushes to main
    if (payload.ref && payload.ref !== 'refs/heads/main') {
      return NextResponse.json({ status: 'ignored', ref: payload.ref, reason: 'Not main branch' })
    }

    // Trigger update script asynchronously in background
    const scriptPath = path.resolve(process.cwd(), 'deploy_update.sh')
    const child = spawn('bash', [scriptPath], {
      detached: true,
      stdio: 'ignore',
      env: {
        ...process.env,
        PATH: `/home/user/.local/node/bin:/usr/local/bin:/usr/bin:/bin:${process.env.PATH}`,
        PM2_HOME: '/home/user/web/somaliamerican.somroyaltech.com/private/.pm2'
      }
    })
    child.unref()

    return NextResponse.json({
      success: true,
      message: 'Webhook received! Automatic build and deployment started in background.',
      commit: payload.after || payload.head_commit?.id || 'latest',
      timestamp: new Date().toISOString()
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  return NextResponse.json({
    status: 'online',
    endpoint: '/api/webhook/deploy',
    usage: 'Configure this endpoint in GitHub Repo Settings -> Webhooks'
  })
}
