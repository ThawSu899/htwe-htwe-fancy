import type { Metadata, Viewport } from 'next'
import './globals.css'
import { AppProvider } from '@/context/AppContext'
import { Header } from '@/components/Header'
import { BottomNav } from '@/components/BottomNav'
import { DemoBanner } from '@/components/DemoBanner'
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister'

export const metadata: Metadata = {
  title: 'ထွေးထွေး ရတနာ အငှားဆိုင် - Htwe Htwe Jewelry Rental Manager',
  description: 'Burmese Jewelry Rental Management PWA in Hinthada, Myanmar',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'ထွေးထွေး ရတနာ',
  },
}

export const viewport: Viewport = {
  themeColor: '#E6B800',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="my">
      <body className="min-h-screen flex flex-col font-myanmar bg-[#faf8f5] text-stone-900 pb-20">
        <ServiceWorkerRegister />
        <DemoBanner />
        <AppProvider>
          <Header />
          <main className="flex-1 max-w-4xl w-full mx-auto p-4">{children}</main>
          <BottomNav />
        </AppProvider>
      </body>
    </html>
  )
}
