import type { Metadata } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import "./globals.css";

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-sans-thai",
  display: "swap",
});

export const metadata: Metadata = {
  title: "eSchool Print — ระบบคำนวณต้นทุนและสั่งผลิตสื่อการสอน | โรงเรียนสาธิต มมส. (ฝ่ายมัธยม)",
  description:
    "ระบบอัปโหลดเอกสารประกอบการสอน คำนวณต้นทุนการพิมพ์-เข้าเล่ม ตั้งราคาขาย และแจ้งรายการหนังสือประจำห้องเรียน สำหรับโรงเรียนสาธิตมหาวิทยาลัยมหาสารคาม (ฝ่ายมัธยม)",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" data-theme="light" className={notoSansThai.variable} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
