'use client'

import React, { useMemo, useState } from 'react'
import {
  CalendarCheck,
  Stethoscope,
  Clock,
  CheckCircle2,
  Eye,
  X,
  Building2,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { PublicDoctor } from './types'
import { PublicMagneticButton, PublicReveal, PublicTiltCard, SectionHeading } from './PublicPrimitives'

interface PublicDoctorsSectionProps {
  doctors: PublicDoctor[]
  availableSlots: string[]
  onBookDoctor: (doctorName: string, department: string) => void
}

function resolveDoctorPortrait(doc: PublicDoctor, index: number): string {
  if (doc.avatarUrl && doc.avatarUrl.trim()) return doc.avatarUrl
  const lower = doc.name.toLowerCase()
  if (lower.includes('amina') || lower.includes('fatima') || lower.includes('sarah') || lower.includes('halima')) {
    return '/avatars/doctor_fatima.jpg'
  }
  if (lower.includes('ahmed') || lower.includes('ali') || lower.includes('hassan') || lower.includes('mohamed')) {
    return '/avatars/doctor_ahmed.jpg'
  }
  return index % 2 === 0 ? '/avatars/doctor_ahmed.jpg' : '/avatars/doctor_sarah.jpg'
}

export default function PublicDoctorsSection({
  doctors,
  availableSlots,
  onBookDoctor,
}: PublicDoctorsSectionProps) {
  const [selectedDept, setSelectedDept] = useState<string>('ALL')
  const [profileDoctor, setProfileDoctor] = useState<PublicDoctor | null>(null)

  const departments = useMemo(() => {
    const unique = Array.from(new Set(doctors.map(d => d.department).filter(Boolean)))
    return ['ALL', ...unique]
  }, [doctors])

  const filteredDoctors = useMemo(() => {
    if (selectedDept === 'ALL') return doctors
    return doctors.filter(d => d.department === selectedDept)
  }, [doctors, selectedDept])

  return (
    <section
      id="doctors"
      style={{
        background: 'linear-gradient(180deg, #061B3A 0%, #09234B 55%, #041229 100%)',
      }}
      className="py-20 sm:py-28 text-white relative overflow-hidden"
    >
      {/* Ambient Pink Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-10 right-10 w-80 h-80 rounded-full bg-[#F50078]/15 blur-[110px]"
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <PublicReveal>
          <SectionHeading
            dark
            eyebrow="Our Medical Team"
            title="Meet Our Licensed"
            highlight="Doctors"
            subtitle="Every physician displayed below is synced live from the NAAFIC Hospital directory. Select a doctor to view their department or schedule an appointment directly."
          />
        </PublicReveal>

        {/* Department Filter Pills (Horizontal Scroll on Mobile) */}
        {departments.length > 1 && (
          <PublicReveal delayMs={60}>
            <div className="flex items-center justify-start sm:justify-center gap-2 overflow-x-auto pb-1 pub-hide-scroll sm:flex-wrap -mx-4 px-4 sm:mx-0 sm:px-0">
              {departments.map((dept) => {
                const active = selectedDept === dept
                return (
                  <button
                    key={dept}
                    type="button"
                    onClick={() => setSelectedDept(dept)}
                    className={`pub-squash-btn min-h-[44px] px-4 py-2 rounded-full text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white shadow-[0_8px_24px_-6px_rgba(245,0,120,0.75)]'
                        : 'bg-white/10 hover:bg-white/20 text-white/80 hover:text-white border border-white/15'
                    }`}
                  >
                    {dept === 'ALL' ? `All Specialists (${doctors.length})` : dept}
                  </button>
                )
              })}
            </div>
          </PublicReveal>
        )}

        {/* Doctors Grid (Pose-to-Pose animated filter transition + Real Live Availability & Days) */}
        {filteredDoctors.length > 0 ? (
          <div key={selectedDept} className={`pub-pose-pop grid grid-cols-1 sm:grid-cols-2 ${filteredDoctors.length >= 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2 max-w-4xl mx-auto'} gap-6 sm:gap-8`}>
            {filteredDoctors.map((doc, idx) => {
              const portrait = resolveDoctorPortrait(doc, idx)
              const isDocAvail = doc.isAvailableForBooking !== false
              const docDays = doc.workingDays && doc.workingDays.length > 0 ? doc.workingDays : ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu']
              return (
                <PublicReveal key={doc.id} delayMs={idx * 90}>
                  <PublicTiltCard
                    variant="white"
                    className="group h-full rounded-3xl bg-white text-[#061B3A] border border-white/20 shadow-[0_24px_60px_-20px_rgba(4,18,41,0.7)] hover:shadow-[0_28px_70px_-14px_rgba(245,0,120,0.35)] flex flex-col"
                  >
                    {/* Doctor Photo Banner */}
                    <div className="relative h-56 sm:h-64 overflow-hidden bg-[#061B3A]">
                      <img
                        src={portrait}
                        alt={doc.name}
                        className="w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-105"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(6,27,58,0.05) 35%, rgba(6,27,58,0.85) 100%)',
                        }}
                      />
                      <span className={`absolute top-4 left-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10.5px] font-black shadow-md ${
                        isDocAvail
                          ? 'bg-white/95 text-[#061B3A]'
                          : 'bg-rose-600 text-white'
                      }`}>
                        <span className={`w-2 h-2 rounded-full shrink-0 ${isDocAvail ? 'bg-emerald-500 animate-pulse' : 'bg-white'}`} />
                        <span>{isDocAvail ? 'Available for Booking' : 'Not Available'}</span>
                      </span>

                      <div className="absolute bottom-4 inset-x-5 text-white">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F50078] text-[10px] font-black uppercase tracking-wider mb-1.5">
                          <Stethoscope className="w-3 h-3" />
                          <span>{doc.department}</span>
                        </div>
                        <h3 className="text-xl font-black leading-tight">{doc.name}</h3>
                      </div>
                    </div>

                    {/* Doctor Info & Actions */}
                    <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs font-semibold text-[#061B3A]/75 pb-3 border-b border-[#061B3A]/10">
                          <span className="inline-flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-[#F50078]" />
                            {docDays.join(' • ')}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#061B3A] font-bold">
                            <Clock className="w-3.5 h-3.5 text-[#F50078]" />
                            {isDocAvail ? (doc.hoursSummary || 'Daily Clinic') : 'OFF'}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="text-[10.5px] font-black uppercase tracking-wider text-[#061B3A]/55">
                            Standard Appointment Hours
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {availableSlots.slice(0, 4).map((slot) => (
                              <span
                                key={slot}
                                className="px-2.5 py-1 rounded-lg bg-[#F5F7FC] border border-[#061B3A]/10 text-[11px] font-bold text-[#061B3A]"
                              >
                                {slot}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={() => setProfileDoctor(doc)}
                          className="min-h-[44px] py-2.5 px-3 rounded-xl bg-[#F5F7FC] hover:bg-[#061B3A] text-[#061B3A] hover:text-white border border-[#061B3A]/15 text-xs font-extrabold transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Profile</span>
                        </button>
                        <PublicMagneticButton
                          type="button"
                          onClick={() => onBookDoctor(doc.name, doc.department)}
                          className="min-h-[44px] py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white text-xs font-extrabold shadow-md cursor-pointer"
                        >
                          <CalendarCheck className="w-3.5 h-3.5" />
                          <span>Book Now</span>
                        </PublicMagneticButton>
                      </div>
                    </div>
                  </PublicTiltCard>
                </PublicReveal>
              )
            })}
          </div>
        ) : (
          <div className="max-w-xl mx-auto p-8 rounded-3xl bg-white/5 border border-white/15 text-center space-y-3">
            <UserRound className="w-10 h-10 text-[#FF2A92] mx-auto" />
            <p className="text-sm font-bold text-white">
              Specialist directory updates automatically from NAAFIC Hospital administration.
            </p>
          </div>
        )}
      </div>

      {/* Doctor Profile Modal (Bottom-Sheet on Mobile, Centered on Desktop) */}
      {profileDoctor && (
        <div
          className="fixed inset-0 z-[70] bg-[#041229]/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setProfileDoctor(null)}
        >
          <div
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white text-[#061B3A] border border-[#061B3A]/15 shadow-2xl overflow-hidden max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 bg-[#061B3A] text-white flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <img
                  src={resolveDoctorPortrait(profileDoctor, 0)}
                  alt={profileDoctor.name}
                  className="w-16 h-16 rounded-2xl object-cover object-top border-2 border-[#F50078]"
                />
                <div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F50078] text-[10px] font-black uppercase tracking-wider">
                    {profileDoctor.department}
                  </span>
                  <h3 className="text-lg font-black mt-1">{profileDoctor.name}</h3>
                  <div className="text-xs text-white/70 font-medium">NAAFIC Specialist Hospital</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileDoctor(null)}
                aria-label="Close doctor profile"
                className="p-2 rounded-xl bg-white/10 hover:bg-[#F50078] text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#F5F7FC] border border-[#061B3A]/10">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#061B3A]/55">
                    Department
                  </div>
                  <div className="text-sm font-black text-[#061B3A] mt-0.5">{profileDoctor.department}</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FFF0F7] border border-[#F50078]/20">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#F50078]">
                    Availability
                  </div>
                  <div className="text-sm font-black text-[#061B3A] mt-0.5 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#F50078]" />
                    <span>{profileDoctor.status}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-black uppercase tracking-wider text-[#061B3A]/60 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#F50078]" />
                  <span>Clinic &amp; Consultation Details</span>
                </div>
                <p className="text-xs sm:text-sm text-[#061B3A]/75 leading-relaxed font-medium">
                  {profileDoctor.name} practices in the <strong>{profileDoctor.department}</strong> department at NAAFIC Specialist Hospital, with direct access to in-house clinical laboratory, digital radiology imaging, and pharmacy dispensing.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-black uppercase tracking-wider text-[#061B3A]/60">
                  Available Appointment Windows
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {availableSlots.slice(0, 8).map((slot) => (
                    <span
                      key={slot}
                      className="px-2.5 py-1 rounded-lg bg-[#F5F7FC] border border-[#061B3A]/10 text-[11px] font-bold text-[#061B3A]"
                    >
                      {slot}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[#061B3A]/10 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setProfileDoctor(null)}
                  className="px-4 py-2.5 rounded-xl bg-[#F5F7FC] hover:bg-[#061B3A]/10 text-[#061B3A] text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
                <PublicMagneticButton
                  type="button"
                  onClick={() => {
                    const name = profileDoctor.name
                    const dept = profileDoctor.department
                    setProfileDoctor(null)
                    onBookDoctor(name, dept)
                  }}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white text-xs font-extrabold shadow-md cursor-pointer"
                >
                  <CalendarCheck className="w-4 h-4" />
                  <span>Book Appointment</span>
                </PublicMagneticButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
