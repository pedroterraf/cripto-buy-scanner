import type { NextConfig } from "next";

// Sin `output: "export"`: la pestaña Liquidez necesita un route handler para
// llamar a FRED con la API key del lado del servidor y cachear 6 h (ISR).
// El export estático no soporta ninguna de las dos cosas.
const nextConfig: NextConfig = {
  images: { unoptimized: true },
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
