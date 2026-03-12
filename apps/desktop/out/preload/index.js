"use strict";
const electron = require("electron");
const api = {
  "record:create": (input) => electron.ipcRenderer.invoke("record:create", input),
  "record:list": (options) => electron.ipcRenderer.invoke("record:list", options),
  "record:get": (id) => electron.ipcRenderer.invoke("record:get", id),
  "record:update": (input) => electron.ipcRenderer.invoke("record:update", input),
  "record:delete": (id) => electron.ipcRenderer.invoke("record:delete", id),
  "record:stats": (period) => electron.ipcRenderer.invoke("record:stats", period),
  "task:list": (status) => electron.ipcRenderer.invoke("task:list", status),
  "settings:get": (key) => electron.ipcRenderer.invoke("settings:get", key),
  "settings:set": (key, value) => electron.ipcRenderer.invoke("settings:set", key, value),
  "settings:get-all": () => electron.ipcRenderer.invoke("settings:get-all"),
  "sync:push": (delta) => electron.ipcRenderer.invoke("sync:push", delta),
  "sync:pull": () => electron.ipcRenderer.invoke("sync:pull"),
  "sync:trigger": () => electron.ipcRenderer.invoke("sync:trigger"),
  onTaskQueueUpdate: (callback) => {
    const handler = (_, tasks) => callback(tasks);
    electron.ipcRenderer.on("task-queue-update", handler);
    return () => electron.ipcRenderer.removeListener("task-queue-update", handler);
  },
  onSyncStatusUpdate: (callback) => {
    const handler = (_, status) => callback(status);
    electron.ipcRenderer.on("sync-status-update", handler);
    return () => electron.ipcRenderer.removeListener("sync-status-update", handler);
  }
};
electron.contextBridge.exposeInMainWorld("api", api);
electron.contextBridge.exposeInMainWorld("overlayApi", {
  record: (sourceApp) => {
    electron.ipcRenderer.invoke("overlay:record", { sourceApp });
  },
  dismiss: () => electron.ipcRenderer.invoke("overlay:dismiss"),
  onAnimateIn: (callback) => {
    const handler = () => callback();
    electron.ipcRenderer.on("overlay:animate-in", handler);
    return () => electron.ipcRenderer.removeListener("overlay:animate-in", handler);
  },
  onReset: (callback) => {
    const handler = () => callback();
    electron.ipcRenderer.on("overlay:reset", handler);
    return () => electron.ipcRenderer.removeListener("overlay:reset", handler);
  }
});
