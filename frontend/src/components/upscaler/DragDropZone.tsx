"use client";

import React, { useCallback, useState } from "react";
import { UploadCloud, FileImage, FileVideo, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface DragDropZoneProps {
  onFileSelect: (file: File) => void;
  acceptedType: "image" | "video";
}

export default function DragDropZone({ onFileSelect, acceptedType }: DragDropZoneProps) {
  const [isDragActive, setIsDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragActive(false);

      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        const file = e.dataTransfer.files[0];
        validateAndSetFile(file);
      }
    },
    [acceptedType]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
        const file = e.target.files[0];
        validateAndSetFile(file);
      }
    },
    [acceptedType]
  );

  const validateAndSetFile = (file: File) => {
    // Basic validation
    if (acceptedType === "image" && !file.type.startsWith("image/")) {
      alert("Vui lòng chọn file hình ảnh!");
      return;
    }
    if (acceptedType === "video" && !file.type.startsWith("video/")) {
      alert("Vui lòng chọn file video!");
      return;
    }

    setSelectedFile(file);
    onFileSelect(file);
  };

  const removeFile = (e: React.MouseEvent) => {
    e.stopPropagation(); // Ngăn click lan ra thẻ input
    setSelectedFile(null);
    // Gọi callback với null (hoặc bỏ qua) tùy logic cha, ở đây ta cứ để UI xóa
  };

  return (
    <div className="w-full">
      <label
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        htmlFor="file-upload"
        className={cn(
          "relative flex flex-col items-center justify-center w-full h-64 border-2 border-dashed rounded-2xl cursor-pointer transition-all duration-300 overflow-hidden group",
          isDragActive
            ? "border-blue-500 bg-blue-500/10 shadow-[0_0_30px_rgba(59,130,246,0.3)]"
            : "border-gray-600 bg-gray-800/50 hover:bg-gray-800 hover:border-gray-500"
        )}
      >
        <input
          id="file-upload"
          type="file"
          className="hidden"
          accept={acceptedType === "image" ? "image/*" : "video/*"}
          onChange={handleFileInput}
        />

        <AnimatePresence mode="wait">
          {!selectedFile ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex flex-col items-center text-center p-6"
            >
              <div className="p-4 rounded-full bg-gray-700/50 mb-4 group-hover:scale-110 transition-transform">
                <UploadCloud className="w-10 h-10 text-gray-400 group-hover:text-blue-400 transition-colors" />
              </div>
              <p className="text-lg font-semibold text-gray-200">
                Kéo thả file vào đây
              </p>
              <p className="text-sm text-gray-400 mt-2">
                hoặc click để chọn thư mục
              </p>
              <div className="mt-4 px-4 py-1.5 rounded-full bg-gray-700/50 text-xs font-medium text-gray-300">
                Hỗ trợ: {acceptedType === "image" ? "JPG, PNG, WEBP" : "MP4, MOV, MKV"}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="selected"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center justify-center w-full h-full bg-gray-800/80 p-6 relative"
            >
              {acceptedType === "image" ? (
                <FileImage className="w-16 h-16 text-blue-400 mb-3" />
              ) : (
                <FileVideo className="w-16 h-16 text-purple-400 mb-3" />
              )}
              <span className="font-medium text-gray-200 max-w-[80%] truncate">
                {selectedFile.name}
              </span>
              <span className="text-sm text-gray-400 mt-1">
                {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
              </span>
              
              <button
                onClick={removeFile}
                className="absolute top-4 right-4 p-2 rounded-full bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </label>
    </div>
  );
}
