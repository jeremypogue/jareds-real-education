import type { ForgeAPI } from '../shared/ipc'

declare global {
  interface Window {
    forge: ForgeAPI
  }
}

export {}
