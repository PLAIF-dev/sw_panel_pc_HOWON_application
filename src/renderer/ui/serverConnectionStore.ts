import { create } from 'zustand'

export type ServerConnectionState = 'disconnected' | 'connecting' | 'connected'

type ServerConnectionStore = {
  state: ServerConnectionState
  setState: (state: ServerConnectionState) => void
}

export const useServerConnectionStore = create<ServerConnectionStore>((set) => ({
  state: 'disconnected',
  setState: (state) => set({ state }),
}))
