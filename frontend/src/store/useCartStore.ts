import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CartItem } from '../types/video';

interface CartState {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
  updateItemProgress: (id: string, progress: Partial<Pick<CartItem, 'progress' | 'speed' | 'eta' | 'status'>>) => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],

      addItem: (item) =>
        set((state) => {
          const exists = state.items.find((i) => i.id === item.id);
          if (exists) return state;
          return { items: [...state.items, { ...item, status: 'idle' }] };
        }),

      removeItem: (id) =>
        set((state) => ({
          items: state.items.filter((item) => item.id !== id),
        })),

      clearCart: () => set({ items: [] }),

      updateItemProgress: (id, progress) =>
        set((state) => ({
          items: state.items.map((item) =>
            item.id === id ? { ...item, ...progress } : item
          ),
        })),
    }),
    {
      name: 'meta-media-cart',
    }
  )
);

// Đồng bộ hóa giữa các Tab trình duyệt
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === 'meta-media-cart') {
      useCartStore.persist.rehydrate();
    }
  });
}
