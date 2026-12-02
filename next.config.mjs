/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['knopika'],
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
