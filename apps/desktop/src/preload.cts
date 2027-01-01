import type { DesktopBridge, DesktopCommand, DesktopEvent, WindowRole } from '@armory/shared'
const { contextBridge, ipcRenderer } = require('electron') as typeof import('electron')
const role = process.argv.find((a) => a.startsWith('--armory-role='))?.split('=')[1] as WindowRole
const bridge: DesktopBridge = {
  role,
  send: (command: DesktopCommand) => ipcRenderer.invoke('armory:desktop', command),
  ocr: (image: string) => ipcRenderer.invoke('armory:desktop', { action: 'ocr', image }),
  subscribe(listener: (data: DesktopEvent) => void) {
    const handle = (_: Electron.IpcRendererEvent, data: DesktopEvent) => listener(data)
    ipcRenderer.on('armory:event', handle)
    ipcRenderer.send('armory:ready')
    return () => {
      ipcRenderer.removeListener('armory:event', handle)
    }
  },
}
contextBridge.exposeInMainWorld('armoryDesk', bridge)
