"use client";

import { useState } from "react";
import { ShoppingCart, Globe } from "lucide-react";
import { useCartStore } from "@/src/store/useCartStore";
import CartDrawer from "./CartDrawer";
import { motion } from "framer-motion";

export default function Navbar() {
  const [isCartOpen, setIsCartOpen] = useState(false);
  const { items } = useCartStore();

  return (
    <nav className="bg-white/80 backdrop-blur-xl border-b border-slate-100 px-6 py-4 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto flex justify-between items-center">
        {/* Logo */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-3"
        >
          <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-2.5 rounded-[1rem] text-white shadow-xl shadow-blue-500/20">
            <Globe size={20} />
          </div>
          <span className="text-xl font-black tracking-tighter text-slate-900 flex items-center gap-1">
            META MEDIA <span className="text-blue-600">PRO</span>
          </span>
        </motion.div>

        {/* Right Section */}
        <div className="flex items-center gap-4">
          <a
            href="#"
            className="hidden md:flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-slate-900 transition-colors"
          >
            <Globe size={18} />
            GitHub
          </a>

          <div className="h-6 w-[1px] bg-slate-100 hidden md:block" />

          {/* Cart Button */}
          <motion.button
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            onClick={() => setIsCartOpen(true)}
            className="relative p-3 bg-slate-50 hover:bg-blue-50 border border-slate-100 rounded-2xl transition-all duration-300 group"
          >
            <ShoppingCart size={22} className="text-slate-600 group-hover:text-blue-600 transition-colors" />
            {items.length > 0 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-black w-5 h-5 flex items-center justify-center rounded-full border-2 border-white shadow-lg shadow-red-500/20"
              >
                {items.length}
              </motion.span>
            )}
          </motion.button>
        </div>
      </div>

      {/* Drawer */}
      <CartDrawer isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} />
    </nav>
  );
}