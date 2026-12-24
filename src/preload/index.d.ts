import { ElectronAPI } from '@electron-toolkit/preload'
import type { JotAPI } from '../shared/types'

declare global {
  interface Window {
    electron: ElectronAPI
    api: JotAPI
  }
}
