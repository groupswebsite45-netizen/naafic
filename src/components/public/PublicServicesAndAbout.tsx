'use client'

import React, { useState } from 'react'
import {
  Stethoscope,
  HeartPulse,
  FlaskConical,
  ScanLine,
  BedDouble,
  Baby,
  Pill,
  Siren,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Target,
  Eye,
  HeartHandshake,
  Sparkles,
  X,
  CalendarCheck,
  Clock,
  Activity,
} from 'lucide-react'
import { PublicHospitalData } from './types'
import { PublicMagneticButton, PublicReveal, PublicTiltCard, SectionHeading } from './PublicPrimitives'

interface PublicServicesAndAboutProps {
  data: PublicHospitalData
  onBookDepartment: (department: string) => void
}

interface ServiceDefinition {
  id: string
  title: string
  department: string
  shortDesc: string
  fullDesc: string
  highlights: string[]
  image: string
  Icon: React.ElementType
  badge: string
}

export default function PublicServicesAndAbout({
  data,
  onBookDepartment,
}: PublicServicesAndAboutProps) {
  const [selectedService, setSelectedService] = useState<ServiceDefinition | null>(null)

  const services: ServiceDefinition[] = [
    {
      id: 'general-medicine',
      title: 'Outpatient & General Medicine',
      department: 'General Medicine',
      shortDesc:
        'Comprehensive primary care consultations, preventive health screenings, and chronic condition management led by licensed physicians.',
      fullDesc:
        'Our Outpatient Department provides timely physician consultations, thorough physical evaluations, electronic medical record continuity, and seamless referrals to diagnostic labs, imaging, or specialist units.',
      highlights: [
        'Same-day and scheduled outpatient consultations',
        'Digital triage & real-time queue token management',
        'Integrated prescription & follow-up care records',
      ],
      image: '/hospital_exterior.jpg',
      Icon: Stethoscope,
      badge: 'Primary Care',
    },
    {
      id: 'cardiology',
      title: 'Cardiology & Heart Care',
      department: 'Cardiology',
      shortDesc:
        'Dedicated cardiovascular evaluation, blood pressure management, and specialist cardiac monitoring for acute and chronic heart conditions.',
      fullDesc:
        'NAAFIC Specialist Hospital offers dedicated Cardiology services with specialist assessment, cardiac risk screening, hypertension control, and continuous inpatient cardiac telemetry when required.',
      highlights: [
        'Specialist cardiology evaluation & diagnostics',
        'Hypertension and cardiovascular risk management',
        'Coordinated inpatient monitoring & emergency support',
      ],
      image: '/hospital_building.jpg',
      Icon: HeartPulse,
      badge: 'Specialist Unit',
    },
    {
      id: 'laboratory',
      title: 'Clinical Pathology Laboratory',
      department: 'Laboratory & Pathology',
      shortDesc: `High-accuracy diagnostic testing across ${
        data.labCategories.length > 0 ? data.labCategories.slice(0, 3).join(', ') : 'Hematology, Biochemistry & Serology'
      } with fast digital reporting.`,
      fullDesc: `Our hospital laboratory performs ${data.stats.labTestsCount || 18}+ active diagnostic panels including CBC, Blood Sugar, Lipid Profile, Liver & Renal Function Tests, Thyroid Panel, Malaria, Typhoid, and Microbiology — transmitted directly to your attending doctor.`,
      highlights: [
        `${data.stats.labTestsCount || 18}+ active laboratory test panels`,
        'Urgent STAT priority processing for emergency cases',
        'Digital results synced straight to physician records',
      ],
      image: '/avatars/lab_tech_1.jpg',
      Icon: FlaskConical,
      badge: `${data.stats.labTestsCount || 18}+ Active Tests`,
    },
    {
      id: 'radiology',
      title: 'Radiology & Diagnostic Imaging',
      department: 'Radiology & Imaging',
      shortDesc:
        'Digital X-Ray, CT Scan, MRI, and Ultrasound examinations supported by high-resolution PACS imaging and specialist radiologist reporting.',
      fullDesc:
        'Equipped with a digital Radiology & PACS console, our imaging department delivers clear diagnostic scans across X-Ray, CT, MRI, and Ultrasound modalities with structured radiologist sign-off.',
      highlights: [
        'Digital X-Ray, CT Scan, MRI & Ultrasound',
        'High-resolution PACS viewer & diagnostic sign-off',
        'Rapid STAT imaging turnaround for urgent care',
      ],
      image: '/naafic_exterior.jpg',
      Icon: ScanLine,
      badge: 'Digital PACS',
    },
    {
      id: 'inpatient',
      title: 'Inpatient Nursing & Ward Care',
      department: 'Inpatient Nursing & Ward Care',
      shortDesc: `Dedicated 24/7 bedside nursing across ${data.stats.wardBedsCount || 44} inpatient beds covering General, Pediatric, Maternity, and ICU / Critical Care wards.`,
      fullDesc:
        'Our Inpatient Nursing Department provides continuous vital signs monitoring, scheduled Medication Administration (MAR), IV infusion tracking, wound care, and structured SBAR shift handovers.',
      highlights: [
        `${data.stats.wardBedsCount || 44} active monitored hospital beds`,
        'General Male, General Female, Pediatric & ICU wards',
        '24/7 bedside vital monitoring & nursing rounds',
      ],
      image: '/naafic_hospital_bg.png',
      Icon: BedDouble,
      badge: `${data.stats.wardBedsCount || 44} Beds`,
    },
    {
      id: 'maternity',
      title: 'Maternity, Labor & Newborn Care',
      department: 'Maternity & Newborn Care',
      shortDesc:
        'Safe, compassionate obstetric care including Labor & Delivery monitoring, postnatal maternal checks, and newborn baby registry care.',
      fullDesc:
        'Our Maternity and Labor & Delivery unit supports mothers and newborns with clinical partograph monitoring, safe delivery care, postnatal assessments, and dedicated newborn observation.',
      highlights: [
        'Dedicated Maternity Ward & Labor & Delivery unit',
        'Continuous maternal & fetal clinical monitoring',
        'Postnatal recovery & newborn health registry',
      ],
      image: '/avatars/doctor_fatima.jpg',
      Icon: Baby,
      badge: 'Maternal Care',
    },
    {
      id: 'pharmacy',
      title: '24/7 Pharmacy & Dispensary',
      department: 'Pharmacy & Dispensary',
      shortDesc:
        'Licensed in-house hospital dispensary with FEFO batch-tracked authentic medications directly connected to physician e-prescriptions.',
      fullDesc: `Our hospital pharmacy maintains verified, expiry-monitored formulary stock (${data.stats.medicinesCount || 30}+ essential medicines) with direct electronic prescription verification and pharmacist counseling.`,
      highlights: [
        'Direct e-prescription verification from NAAFIC doctors',
        'Strict FEFO batch & expiry quality safety controls',
        'Licensed pharmacist dispensing & dosage guidance',
      ],
      image: '/hospital_exterior.jpg',
      Icon: Pill,
      badge: '24/7 Dispensary',
    },
    {
      id: 'emergency',
      title: 'Emergency & Triage Reception',
      department: 'Emergency & Triage',
      shortDesc:
        'Immediate 24/7 emergency intake, priority STAT clinical triage, and coordinated specialist response for urgent medical needs.',
      fullDesc:
        'Our Emergency and Reception Triage team operates around the clock to stabilize urgent cases, prioritize critical patients, and coordinate rapid laboratory, imaging, and inpatient admission.',
      highlights: [
        '24/7 emergency intake and rapid triage screening',
        'Immediate STAT alerts to doctors, lab & radiology',
        'Seamless admission into ICU or inpatient wards',
      ],
      image: '/hospital_building.jpg',
      Icon: Siren,
      badge: '24/7 STAT',
    },
  ]

  const whyChoosePillars = [
    {
      title: 'Connected Digital Hospital',
      desc: 'Reception, Doctors, Lab, Radiology, Nursing, and Pharmacy share one real-time clinical system — reducing wait times and paperwork errors.',
      Icon: Activity,
      navy: true,
    },
    {
      title: 'Licensed Medical Standards',
      desc: `Operating under Ministry of Health license ${data.hospital.licenseNo} with strict medication batch tracking and verified clinical documentation.`,
      Icon: ShieldCheck,
      navy: false,
    },
    {
      title: '24/7 Diagnostic & Pharmacy Access',
      desc: 'On-site pathology lab, digital PACS radiology, and an in-house dispensary ensure patients get answers and treatment under one roof.',
      Icon: Clock,
      navy: true,
    },
    {
      title: 'Patient-First Compassion',
      desc: 'From calm reception check-in to monitored ward recovery, every touchpoint is built around dignity, clarity, and safety.',
      Icon: HeartHandshake,
      navy: false,
    },
  ]

  return (
    <>
      {/* ═══════════════════════════════════════════════════════════════════
          SECTION 1: HEALTHCARE SERVICES
      ═══════════════════════════════════════════════════════════════════ */}
      <section id="services" className="py-16 sm:py-24 lg:py-28 bg-[#F5F7FC] relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-14">
          <PublicReveal>
            <SectionHeading
              eyebrow="Medical Departments"
              title="Comprehensive Healthcare"
              highlight="Services"
              subtitle="Every clinical service at NAAFIC Specialist Hospital is seamlessly integrated — connecting our doctors, diagnostic labs, imaging suites, inpatient wards, and pharmacy."
            />
          </PublicReveal>

          {/* Mobile Swipe Hint */}
          <div className="flex sm:hidden items-center justify-between text-[11px] font-bold text-[#061B3A]/55 px-1 -mb-4">
            <span>{services.length} Medical Units</span>
            <span className="text-[#F50078]">Swipe cards →</span>
          </div>

          {/* Mobile Snap-Scroll Carousel -> Tablet 2-Col -> Desktop 4-Col Grid */}
          <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-3 -mx-4 px-4 pub-hide-scroll sm:mx-0 sm:px-0 sm:pb-0 sm:overflow-visible sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-6">
            {services.map((service, idx) => {
              const IconComp = service.Icon
              return (
                <PublicReveal
                  key={service.id}
                  delayMs={(idx % 4) * 70}
                  className="snap-center shrink-0 w-[84vw] max-w-[330px] sm:w-auto sm:max-w-none"
                >
                  <PublicTiltCard
                    variant="white"
                    className="group h-full rounded-3xl bg-white border border-[#061B3A]/10 hover:border-[#F50078]/45 shadow-[0_14px_36px_-18px_rgba(6,27,58,0.16)] hover:shadow-[0_24px_50px_-16px_rgba(245,0,120,0.22)] flex flex-col"
                  >
                    {/* Top Image Header with Smooth Zoom */}
                    <div className="relative h-44 overflow-hidden bg-[#061B3A]">
                      <img
                        src={service.image}
                        alt={service.title}
                        className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-110"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(6,27,58,0.12) 0%, rgba(6,27,58,0.75) 100%)',
                        }}
                      />
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#061B3A]/85 border border-white/20 backdrop-blur-md text-[10px] font-black uppercase tracking-wider text-white">
                        {service.badge}
                      </span>
                      <div className="absolute bottom-3 left-3 w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F50078] to-[#C80062] text-white flex items-center justify-center shadow-lg border border-white/25 transition-transform duration-300 group-hover:scale-110">
                        <IconComp className="w-5 h-5" strokeWidth={2.2} />
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <h3 className="text-base font-black text-[#061B3A] group-hover:text-[#F50078] transition-colors leading-snug">
                          {service.title}
                        </h3>
                        <p className="text-xs text-[#061B3A]/70 font-medium leading-relaxed">
                          {service.shortDesc}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#061B3A]/10 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedService(service)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 text-xs font-extrabold text-[#061B3A] hover:text-[#F50078] transition-colors cursor-pointer"
                        >
                          <span>Learn More</span>
                          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onBookDepartment(service.department)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FFF0F7] hover:bg-[#F50078] text-[#F50078] hover:text-white text-[11px] font-extrabold transition-all cursor-pointer"
                        >
                          Book
                        </button>
                      </div>
                    </div>
                  </PublicTiltCard>
                </PublicReveal>
              )
            })}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          SECTION 2: ABOUT NAAFIC HOSPITAL & WHY CHOOSE US
      ═══════════════════════════════════════════════════════════════════ */}
      <section id="about" className="py-20 sm:py-28 bg-white relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-20">
          {/* Editorial Split About Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Architectural Imagery Composition */}
            <PublicReveal className="lg:col-span-6">
              <div className="relative">
                <div className="rounded-[32px] overflow-hidden border border-[#061B3A]/10 shadow-[0_28px_70px_-24px_rgba(6,27,58,0.28)] aspect-[4/3] bg-[#061B3A]">
                  <img
                    src="/naafic_exterior.jpg"
                    alt="NAAFIC Specialist Hospital Campus"
                    className="w-full h-full object-cover object-center"
                  />
                </div>

                {/* Floating Accent Card */}
                <div className="mt-4 sm:mt-0 sm:absolute sm:-bottom-8 sm:-right-6 p-5 rounded-3xl bg-[#061B3A] text-white border border-white/15 shadow-2xl max-w-[270px]">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F50078] to-[#FF2A92] flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <div className="text-[10px] font-black uppercase tracking-widest text-[#FF2A92]">
                        Official License
                      </div>
                      <div className="text-sm font-black font-mono">{data.hospital.licenseNo}</div>
                    </div>
                  </div>
                  <p className="text-[11.5px] text-white/75 leading-relaxed">
                    Recognized specialist medical &amp; diagnostic hospital serving Abudwak &amp; surrounding communities.
                  </p>
                </div>
              </div>
            </PublicReveal>

            {/* Right Editorial Narrative + Mission & Vision */}
            <PublicReveal delayMs={100} className="lg:col-span-6 space-y-6">
              <SectionHeading
                align="left"
                eyebrow="About Naafic Hospital"
                title="Elevating Healthcare Standards in"
                highlight="Somalia"
                subtitle="NAAFIC Specialist Hospital is built around one clear purpose: delivering accurate diagnostics, compassionate inpatient and outpatient treatment, and seamless digital coordination for every patient and family."
              />

              {/* Mission & Vision Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="p-5 rounded-2xl bg-[#F5F7FC] border border-[#061B3A]/10 space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-[#061B3A] text-white flex items-center justify-center">
                    <Target className="w-5 h-5 text-[#FF2A92]" />
                  </div>
                  <h3 className="text-sm font-black text-[#061B3A]">Our Mission</h3>
                  <p className="text-xs text-[#061B3A]/70 leading-relaxed font-medium">
                    To provide safe, timely, evidence-based medical care supported by modern laboratory, radiology, inpatient nursing, and pharmacy technology.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-[#FFF0F7]/70 border border-[#F50078]/20 space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-[#F50078] text-white flex items-center justify-center">
                    <Eye className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm font-black text-[#061B3A]">Our Vision</h3>
                  <p className="text-xs text-[#061B3A]/70 leading-relaxed font-medium">
                    To be the most trusted referral and specialist hospital in the region, recognized for clinical excellence, transparency, and patient outcomes.
                  </p>
                </div>
              </div>

              {/* Healthcare Philosophy List */}
              <div className="space-y-2.5 pt-1">
                {[
                  'Coordinated clinical workflow from Reception triage to Specialist consultation and Pharmacy dispensing.',
                  'Accurate in-house diagnostics with real-time digital laboratory and PACS radiology reporting.',
                  'Dedicated 24/7 inpatient nursing teams across General, Maternity, Pediatric, and ICU wards.',
                ].map((point) => (
                  <div key={point} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#061B3A]/80 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-[#F50078] shrink-0 mt-0.5" />
                    <span>{point}</span>
                  </div>
                ))}
              </div>

              <div className="pt-2">
                <PublicMagneticButton
                  type="button"
                  onClick={() => onBookDepartment('General Medicine')}
                  className="px-6 py-3.5 rounded-2xl bg-[#061B3A] hover:bg-[#0D2D5E] text-white font-extrabold text-xs sm:text-sm shadow-lg cursor-pointer"
                >
                  <CalendarCheck className="w-4 h-4 text-[#FF2A92]" />
                  <span>Schedule a Visit Today</span>
                  <ArrowRight className="w-4 h-4" />
                </PublicMagneticButton>
              </div>
            </PublicReveal>
          </div>

          {/* Why Choose NAAFIC Hospital — 4 Alternating Navy / Hot-Pink Pillars */}
          <div className="space-y-10">
            <PublicReveal>
              <SectionHeading
                eyebrow="Why Choose Us"
                title="Why Families Trust"
                highlight="NAAFIC Hospital"
              />
            </PublicReveal>

            <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-3 -mx-4 px-4 pub-hide-scroll sm:mx-0 sm:px-0 sm:pb-0 sm:overflow-visible sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-5">
              {whyChoosePillars.map((pillar, idx) => {
                const IconComp = pillar.Icon
                return (
                  <PublicReveal
                    key={pillar.title}
                    delayMs={idx * 75}
                    className="snap-center shrink-0 w-[82vw] max-w-[310px] sm:w-auto sm:max-w-none"
                  >
                    <PublicTiltCard
                      variant={pillar.navy ? 'navy' : 'pink'}
                      className={`h-full rounded-3xl p-6 text-white shadow-xl border ${
                        pillar.navy
                          ? 'bg-gradient-to-br from-[#061B3A] via-[#09234B] to-[#0D2D5E] border-white/10'
                          : 'bg-gradient-to-br from-[#F50078] via-[#FF2A92] to-[#C80062] border-white/20'
                      }`}
                    >
                      <div className="space-y-4">
                        <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-md flex items-center justify-center">
                          <IconComp className="w-6 h-6 text-white" />
                        </div>
                        <h3 className="text-base font-black text-white leading-snug">
                          {pillar.title}
                        </h3>
                        <p className="text-xs sm:text-[13px] text-white/85 leading-relaxed font-medium">
                          {pillar.desc}
                        </p>
                      </div>
                    </PublicTiltCard>
                  </PublicReveal>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Service Detail Modal (Bottom-Sheet on Mobile, Centered on Tablet/Desktop) */}
      {selectedService && (
        <div
          className="fixed inset-0 z-[70] bg-[#041229]/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedService(null)}
        >
          <div
            className="w-full max-w-xl rounded-t-3xl sm:rounded-3xl bg-white border border-[#061B3A]/15 shadow-2xl overflow-hidden text-[#061B3A] max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative h-52 bg-[#061B3A]">
              <img
                src={selectedService.image}
                alt={selectedService.title}
                className="w-full h-full object-cover"
              />
              <div
                className="absolute inset-0"
                style={{
                  background: 'linear-gradient(180deg, rgba(6,27,58,0.2) 0%, rgba(6,27,58,0.88) 100%)',
                }}
              />
              <button
                type="button"
                onClick={() => setSelectedService(null)}
                aria-label="Close service details"
                className="absolute top-4 right-4 p-2 rounded-xl bg-white/20 hover:bg-[#F50078] text-white backdrop-blur-md transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute bottom-4 left-5 right-5 text-white">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F50078] text-[10px] font-black uppercase tracking-wider mb-1.5">
                  <Sparkles className="w-3 h-3" />
                  {selectedService.badge}
                </span>
                <h3 className="text-xl font-black">{selectedService.title}</h3>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <p className="text-sm text-[#061B3A]/80 leading-relaxed font-medium">
                {selectedService.fullDesc}
              </p>

              <div className="space-y-2.5">
                <div className="text-[11px] font-black uppercase tracking-wider text-[#F50078]">
                  Key Capabilities
                </div>
                {selectedService.highlights.map((h) => (
                  <div key={h} className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#061B3A]">
                    <CheckCircle2 className="w-4 h-4 text-[#F50078] shrink-0" />
                    <span>{h}</span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-[#061B3A]/10 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedService(null)}
                  className="px-4 py-2.5 rounded-xl bg-[#F5F7FC] hover:bg-[#061B3A]/10 text-[#061B3A] text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
                <PublicMagneticButton
                  type="button"
                  onClick={() => {
                    const dept = selectedService.department
                    setSelectedService(null)
                    onBookDepartment(dept)
                  }}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white text-xs font-extrabold shadow-md cursor-pointer"
                >
                  <CalendarCheck className="w-4 h-4" />
                  <span>Book {selectedService.department}</span>
                </PublicMagneticButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
