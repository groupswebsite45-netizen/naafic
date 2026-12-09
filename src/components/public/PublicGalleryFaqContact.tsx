'use client'

import React, { useState } from 'react'
import {
  MapPin,
  PhoneCall,
  Mail,
  Clock,
  ChevronDown,
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  ZoomIn,
  Siren,
  Building2,
  FlaskConical,
  ScanLine,
  Pill,
  BedDouble,
  Megaphone,
  ShieldCheck,
} from 'lucide-react'
import { PublicHospitalData } from './types'
import { PublicMagneticButton, PublicReveal, PublicTiltCard, SectionHeading } from './PublicPrimitives'
import {
  validatePatientName,
  validateEmail,
  validatePublicPhone,
  validateNonNumericText,
  blockNumberKeyDown,
  sanitizeNameInput,
  blockLetterKeyDown,
  sanitizePhoneInput,
} from '@/lib/validation'

interface PublicGalleryFaqContactProps {
  data: PublicHospitalData
  onBookClick: () => void
}

const GALLERY_ITEMS = [
  {
    src: '/hospital_exterior.jpg',
    title: 'NAAFIC Specialist Hospital Main Facade',
    category: 'Hospital Campus',
    span: 'sm:col-span-2 sm:row-span-2',
  },
  {
    src: '/hospital_building.jpg',
    title: 'Outpatient & Diagnostic Wing',
    category: 'Clinical Building',
    span: '',
  },
  {
    src: '/naafic_exterior.jpg',
    title: 'Horseed Main Entrance & Ambulance Bay',
    category: 'Emergency Access',
    span: '',
  },
  {
    src: '/avatars/lab_tech_1.jpg',
    title: 'Clinical Pathology & Hematology Laboratory',
    category: 'Diagnostics',
    span: '',
  },
  {
    src: '/naafic_hospital_bg.png',
    title: 'Modern Healthcare Architecture & Reception Plaza',
    category: 'Facilities',
    span: '',
  },
]

const FAQ_ITEMS = [
  {
    q: 'How does online appointment booking work at NAAFIC Hospital?',
    a: 'When you submit the online booking form above, your appointment is saved directly into our hospital Reception & Doctor scheduling system with a unique reference number (APT-XXXXX). Simply present that reference at Ground Floor Reception 15 minutes before your scheduled slot.',
  },
  {
    q: 'Is NAAFIC Specialist Hospital open 24 hours for emergencies?',
    a: 'Yes. Our Emergency & Triage Desk, Inpatient Nursing Wards, and Hospital Dispensary operate 24 hours a day, 7 days a week for urgent and inpatient medical care.',
  },
  {
    q: 'What laboratory and imaging services are available on-site?',
    a: 'Our in-house Clinical Pathology Laboratory offers 18+ diagnostic panels (including CBC, Blood Sugar, Lipid Profile, Liver & Renal Function, Thyroid Panel, Malaria, Typhoid, and Serology), and our Radiology unit provides Digital X-Ray, CT Scan, MRI, and Ultrasound.',
  },
  {
    q: 'Do you have dedicated inpatient and maternity wards?',
    a: 'Yes. NAAFIC Specialist Hospital operates dedicated General Male, General Female, Pediatric, Maternity (Labor & Delivery), and ICU / Critical Care wards with continuous bedside vital monitoring.',
  },
  {
    q: 'Can I collect prescribed medicines directly at the hospital?',
    a: 'Yes. Prescriptions issued by NAAFIC doctors sync electronically to our in-house Pharmacy & Dispensary, where licensed pharmacists verify dosage and dispense batch-tracked authentic medications.',
  },
]

