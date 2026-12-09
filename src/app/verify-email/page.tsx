'use client'

import React, { useEffect, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'

function VerifyEmailContent() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token')
  const email = searchParams.get('email')

  const [loading, setLoading] = useState(true)
  const [success, setSuccess] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (!token || !email) {
      setLoading(false)
      setErrorMsg('Invalid or missing verification parameters.')
      return
    }

    async function doVerify() {
      try {
        const res = await fetch(`/api/v1/auth/verify-email/confirm-link?token=${encodeURIComponent(token!)}&email=${encodeURIComponent(email!)}`)
        const data = await res.json()

        if (res.ok && data.verified) {
          setSuccess(true)
        } else {
          setErrorMsg(data.detail || 'Verification link is invalid or expired.')
        }
      } catch (err: any) {
        setErrorMsg('Network error verifying link.')
      } finally {
        setLoading(false)
      }
    }

    doVerify()
  }, [token, email])

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl text-center space-y-5 border border-slate-100">
        <div className="w-16 h-16 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center mx-auto text-2xl font-black">
          🏥
        </div>

        <h1 className="text-xl font-black text-slate-900">Hospital Management System</h1>

        {loading && (
          <div className="py-6 space-y-3">
            <div className="w-8 h-8 border-4 border-sky-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
            <p className="text-sm font-bold text-slate-600">Verifying Gmail mailbox ownership...</p>
          </div>
        )}

        {!loading && success && (
          <div className="py-4 space-y-4">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto text-3xl font-extrabold">
              ✓
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-emerald-950">🟢 Gmail Address Verified!</h2>
              <p className="text-xs font-semibold text-slate-600">
                Ownership of <strong>{email}</strong> has been confirmed.
              </p>
            </div>
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs font-bold text-emerald-900">
              You can now return to the hospital portal to complete account setup.
            </div>
          </div>
        )}

        {!loading && !success && (
          <div className="py-4 space-y-4">
            <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto text-3xl font-extrabold">
              ✕
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-rose-950">Verification Failed</h2>
              <p className="text-xs font-semibold text-rose-700">{errorMsg}</p>
            </div>
            <p className="text-xs text-slate-500 font-medium">
              Please ask the hospital administrator to send a new verification link.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">Loading...</div>}>
      <VerifyEmailContent />
    </Suspense>
  )
}
