import type { MetadataRoute } from "next";
import { getDictionary } from "@/i18n/dictionaries";
import { getLocale } from "@/i18n/server";

// Dynamic (reads the locale cookie) so the installed app's name and
// description match the language the user picked.
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const locale = await getLocale();
  const { meta } = getDictionary(locale);
  return {
    id: "/",
    name: meta.title,
    short_name: "MyVizo",
    description: meta.description,
    lang: locale,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f6f5ee",
    theme_color: "#f6f5ee",
    categories: ["shopping", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
