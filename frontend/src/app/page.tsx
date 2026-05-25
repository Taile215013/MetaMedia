"use client";

import { useState } from 'react';
import { Search, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useVideoExtraction } from '@/src/hooks/useVideoExtraction';
import VideoDetails from "@/src/components/VideoDetails";

export default function Home() {
  const [url, setUrl] = useState('');
  const { extract, metadata, loading, error, reset } = useVideoExtraction();

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url) return;
    await extract(url);
  };

  const handleClear = () => {
    setUrl('');
    reset();
  };

  return (
    <main className="min-h-screen bg-[#f8fafc] selection:bg-blue-100 selection:text-blue-700">
      <div className="max-w-4xl mx-auto px-6 py-8 md:py-8 space-y-16">
        {/* pt-8 md:pt-12 pb-16 md:pb-24 */}

        {/* Hero Section */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center space-y-6"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-50 text-blue-600 text-xs font-black uppercase tracking-widest border border-blue-100">
            <Sparkles size={14} />
            <span>AI Powered Downloader</span>
          </div>

          <h1 className="text-4xl md:text-2xl font-black text-slate-900 tracking-tighter leading-none">
            META MEDIA <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">PRO</span>
          </h1>

          <p className="max-w-2xl mx-auto text-md md:text-1xl text-slate-500 font-medium leading-relaxed">
            Hệ thống tải đa phương tiện thế hệ mới. Tốc độ cao,
            không quảng cáo và bảo mật tuyệt đối.
          </p>

          <div className="flex justify-center mt-4">
            <a href="/upscaler" className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-bold shadow-lg shadow-purple-500/30 hover:scale-105 transition-transform">
              <Sparkles size={18} />
              <span>Thử ngay AI Upscaler (Tăng nét x4)</span>
            </a>
          </div>
        </motion.div>

        {/* Search Bar */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.1 }}
          className="max-w-3xl mx-auto"
        >
          <form
            onSubmit={handleSearch}
            className="group relative flex items-center bg-white rounded-[2rem] shadow-2xl shadow-blue-500/10 border border-slate-200 p-2 focus-within:ring-4 ring-blue-500/10 focus-within:border-blue-500 transition-all duration-500"
          >
            <div className="flex-1 flex items-center">
              <Search className="ml-6 text-slate-400 group-focus-within:text-blue-500 transition-colors" size={24} />
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Dán link YouTube, TikTok hoặc Facebook..."
                className="w-full px-5 py-4 outline-none text-slate-700 bg-transparent text-xs font-medium placeholder:text-slate-300"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !url}
              className="bg-blue-600 hover:bg-blue-700 text-white px-10 py-4 rounded-2xl font-black transition-all disabled:opacity-50 disabled:grayscale shadow-lg shadow-blue-600/20 active:scale-95"
            >
              {loading ? (
                <div className="flex items-center gap-3">
                  <div className="w-5 h-5 border-4 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>ĐANG QUÉT</span>
                </div>
              ) : (
                'KIỂM TRA'
              )}
            </button>
          </form>

          {/* Error Message */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-4 p-4 bg-red-50 border border-red-100 text-red-600 rounded-2xl text-center font-bold text-sm"
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Content Section */}
        <div className="relative">
          <AnimatePresence mode="wait">
            {metadata ? (
              <motion.div
                key="metadata"
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -40 }}
                transition={{ duration: 0.5, ease: "circOut" }}
              >
                <div className="flex justify-center mb-8">
                  <button
                    onClick={handleClear}
                    className="text-slate-400 hover:text-slate-600 text-xs font-black uppercase tracking-widest flex items-center gap-2 transition-colors"
                  >
                    Làm mới tìm kiếm
                  </button>
                </div>
                <VideoDetails data={metadata} />
              </motion.div>
            ) : !loading ? (
              <motion.div
                key="placeholder"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center py-24 space-y-4"
              >
                <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-slate-300">
                  <Search size={40} />
                </div>
                <div className="space-y-1">
                  <p className="text-xl font-bold text-slate-400">Hệ thống đang chờ lệnh</p>
                  <p className="text-slate-300 text-sm">Vui lòng nhập đường dẫn video để bắt đầu</p>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

      </div>
    </main>
  );
}