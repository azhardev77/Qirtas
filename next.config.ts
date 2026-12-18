import type { NextConfig } from 'next';

const TOKEN_SECURITY_HEADERS = [
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Cache-Control', value: 'no-store' },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: '/d/:path*',
        headers: [
          ...TOKEN_SECURITY_HEADERS,
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/api/download',
        headers: TOKEN_SECURITY_HEADERS,
      },
    ];
  },
};

export default nextConfig;
