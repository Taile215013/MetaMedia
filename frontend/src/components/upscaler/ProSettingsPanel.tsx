"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Sparkles, Sliders, Palette, Wand2, 
  CheckCircle2, RefreshCw, Activity, ChevronDown
} from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
export type UpscaleSettings = {
  // Enhancement
  denoise: number;
  faceEnhancement: number;
  deBlock: number;
  haloReduction: number;
  // Color
  brightness: number;
  contrast: number;
  saturation: number;
  gamma: number;
  colorTemp: number;
  tint: number;
  // Stylize
  sharpness: number;
  grain: number;
};

const DEFAULT_SETTINGS: UpscaleSettings = {
  denoise: 0, faceEnhancement: 0, deBlock: 0, haloReduction: 0,
  brightness: 0, contrast: 0, saturation: 0, gamma: 1.0, colorTemp: 0, tint: 0,
  sharpness: 0, grain: 0
};

const RECOMMENDED_SETTINGS: UpscaleSettings = {
  denoise: 45, faceEnhancement: 80, deBlock: 30, haloReduction: 25,
  brightness: 5, contrast: 10, saturation: 5, gamma: 1.05, colorTemp: -5, tint: 2,
  sharpness: 35, grain: 8
};

// --- Subcomponents ---
const SliderControl = ({ 
  label, 
  value, 
  min, 
  max, 
  step = 1, 
  onChange, 
  onReset 
}: { 
  label: string; 
  value: number; 
  min: number; 
  max: number; 
  step?: number; 
  onChange: (val: number) => void; 
  onReset: () => void;
}) => {
  return (
    <div className="flex flex-col space-y-2 mb-4 group">
      <div className="flex justify-between items-center">
        <span className="text-sm font-medium text-gray-300 group-hover:text-blue-300 transition-colors">{label}</span>
        <div className="flex items-center space-x-2">
          <input 
            type="number" 
            value={value} 
            onChange={(e) => onChange(Number(e.target.value))}
            className="w-16 bg-gray-900/50 border border-gray-700 rounded-md text-xs text-center text-gray-200 py-1 focus:outline-none focus:border-blue-500 transition-colors"
            min={min}
            max={max}
            step={step}
          />
          <button 
            onClick={onReset}
            className="text-gray-500 hover:text-gray-300 transition-colors p-1"
            title="Reset to default"
          >
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
      </div>
      <input 
        type="range" 
        min={min} 
        max={max} 
        step={step}
        value={value} 
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
      />
    </div>
  );
};

