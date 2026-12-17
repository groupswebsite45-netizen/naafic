import nodemailer from 'nodemailer'
import crypto from 'crypto'

export function generateVerificationCode(): string {
  return crypto.randomInt(100000, 1000000).toString()
}

export function hashVerificationCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex')
}

/**
 * Universal email dispatcher:
 * 1. Checks Resend API key first (production standard via direct REST API)
 * 2. Falls back to SMTP if configured
 * 3. Falls back to development console logging if neither is present
 */
async function sendHospitalEmail({
  to,
  subject,
  html
}: {
  to: string
  subject: string
  html: string
}): Promise<{ success: boolean; message: string }> {
  const resendApiKey = process.env.RESEND_API_KEY?.trim()
  const defaultSender = 'NAAFIC Specialist Hospital <onboarding@resend.dev>'
  const mailFrom = process.env.MAIL_FROM?.trim() || defaultSender

  // 1. Primary: Resend API via native HTTP
  if (resendApiKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: mailFrom,
          to: [to],
          subject,
          html
        })
      })

      const resData = await response.json().catch(() => ({}))

      if (!response.ok || resData.error) {
        console.error('Resend API Error:', resData.error || resData)
        throw new Error(resData.error?.message || resData.message || 'Failed to dispatch email through Resend.')
      }

      console.log(`[Resend] Successfully dispatched email to ${to} (ID: ${resData.id})`)
      return { success: true, message: `Email delivered to ${to} via Resend.` }
    } catch (err: any) {
      console.error('Resend delivery failed:', err)
      // If Resend failed with domain or rate limit error, try SMTP fallback before failing
      const smtp = createSmtpTransporter()
      if (smtp) {
        try {
          const fromName = process.env.MAIL_FROM_NAME || 'NAAFIC Specialist Hospital'
          const fromAddress = process.env.MAIL_FROM_ADDRESS || process.env.MAIL_USERNAME || 'noreply@hospital.com'
          await smtp.sendMail({
            from: `"${fromName}" <${fromAddress}>`,
            to,
            subject,
            html
          })
          return { success: true, message: `Email delivered via fallback SMTP.` }
        } catch (smtpErr: any) {
          console.error('Fallback SMTP also failed:', smtpErr)
        }
      }
      return { success: false, message: err.message || 'Failed to deliver email through Resend.' }
    }
  }

  // 2. Secondary: SMTP Transporter
  const transporter = createSmtpTransporter()
  if (transporter) {
    try {
      const fromName = process.env.MAIL_FROM_NAME || 'NAAFIC Specialist Hospital'
      const fromAddress = process.env.MAIL_FROM_ADDRESS || process.env.MAIL_USERNAME || 'noreply@hospital.com'
      await transporter.sendMail({
        from: `"${fromName}" <${fromAddress}>`,
        to,
        subject,
        html
      })
      return { success: true, message: 'Email sent successfully via SMTP.' }
    } catch (err: any) {
      console.error('SMTP Mail Error:', err)
      return { success: false, message: `Failed to send email: ${err.message}` }
    }
  }

  // 3. Dev Fallback: Console Logging
  console.log('\n======================================================')
  console.log('📧 EMAIL DISPATCH (DEV CONSOLE LOG - NO RESEND / SMTP CONFIGURED)')
  console.log(`To: ${to}`)
  console.log(`Subject: ${subject}`)
  console.log('======================================================\n')
  return { success: true, message: 'Email logged to dev console.' }
}

function createSmtpTransporter() {
  const user = process.env.MAIL_USERNAME?.trim()
  const rawPass = process.env.MAIL_PASSWORD?.trim()

  if (!user || !rawPass) {
    return null
  }

  const pass = rawPass.replace(/\s+/g, '')
  const host = process.env.MAIL_HOST || 'smtp.gmail.com'
  const port = parseInt(process.env.MAIL_PORT || '587', 10)
  const encryption = process.env.MAIL_ENCRYPTION || 'tls'

  if (user.endsWith('@gmail.com') || host.includes('gmail')) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass }
    })
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465 || encryption === 'ssl',
    auth: { user, pass },
    tls: { rejectUnauthorized: false }
  })
}

