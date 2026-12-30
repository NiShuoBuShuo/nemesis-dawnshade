import { contextBridge, ipcRenderer } from 'electron'
const api: PetAPI = {
  listen: (fn) => ipcRenderer.on('pet', (_, event) => fn(event)),
  move: (x, y) => ipcRenderer.send('move', x, y),
  hit: (active) => ipcRenderer.send('hit', active),
  menu: () => ipcRenderer.send('menu'),
  ready: () => ipcRenderer.send('ready'),
}
contextBridge.exposeInMainWorld('pet', api)
