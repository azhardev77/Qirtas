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
      {
        source: '/api/download/file',
        headers: [
          ...TOKEN_SECURITY_HEADERS,
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
      {
        source: '/api/posts/file',
        headers: [
          ...TOKEN_SECURITY_HEADERS,
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
      {
        source: '/admin/:path*',
        headers: [
          ...TOKEN_SECURITY_HEADERS,
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ];
  },
};

export default nextConfig;
