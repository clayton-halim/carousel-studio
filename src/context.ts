import { useStore } from 'zustand';
import { createEditorStore } from './state/store';
import { ProjectStorage } from './storage/projects';
export const storage = new ProjectStorage(window.localStorage);
export const editor = createEditorStore(storage);
export const useEditor = <T,>(selector: (state: ReturnType<typeof editor.getState>) => T) => useStore(editor, selector);
export function download(name: string, data: string) { const url = URL.createObjectURL(new Blob([data], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
