import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const useThemeStore = create(
  persist(
    (set) => ({
      theme: 'light',
      toggleTheme: () => set((state) => ({ 
        theme: state.theme === 'light' ? 'dark' : 'light' 
      })),
      setTheme: (newTheme) => set({ theme: newTheme }),
    }),
    {
      name: 'portal-theme', // name of the item in localStorage
    }
  )
)
