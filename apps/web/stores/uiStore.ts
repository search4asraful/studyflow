import { create } from 'zustand';

interface UIState {
  isCreateRoomModalOpen: boolean;
  openCreateRoomModal: () => void;
  closeCreateRoomModal: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  isCreateRoomModalOpen: false,
  openCreateRoomModal: () => set({ isCreateRoomModalOpen: true }),
  closeCreateRoomModal: () => set({ isCreateRoomModalOpen: false }),
}));
