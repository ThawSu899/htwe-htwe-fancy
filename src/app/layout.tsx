import type { Metadata, Viewport } from 'next'
import { Noto_Sans_Myanmar } from 'next/font/google'
import './globals.css'
import { AppProvider } from '@/context/AppContext'
import { FeedbackProvider } from '@/components/ui/FeedbackProvider'
import { Header } from '@/components/Header'
import { BottomNav } from '@/components/BottomNav'
import { DemoBanner } from '@/components/DemoBanner'
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister'

const notoSansMyanmar = Noto_Sans_Myanmar({
  subsets: ['myanmar'],
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-noto-sans-myanmar',
})

export const metadata: Metadata = {
  title: 'ထွေးထွေး ရတနာ အငှားဆိုင် - Htwe Htwe Jewelry Rental Manager',
  description: 'Burmese Jewelry Rental Management PWA in Hinthada, Myanmar',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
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
    <html lang="my" className={notoSansMyanmar.variable}>
      <body className="min-h-screen flex flex-col font-myanmar bg-[#faf8f5] text-stone-900 pb-20">
        <ServiceWorkerRegister />
        <DemoBanner />
        <AppProvider>
          <FeedbackProvider>
            <Header />
            <main className="flex-1 max-w-4xl w-full mx-auto p-4">{children}</main>
            <BottomNav />
          </FeedbackProvider>
        </AppProvider>
      </body>
    </html>
  )
}
