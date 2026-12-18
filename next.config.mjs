import { networkInterfaces } from "node:os";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

/** @type {import("next").NextConfig} */
const config = {
  devIndicators: false,
  allowedDevOrigins: Object.values(networkInterfaces())
    .flat()
    .filter(address => address?.family === "IPv4")
    .map(address => address.address),
  async redirects() {
    return [{ source: "/order.html", destination: "/order", permanent: false }];
  },
  turbopack: { root: dirname(fileURLToPath(import.meta.url)) },
};

export default config;