export default function PublicGalleryFaqContact({
  data,
  onBookClick,
}: PublicGalleryFaqContactProps) {
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string; category: string } | null>(null)
  const [openFaq, setOpenFaq] = useState<number>(0)

  // Contact Inquiry Form State
  const [cName, setCName] = useState('')
  const [cEmail, setCEmail] = useState('')
  const [cPhone, setCPhone] = useState('')
  const [cSubject, setCSubject] = useState('General Inquiry')
  const [cMessage, setCMessage] = useState('')
  const [cSubmitting, setCSubmitting] = useState(false)
  const [cError, setCError] = useState<string | null>(null)
  const [cSuccess, setCSuccess] = useState<string | null>(null)

  const primaryPhone = data.hospital.phone.split('/')[0]?.trim() || '+252 61 555 0123'
  const primaryEmail = data.hospital.email.split('/')[0]?.trim() || 'info@naafichospital.so'

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setCError(null)
    setCSuccess(null)

    const nameRes = validatePatientName(cName, 'Your full name')
    if (!nameRes.valid) {
      setCError(nameRes.error || 'Please enter a valid full name (letters only).')
      return
    }
    const emailRes = validateEmail(cEmail, true)
    if (!emailRes.valid) {
      setCError(emailRes.error || 'Please enter a valid email address.')
      return
    }
    const phoneRes = validatePublicPhone(cPhone, false)
    if (!phoneRes.valid) {
      setCError(phoneRes.error || 'Please enter a valid phone number (digits only).')
      return
    }
    const subjRes = validateNonNumericText(cSubject, 'Subject', 2, 150, true)
    if (!subjRes.valid) {
      setCError(subjRes.error || 'Subject must contain descriptive text.')
      return
    }
    const msgRes = validateNonNumericText(cMessage, 'Message', 5, 1200, true)
    if (!msgRes.valid) {
      setCError(msgRes.error || 'Message must contain descriptive text (at least 5 characters).')
      return
    }

    setCSubmitting(true)
    try {
      const res = await fetch('/api/v1/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nameRes.value,
          email: emailRes.value,
          phone: phoneRes.value,
          subject: subjRes.value,
          message: msgRes.value,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setCError(json.detail || 'Unable to send your message.')
        return
      }
      setCSuccess(json.message || 'Your message has been delivered to NAAFIC Hospital administration.')
      setCName('')
      setCEmail('')
      setCPhone('')
      setCMessage('')
    } catch {
      setCError('Network error. Please call us directly if urgent.')
    } finally {
      setCSubmitting(false)
    }
  }

  const facilities = [
    {
      title: `${data.stats.wardBedsCount || 44} Monitored Inpatient Beds`,
      desc: 'General Male, General Female, Pediatric, Maternity & ICU / Critical Care wards.',
      Icon: BedDouble,
    },
    {
      title: 'Digital PACS Radiology Suite',
      desc: 'High-resolution X-Ray, CT, MRI, and Ultrasound with structured diagnostic reporting.',
      Icon: ScanLine,
    },
    {
      title: `${data.stats.labTestsCount || 18}+ Clinical Lab Panels`,
      desc: 'Automated Hematology, Biochemistry, Serology, Parasitology & Endocrinology.',
      Icon: FlaskConical,
    },
    {
      title: '24/7 FEFO Tracked Pharmacy',
      desc: 'Batch-verified hospital dispensary integrated directly with doctor e-prescriptions.',
      Icon: Pill,
    },
  ]

  return (
    <>
      {/* ═══════════════════════════════════════════════════════════════════
          SECTION 1: HOSPITAL FACILITIES & PHOTO GALLERY
      ═══════════════════════════════════════════════════════════════════ */}
      <section id="gallery" className="py-16 sm:py-24 lg:py-28 bg-white relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 sm:space-y-16">
          {/* Hospital Facilities Highlights */}
          <div className="space-y-8 sm:space-y-10">
            <PublicReveal>
              <SectionHeading
                eyebrow="Modern Infrastructure"
                title="Hospital Facilities &"
                highlight="Photo Gallery"
                subtitle="Explore our clinical environment in Ceelsacudi, Horseed, Abudwak — designed for calm recovery, rapid diagnostics, and seamless patient care."
              />
            </PublicReveal>

            <div className="flex overflow-x-auto snap-x snap-mandatory gap-3.5 pb-3 -mx-4 px-4 pub-hide-scroll sm:mx-0 sm:px-0 sm:pb-0 sm:overflow-visible sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-5">
              {facilities.map((fac, idx) => {
                const IconComp = fac.Icon
                return (
                  <div
                    key={fac.title}
                    className="w-[80vw] max-w-[300px] shrink-0 snap-center sm:w-auto sm:max-w-none"
                  >
                    <PublicReveal delayMs={idx * 70}>
                      <div className="h-full p-5 rounded-3xl bg-[#F5F7FC] border border-[#061B3A]/10 hover:border-[#F50078]/40 transition-all space-y-3">
                        <div className="w-11 h-11 rounded-2xl bg-[#061B3A] text-white flex items-center justify-center">
                          <IconComp className="w-5 h-5 text-[#FF2A92]" />
                        </div>
                        <h3 className="text-sm font-black text-[#061B3A]">{fac.title}</h3>
                        <p className="text-xs text-[#061B3A]/70 leading-relaxed font-medium">{fac.desc}</p>
                      </div>
                    </PublicReveal>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Interactive Masonry Gallery Grid (Swipeable Carousel on Mobile) */}
          <PublicReveal delayMs={80}>
            <div className="space-y-3">
              <div className="flex sm:hidden items-center justify-between text-[11px] font-bold text-[#061B3A]/55">
                <span>Tap any photo to expand</span>
                <span className="text-[#F50078]">Swipe →</span>
              </div>
              <div className="flex overflow-x-auto snap-x snap-mandatory gap-3.5 pb-3 -mx-4 px-4 pub-hide-scroll sm:mx-0 sm:px-0 sm:pb-0 sm:overflow-visible sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-5">
                {GALLERY_ITEMS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => setLightboxImage(item)}
                    className={`group relative rounded-3xl overflow-hidden bg-[#061B3A] border border-[#061B3A]/10 shadow-md hover:shadow-2xl transition-all cursor-pointer text-left w-[84vw] max-w-[340px] aspect-[4/3] shrink-0 snap-center sm:w-auto sm:max-w-none sm:aspect-auto sm:min-h-[220px] ${item.span}`}
                  >
                    <img
                      src={item.src}
                      alt={item.title}
                      className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-110"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 transition-opacity duration-300"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(6,27,58,0.05) 30%, rgba(6,27,58,0.86) 100%)',
                      }}
                    />
                    <span className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/15 group-hover:bg-[#F50078] text-white backdrop-blur-md flex items-center justify-center border border-white/25 transition-colors">
                      <ZoomIn className="w-4 h-4" />
                    </span>
                    <div className="absolute bottom-4 inset-x-4 text-white">
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#F50078] text-[9.5px] font-black uppercase tracking-wider mb-1">
                        {item.category}
                      </span>
                      <div className="text-sm font-extrabold leading-snug">{item.title}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </PublicReveal>

          {/* Live Community Health Notices (Genuine DB Notices — Zero Fabricated Reviews) */}
          {data.communityNotices.length > 0 && (
            <PublicReveal delayMs={100}>
              <div className="rounded-3xl bg-[#F5F7FC] border border-[#061B3A]/10 p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F50078] to-[#C80062] text-white flex items-center justify-center shadow-md shrink-0">
                      <Megaphone className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-[10.5px] font-black uppercase tracking-wider text-[#F50078]">
                        Live From NAAFIC Hospital
                      </div>
                      <h3 className="text-lg sm:text-xl font-black text-[#061B3A]">
                        Community Health Announcements &amp; Drives
                      </h3>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#061B3A]/10 text-[11px] font-bold text-[#061B3A] self-start sm:self-auto">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#F50078]" />
                    Verified Hospital Feed
                  </span>
                </div>

                <div className="flex overflow-x-auto snap-x snap-mandatory gap-3.5 pb-2 -mx-2 px-2 pub-hide-scroll md:mx-0 md:px-0 md:pb-0 md:overflow-visible md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-4">
                  {data.communityNotices.map((notice) => (
                    <div
                      key={notice.id}
                      className="w-[82vw] max-w-[320px] shrink-0 snap-center md:w-auto md:max-w-none p-5 rounded-2xl bg-white border border-[#061B3A]/10 shadow-xs space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FFF0F7] text-[#F50078] text-[10px] font-black uppercase tracking-wider">
                          {notice.type}
                        </span>
                        <span className="text-[11px] font-bold text-[#061B3A]/50">{notice.date}</span>
                      </div>
                      <h4 className="text-sm font-black text-[#061B3A]">{notice.title}</h4>
                      <p className="text-xs text-[#061B3A]/70 leading-relaxed font-medium">
                        {notice.content}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </PublicReveal>
          )}
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          SECTION 2: 24/7 EMERGENCY CONTACT BANNER
      ═══════════════════════════════════════════════════════════════════ */}
      <section className="py-10 sm:py-12 bg-[#F5F7FC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <PublicReveal>
            <div
              style={{
                background: 'linear-gradient(115deg, #061B3A 0%, #09234B 48%, #F50078 100%)',
              }}
              className="rounded-3xl p-5 sm:p-8 lg:p-10 text-white shadow-[0_24px_60px_-18px_rgba(6,27,58,0.55)] border border-white/15 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative overflow-hidden"
            >
              <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 max-w-2xl">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-md flex items-center justify-center shrink-0">
                  <Siren className="w-6 h-6 sm:w-7 sm:h-7 text-white animate-pulse" />
                </div>
                <div className="space-y-1">
                  <div className="text-[10.5px] sm:text-[11px] font-black uppercase tracking-[0.16em] text-white/85">
                    24/7 Emergency &amp; Trauma Hotline
                  </div>
                  <h3 className="text-xl sm:text-2xl lg:text-3xl font-black leading-tight">
                    Need Immediate Medical Assistance?
                  </h3>
                  <p className="text-xs sm:text-sm text-white/85 font-medium">
                    Our emergency doctors, triage nurses, diagnostic laboratory, and pharmacy are on duty around the clock at Ceelsacudi, Horseed, Abudwak.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto shrink-0">
                <a
                  href={`tel:${primaryPhone.replace(/\s+/g, '')}`}
                  className="min-h-[48px] px-6 py-3.5 rounded-2xl bg-white text-[#061B3A] hover:bg-[#FFF0F7] font-black text-xs sm:text-sm shadow-lg inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <PhoneCall className="w-4 h-4 text-[#F50078]" />
                  <span>{primaryPhone}</span>
                </a>
                <PublicMagneticButton
                  type="button"
                  onClick={onBookClick}
                  className="min-h-[48px] px-6 py-3.5 rounded-2xl bg-[#061B3A] text-white border border-white/25 font-extrabold text-xs sm:text-sm shadow-lg cursor-pointer"
                >
                  <span>Book Online</span>
                </PublicMagneticButton>
              </div>
            </div>
          </PublicReveal>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          SECTION 3: FREQUENTLY ASKED QUESTIONS (FAQ)
      ═══════════════════════════════════════════════════════════════════ */}
      <section className="py-16 sm:py-24 bg-[#F5F7FC]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <PublicReveal>
            <SectionHeading
              eyebrow="Patient Guide"
              title="Frequently Asked"
              highlight="Questions"
              subtitle="Quick answers about visiting NAAFIC Specialist Hospital, online scheduling, diagnostics, and 24/7 emergency care."
            />
          </PublicReveal>

          <PublicReveal delayMs={70}>
            <div className="space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx
                return (
                  <div
                    key={item.q}
                    className={`rounded-2xl bg-white border transition-all duration-200 overflow-hidden ${
                      isOpen
                        ? 'border-[#F50078]/45 shadow-[0_14px_34px_-16px_rgba(245,0,120,0.2)]'
                        : 'border-[#061B3A]/10 hover:border-[#061B3A]/25'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      className="w-full min-h-[54px] px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-sm sm:text-base font-extrabold text-[#061B3A]">
                        {item.q}
                      </span>
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                          isOpen
                            ? 'bg-[#F50078] text-white rotate-180'
                            : 'bg-[#F5F7FC] text-[#061B3A]'
                        }`}
                      >
                        <ChevronDown className="w-4 h-4" />
                      </span>
                    </button>
                    {isOpen && (
                      <div className="px-5 sm:px-6 pb-5 pt-0 text-xs sm:text-sm text-[#061B3A]/75 leading-relaxed font-medium border-t border-[#061B3A]/5">
                        <div className="pt-3.5">{item.a}</div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </PublicReveal>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          SECTION 4: CONTACT US, INQUIRY FORM & LOCATION MAP
      ═══════════════════════════════════════════════════════════════════ */}
      <section id="contact" className="py-16 sm:py-24 lg:py-28 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
          <PublicReveal>
            <SectionHeading
              eyebrow="Get In Touch"
              title="Contact"
              highlight="NAAFIC Hospital"
              subtitle="Reach our patient relations desk, emergency hotline, or visit us directly at Ceelsacudi, Horseed, Abudwak, Somalia."
            />
          </PublicReveal>

          {/* 4 Official Contact Info Cards */}
          <PublicReveal delayMs={60}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <PublicTiltCard
                variant="white"
                className="p-5 rounded-2xl bg-[#F5F7FC] border border-[#061B3A]/10 space-y-2.5"
              >
                <div className="w-10 h-10 rounded-xl bg-[#061B3A] text-white flex items-center justify-center">
                  <MapPin className="w-5 h-5 text-[#FF2A92]" />
                </div>
                <div className="text-[11px] font-black uppercase tracking-wider text-[#F50078]">
                  Hospital Address
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-[#061B3A] leading-snug">
                  {data.hospital.address}
                </div>
              </PublicTiltCard>

              <PublicTiltCard
                variant="white"
                className="p-5 rounded-2xl bg-[#FFF0F7]/70 border border-[#F50078]/20 space-y-2.5"
              >
                <div className="w-10 h-10 rounded-xl bg-[#F50078] text-white flex items-center justify-center">
                  <PhoneCall className="w-5 h-5" />
                </div>
                <div className="text-[11px] font-black uppercase tracking-wider text-[#F50078]">
                  Phone &amp; Emergency
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-[#061B3A] leading-snug">
                  {data.hospital.phone}
                </div>
              </PublicTiltCard>

              <PublicTiltCard
                variant="white"
                className="p-5 rounded-2xl bg-[#F5F7FC] border border-[#061B3A]/10 space-y-2.5"
              >
                <div className="w-10 h-10 rounded-xl bg-[#061B3A] text-white flex items-center justify-center">
                  <Mail className="w-5 h-5 text-[#FF2A92]" />
                </div>
                <div className="text-[11px] font-black uppercase tracking-wider text-[#F50078]">
                  Official Email
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-[#061B3A] break-all">
                  {primaryEmail}
                </div>
              </PublicTiltCard>

              <PublicTiltCard
                variant="white"
                className="p-5 rounded-2xl bg-[#FFF0F7]/70 border border-[#F50078]/20 space-y-2.5"
              >
                <div className="w-10 h-10 rounded-xl bg-[#F50078] text-white flex items-center justify-center">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="text-[11px] font-black uppercase tracking-wider text-[#F50078]">
                  Operating Hours
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-[#061B3A] leading-snug">
                  24/7 Emergency &amp; Wards • Daily Outpatient Clinics
                </div>
              </PublicTiltCard>
            </div>
          </PublicReveal>

          {/* Two-Column: Contact Inquiry Form + Embedded Map */}
          <PublicReveal delayMs={100}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* Contact Inquiry Form */}
              <div className="lg:col-span-6 rounded-3xl bg-[#F5F7FC] border border-[#061B3A]/10 p-6 sm:p-8">
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  <div>
                    <h3 className="text-lg font-black text-[#061B3A]">Send Us a Message</h3>
                    <p className="text-xs text-[#061B3A]/65 font-medium mt-0.5">
                      Inquiries are routed directly to NAAFIC Specialist Hospital Administration.
                    </p>
                  </div>

                  {cError && (
                    <div className="p-3 rounded-xl bg-[#FFF0F7] border border-[#F50078]/35 text-[#C80062] text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{cError}</span>
                    </div>
                  )}

                  {cSuccess && (
                    <div className="p-3.5 rounded-xl bg-[#061B3A] text-white text-xs font-bold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#FF2A92] shrink-0" />
                      <span>{cSuccess}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={cName}
                      onKeyDown={blockNumberKeyDown}
                      onChange={(e) => setCName(sanitizeNameInput(e.target.value))}
                      placeholder="Your Full Name *"
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-white border border-[#061B3A]/15 text-base sm:text-sm font-semibold text-[#061B3A] placeholder:text-[#061B3A]/40 focus:outline-none"
                    />
                    <input
                      type="email"
                      required
                      maxLength={160}
                      value={cEmail}
                      onChange={(e) => setCEmail(e.target.value)}
                      placeholder="Email Address *"
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-white border border-[#061B3A]/15 text-base sm:text-sm font-semibold text-[#061B3A] placeholder:text-[#061B3A]/40 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <input
                      type="tel"
                      inputMode="tel"
                      maxLength={20}
                      value={cPhone}
                      onKeyDown={blockLetterKeyDown}
                      onChange={(e) => setCPhone(sanitizePhoneInput(e.target.value))}
                      placeholder="Phone Number (Optional)"
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-white border border-[#061B3A]/15 text-base sm:text-sm font-semibold text-[#061B3A] placeholder:text-[#061B3A]/40 focus:outline-none"
                    />
                    <input
                      type="text"
                      required
                      maxLength={150}
                      value={cSubject}
                      onChange={(e) => setCSubject(e.target.value)}
                      placeholder="Subject"
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-white border border-[#061B3A]/15 text-base sm:text-sm font-semibold text-[#061B3A] placeholder:text-[#061B3A]/40 focus:outline-none"
                    />
                  </div>

                  <textarea
                    rows={4}
                    required
                    maxLength={1200}
                    value={cMessage}
                    onChange={(e) => setCMessage(e.target.value)}
                    placeholder="How can NAAFIC Specialist Hospital assist you? *"
                    className="w-full px-4 py-3 rounded-xl bg-white border border-[#061B3A]/15 text-base sm:text-sm font-medium text-[#061B3A] placeholder:text-[#061B3A]/40 focus:outline-none resize-none"
                  />

                  <PublicMagneticButton
                    type="submit"
                    disabled={cSubmitting}
                    className="w-full min-h-[48px] py-3.5 px-6 rounded-2xl bg-[#061B3A] hover:bg-[#0D2D5E] text-white font-extrabold text-xs sm:text-sm shadow-lg cursor-pointer disabled:opacity-60"
                  >
                    {cSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#FF2A92]" />
                        <span>Sending Inquiry...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4 text-[#FF2A92]" />
                        <span>Send Message</span>
                      </>
                    )}
                  </PublicMagneticButton>
                </form>
              </div>

              {/* Location & Interactive Map Card */}
              <div className="lg:col-span-6 rounded-3xl overflow-hidden border border-[#061B3A]/10 shadow-lg flex flex-col bg-[#061B3A] min-h-[300px] sm:min-h-[380px]">
                <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-[#061B3A] text-white flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Building2 className="w-4 h-4 text-[#FF2A92] shrink-0" />
                    <span className="text-xs font-extrabold truncate">
                      Ceelsacudi, Horseed, Abudwak, Somalia
                    </span>
                  </div>
                  <a
                    href="https://www.google.com/maps/search/?api=1&query=Ceelsacudi+Horseed+Abudwak+Somalia"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-black text-[#FF2A92] hover:text-white transition-colors shrink-0"
                  >
                    Directions →
                  </a>
                </div>
                <iframe
                  title="NAAFIC Specialist Hospital Location Map — Ceelsacudi, Horseed, Abudwak"
                  src="https://www.openstreetmap.org/export/embed.html?bbox=46.1950%2C6.2150%2C46.2550%2C6.2650&layer=mapnik&marker=6.2389%2C46.2244"
                  className="w-full flex-1 border-0 min-h-[250px] sm:min-h-[320px]"
                  loading="lazy"
                />
              </div>
            </div>
          </PublicReveal>
        </div>
      </section>

      {/* Lightbox Image Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[80] bg-[#041229]/90 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-4xl w-full max-h-[92dvh] flex flex-col rounded-3xl overflow-hidden bg-[#061B3A] border border-white/20 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Close image preview"
              className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center rounded-xl bg-[#061B3A]/85 hover:bg-[#F50078] text-white border border-white/20 cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxImage.src}
              alt={lightboxImage.title}
              className="w-full max-h-[68dvh] sm:max-h-[75vh] object-contain bg-[#041229]"
            />
            <div className="p-4 sm:p-5 bg-[#061B3A] text-white flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#FF2A92]">
                  {lightboxImage.category}
                </span>
                <div className="text-sm sm:text-base font-black">{lightboxImage.title}</div>
              </div>
              <span className="text-xs text-white/60 font-semibold hidden sm:inline">
                NAAFIC Specialist Hospital
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
