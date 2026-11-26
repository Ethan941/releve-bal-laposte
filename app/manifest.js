export default function manifest() {
  return {
    name: "Relevé BAL",
    short_name: "Relevé BAL",
    description: "Relevé des noms sur les boîtes aux lettres, par photo.",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f4f1",
    theme_color: "#1d4e89",
    lang: "fr",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
