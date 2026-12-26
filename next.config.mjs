/** @type {import('next').NextConfig} */
function buildRemotePatterns() {
  const patterns = [
    { protocol: 'http', hostname: '127.0.0.1' },
    { protocol: 'http', hostname: 'localhost' },
    { protocol: 'https', hostname: '*.supabase.co' },
  ]

  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (configuredUrl) {
    try {
      const parsed = new URL(configuredUrl)
      const protocol = parsed.protocol === 'http:' ? 'http' : 'https'
      const exists = patterns.some(
        (p) => p.protocol === protocol && p.hostname === parsed.hostname
      )
      if (!exists) {
        patterns.push({ protocol, hostname: parsed.hostname })
      }
    } catch {
      // Ignore invalid URL at config load time
    }
  }

  return patterns
}

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  images: {
    remotePatterns: buildRemotePatterns(),
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(), geolocation=()',
          },
        ],
      },
    ]
  },
}

export default nextConfig
