import "./globals.css";

export const metadata = {
  title: "Relevé BAL",
  description: "Relevé des noms sur les boîtes aux lettres, par photo.",
  appleWebApp: { capable: true, title: "Relevé BAL", statusBarStyle: "default" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1d4e89",
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
