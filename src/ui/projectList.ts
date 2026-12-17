// The projects list of the 「保存済みモデル」 dialog on the image and audio pages: list, load and delete.
// (The pose page has its own, translated version in savedDialog.ts.)
import type { ProjectInfo, ProjectStore } from '../core/bundle';
import { nextFrame, setBusy } from './busy';
import { downloadBlob } from './dom';

export interface ProjectListOptions {
  store: ProjectStore;
  list: HTMLElement;
  empty: HTMLElement;
  /** Loads the project; the dialog closes when this resolves. */
  onLoad: (blob: Blob, info: ProjectInfo) => Promise<void>;
  askConfirm: (text: string) => Promise<boolean>;
  setStatus: (text: string) => void;
  close: () => void;
}

function errorText(e: unknown): string { return e instanceof Error ? e.message : String(e); }

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Fills the list from IndexedDB. */
export async function renderProjectList(o: ProjectListOptions): Promise<void> {
  o.list.replaceChildren();
  let projects: ProjectInfo[];
  try {
    projects = await o.store.list();
  } catch (e) {
    o.empty.hidden = false;
    o.empty.textContent = `プロジェクトを読めませんでした: ${errorText(e)}`;
    return;
  }
  o.empty.hidden = projects.length > 0;
  o.empty.textContent = '保存したプロジェクトはありません。';
  o.list.append(...projects.map(p => {
    const li = el('li', 'saved-item');
    const main = el('div', 'saved-main');
    main.append(
      el('div', 'saved-name', p.name),
      el('div', 'saved-meta', `${new Date(p.savedAt).toLocaleString()} ・ ${Math.max(1, Math.round(p.bytes / 1024))} KB`)
    );
    const actions = el('div', 'saved-actions');
    const load = el('button', 'pill', '読み込み');
    load.type = 'button';
    load.addEventListener('click', async () => {
      load.disabled = true;
      try {
        const blob = await o.store.get(p.name);
        if (!blob) throw new Error(`「${p.name}」がありません`);
        await o.onLoad(blob, p);
        o.close();
      } catch (e) {
        o.setStatus(`プロジェクトを読み込めませんでした: ${errorText(e)}`);
      } finally {
        load.disabled = false;
      }
    });
    const del = el('button', 'link danger', '削除');
    del.type = 'button';
    del.addEventListener('click', async () => {
      if (!await o.askConfirm(`プロジェクト「${p.name}」を削除します。元に戻せません。`)) return;
      try {
        await o.store.remove(p.name);
        o.setStatus(`プロジェクト「${p.name}」を削除しました。`);
      } catch (e) {
        o.setStatus(`削除できませんでした: ${errorText(e)}`);
      }
      await renderProjectList(o);
    });
    actions.append(load, del);
    li.append(main, actions);
    return li;
  }));
}

export interface ProjectButtonsOptions {
  store: ProjectStore;
  /** The project name (the cleaned model name), used for the file name and the IndexedDB key. */
  name: () => string;
  zip: () => Promise<Blob>;
  /** Loads a project ZIP; resolves to the status text to show. */
  load: (blob: Blob) => Promise<string>;
  setStatus: (text: string) => void;
}

async function withBusy(btn: HTMLButtonElement, run: () => Promise<void>): Promise<void> {
  setBusy(btn, true);
  btn.disabled = true;
  try {
    await nextFrame();   // the spinner paints before the samples are packed
    await run();
  } finally {
    setBusy(btn, false);
    btn.disabled = false;
  }
}

/** Wires 保存（ZIP）, 保存（IndexedDB） and Zipファイルを読み込む (#projSave, #projSaveIdb, #projLoadBtn and #projFile). */
export function initProjectButtons(o: ProjectButtonsOptions): void {
  const byId = <T extends HTMLElement>(id: string): T => {
    const node = document.getElementById(id);
    if (!node) throw new Error(`Missing element #${id}`);
    return node as T;
  };
  const save = byId<HTMLButtonElement>('projSave');
  const saveIdb = byId<HTMLButtonElement>('projSaveIdb');
  const file = byId<HTMLInputElement>('projFile');
  save.addEventListener('click', () => {
    void withBusy(save, async () => {
      try {
        const name = o.name();
        downloadBlob(await o.zip(), `${name}-project.zip`);
        o.setStatus(`保存しました（${name}-project.zip）`);
      } catch (e) {
        o.setStatus(`保存できませんでした: ${errorText(e)}`);
      }
    });
  });
  saveIdb.addEventListener('click', () => {
    void withBusy(saveIdb, async () => {
      try {
        const name = o.name();
        await o.store.put(name, await o.zip());
        o.setStatus(`IndexedDB に保存しました（プロジェクト ${name}）`);
      } catch (e) {
        o.setStatus(`保存できませんでした: ${errorText(e)}`);
      }
    });
  });
  byId('projLoadBtn').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    try {
      o.setStatus(await o.load(f));
    } catch (e) {
      o.setStatus(`読み込みに失敗：${errorText(e)}`);
    }
  });
}
