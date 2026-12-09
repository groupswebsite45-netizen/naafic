'use client'

import React from 'react'
import PatientsDirectory from '@/components/PatientsDirectory'

export default function PatientsPage() {
  return <PatientsDirectory isInsideAdminLayout={false} />
}
