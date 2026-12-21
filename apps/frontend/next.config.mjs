import { fileURLToPath } from 'node:url';

const config = {
  poweredByHeader: false,
  devIndicators: false,
  outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)),
  typescript: { tsconfigPath: 'tsconfig.build.json' },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `http://localhost:${process.env.BACKEND_PORT ?? 3001}/api/:path*`,
      },
    ];
  },
};

export default config;
