import { redirect } from 'next/navigation'

export default function PharmacyReportsRedirectPage() {
  redirect('/pharmacy/dashboard?tab=reports')
}
