import type { DesktopBridge } from '@armory/shared'
declare global {
  interface Window {
    armoryDesk?: DesktopBridge
  }
}
