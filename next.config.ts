import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "127.0.0.1",
    "localhost",
    "keelpavan.com",
    "*.keelpavan.com",
    "192.168.1.10",
    "*.trycloudflare.com",
  ],
};

export default nextConfig;
