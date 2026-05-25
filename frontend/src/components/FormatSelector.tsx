"use client";

import { useState } from "react";
import { Video, Music, Download } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { VideoFormat } from "@/src/types/video";

interface FormatSelectorProps {
  videoFormats: VideoFormat[];
  audioFormats: VideoFormat[];
  onAdd: (selectedFormat: VideoFormat) => void;
}

// ─── Helper: chuẩn hoá tên codec để hiển thị đẹp ───
const normalizeCodecLabel = (acodec?: string): string => {
  if (!acodec) return "UNKNOWN";
  const c = acodec.toLowerCase();
  if (c.startsWith("mp4a")) return "AAC";
  if (c.includes("opus")) return "OPUS";
  if (c.includes("vorbis")) return "VORBIS";
  if (c.includes("mp3")) return "MP3";
  if (c.includes("flac")) return "FLAC";
  return acodec.toUpperCase();
};

/** Virtual MP3 presets do backend tạo ra (format_id = "mp3_NNN") */
const isVirtualMp3 = (f: VideoFormat) => f.format_id.startsWith("mp3_");

// ─── Nhóm danh sách audio theo codec (chỉ stream gốc, bỏ virtual) ───
const groupByCodec = (formats: VideoFormat[]): { codec: string; items: VideoFormat[] }[] => {
  const map = new Map<string, VideoFormat[]>();
  for (const f of formats) {
    if (isVirtualMp3(f)) continue; // tách riêng, không nhóm chung
    const key = normalizeCodecLabel(f.acodec);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(f);
  }
  const PRIORITY = ["FLAC", "AAC", "OPUS", "VORBIS"];
  const ordered: { codec: string; items: VideoFormat[] }[] = [];
  for (const codec of PRIORITY) {
    if (map.has(codec)) ordered.push({ codec, items: map.get(codec)! });
  }
  for (const [codec, items] of map) {
    if (!PRIORITY.includes(codec)) ordered.push({ codec, items });
  }
  return ordered;
};

// ─── Badge màu theo codec ───
const CODEC_COLORS: Record<string, string> = {
  FLAC: "bg-emerald-100 text-emerald-700",
  AAC: "bg-blue-100 text-blue-700",
  OPUS: "bg-violet-100 text-violet-700",
  MP3: "bg-orange-100 text-orange-700",
  VORBIS: "bg-pink-100 text-pink-700",
};
const getCodecColor = (codec: string) =>
  CODEC_COLORS[codec] ?? "bg-slate-100 text-slate-600";

// ─── Nhóm danh sách video theo Định dạng (Extension) ───
const groupByExtension = (formats: VideoFormat[]): { ext: string; items: VideoFormat[] }[] => {
  const map = new Map<string, VideoFormat[]>();
  for (const f of formats) {
    const key = (f.extension || "UNKNOWN").toUpperCase();
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(f);
  }
  const PRIORITY = ["MP4", "WEBM", "MKV"];
  const ordered: { ext: string; items: VideoFormat[] }[] = [];
  for (const ext of PRIORITY) {
    if (map.has(ext)) ordered.push({ ext, items: map.get(ext)! });
  }
  for (const [ext, items] of map) {
    if (!PRIORITY.includes(ext)) ordered.push({ ext, items });
  }
  return ordered;
};

