'use client'

import React from 'react'
import Link from 'next/link'
import {
  MapPin,
  PhoneCall,
  Mail,
  Globe,
  ShieldCheck,
  ArrowUpRight,
  Siren,
  LogIn,
} from 'lucide-react'
import { PublicHospitalData } from './types'

interface PublicFooterProps {
  data: PublicHospitalData
  onNavigate: (sectionId: string) => void
  onBookDepartment: (dept: string) => void
}

export default function PublicFooter({
  data,
  onNavigate,
  onBookDepartment,
}: PublicFooterProps) {
  const primaryPhone = data.hospital.phone.split('/')[0]?.trim() || '+252 61 555 0123'
  const primaryEmail = data.hospital.email.split('/')[0]?.trim() || 'info@naafichospital.so'

  return (
    <footer
      style={{
        background: 'linear-gradient(180deg, #061B3A 0%, #041229 100%)',
      }}
      className="text-white border-t border-white/10 relative overflow-hidden"
    >
      {/* Top Signature Hot-Pink Accent Line */}
      <div
        aria-hidden="true"
        className="h-1 w-full"
        style={{
          background: 'linear-gradient(90deg, #061B3A 0%, #F50078 50%, #061B3A 100%)',
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 sm:pt-16 pb-28 md:pb-16 space-y-10 sm:space-y-12">
        <div className="grid grid-cols-2 lg:grid-cols-12 gap-x-6 gap-y-10 lg:gap-10">
          {/* Column 1: Brand Identity */}
          <div className="col-span-2 lg:col-span-4 space-y-4">
            <div className="inline-flex p-2.5 rounded-2xl bg-white shadow-lg">
              <img
                src="/naafic-logo.png"
                alt="NAAFIC Specialist Hospital"
                className="h-10 w-auto object-contain"
              />
            </div>
            <p className="text-xs sm:text-sm text-white/70 leading-relaxed font-medium">
              {data.hospital.name} — {data.hospital.tagline}. Delivering integrated specialist consultations, clinical pathology, digital radiology, inpatient wards, and 24/7 pharmacy care in Ceelsacudi, Horseed, Abudwak.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] font-bold text-white/85">
              <ShieldCheck className="w-4 h-4 text-[#FF2A92]" />
              <span>MOH License: {data.hospital.licenseNo}</span>
            </div>
          </div>

          {/* Column 2: Quick Navigation */}
          <div className="col-span-1 lg:col-span-2 space-y-4">
            <h3 className="text-xs font-black uppercase tracking-[0.16em] text-[#FF2A92]">
              Quick Links
            </h3>
            <ul className="space-y-2.5 text-xs sm:text-sm font-semibold text-white/75">
              {[
                { id: 'home', label: 'Home' },
                { id: 'about', label: 'About Us' },
                { id: 'services', label: 'Our Services' },
                { id: 'doctors', label: 'Our Doctors' },
                { id: 'booking', label: 'Book Appointment' },
                { id: 'gallery', label: 'Gallery' },
                { id: 'contact', label: 'Contact Us' },
              ].map((link) => (
                <li key={link.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(link.id)}
                    className="hover:text-[#FF2A92] transition-colors cursor-pointer"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Medical Services */}
          <div className="col-span-1 lg:col-span-3 space-y-4">
            <h3 className="text-xs font-black uppercase tracking-[0.16em] text-[#FF2A92]">
              Medical Services
            </h3>
            <ul className="space-y-2.5 text-xs sm:text-sm font-semibold text-white/75">
              {[
                'General Medicine',
                'Cardiology',
                'Laboratory & Pathology',
                'Radiology & Imaging',
                'Inpatient Nursing & Ward Care',
                'Maternity & Newborn Care',
                'Pharmacy & Dispensary',
              ].map((dept) => (
                <li key={dept}>
                  <button
                    type="button"
                    onClick={() => onBookDepartment(dept)}
                    className="hover:text-[#FF2A92] transition-colors cursor-pointer text-left"
                  >
                    {dept}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Contact & Emergency */}
          <div className="col-span-2 lg:col-span-3 space-y-4">
            <h3 className="text-xs font-black uppercase tracking-[0.16em] text-[#FF2A92]">
              Contact &amp; Emergency
            </h3>
            <div className="space-y-3 text-xs text-white/80 font-medium">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#F50078] shrink-0 mt-0.5" />
                <span>{data.hospital.address}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <PhoneCall className="w-4 h-4 text-[#F50078] shrink-0" />
                <a href={`tel:${primaryPhone.replace(/\s+/g, '')}`} className="hover:text-[#FF2A92] transition-colors">
                  {data.hospital.phone}
                </a>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#F50078] shrink-0" />
                <a href={`mailto:${primaryEmail}`} className="hover:text-[#FF2A92] transition-colors">
                  {primaryEmail}
                </a>
              </div>
              <div className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-[#F50078] shrink-0" />
                <span>{data.hospital.website}</span>
              </div>
            </div>

            {/* Emergency Card */}
            <div className="p-4 rounded-2xl bg-[#F50078]/15 border border-[#F50078]/40 space-y-2">
              <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-[#FF2A92]">
                <Siren className="w-4 h-4 animate-pulse" />
                <span>24/7 Emergency Desk</span>
              </div>
              <a
                href={`tel:${primaryPhone.replace(/\s+/g, '')}`}
                className="text-base font-black text-white hover:text-[#FF2A92] block transition-colors"
              >
                {primaryPhone}
              </a>
            </div>

            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-[#F50078] text-white text-xs font-extrabold border border-white/15 transition-all"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Hospital Staff Portal</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/55 font-medium">
          <div>
            © {new Date().getFullYear()} {data.hospital.name}. All rights reserved.
          </div>
          <div className="flex items-center gap-4">
            <span>Safe • Reliable • Compassionate Care</span>
            <span className="text-white/25">|</span>
            <Link href="/login" className="text-white/75 hover:text-[#FF2A92] font-bold transition-colors">
              EMR Staff Login
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
