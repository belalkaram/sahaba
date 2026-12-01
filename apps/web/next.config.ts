import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.NEXT_STANDALONE === '1' ? { output: 'standalone' as const } : {}),
  experimental: {
    agentUpgrade: 'security',
  },
  allowedDevOrigins: [
    '192.168.1.3',
    '192.168.1.9',
    '192.168.*',
    '10.*',
    '*.local',
    'localhost',
  ],
};

export default nextConfig;
