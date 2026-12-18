const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('p2pCaptureBridge', {
  onStart: (handler) => {
    const listener = (_event, payload) => handler(payload)
    ipcRenderer.on('p2p:capture:start', listener)
    return () => ipcRenderer.removeListener('p2p:capture:start', listener)
  },
  onStop: (handler) => {
    const listener = (_event, captureId) => handler(captureId)
    ipcRenderer.on('p2p:capture:stop', listener)
    return () => ipcRenderer.removeListener('p2p:capture:stop', listener)
  },
  onKeyframeRequest: (handler) => {
    const listener = (_event, captureId) => handler(captureId)
    ipcRenderer.on('p2p:capture:keyframe', listener)
    return () => ipcRenderer.removeListener('p2p:capture:keyframe', listener)
  },
  sendFrame: (payload) => ipcRenderer.send('p2p:capture:frame', payload),
  sendChunk: (payload) => ipcRenderer.send('p2p:capture:chunk', payload),
  sendError: (captureId, message) => ipcRenderer.send('p2p:capture:error', { captureId, message })
})