/**
 * Send Password Reset 6-Digit OTP Verification Email
 */
export async function sendPasswordResetOtpEmail(
  toEmail: string,
  code: string,
  recipientName?: string
): Promise<{ success: boolean; message: string }> {
  const displayName = recipientName || toEmail.split('@')[0]
  const subject = 'Password Reset Verification Code - NAAFIC Specialist Hospital'

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${subject}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px 12px; color: #1e293b; }
        .wrapper { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08); }
        .header { background: linear-gradient(135deg, #00205B 0%, #003B94 50%, #0052CC 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
        .hospital-title { font-size: 20px; font-weight: 900; letter-spacing: 0.5px; text-transform: uppercase; margin: 8px 0 2px 0; }
        .hospital-sub { font-size: 11px; font-weight: 700; color: #38bdf8; letter-spacing: 1px; text-transform: uppercase; }
        .content { padding: 32px 28px; background: #ffffff; }
        .greeting { font-size: 17px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
        .body-p { font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 20px 0; }
        .otp-container { background: linear-gradient(135deg, #06101E 0%, #0A1E3C 100%); border-radius: 16px; padding: 24px 16px; margin: 24px 0; border: 1px solid #1e3a8a; text-align: center; box-shadow: inset 0 2px 8px rgba(0,0,0,0.3); }
        .otp-label { font-size: 11px; font-weight: 800; letter-spacing: 2px; color: #38bdf8; text-transform: uppercase; margin-bottom: 10px; }
        .otp-digits { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 42px; font-weight: 900; letter-spacing: 12px; color: #ffffff; text-shadow: 0 2px 10px rgba(56, 189, 248, 0.4); }
        .expiry-badge { display: inline-block; background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; padding: 6px 16px; border-radius: 9999px; font-size: 12px; font-weight: 700; margin-top: 14px; }
        .security-card { background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #0052cc; border-radius: 10px; padding: 14px 16px; margin: 24px 0 0 0; font-size: 12.5px; color: #64748b; line-height: 1.5; }
        .security-card strong { color: #0f172a; }
        .signoff { margin-top: 24px; font-size: 13px; color: #475569; line-height: 1.5; }
        .footer { background: #f8fafc; padding: 20px 24px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #f1f5f9; line-height: 1.5; }
      </style>
    </head>
    <body>
      <div class="wrapper">
        <!-- Header -->
        <div class="header">
          <div style="font-size: 32px; line-height: 1;">🏥</div>
          <div class="hospital-title">NAAFIC SPECIALIST HOSPITAL</div>
          <div class="hospital-sub">Password Reset Verification</div>
        </div>

        <!-- Content -->
        <div class="content">
          <div class="greeting">Hello ${displayName},</div>
          <p class="body-p">
            We received a request to reset your password for your <strong>NAAFIC Specialist Hospital</strong> account.
          </p>
          <p class="body-p">
            Your 6-digit verification code is:
          </p>

          <!-- 6-digit OTP Box -->
          <div class="otp-container">
            <div class="otp-label">Security Verification Code</div>
            <div class="otp-digits">${code}</div>
            <div>
              <span class="expiry-badge">⏱️ This verification code will expire in 10 minutes</span>
            </div>
          </div>

          <!-- Security Notice -->
          <div class="security-card">
            <strong>Security Notice:</strong> If you did not request a password reset, please ignore this email and do not share this verification code with anyone. For your security, NAAFIC Specialist Hospital will never ask you to send your verification code or password to anyone.
          </div>

          <div class="signoff">
            Regards,<br />
            <strong>NAAFIC Specialist Hospital</strong><br />
            Hospital Management System
          </div>
        </div>

        <!-- Footer -->
        <div class="footer">
          &copy; ${new Date().getFullYear()} NAAFIC Specialist Hospital. All rights reserved.<br />
          Enterprise EMR &bull; Confidential Clinical Operations
        </div>
      </div>
    </body>
    </html>
  `

  return await sendHospitalEmail({
    to: toEmail,
    subject,
    html: htmlContent
  })
}

/**
 * Send Email Verification Code Email
 */
export async function sendVerificationEmail(toEmail: string, code: string): Promise<{ success: boolean; message: string }> {
  const subject = `Your Verification Code: ${code} - NAAFIC Specialist Hospital`
  const htmlContent = `
    <div style="font-family: Arial, sans-serif; padding: 24px; background: #f8fafc; border-radius: 16px; border: 1px solid #e2e8f0; max-width: 500px; margin: 0 auto;">
      <h2 style="color: #003B94; margin-bottom: 8px;">NAAFIC Specialist Hospital</h2>
      <p style="color: #475569;">Your 6-digit verification code is:</p>
      <div style="font-size: 36px; font-weight: 900; letter-spacing: 8px; color: #0052CC; padding: 16px 0;">${code}</div>
      <p style="color: #64748b; font-size: 13px;">This code is valid for 10 minutes. If you did not request this, please ignore this email.</p>
    </div>
  `

  return await sendHospitalEmail({
    to: toEmail,
    subject,
    html: htmlContent
  })
}

/**
 * Send Email Verification Link Email
 */
export async function sendVerificationLinkEmail(toEmail: string, verificationUrl: string): Promise<{ success: boolean; message: string }> {
  const subject = 'Verify Your Email Address - NAAFIC Specialist Hospital'
  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; }
        .container { max-width: 540px; margin: 0 auto; background: #ffffff; border-radius: 20px; padding: 36px; border: 1px solid #e2e8f0; box-shadow: 0 8px 24px rgba(0,0,0,0.05); }
        .header { text-align: center; padding-bottom: 20px; border-bottom: 2px solid #0052cc; }
        .logo { font-size: 20px; font-weight: 800; color: #003B94; }
        .title { font-size: 18px; font-weight: 700; color: #0f172a; margin-top: 24px; text-align: center; }
        .body-text { font-size: 14px; color: #475569; line-height: 1.6; margin-top: 14px; text-align: center; }
        .btn-container { text-align: center; margin: 28px 0; }
        .btn { display: inline-block; background: #0052cc; color: #ffffff !important; font-weight: 800; text-decoration: none; padding: 15px 36px; border-radius: 14px; font-size: 15px; box-shadow: 0 4px 14px rgba(0,82,204,0.35); }
        .footer { text-align: center; font-size: 12px; color: #94a3b8; margin-top: 32px; border-top: 1px solid #f1f5f9; padding-top: 18px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <div class="logo">🏥 NAAFIC SPECIALIST HOSPITAL</div>
        </div>
        <div class="title">Verify Your Email Address</div>
        <p class="body-text">
          An administrator has initiated account registration for <strong>${toEmail}</strong>. Please click the secure button below to confirm ownership of this email address:
        </p>
        <div class="btn-container">
          <a href="${verificationUrl}" target="_blank" class="btn">📩 Verify My Email Address</a>
        </div>
        <p class="body-text" style="font-size: 12px; color: #64748b;">
          This link is valid for 15 minutes. If you did not request this, please ignore this email.
        </p>
        <div class="footer">
          &copy; ${new Date().getFullYear()} NAAFIC Specialist Hospital. All rights reserved.
        </div>
      </div>
    </body>
    </html>
  `

  return await sendHospitalEmail({
    to: toEmail,
    subject,
    html: htmlContent
  })
}

export interface PasswordSetupWelcomeEmailPayload {
  fullName: string
  email: string
  role: string
  specialization?: string
  phone?: string
  status?: string
  passwordSetupUrl: string
}

/**
 * Send Professional Welcome Email with Secure One-Time Password Setup Link
 */
export async function sendPasswordSetupWelcomeEmail(payload: PasswordSetupWelcomeEmailPayload): Promise<{ success: boolean; message: string }> {
  const subject = `Set Your Hospital Management System Password - ${payload.fullName}`
  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; }
        .container { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 20px; padding: 36px; border: 1px solid #e2e8f0; box-shadow: 0 10px 25px rgba(0,0,0,0.06); }
        .header { text-align: center; padding-bottom: 24px; border-bottom: 2px solid #0052cc; }
        .logo { font-size: 20px; font-weight: 800; color: #003B94; }
        .greeting { font-size: 18px; font-weight: 700; color: #0f172a; margin-top: 24px; }
        .body-text { font-size: 14px; color: #475569; line-height: 1.6; margin-top: 10px; }
        .details-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 20px; margin: 24px 0; }
        .detail-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px dashed #e2e8f0; font-size: 13px; }
        .detail-row:last-child { border-bottom: none; }
        .detail-label { color: #64748b; font-weight: 600; }
        .detail-val { color: #0f172a; font-weight: 700; text-align: right; }
        .btn-container { text-align: center; margin-top: 28px; }
        .btn { display: inline-block; background: #0052cc; color: #ffffff !important; font-weight: 800; text-decoration: none; padding: 15px 36px; border-radius: 14px; font-size: 15px; box-shadow: 0 4px 14px rgba(0,82,204,0.35); }
        .notice { font-size: 12px; color: #d97706; background: #fef3c7; border: 1px solid #fde68a; border-radius: 10px; padding: 12px; margin-top: 20px; text-align: center; font-weight: 600; }
        .footer { text-align: center; font-size: 12px; color: #94a3b8; margin-top: 32px; border-top: 1px solid #f1f5f9; padding-top: 20px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <div class="logo">🏥 NAAFIC SPECIALIST HOSPITAL</div>
        </div>
        <div class="greeting">Welcome, ${payload.fullName}!</div>
        <p class="body-text">
          Your official hospital management system account has been created and verified.
        </p>

        <div class="details-card">
          <div style="font-size: 12px; font-weight: 800; color: #003B94; text-transform: uppercase; margin-bottom: 12px; letter-spacing: 0.5px;">Account Information</div>
          <div class="detail-row"><span class="detail-label">Full Name:</span><span class="detail-val">${payload.fullName}</span></div>
          <div class="detail-row"><span class="detail-label">Login Email:</span><span class="detail-val">${payload.email}</span></div>
          <div class="detail-row"><span class="detail-label">Assigned Role:</span><span class="detail-val">${payload.role}</span></div>
          ${payload.specialization ? `<div class="detail-row"><span class="detail-label">Specialization:</span><span class="detail-val">${payload.specialization}</span></div>` : ''}
          <div class="detail-row"><span class="detail-label">Phone Number:</span><span class="detail-val">${payload.phone || 'N/A'}</span></div>
          <div class="detail-row"><span class="detail-label">Account Status:</span><span class="detail-val" style="color: #16a34a;">${payload.status || 'Active'}</span></div>
        </div>

        <div class="btn-container">
          <a href="${payload.passwordSetupUrl}" target="_blank" class="btn">🔐 Set Your Permanent HMS Password &rarr;</a>
        </div>

        <div class="notice">
          ⚠️ Security Notice: For your privacy and security, passwords are not sent via email. Please click the link above to set your password.
        </div>

        <div class="footer">
          &copy; ${new Date().getFullYear()} NAAFIC Specialist Hospital &bull; Confidential & Secure
        </div>
      </div>
    </body>
    </html>
  `

  return await sendHospitalEmail({
    to: payload.email,
    subject,
    html: htmlContent
  })
}
