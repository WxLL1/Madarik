import { IBM_Plex_Sans_Arabic } from "next/font/google";

export const madarikFontSans = IBM_Plex_Sans_Arabic({
  variable: "--font-sans",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  adjustFontFallback: false,
  fallback: ["Madarik Arabic Fallback", "system-ui", "Tahoma", "sans-serif"],
});
