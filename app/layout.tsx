import type { Metadata } from "next";
import {
  IBM_Plex_Sans_Thai,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
} from "next/font/google";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { LocaleProvider } from "./i18n";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const ibmPlexSansThai = IBM_Plex_Sans_Thai({
  variable: "--font-ibm-plex-thai",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "PopFlow Thailand — แผนที่ประชากรและการเดินทาง",
  description:
    "ระบบแผนที่วิเคราะห์ความหนาแน่นประชากร เส้นทางการเดินทาง และสถิติเข้า-ออกรายเขต/อำเภอของประเทศไทย",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="th"
      className={cn(
        "h-full antialiased",
        plusJakartaSans.variable,
        ibmPlexSansThai.variable,
        jetbrainsMono.variable,
      )}
    >
      <body className="min-h-full flex flex-col font-sans">
        <LocaleProvider>
          <TooltipProvider delayDuration={250}>{children}</TooltipProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