export default function FormatSelector({ videoFormats, audioFormats, onAdd }: FormatSelectorProps) {
  const [type, setType] = useState<"video" | "audio">("video");
  const [selectedId, setSelectedId] = useState<string>("");

  const handleAddClick = () => {
    const allFormats = [...(videoFormats || []), ...(audioFormats || [])];
    const selected = allFormats.find((f) => f.format_id === selectedId);
    if (selected) {
      onAdd(selected);
      setSelectedId("");
    }
  };

  // ─── Tách virtual MP3 và native audio ───
  const virtualMp3Formats = (audioFormats || []).filter(isVirtualMp3);
  const audioGroups = groupByCodec(audioFormats || []); // đã bỏ virtual bên trong hàm

  // ─── Video: label hiển thị ───
  const getVideoNote = (f: VideoFormat) => f.note || "";

  return (
    <div className="flex flex-col space-y-6">

      {/* ─── Tab Switcher ─── */}
      <div className="flex p-1 bg-slate-100/80 backdrop-blur-sm rounded-xl w-fit">
        <button
          onClick={() => { setType("video"); setSelectedId(""); }}
          className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-bold transition-all duration-300 ${type === "video" ? "bg-white text-blue-600 shadow-md" : "text-slate-500 hover:text-slate-800"
            }`}
        >
          <Video size={18} /> Video
        </button>
        <button
          onClick={() => { setType("audio"); setSelectedId(""); }}
          className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-bold transition-all duration-300 ${type === "audio" ? "bg-white text-purple-600 shadow-md" : "text-slate-500 hover:text-slate-800"
            }`}
        >
          <Music size={18} /> Audio
        </button>
      </div>

      {/* ─── Nội dung ─── */}
      <AnimatePresence mode="wait">

        {/* === VIDEO TAB — Nhóm theo Định dạng (Extension) === */}
        {type === "video" && (
          <motion.div
            key="video"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="space-y-6"
          >
            {groupByExtension(videoFormats || []).map(({ ext, items }) => (
              <div key={ext}>
                <div className="flex items-center gap-3 mb-3">
                  <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-blue-100 text-blue-700">
                    {ext}
                  </span>
                  <div className="flex-1 h-[1px] bg-slate-100" />
                  <span className="text-[10px] text-slate-300 font-medium">{items.length} tuỳ chọn</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                  {items.map((f, i) => (
                    <motion.button
                      key={f.format_id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, delay: i * 0.03 }}
                      onClick={() => setSelectedId(f.format_id)}
                      className={`group flex flex-col p-3 rounded-2xl border-2 transition-all relative overflow-hidden text-left ${selectedId === f.format_id
                          ? "border-blue-500 bg-blue-50/60 ring-4 ring-blue-500/10"
                          : "border-slate-100 bg-white hover:border-slate-300 hover:shadow-md"
                        }`}
                    >
                      <span className={`font-black text-sm ${selectedId === f.format_id ? "text-blue-700" : "text-slate-800"}`}>
                        {f.resolution || "Original"}
                      </span>
                      {getVideoNote(f) && (
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-tight mt-0.5">
                          {getVideoNote(f)}
                        </span>
                      )}
                      <div className="flex items-center gap-1 mt-1.5">
                        {f.vcodec && f.vcodec !== "none" && (
                          <span className="text-[9px] bg-slate-100 px-1.5 py-0.5 rounded font-black text-slate-500 uppercase">
                            {f.vcodec.split('.')[0]}
                          </span>
                        )}
                        {f.filesize && (
                          <span className="text-[9px] text-slate-400">
                            {(f.filesize / (1024 * 1024)).toFixed(1)}MB
                          </span>
                        )}
                      </div>
                      {selectedId === f.format_id && (
                        <motion.div layoutId="active-v" className="absolute bottom-0 left-0 h-1 bg-blue-500 w-full" />
                      )}
                    </motion.button>
                  ))}
                </div>
              </div>
            ))}
          </motion.div>
        )}

        {/* === AUDIO TAB — Nhóm theo Codec === */}
        {type === "audio" && (
          <motion.div
            key="audio"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="space-y-6"
          >
            {/* Native streams (AAC, OPUS, FLAC...) */}
            {audioGroups.map(({ codec, items }) => (
              <div key={codec}>
                <div className="flex items-center gap-3 mb-3">
                  <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${getCodecColor(codec)}`}>
                    {codec}
                  </span>
                  <div className="flex-1 h-[1px] bg-slate-100" />
                  <span className="text-[10px] text-slate-300 font-medium">{items.length} tuỳ chọn</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {items.map((f, i) => (
                    <motion.button
                      key={f.format_id}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.15, delay: i * 0.04 }}
                      onClick={() => setSelectedId(f.format_id)}
                      className={`group flex flex-col items-start p-3 rounded-xl border-2 transition-all relative overflow-hidden text-left ${selectedId === f.format_id
                          ? "border-purple-500 bg-purple-50/60 ring-4 ring-purple-500/10"
                          : "border-slate-100 bg-white hover:border-slate-300 hover:shadow-md"
                        }`}
                    >
                      <span className={`font-black text-sm leading-tight ${selectedId === f.format_id ? "text-purple-700" : "text-slate-800"
                        }`}>
                        {f.abr ? `${Math.round(f.abr)} kbps` : "HQ"}
                      </span>
                      <span className="text-[9px] bg-slate-100 px-1.5 py-0.5 rounded font-black text-slate-500 uppercase mt-1">
                        {f.extension}
                      </span>
                      {f.filesize && (
                        <span className="text-[9px] text-slate-400 mt-0.5">
                          {(f.filesize / (1024 * 1024)).toFixed(1)} MB
                        </span>
                      )}
                      {selectedId === f.format_id && (
                        <motion.div layoutId="active-a" className="absolute bottom-0 left-0 h-1 bg-purple-500 w-full" />
                      )}
                    </motion.button>
                  ))}
                </div>
              </div>
            ))}

            {/* ─── Virtual MP3 Convert Section ─── */}
            {virtualMp3Formats.length > 0 && (
              <div>
                <div className="flex items-center gap-3 mb-3">
                  <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-gradient-to-r from-orange-100 to-red-100 text-orange-700">
                    🔄 CONVERT MP3
                  </span>
                  <div className="flex-1 h-[1px] bg-orange-100" />
                  <span className="text-[10px] text-slate-400 font-medium">Cần FFmpeg · Từ nguồn tốt nhất</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {virtualMp3Formats.map((f, i) => (
                    <motion.button
                      key={f.format_id}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.15, delay: i * 0.05 }}
                      onClick={() => setSelectedId(f.format_id)}
                      className={`group flex flex-col items-start p-3 rounded-xl border-2 border-dashed transition-all relative overflow-hidden text-left ${selectedId === f.format_id
                          ? "border-orange-500 bg-orange-50/60 ring-4 ring-orange-500/10"
                          : "border-orange-200 bg-orange-50/30 hover:border-orange-400 hover:bg-orange-50"
                        }`}
                    >
                      <span className={`font-black text-sm leading-tight ${selectedId === f.format_id ? "text-orange-700" : "text-slate-800"
                        }`}>
                        {f.abr ? `${Math.round(f.abr)} kbps` : "MP3"}
                      </span>
                      <span className="text-[9px] bg-orange-100 text-orange-600 px-1.5 py-0.5 rounded font-black uppercase mt-1">
                        MP3
                      </span>
                      <span className="text-[9px] text-orange-400 mt-0.5 font-medium">
                        converted
                      </span>
                      {selectedId === f.format_id && (
                        <motion.div layoutId="active-mp3" className="absolute bottom-0 left-0 h-1 bg-orange-500 w-full" />
                      )}
                    </motion.button>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Action Button ─── */}
      <div className="pt-4 border-t border-slate-100">
        <button
          disabled={!selectedId}
          onClick={handleAddClick}
          className={`group w-full py-4 rounded-2xl font-black text-lg flex items-center justify-center gap-3 transition-all duration-300 ${selectedId
              ? "bg-blue-600 text-white hover:bg-blue-700 shadow-xl shadow-blue-200 active:scale-[0.98]"
              : "bg-slate-100 text-slate-400 cursor-not-allowed"
            }`}
        >
          <Download size={22} className={selectedId ? "animate-bounce" : ""} />
          THÊM VÀO GIỎ TẢI
        </button>
      </div>
    </div>
  );
}
