/** @type {import('next').NextConfig} */
// 允许通过内网地址访问开发服务器（Next 16 默认只放行 localhost）。
// 本机私网地址不写进仓库，放到 .env.local：DEV_ORIGINS=192.168.1.50,192.168.1.0
const devOrigins = (process.env.DEV_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const nextConfig = {
  // undici 依赖 Node 原生绑定，被打包进 server bundle 会在构建期报
  // "Cannot read properties of undefined (reading 'bind')"，必须保持外部依赖
  serverExternalPackages: ['undici'],
  transpilePackages: ['lunar-javascript'],
  ...(devOrigins.length ? { allowedDevOrigins: devOrigins } : {}),
};

module.exports = nextConfig;
