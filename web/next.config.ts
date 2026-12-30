import type { NextConfig } from "next";

// Every trace is recorded ahead of time, so the site is plain static files:
// no server, no API keys and no model calls once it is deployed.
const config: NextConfig = {
  output: "export",
};

export default config;
