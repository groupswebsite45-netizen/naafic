/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  swcMinify: true,
  poweredByHeader: false,
  compress: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts', 'date-fns', 'clsx', 'tailwind-merge'],
  },
  onDemandEntries: {
    // Keep all compiled admin & portal routes warm in memory instead of evicting after 60s
    maxInactiveAge: 1000 * 60 * 60,
    pagesBufferLength: 60,
  },
}

module.exports = nextConfig
