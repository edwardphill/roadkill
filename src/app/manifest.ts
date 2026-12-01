import type { MetadataRoute } from "next";

// Lets people "Add to Home Screen" so reporting opens like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Roadkill",
    short_name: "Roadkill",
    description: "Report roadkill, check salvage rules, call the warden, claim a pickup.",
    start_url: "/report",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ea580c",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
