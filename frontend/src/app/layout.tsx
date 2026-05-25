import "./globals.css";
import { Inter } from "next/font/google";
import Navbar from "@/src/components/Navbar";

const inter = Inter({ subsets: ["latin"] });

export const metadata = {
  title: "Meta Media Pro",
  description: "Hệ thống tải đa phương tiện thế hệ mới",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body className={inter.className}>
        <Navbar /> {/* Header luôn xuất hiện ở mọi trang */}
        {/* Children chính là nội dung từ file page.tsx của bạn */}
        {children}
      </body>
    </html>
  );
}