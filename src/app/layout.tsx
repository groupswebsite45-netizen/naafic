import type { Metadata, Viewport } from 'next'
import './globals.css'
import { AuthProvider } from '@/lib/auth-context'
import { CallProvider } from '@/context/CallContext'
import GlobalCallOverlay from '@/components/calling/GlobalCallOverlay'
import { ModalProvider } from '@/components/ui/ModalProvider'
import UITextProtectionProvider from '@/components/ui/UITextProtectionProvider'
import GlobalLanguageProvider from '@/components/ui/GlobalLanguageProvider'
import PortalMotionProvider from '@/components/ui/PortalMotionProvider'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
}

export const metadata: Metadata = {
  title: 'NAAFIC HOSPITAL Management System',
  description: 'Next-Generation Hospital Management System (HMS) — Comprehensive Clinical & Administration Workstation',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon.png', type: 'image/png', sizes: '512x512' },
      { url: '/icon.png', type: 'image/png', sizes: '192x192' }
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }
    ],
    shortcut: '/favicon.ico'
  }
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon.png" type="image/png" sizes="512x512" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet" />
      </head>
      <body className="font-sans antialiased min-h-screen bg-[#F8FAFC] ui-text-protected" suppressHydrationWarning>
        <UITextProtectionProvider>
          <GlobalLanguageProvider>
            <AuthProvider>
              <CallProvider>
                <ModalProvider>
                  <PortalMotionProvider />
                  {children}
                  <GlobalCallOverlay />
                </ModalProvider>
              </CallProvider>
            </AuthProvider>
          </GlobalLanguageProvider>
        </UITextProtectionProvider>
      </body>
    </html>
  )
}
