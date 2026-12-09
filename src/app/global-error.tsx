'use client'

import { useEffect } from 'react'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Global application error:', error)
  }, [error])

  return (
    <html>
      <body className="min-h-screen flex items-center justify-center bg-slate-50 p-6 font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-xl border border-slate-100 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center text-2xl mx-auto font-black">
            🏥
          </div>
          <h2 className="text-xl font-black text-slate-900">Hospital Management System</h2>
          <p className="text-xs text-slate-500 font-medium">
            {error?.message || 'A global error occurred.'}
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              onClick={() => reset()}
              className="px-5 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0081d0] text-white font-bold text-xs shadow-md cursor-pointer"
            >
              Try Again
            </button>
            <button
              onClick={() => window.location.href = '/login'}
              className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
            >
              Back to Login
            </button>
          </div>
        </div>
      </body>
    </html>
  )
}
