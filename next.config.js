/** @type {import('next').NextConfig} */
const nextConfig = {
  // O redirect de barra final é feito em src/middleware.ts, que isenta /nuntech-auth/*.
  skipTrailingSlashRedirect: true,
}

module.exports = nextConfig
