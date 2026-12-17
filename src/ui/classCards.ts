// Class cards in the same look and behaviour as the pose page: a drag grip to reorder, a colour dot, the name (press to open
// the detail), the count. The detail panel opens under its card, as on the pose page.

export interface CardItem {
  name: string;
  color: string;
  count: number;
  /** Shown after the count, for example 枚 or 回. */
  unit: string;
  /** A locked name cannot be edited (the audio page locks it once something is recorded). */
  locked: boolean;
}

export interface CardOptions {
  /** The card whose detail is open, or null. */
  openIndex: number | null;
  /** The detail panel to show under the open card. */
  detail: HTMLElement | null;
  onOpen(index: number): void;
  onReorder(from: number, to: number): void;
  /** Called when the name is changed in the card. */
  onRename(index: number, name: string): void;
}

export function renderClassCards(box: HTMLElement, items: CardItem[], o: CardOptions): void {
  const nodes: HTMLElement[] = [];
  items.forEach((item, i) => {
    const div = document.createElement('div');
    div.className = 'klass' + (o.openIndex === i ? ' open' : '');
    div.dataset['index'] = String(i);

    const grip = document.createElement('span');
    grip.className = 'grip';
    grip.textContent = '⠿';
    grip.title = 'ドラッグで並べ替え';
    grip.setAttribute('aria-label', 'ドラッグで並べ替え');
    attachReorder(grip, div, box, i, o.onReorder);

    const btn = document.createElement('div');
    btn.className = 'cbtn';
    btn.tabIndex = 0;
    const dot = document.createElement('i');
    dot.className = 'dot';
    dot.style.background = item.color;
    const name = document.createElement('input');
    name.type = 'text';
    name.className = 'cname-input';
    name.value = item.name;
    name.maxLength = 40;
    name.disabled = item.locked;
    name.setAttribute('aria-label', 'クラス名');
    name.addEventListener('click', e => e.stopPropagation());
    name.addEventListener('change', () => o.onRename(i, name.value));
    const count = document.createElement('span');
    count.className = 'ccount';
    count.textContent = `${item.count} ${item.unit}`;
    btn.append(dot, name, count);
    btn.addEventListener('click', () => o.onOpen(i));
    btn.addEventListener('keydown', e => { if (e.key === 'Enter') o.onOpen(i); });

    div.append(grip, btn);
    nodes.push(div);
    if (o.openIndex === i && o.detail) nodes.push(o.detail);
  });
  box.replaceChildren(...nodes);
}

/** Drag the grip to move the card (pointer events, so it also works on iPhone and iPad Safari). */
function attachReorder(grip: HTMLElement, card: HTMLElement, box: HTMLElement, from: number, onReorder: (from: number, to: number) => void): void {
  grip.addEventListener('pointerdown', e => {
    if (!e.isPrimary) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    card.classList.add('dragging');
    let target = from;
    const cards = [...box.querySelectorAll<HTMLElement>('.klass')];
    const move = (ev: PointerEvent): void => {
      target = from;
      cards.forEach((c, i) => {
        const r = c.getBoundingClientRect();
        if (ev.clientY > r.top + r.height / 2 && i > target) target = i;
        if (ev.clientY < r.top + r.height / 2 && i < target) target = i;
      });
      cards.forEach((c, i) => c.classList.toggle('drop', i === target && target !== from));
    };
    const up = (): void => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
      card.classList.remove('dragging');
      cards.forEach(c => c.classList.remove('drop'));
      if (target !== from) onReorder(from, target);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  });
}
