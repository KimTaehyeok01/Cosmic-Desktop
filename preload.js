// 렌더러(런처·배경화면) ↔ 메인 프로세스 안전 브릿지
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cosmic', {
  getState: () => ipcRenderer.invoke('state:get'),
  apply: (settings) => ipcRenderer.invoke('wallpaper:apply', settings),
  stop: () => ipcRenderer.invoke('wallpaper:stop'),
  importLibrary: (kind) => ipcRenderer.invoke('library:import', kind),
  removeLibrary: (id) => ipcRenderer.invoke('library:remove', id),
  collectionGroups: (col) => ipcRenderer.invoke('collection:groups', col),
  collectionItems: (col, id) => ipcRenderer.invoke('collection:items', col, id),
  minimize: () => ipcRenderer.send('launcher:minimize'),
  close: () => ipcRenderer.send('launcher:close'),
  onBgmSet: (handler) => ipcRenderer.on('bgm:set', (_event, on) => handler(Boolean(on))),
  onDisplaysChanged: (handler) => ipcRenderer.on('displays:changed', () => handler()),
  onApplyProgress: (handler) => ipcRenderer.on('apply:progress', (_event, message) => handler(String(message))),
});
