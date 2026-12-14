import { create } from 'zustand'

type AssistantState = {
  isOpen: boolean
  setOpen: (isOpen: boolean) => void
  toggle: () => void
}

export const useAssistantState = create<AssistantState>(set => ({
  isOpen: false,
  setOpen: isOpen => set({ isOpen }),
  toggle: () => set(state => ({ isOpen: !state.isOpen })),
}))
