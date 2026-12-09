import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6 font-sans">
      <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-xl border border-slate-100 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-sky-50 text-[#0091EA] flex items-center justify-center text-2xl mx-auto font-black">
          🔍
        </div>
        <h2 className="text-xl font-black text-slate-900">404 - Page Not Found</h2>
        <p className="text-xs text-slate-500 font-medium">
          The requested page could not be located in the hospital system.
        </p>
        <div className="pt-2">
          <Link
            href="/login"
            className="inline-block px-6 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0081d0] text-white font-bold text-xs shadow-md transition-all"
          >
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  )
}
