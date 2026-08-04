import path from "node:path";

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Without this, Turbopack walks up past the repo and picks up a stray
  // package-lock.json in the home directory, then warns about ignoring it.
  turbopack: {
    root: path.join(__dirname),
  },
};

export default nextConfig;
