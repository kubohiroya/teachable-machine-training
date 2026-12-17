// 「保存済みモデル」ダイアログ: IndexedDB に保存したモデルの一覧・読み込み（プレビュー用）・削除。
import { deleteSavedModel, listSavedModels, type SavedModel } from '../core/savedModels';
import { loadForPreview } from '../app/modelStore';
import { messageOf } from '../core/errors';
import { state } from '../core/state';
import { confirmAsk } from './confirm';
import { $, setStatus } from './dom';
import { refresh } from './refresh';
import { t } from '../i18n';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function row(m: SavedModel): HTMLElement {
  const li = el('li', 'saved-item');
  const main = el('div', 'saved-main');
  main.append(el('div', 'saved-name', m.name));
  const classes = Array.isArray(m.metadata?.labels) ? m.metadata.labels.length : 0;
  main.append(el('div', 'saved-meta', t('saved.meta', {
    date: m.savedAt.toLocaleString(),
    classes,
    kb: Math.max(1, Math.round(m.bytes / 1024))
  })));
  const actions = el('div', 'saved-actions');
  const loadBtn = el('button', 'pill', t('saved.load'));
  loadBtn.type = 'button';
  loadBtn.addEventListener('click', () => { void load(m); });
  const delBtn = el('button', 'link danger', t('saved.delete'));
  delBtn.type = 'button';
  delBtn.addEventListener('click', () => {
    confirmAsk(t('saved.deleteAsk', { name: m.name }), () => { void remove(m.name); });
  });
  actions.append(loadBtn, delBtn);
  li.append(main, actions);
  return li;
}

/** Fills the list from IndexedDB. */
export async function renderSavedList(): Promise<void> {
  const box = $('savedList');
  const empty = $('savedEmpty');
  box.textContent = '';
  try {
    const models = await listSavedModels();
    empty.hidden = models.length > 0;
    empty.textContent = t('saved.empty');
    models.forEach(m => box.append(row(m)));
  } catch (e) {
    empty.hidden = false;
    empty.textContent = t('saved.failed', { message: messageOf(e) });
  }
}

async function load(m: SavedModel): Promise<void> {
  try {
    await loadForPreview(m.name);
    setStatus(t('saved.loaded', { name: m.name }));
    $<HTMLDialogElement>('savedDlg').close();
  } catch (e) {
    setStatus(t('saved.loadFailed', { message: messageOf(e) }));
  } finally {
    refresh();
  }
}

async function remove(name: string): Promise<void> {
  try {
    const removed = await deleteSavedModel(name);
    if (state.loaded?.name === name) state.loaded = null;
    setStatus(removed ? t('saved.deleted', { name }) : t('saved.failed', { message: name }));
  } catch (e) {
    setStatus(t('saved.failed', { message: messageOf(e) }));
  } finally {
    refresh();
    await renderSavedList();
  }
}

export function initSavedDialog(): void {
  const dlg = $<HTMLDialogElement>('savedDlg');
  $('savedBtn').addEventListener('click', () => {
    void renderSavedList();
    dlg.showModal();
  });
  $('savedClose').addEventListener('click', () => dlg.close());
}