const AccordionItem = ({ title, icon: Icon, children, defaultOpen = false }: { title: string, icon: React.ElementType, children: React.ReactNode, defaultOpen?: boolean }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="border border-gray-700/50 rounded-xl overflow-hidden mb-3 bg-gray-800/30 backdrop-blur-sm transition-colors hover:border-gray-600/50">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-4 text-left focus:outline-none"
      >
        <div className="flex items-center space-x-3 text-gray-200">
          <Icon className="w-5 h-5 text-blue-400" />
          <span className="font-semibold text-sm tracking-wide">{title}</span>
        </div>
        <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronDown className="w-5 h-5 text-gray-400" />
        </motion.div>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
          >
            <div className="p-4 pt-0 border-t border-gray-700/30">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// --- Main Component ---
export default function ProSettingsPanel({ 
  settings, 
  onChange 
}: { 
  settings: UpscaleSettings; 
  onChange: (settings: UpscaleSettings) => void;
}) {
  // Apply AI Recommended settings with animation
  const applyRecommended = () => {
    onChange(RECOMMENDED_SETTINGS);
  };

  const handleReset = (key: keyof UpscaleSettings, defaultValue: number) => {
    onChange({ ...settings, [key]: defaultValue });
  };

  const handleLocalChange = (key: keyof UpscaleSettings, value: number) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="w-full max-w-2xl mx-auto p-6 bg-gray-900/80 rounded-2xl border border-gray-700/50 shadow-2xl backdrop-blur-xl">
      
      {/* Header Section */}
      <div className="flex items-center justify-between mb-8 pb-4 border-b border-gray-700/50">
        <div>
          <h2 className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-400">
            Pro AI Enhancement
          </h2>
          <p className="text-sm text-gray-400 mt-1">Nâng cấp chuyên sâu với thông số đề cử từ AI</p>
        </div>
        <button
          onClick={applyRecommended}
          className="flex items-center space-x-2 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600/20 to-purple-600/20 hover:from-blue-600/40 hover:to-purple-600/40 border border-blue-500/30 text-blue-300 font-medium transition-all duration-300 hover:shadow-[0_0_20px_rgba(59,130,246,0.3)]"
        >
          <Sparkles className="w-4 h-4" />
          <span>AI Auto-Detect</span>
        </button>
      </div>

      {/* Sliders Section */}
      <div className="space-y-4">
        <AccordionItem title="AI Enhancement" icon={Wand2} defaultOpen={true}>
          <SliderControl label="Face Enhancement (Phục hồi mặt)" value={settings.faceEnhancement} min={0} max={100} onChange={(v) => handleLocalChange("faceEnhancement", v)} onReset={() => handleReset("faceEnhancement", 0)} />
          <SliderControl label="Denoise (Khử nhiễu AI)" value={settings.denoise} min={0} max={100} onChange={(v) => handleLocalChange("denoise", v)} onReset={() => handleReset("denoise", 0)} />
          <SliderControl label="De-Block (Khử nhiễu nén)" value={settings.deBlock} min={0} max={100} onChange={(v) => handleLocalChange("deBlock", v)} onReset={() => handleReset("deBlock", 0)} />
          <SliderControl label="Halo Reduction (Giảm viền sáng)" value={settings.haloReduction} min={0} max={100} onChange={(v) => handleLocalChange("haloReduction", v)} onReset={() => handleReset("haloReduction", 0)} />
        </AccordionItem>

        <AccordionItem title="Color Correction" icon={Palette}>
          <SliderControl label="Brightness (Độ sáng)" value={settings.brightness} min={-100} max={100} onChange={(v) => handleLocalChange("brightness", v)} onReset={() => handleReset("brightness", 0)} />
          <SliderControl label="Contrast (Độ tương phản)" value={settings.contrast} min={-100} max={100} onChange={(v) => handleLocalChange("contrast", v)} onReset={() => handleReset("contrast", 0)} />
          <SliderControl label="Saturation (Độ bão hòa)" value={settings.saturation} min={-100} max={100} onChange={(v) => handleLocalChange("saturation", v)} onReset={() => handleReset("saturation", 0)} />
          <SliderControl label="Gamma" value={settings.gamma} min={0.1} max={3.0} step={0.01} onChange={(v) => handleLocalChange("gamma", v)} onReset={() => handleReset("gamma", 1.0)} />
          <SliderControl label="Temperature" value={settings.colorTemp} min={-100} max={100} onChange={(v) => handleLocalChange("colorTemp", v)} onReset={() => handleReset("colorTemp", 0)} />
          <SliderControl label="Tint" value={settings.tint} min={-100} max={100} onChange={(v) => handleLocalChange("tint", v)} onReset={() => handleReset("tint", 0)} />
        </AccordionItem>

        <AccordionItem title="Stylize & Finish" icon={Sliders}>
          <SliderControl label="Sharpness (Độ nét)" value={settings.sharpness} min={0} max={100} onChange={(v) => handleLocalChange("sharpness", v)} onReset={() => handleReset("sharpness", 0)} />
          <SliderControl label="Film Grain (Nhiễu hạt film)" value={settings.grain} min={0} max={100} onChange={(v) => handleLocalChange("grain", v)} onReset={() => handleReset("grain", 0)} />
        </AccordionItem>
      </div>

    </div>
  );
}
