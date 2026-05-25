"use client";

import { useState, useRef } from "react";
import { useCartStore } from "@/src/store/useCartStore";
import { Trash2, Download, X, Film, Loader2, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export default function CartDrawer({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { items, removeItem, clearCart, updateItemProgress } = useCartStore();

  const handleDownloadAll = async () => {
    if (items.length === 0) return;

    for (const item of items) {
      if (item.status === 'finished') continue;

      updateItemProgress(item.id, { status: 'downloading', progress: '0%' });

      // Kết nối SSE
      const baseUrl = process.env.NEXT_PUBLIC_API_URL;
      const url = `${baseUrl}/download?video_id=${encodeURIComponent(item.videoId)}&format_id=${encodeURIComponent(item.formatId)}&is_audio=${!!item.isAudio}&ext=${item.extension}&quality=${item.quality}`;
      const eventSource = new EventSource(url);

      eventSource.onmessage = (event) => {
        const data = JSON.parse(event.data);

        if (data.status === 'downloading') {
          updateItemProgress(item.id, {
            status: 'downloading',
            progress: data.percentage,
            speed: data.speed,
            eta: data.eta
          });
        } else if (data.status === 'finished') {
          updateItemProgress(item.id, { status: 'finished', progress: '100%' });

          // Tự động tải file về trình duyệt
          if (data.filename) {
            const downloadUrl = `${baseUrl}/files/${encodeURIComponent(data.filename)}`;
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.setAttribute('download', data.filename);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          }

          eventSource.close();
        } else if (data.status === 'error') {
          updateItemProgress(item.id, { status: 'error' });
          console.error("Lỗi tải:", data.message);
          eventSource.close();
        }
      };

      eventSource.onerror = () => {
        updateItemProgress(item.id, { status: 'error' });
        eventSource.close();
      };

      // Đợi cho đến khi mục này xong mới tải mục tiếp theo (để tránh nghẽn mạng)
      await new Promise((resolve) => {
        const checkInterval = setInterval(() => {
          const currentItem = useCartStore.getState().items.find(i => i.id === item.id);
          if (currentItem?.status === 'finished' || currentItem?.status === 'error') {
            clearInterval(checkInterval);
            resolve(true);
          }
        }, 500);
      });
    }
  };

  const handleRetryRemaining = async () => {
    const remainingItems = items.filter(item => item.status !== 'finished');
    if (remainingItems.length === 0) return;

    for (const item of remainingItems) {
      updateItemProgress(item.id, { status: 'downloading', progress: '0%' });

      const baseUrl = process.env.NEXT_PUBLIC_API_URL;
      const url = `${baseUrl}/download?video_id=${encodeURIComponent(item.videoId)}&format_id=${encodeURIComponent(item.formatId)}&is_audio=${!!item.isAudio}&ext=${item.extension}&quality=${item.quality}`;
      const eventSource = new EventSource(url);

      eventSource.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.status === 'downloading') {
          updateItemProgress(item.id, {
            status: 'downloading',
            progress: data.percentage,
            speed: data.speed,
            eta: data.eta
          });
        } else if (data.status === 'finished') {
          updateItemProgress(item.id, { status: 'finished', progress: '100%' });
          if (data.filename) {
            const downloadUrl = `${baseUrl}/files/${encodeURIComponent(data.filename)}`;
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.setAttribute('download', data.filename);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          }
          eventSource.close();
        } else if (data.status === 'error') {
          updateItemProgress(item.id, { status: 'error' });
          console.error("Lỗi tải lại:", data.message);
          eventSource.close();
        }
      };

      eventSource.onerror = () => {
        updateItemProgress(item.id, { status: 'error' });
        eventSource.close();
      };

      await new Promise((resolve) => {
        const checkInterval = setInterval(() => {
          const currentItem = useCartStore.getState().items.find(i => i.id === item.id);
          if (currentItem?.status === 'finished' || currentItem?.status === 'error') {
            clearInterval(checkInterval);
            resolve(true);
          }
        }, 500);
      });
    }
  };

  const isAnyDownloading = items.some(i => i.status === 'downloading');
  const finishedCount = items.filter(i => i.status === 'finished').length;
  const failedCount = items.filter(i => i.status === 'error').length;
  const pendingCount = items.filter(i => !i.status || i.status === 'error').length;
  const overallProgress = items.length > 0 ? Math.round((finishedCount / items.length) * 100) : 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-50"
          />

          <motion.div
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            className="fixed right-0 top-0 h-screen w-[380px] bg-white shadow-[-20px_0_60px_-15px_rgba(0,0,0,0.1)] z-[60] flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center bg-white">
              <div className="flex items-center gap-2.5">
                <div className="bg-blue-50 p-2 rounded-xl">
                  <Film className="text-blue-600" size={18} />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 tracking-tight">Giỏ hàng tải về</h2>
                  <p className="text-[10px] text-slate-400 font-medium">{items.length} mục đã sẵn sàng</p>
                </div>
              </div>
              <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-xl transition-colors">
                <X size={18} className="text-slate-500" />
              </button>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50">
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center space-y-4">
                  <div className="w-16 h-16 bg-white rounded-full shadow-lg shadow-slate-200/50 flex items-center justify-center text-slate-200">
                    <Film size={30} />
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-slate-400 text-sm">Giỏ hàng trống</p>
                  </div>
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {items.map((item) => (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, x: 20 }}
                      className="group bg-white p-3 rounded-xl border border-slate-100 shadow-sm flex flex-col gap-3 hover:border-blue-300 transition-all duration-200"
                    >
                      <div className="flex gap-3 items-start">
                        <div className="relative flex-shrink-0 w-24 rounded-lg overflow-hidden aspect-video">
                          {item.thumbnail ? (
                            <img src={item.thumbnail} className="w-full h-full object-cover" alt="" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400">
                              <Film size={24} />
                            </div>
                          )}
                          {item.status === 'finished' && (
                            <div className="absolute inset-0 bg-green-500/20 flex items-center justify-center">
                              <CheckCircle2 className="text-green-600" size={24} />
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <h3 className="font-bold text-slate-900 text-xs line-clamp-2 leading-tight mb-1.5">{item.title}</h3>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[9px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">{item.quality}</span>
                            <span className="text-[9px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded uppercase">{item.extension}</span>
                          </div>
                        </div>

                        {!isAnyDownloading && (
                          <button onClick={() => removeItem(item.id)} className="text-slate-300 hover:text-red-500 p-1.5 rounded-lg">
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>

                      {/* Real Progress Stats */}
                      {(item.status === 'downloading' || item.status === 'finished') && (
                        <div className="space-y-1.5 pt-2 border-t border-slate-50">
                          <div className="flex justify-between items-center text-[10px] font-bold">
                            <span className={`${item.status === 'finished' ? 'text-green-600' : 'text-blue-600'} flex items-center gap-1`}>
                              {item.status === 'downloading' && <div className="w-1 h-1 bg-blue-600 rounded-full animate-pulse" />}
                              {item.status === 'finished' ? 'HOÀN THÀNH' : 'ĐANG TẢI...'}
                            </span>
                            <span className="text-slate-400">{item.progress}</span>
                          </div>

                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ 
                                width: item.progress?.includes('%') 
                                  ? item.progress.trim().split('%')[0] + '%' 
                                  : '0%' 
                              }}
                              className={`h-full ${item.status === 'finished' ? 'bg-green-500' : 'bg-blue-500'} rounded-full`}
                            />
                          </div>

                          {item.status === 'downloading' && (
                            <div className="flex justify-between text-[9px] text-slate-400 font-medium italic">
                              <span>Tốc độ: {item.speed}</span>
                              <span>Còn lại: ~{item.eta}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
            </div>

            {/* Footer */}
            {items.length > 0 && (
              <div className="px-5 py-4 border-t border-slate-100 bg-white space-y-4">
                {isAnyDownloading && (
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <div className="flex justify-between items-end mb-2">
                      <div>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Tiến độ tổng</p>
                        <p className="font-black text-slate-900 text-base">Đang tải {finishedCount}/{items.length} mục</p>
                      </div>
                      <p className="text-blue-600 font-black text-sm">{overallProgress}%</p>
                    </div>
                    <div className="h-2 w-full bg-white rounded-full overflow-hidden shadow-inner">
                      <div className="h-full bg-blue-600 transition-all duration-500" style={{ width: `${overallProgress}%` }} />
                    </div>
                  </div>
                )}

                {pendingCount > 0 && !isAnyDownloading && (
                  <div className="bg-orange-50 p-3 rounded-xl border border-orange-100 flex items-center justify-between">
                    <p className="text-[11px] font-bold text-orange-700">
                      Còn {pendingCount} mục chưa hoàn thành
                    </p>
                    <button
                      onClick={handleRetryRemaining}
                      className="text-[10px] font-black bg-orange-500 text-white px-3 py-1.5 rounded-lg hover:bg-orange-600 transition-colors uppercase"
                    >
                      Tải lại ngay
                    </button>
                  </div>
                )}

                <button
                  onClick={handleDownloadAll}
                  disabled={isAnyDownloading}
                  className={`w-full py-4 rounded-xl font-black text-sm flex items-center justify-center gap-2.5 shadow-xl transition-all active:scale-95 group ${isAnyDownloading ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/25'
                    }`}
                >
                  {isAnyDownloading ? (
                    <><Loader2 className="animate-spin" size={20} /> VUI LÒNG ĐỢI...</>
                  ) : (
                    <><Download size={20} className="group-hover:translate-y-0.5 transition-transform" /> BẮT ĐẦU TẢI XUỐNG</>
                  )}
                </button>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}