"use client";

import React, { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Image as ImageIcon, Video, Zap, Download, Loader2, Info, Settings2, SlidersHorizontal, ArrowRight, CheckCircle2 } from "lucide-react";
import DragDropZone from "@/src/components/upscaler/DragDropZone";
import ProSettingsPanel from "@/src/components/upscaler/ProSettingsPanel";
import { upscalerService, MediaMetadata } from "@/src/services/upscaler";

type Tab = "image" | "video";

// Helper: Phân loại độ phân giải
const getResolutionLabel = (w?: number, h?: number) => {
  if (!w || !h) return "N/A";
  const p = Math.min(w, h);
  if (p >= 4320) return "8K";
  if (p >= 2160) return "4K";
  if (p >= 1440) return "2K (QHD)";
  if (p >= 1080) return "FHD (1080p)";
  if (p >= 720) return "HD (720p)";
  return "SD";
};

export default function UpscalerPage() {
  const [activeTab, setActiveTab] = useState<Tab>("image");
  const [file, setFile] = useState<File | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<MediaMetadata | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; message: string; eta?: string } | null>(null);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Options
  const [scale, setScale] = useState<number>(4);
  const [fps, setFps] = useState<number | undefined>(undefined);
  const [model, setModel] = useState<string>("realesrgan-x4plus");
  const [format, setFormat] = useState<string>("png");
  const [engineType, setEngineType] = useState<string>("ncnn");

  // Logic: Lọc danh sách FPS
  const fpsOptions = useMemo(() => {
    if (!metadata || !metadata.fps) return [60, 90, 120, 144, 240];
    const orig = metadata.fps;
    const targets = [60, 90, 120, 144, 240];
    return targets.filter(f => f >= orig);
  }, [metadata]);

  // Logic: Ước tính dung lượng
  const estimatedSize = useMemo(() => {
    if (!metadata) return "0";
    let factor = scale * 1.5;
    if (activeTab === "video" && fps && metadata.fps) factor *= (fps / metadata.fps);
    return (metadata.size_mb * factor).toFixed(2);
  }, [metadata, scale, fps, activeTab]);

  const handleFileSelect = async (selectedFile: File) => {
    setFile(selectedFile);
    setResultUrl(null);
    setMetadata(null);
    setJobId(null);
    setError(null);
    setProgress(null);
    setIsUploading(true);

    try {
      const response = await upscalerService.uploadForMetadata(selectedFile);
      setJobId(response.job_id);
      setMetadata(response.metadata);
      
      if (activeTab === "video") {
        setModel("realesr-animevideov3");
        setFormat("mp4");
        setFps(undefined);
        setEngineType("ncnn");
      } else {
        setModel("realesrgan-x4plus");
        setFormat("png");
        setEngineType("ncnn");
      }
    } catch (err: any) {
      setError(typeof err === "string" ? err : "Lỗi upload file");
    } finally {
      setIsUploading(false);
    }
  };

  const [proSettings, setProSettings] = useState<any>({
    denoise: 0, faceEnhancement: 0, deBlock: 0, haloReduction: 0,
    brightness: 0, contrast: 0, saturation: 0, gamma: 1.0, colorTemp: 0, tint: 0,
    sharpness: 0, grain: 0
  });

  const handleProcess = async () => {
    if (!jobId) return;

    setIsProcessing(true);
    setProgress({ percent: 0, message: "Đang khởi tạo kết nối..." });
    setError(null);
    setResultUrl(null);
    const now = Date.now();

    // Lắng nghe tiến trình qua SSE
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api";
    const es = new EventSource(`${apiBase}/upscale/progress/${jobId}`);
    
    let lastProgressTime = now;
    let lastProgressValue = 0;
    let speeds: number[] = [];

    es.onmessage = (e) => {
      const data = JSON.parse(e.data);
      let etaStr = "";
      
      const currentTime = Date.now();
      
      if (data.progress > lastProgressValue && data.progress < 100) {
         const deltaProgress = data.progress - lastProgressValue;
         const deltaTime = (currentTime - lastProgressTime) / 1000; // seconds
         
         if (deltaTime > 0 && data.progress >= 25) { // Calculate ETA during AI phase
            const currentSpeed = deltaProgress / deltaTime; // percent per sec
            speeds.push(currentSpeed);
            if (speeds.length > 5) speeds.shift(); // Keep last 5 samples for moving average
            
            const avgSpeed = speeds.reduce((a, b) => a + b, 0) / speeds.length;
            
            if (avgSpeed > 0) {
               const remainingProgress = 100 - data.progress;
               const remainingTime = remainingProgress / avgSpeed;
               
               if (remainingTime > 3600) {
                  etaStr = `~${(remainingTime / 3600).toFixed(1)} giờ`;
               } else if (remainingTime > 60) {
                  etaStr = `~${Math.round(remainingTime / 60)} phút`;
               } else {
                  etaStr = `~${Math.round(remainingTime)} giây`;
               }
            }
         }
         
         lastProgressValue = data.progress;
         lastProgressTime = currentTime;
      }

      setProgress(prev => {
        let finalEta = etaStr || (prev?.eta || "");
        if (!finalEta && data.progress >= 25 && data.progress < 90) {
           finalEta = "Đang tính toán...";
        }
        return {
          percent: data.progress, 
          message: data.message,
          eta: finalEta
        };
      });

      if (data.status === "completed" || data.status === "failed") {
        es.close();
      }
    };

    es.onerror = () => {
      es.close();
    };

    try {
      let blob: Blob;
      if (activeTab === "image") {
        blob = await upscalerService.upscaleImage(jobId, model, scale, format, engineType, proSettings);
      } else {
        blob = await upscalerService.upscaleVideo(jobId, model, scale, fps, format, engineType, proSettings);
      }
      setResultUrl(URL.createObjectURL(blob));
      setProgress({ percent: 100, message: "Xử lý thành công!" });
    } catch (err: any) {
      console.error(err);
      setError(err); // Hiển thị lỗi chi tiết từ backend
      setProgress(null);
      // Nếu là lỗi 404 (mất session tạm), reset để yêu cầu upload lại
      if (err.includes("404") || err.includes("Job không tồn tại")) {
        setJobId(null);
        setMetadata(null);
      }
    } finally {
      setIsProcessing(false);
      es.close();
    }
  };

  const tabs = [
    { id: "image", label: "Hình Ảnh", icon: ImageIcon },
    { id: "video", label: "Video", icon: Video },
  ] as const;

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Header */}
        <div className="text-center space-y-4">
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-500">
            MetaMedia Pro AI
          </h1>
          <p className="text-gray-400 max-w-2xl mx-auto text-lg">
            Sức mạnh AI tối thượng cho Laptop của bạn.
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-gray-900/50 backdrop-blur-xl border border-gray-800 rounded-3xl p-6 md:p-10 shadow-2xl relative overflow-hidden">
          
          {/* Tab Selector */}
          <div className="flex justify-center mb-10 relative z-10">
            <div className="flex space-x-2 bg-gray-800/80 p-1.5 rounded-2xl backdrop-blur-md border border-gray-700/50">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setActiveTab(tab.id as Tab);
                      setFile(null);
                      setJobId(null);
                      setMetadata(null);
                      setResultUrl(null);
                      setProgress(null);
                      setError(null);
                    }}
                    className={`relative flex items-center space-x-2 px-8 py-3 rounded-xl font-medium transition-all ${
                      isActive ? "text-white" : "text-gray-400 hover:text-gray-200"
                    }`}
                  >
                    {isActive && (
                      <motion.div layoutId="activeTab" className="absolute inset-0 bg-gradient-to-r from-blue-600/80 to-purple-600/80 rounded-xl" transition={{ type: "spring", bounce: 0.2, duration: 0.6 }} />
                    )}
                    <Icon className="w-5 h-5 relative z-10" />
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 relative z-10">
            
            {/* Left: Input & Config */}
            <div className="lg:col-span-7 space-y-8">
              <section className="space-y-4">
                <div className="flex items-center space-x-2 text-blue-400">
                  <div className="p-2 bg-blue-500/10 rounded-lg"><ImageIcon className="w-5 h-5" /></div>
                  <h3 className="text-xl font-bold">1. Chọn nội dung gốc</h3>
                </div>
                <DragDropZone key={activeTab} acceptedType={activeTab} onFileSelect={handleFileSelect} />
              </section>

              <AnimatePresence>
                {metadata && (
                  <div className="space-y-8">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Metadata Card */}
                      <div className="bg-gray-800/40 border border-gray-700/50 rounded-2xl p-5 space-y-4">
                        <div className="flex items-center space-x-2 text-purple-400 mb-2">
                          <Info className="w-5 h-5" />
                          <h4 className="font-semibold">Thông tin gốc ({getResolutionLabel(metadata.width, metadata.height)})</h4>
                        </div>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                          <div className="space-y-1">
                            <p className="text-gray-500">Độ phân giải</p>
                            <p className="font-medium text-gray-200">{metadata.width}x{metadata.height}</p>
                          </div>
                          <div className="space-y-1">
                            <p className="text-gray-500">Dung lượng</p>
                            <p className="font-medium text-gray-200">{metadata.size_mb} MB</p>
                          </div>
                          
                          {activeTab === "video" ? (
                            <>
                              <div className="space-y-1"><p className="text-gray-500">FPS / Codec</p><p className="font-medium text-gray-200">{metadata.fps} / {metadata.codec}</p></div>
                              <div className="space-y-1"><p className="text-gray-500">Thời lượng / Bitrate</p><p className="font-medium text-gray-200">{metadata.duration}s / {metadata.bitrate}</p></div>
                              {metadata.pix_fmt && <div className="space-y-1 col-span-2"><p className="text-gray-500">Color Format</p><p className="font-medium text-gray-200 uppercase">{metadata.pix_fmt}</p></div>}
                            </>
                          ) : (
                            <>
                              {metadata.camera && metadata.camera !== "Unknown" && (
                                <div className="space-y-1"><p className="text-gray-500">Thiết bị</p><p className="font-medium text-gray-200">{metadata.camera}</p></div>
                              )}
                              {metadata.iso && metadata.iso !== "Unknown" && (
                                <div className="space-y-1"><p className="text-gray-500">ISO / Exposure</p><p className="font-medium text-gray-200">{metadata.iso} / {metadata.shutter}</p></div>
                              )}
                              {metadata.aperture && metadata.aperture !== "Unknown" && (
                                <div className="space-y-1"><p className="text-gray-500">Khẩu độ / Ống kính</p><p className="font-medium text-gray-200 truncate max-w-[120px]" title={metadata.lens}>{metadata.aperture} / {metadata.lens}</p></div>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {/* Options Card */}
                      <div className="bg-gray-800/40 border border-gray-700/50 rounded-2xl p-5 space-y-4 relative overflow-hidden">
                        <div className="flex items-center space-x-2 text-blue-400 mb-2">
                          <Settings2 className="w-5 h-5" />
                          <h4 className="font-semibold">Cấu hình mục tiêu</h4>
                        </div>
                        
                        <div className="space-y-4 text-sm">
                          <div className="space-y-2">
                            <label className="text-gray-500">Độ phân giải mục tiêu</label>
                            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-2 max-h-[250px] overflow-y-auto pr-2 scrollbar-hide">
                              {[0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.25, 2.5, 2.75, 3.0, 3.25, 3.5, 3.75, 4.0].map((s) => (
                                <button key={s} onClick={() => setScale(s)} className={`px-2 py-2 rounded-lg border transition-all text-left flex-1 ${scale === s ? "bg-blue-600 border-blue-500 text-white shadow-lg" : "border-gray-700 text-gray-400 hover:border-gray-500 bg-gray-800/50"}`}>
                                  <p className="text-xs opacity-80">{s === 1.0 ? "1x (Gốc)" : `${s}x ${s < 1 ? "Down" : "Up"}`}</p>
                                  <p className="font-bold text-sm truncate">{getResolutionLabel(Math.round((metadata.width || 0) * s), Math.round((metadata.height || 0) * s))}</p>
                                  <p className="text-[10px] opacity-50">{Math.round((metadata.width || 0) * s)}x{Math.round((metadata.height || 0) * s)}</p>
                                </button>
                              ))}
                            </div>
                          </div>

                          {activeTab === "video" && (
                            <div className="space-y-2">
                              <label className="text-gray-500">Tốc độ khung hình (FPS)</label>
                              <div className="flex space-x-2 overflow-x-auto pb-1 scrollbar-hide">
                                <button onClick={() => setFps(undefined)} className={`px-4 py-1.5 rounded-lg border whitespace-nowrap transition-all ${fps === undefined ? "bg-purple-600 border-purple-500 text-white" : "border-gray-700 text-gray-400"}`}>Gốc ({metadata.fps})</button>
                                {fpsOptions.map((f) => (
                                  <button key={f} onClick={() => setFps(f)} className={`px-4 py-1.5 rounded-lg border whitespace-nowrap transition-all ${fps === f ? "bg-purple-600 border-purple-500 text-white" : "border-gray-700 text-gray-400"}`}>{f} FPS</button>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="space-y-2">
                            <label className="text-gray-500">Model AI (Tốc độ & Chất lượng)</label>
                            <div className="flex flex-wrap gap-2">
                              <button onClick={() => {setModel("realesrgan-x4plus"); setEngineType("onnx");}} className={`px-3 py-1.5 rounded-lg border text-[10px] transition-all w-full md:flex-1 ${engineType === "onnx" ? "bg-blue-600 border-blue-500 text-white" : "border-blue-900 text-blue-300 hover:border-blue-700"}`}>ONNX NPU/GPU (Siêu tốc)</button>
                              {activeTab === "image" ? (
                                <>
                                  <button onClick={() => {setModel("realesrgan-x4plus"); setEngineType("ncnn");}} className={`px-3 py-1.5 rounded-lg border text-[10px] transition-all flex-1 min-w-[100px] ${engineType === "ncnn" && model === "realesrgan-x4plus" ? "bg-orange-600 border-orange-500 text-white" : "border-gray-700 text-gray-400 hover:border-gray-500"}`}>RealESRGAN (Chi tiết)</button>
                                  <button onClick={() => {setModel("realesrnet-x4plus"); setEngineType("ncnn");}} className={`px-3 py-1.5 rounded-lg border text-[10px] transition-all flex-1 min-w-[100px] ${engineType === "ncnn" && model === "realesrnet-x4plus" ? "bg-orange-600 border-orange-500 text-white" : "border-gray-700 text-gray-400 hover:border-gray-500"}`}>RealESRNet (Khử nhiễu)</button>
                                  <button onClick={() => {setModel("realesrgan-x4plus-anime"); setEngineType("ncnn");}} className={`px-3 py-1.5 rounded-lg border text-[10px] transition-all flex-1 min-w-[100px] ${engineType === "ncnn" && model === "realesrgan-x4plus-anime" ? "bg-orange-600 border-orange-500 text-white" : "border-gray-700 text-gray-400 hover:border-gray-500"}`}>Anime 2D</button>
                                </>
                              ) : (
                                <>
                                  <button onClick={() => {setModel("realesr-animevideov3"); setEngineType("ncnn");}} className={`px-3 py-1.5 rounded-lg border text-[10px] transition-all flex-1 min-w-[100px] ${engineType === "ncnn" && model === "realesr-animevideov3" ? "bg-orange-600 border-orange-500 text-white" : "border-gray-700 text-gray-400 hover:border-gray-500"}`}>Anime Video V3 (Mặc định)</button>
                                  <button onClick={() => {setModel("realesrgan-x4plus"); setEngineType("ncnn");}} className={`px-3 py-1.5 rounded-lg border text-[10px] transition-all flex-1 min-w-[100px] ${engineType === "ncnn" && model === "realesrgan-x4plus" ? "bg-orange-600 border-orange-500 text-white" : "border-gray-700 text-gray-400 hover:border-gray-500"}`}>RealESRGAN (Chi tiết, Chậm)</button>
                                  <button onClick={() => {setModel("realesrnet-x4plus"); setEngineType("ncnn");}} className={`px-3 py-1.5 rounded-lg border text-[10px] transition-all flex-1 min-w-[100px] ${engineType === "ncnn" && model === "realesrnet-x4plus" ? "bg-orange-600 border-orange-500 text-white" : "border-gray-700 text-gray-400 hover:border-gray-500"}`}>RealESRNet (Khử nhiễu)</button>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="space-y-2">
                            <label className="text-gray-500">Định dạng đầu ra</label>
                            <div className="flex space-x-2">
                              {(activeTab === "image" ? ["PNG", "JPG", "WEBP"] : ["MP4", "MKV", "MOV"]).map((fmt) => (
                                <button key={fmt} onClick={() => setFormat(fmt.toLowerCase())} className={`px-3 py-1.5 rounded-lg border flex-1 transition-all ${format.toUpperCase() === fmt ? "bg-green-600 border-green-500 text-white" : "border-gray-700 text-gray-400"}`}>{fmt}</button>
                              ))}
                            </div>
                          </div>

                          <div className="pt-2 border-t border-gray-700/50 flex items-center justify-between text-[11px]">
                            <span className="text-gray-500">Dung lượng dự kiến:</span>
                            <span className="text-yellow-500 font-bold">~{estimatedSize} MB</span>
                          </div>
                        </div>
                      </div>
                    </motion.div>

                    <motion.div 
                      initial={{ opacity: 0, y: 20 }} 
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.1 }}
                    >
                      <ProSettingsPanel settings={proSettings} onChange={setProSettings} />
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>

              {/* Progress & Error */}
              <div className="space-y-4">
                {progress && (
                  <div className="w-full space-y-2 p-4 bg-gray-800/50 border border-gray-700 rounded-2xl">
                    <div className="flex justify-between text-xs font-medium text-gray-400">
                      <span>{progress.message}</span>
                      <div className="flex items-center space-x-2">
                        {progress.eta && <span className="text-blue-400 font-bold animate-pulse">Dự kiến: {progress.eta}</span>}
                        <span>{progress.percent}%</span>
                      </div>
                    </div>
                    <div className="w-full bg-gray-900 rounded-full h-2 overflow-hidden border border-gray-700">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${progress.percent}%` }}
                        className="h-full bg-gradient-to-r from-blue-500 to-purple-500"
                      />
                    </div>
                  </div>
                )}

                {error && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-4 bg-red-500/10 border border-red-500/50 rounded-2xl">
                    <div className="flex items-center space-x-2 text-red-400 font-bold mb-2 text-sm uppercase">
                      <Zap className="w-4 h-4" />
                      <span>Chi tiết lỗi hệ thống:</span>
                    </div>
                    <p className="text-red-300 text-xs font-mono break-words leading-relaxed">
                      {error}
                    </p>
                  </motion.div>
                )}

                <button onClick={handleProcess} disabled={!jobId || isProcessing || isUploading} className="w-full flex items-center justify-center space-x-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 disabled:from-gray-800 disabled:to-gray-900 disabled:text-gray-600 disabled:cursor-not-allowed text-white font-bold py-5 px-8 rounded-2xl transition-all duration-300 shadow-xl hover:shadow-blue-500/25 active:scale-[0.98]">
                  {isUploading ? (<><Loader2 className="w-6 h-6 animate-spin text-blue-400" /><span>Đang phân tích Media...</span></>) : 
                   isProcessing ? (<><Loader2 className="w-6 h-6 animate-spin text-white" /><span>Đang chạy AI...</span></>) : 
                   (<><Zap className={`w-6 h-6 ${jobId ? "text-yellow-400 animate-pulse" : ""}`} /><span>{jobId ? "Bắt đầu nâng cấp" : "Vui lòng chọn file"}</span></>)}
                </button>
              </div>
            </div>

            {/* Right: Preview */}
            <div className="lg:col-span-5 flex flex-col space-y-4">
              <div className="flex items-center space-x-2 text-purple-400">
                <div className="p-2 bg-purple-500/10 rounded-lg"><SlidersHorizontal className="w-5 h-5" /></div>
                <h3 className="text-xl font-bold">2. Kết quả</h3>
              </div>
              <div className="flex-1 bg-gray-900/80 border-2 border-dashed border-gray-800 rounded-3xl flex flex-col items-center justify-center p-8 min-h-[400px] relative overflow-hidden">
                <AnimatePresence mode="wait">
                  {!resultUrl && !isProcessing && !isUploading && (<motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-gray-600 text-center space-y-4"><Zap className="w-12 h-12 mx-auto opacity-10" /><p>Kết quả sẽ xuất hiện tại đây</p></motion.div>)}
                  {(isProcessing || isUploading) && (<motion.div key="loader" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center space-y-6"><Loader2 className="w-16 h-16 animate-spin text-blue-500" /><div className="text-center space-y-2"><p className="text-xl font-bold text-blue-400">{isUploading ? "Đang phân tích..." : "Đang xử lý..."}</p><p className="text-sm text-gray-500">{activeTab === "video" ? "Quá trình này tốn nhiều thời gian." : "Đang nâng cấp từng pixel..."}</p></div></motion.div>)}
                  {resultUrl && !isProcessing && (
                    <motion.div 
                      key="result" 
                      initial={{ opacity: 0, scale: 0.95 }} 
                      animate={{ opacity: 1, scale: 1 }} 
                      className="w-full h-full flex flex-col space-y-4"
                    >
                      <div className="flex-1 w-full flex items-center justify-center bg-black/40 rounded-2xl overflow-hidden border border-gray-700/50 group relative">
                        {activeTab === "image" ? (
                          <img src={resultUrl} alt="Upscaled" className="max-w-full max-h-[350px] object-contain" />
                        ) : (
                          <video src={resultUrl} controls className="max-w-full max-h-[350px]" />
                        )}
                        
                        {/* Status Overlay */}
                        <div className="absolute top-4 left-4 bg-green-500/80 backdrop-blur-md text-white text-[10px] font-bold px-2 py-1 rounded-full flex items-center space-x-1">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>READY</span>
                        </div>
                      </div>

                      {/* Summary Report Card */}
                      <div className="bg-gray-800/40 border border-gray-700/50 rounded-2xl p-4 space-y-3">
                        <div className="flex justify-between items-center">
                           <h4 className="text-sm font-bold text-gray-300">Báo cáo nâng cấp</h4>
                           <span className="text-[10px] text-gray-500 font-mono">Job ID: {jobId?.substring(0,8)}</span>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-3">
                           <div className="bg-gray-900/50 p-2.5 rounded-xl border border-white/5">
                              <p className="text-[10px] text-gray-500 uppercase">Thời gian thực hiện</p>
                              <p className="text-sm font-bold text-blue-400">{((Date.now() - (startTime || 0))/1000).toFixed(1)}s</p>
                           </div>
                           <div className="bg-gray-900/50 p-2.5 rounded-xl border border-white/5">
                              <p className="text-[10px] text-gray-500 uppercase">Mô hình sử dụng</p>
                              <p className="text-sm font-bold text-purple-400 truncate uppercase">{model.replace('realesrgan-','')}</p>
                           </div>
                           <div className="bg-gray-900/50 p-2.5 rounded-xl border border-white/5">
                              <p className="text-[10px] text-gray-500 uppercase">Độ phân giải mới</p>
                              <p className="text-sm font-bold text-green-400">{Math.round(metadata.width * scale)}x{Math.round(metadata.height * scale)}</p>
                           </div>
                           <div className="bg-gray-900/50 p-2.5 rounded-xl border border-white/5">
                              <p className="text-[10px] text-gray-500 uppercase">Dung lượng dự kiến</p>
                              <p className="text-sm font-bold text-yellow-400">~{estimatedSize} MB</p>
                           </div>
                        </div>

                        <a 
                          href={resultUrl} 
                          download={`MetaMedia_${activeTab}_${Math.round(metadata.width * scale)}x.${format}`} 
                          className="w-full flex items-center justify-center space-x-3 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-lg shadow-green-900/20"
                        >
                          <Download className="w-5 h-5" />
                          <span>Tải xuống kết quả</span>
                        </a>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}



