/// <reference types="vite/client" />

import type { FastreadAPI } from '@shared/contracts/api'

declare global {
  interface Window {
    fastreadAPI: FastreadAPI
  }
}
