/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["pg", "nodemailer"],
  outputFileTracingRoot: process.cwd(),
};

export default nextConfig;
