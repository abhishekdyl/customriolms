import type { MetadataRoute } from "next";

// Next.js's native manifest route — exporting this from app/manifest.ts
// is all that's needed for Next to generate /manifest.webmanifest AND
// link it from <head> automatically; no separate public/manifest.json
// or manual <link rel="manifest"> required.
//
// Icons referenced here live in public/icons/ (see frontend/public/icons
// — generated from the --color-primary brand color in app/globals.css,
// a placeholder "R" monogram until there's a real logo to use instead).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Riosmart LMS",
    short_name: "Riosmart",
    description: "Enterprise learning, powered by AI",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F7FC",
    theme_color: "#3D5AFE",
    orientation: "portrait-primary",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
