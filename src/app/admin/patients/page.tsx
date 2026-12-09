'use client'

import React from 'react'
import PatientsDirectory from '@/components/PatientsDirectory'

export default function AdminPatientsPage() {
  return <PatientsDirectory isInsideAdminLayout={true} />
}
