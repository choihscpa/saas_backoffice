/** @type {import('next').NextConfig} */
const nextConfig = {
  // 환경에 따라 배포 대상 변경 가능 (Vercel → ECS 전환 시 standalone 사용)
  output: process.env.BUILD_STANDALONE === 'true' ? 'standalone' : undefined,

  experimental: {
    serverComponentsExternalPackages: ['@prisma/client', 'bcryptjs'],
  },

  images: {
    remotePatterns: [
      // 로컬 MinIO
      { protocol: 'http', hostname: 'localhost', port: '9000' },
      // Cloudflare R2 (운영)
      { protocol: 'https', hostname: '*.r2.cloudflarestorage.com' },
      // AWS S3 (800명 전환 시)
      { protocol: 'https', hostname: '*.s3.ap-northeast-2.amazonaws.com' },
    ],
  },

  // 헤더 보안 설정
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
        ],
      },
    ]
  },
}

module.exports = nextConfig
