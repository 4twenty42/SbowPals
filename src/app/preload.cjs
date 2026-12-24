// What the page may ask of the app. No Node, no addresses, fixed names only. The first few are the ones the snow's window
// (desk-snow.cjs) listens for; the rest are about which pet is worn and drawing one that was just made.
const { contextBridge, ipcRenderer } = require('electron');

const SNOW = ['box', 'at', 'pet', 'slow', 'drop', 'rest'];
const OURS = ['wear', 'say', 'draw'];
contextBridge.exposeInMainWorld('pals', {
  ready: () => { ipcRenderer.send('desk-snow:ready'); ipcRenderer.send('pals:ready'); },
  over: (yes) => ipcRenderer.send('desk-snow:over', yes === true),
  menu: () => ipcRenderer.send('desk-snow:menu'),
  resting: (yes) => ipcRenderer.send('desk-snow:resting', yes === true),
  drawn: (result) => ipcRenderer.send('pals:drawn', result),
  said: (text) => ipcRenderer.send('pals:said', String(text)),
  listen: (fn) => {
    for (const name of SNOW) ipcRenderer.on(`desk-snow:${name}`, (_e, value) => fn(name, value));
    for (const name of OURS) ipcRenderer.on(`pals:${name}`, (_e, value) => fn(name, value));
  },
});
