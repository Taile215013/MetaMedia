"use client";

import { VideoMetadata, VideoFormat } from "@/src/types/video";
import { useCartStore } from "@/src/store/useCartStore";
import FormatSelector from "./FormatSelector";
import { motion } from "framer-motion";
import { User, Clock, Link as LinkIcon, Film } from "lucide-react";

interface VideoDetailsProps {
  data: VideoMetadata;
}

export default function VideoDetails({ data }: VideoDetailsProps) {
  const { addItem } = useCartStore();

  const handleAdd = (selectedFormat: VideoFormat) => {
    addItem({
      id: `${data.id}-${selectedFormat.format_id}`,
      videoId: data.id,
      title: data.title,
      thumbnail: data.thumbnail,
      duration: data.duration,
      formatId: selectedFormat.format_id,
      quality: selectedFormat.resolution || "Audio",
      extension: selectedFormat.extension,
      filesize: selectedFormat.filesize,
      isAudio: !!(selectedFormat.vcodec === "none" || !selectedFormat.vcodec || selectedFormat.resolution === "audio only" || selectedFormat.format_id.startsWith("mp3_")),
      createdAt: Date.now(),
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="p-4 bg-white rounded-[2rem] border border-slate-200 shadow-2xl shadow-blue-900/5 overflow-hidden"
    >
      {/* Bên trái: Thumbnail (Chiếm 40% chiều rộng trên cả mobile và laptop) */}
      <div className="flex flex-col  md:flex-row items-center md:items-start w-full ">
        {/* Thumbnail Section */}
        <div className="p-1 w-2/4 md:w-2/5 aspect-video bg-slate-950 flex items-center justify-center relative group min-h-[30px] rounded-xl overflow-hidden">
          {data.thumbnail ? (
            <img
              src={data.thumbnail}
              alt={data.title}
              className="w-full h-full object-cover shadow-2xl"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900 text-slate-500 gap-2">
              <Film size={32} />
              <span className="text-[10px] font-bold">NO THUMBNAIL</span>
            </div>
          )}
          <div className="absolute inset-0 ring-1 ring-inset ring-white/10 pointer-events-none" />
        </div>

        {/* Info & Formats Section */}
        <div className="p-1 w-1/2 md:w-3/5 bg-white flex flex-col">
          {/* Detailed Info Header */}
          <div className="mb-1 space-y-4">
            {/* <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Thông tin chi tiết nguồn cấp
              </span>
            </div> */}

            <h2 className="text-xl font-black text-slate-900 leading-tight">
              {data.title}
            </h2>

            <div className="flex flex-wrap gap-4 text-sm text-slate-500 font-medium">
              <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-100">
                <User size={16} className="text-blue-500" />
                <span>{data.uploader}</span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-100">
                <Clock size={16} className="text-purple-500" />
                <span>{data.duration}</span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-100">
                <LinkIcon size={16} className="text-emerald-500" />
                <span className="truncate max-w-[150px]">ID: {data.id}</span>
              </div>
            </div>
          </div>

          <div className="h-[1px] w-full bg-slate-100 mb-8" />
        </div>
      </div>
      {/* Format Selector */}
      <FormatSelector
        videoFormats={data.video_formats}
        audioFormats={data.audio_formats}
        onAdd={handleAdd}
      />
    </motion.div>
  );


}