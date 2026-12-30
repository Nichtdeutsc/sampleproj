// ============================================================
// Отрисовка карточек: экран ребёнка и сетка родительского режима
// ============================================================

// Для каждого фото (Blob) создаём ссылку один раз и переиспользуем,
// чтобы не плодить копии при каждой перерисовке
const imageUrls = new WeakMap();

function urlFor(blob) {
  let url = imageUrls.get(blob);
  if (!url) {
    url = URL.createObjectURL(blob);
    imageUrls.set(blob, url);
  }
  return url;
}

// Создать элемент одной карточки
export function createCardElement(card) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'card';
  el.setAttribute('aria-label', card.label);

  if (card.image) {
    const img = document.createElement('img');
    img.src = urlFor(card.image);
    img.alt = '';
    el.append(img);
  }
  else {
    const emoji = document.createElement('span');
    emoji.className = 'emoji';
    emoji.textContent = card.emoji || '❔';
    el.append(emoji);
  }

  const label = document.createElement('span');
  label.className = 'label';
  label.textContent = card.label;
  el.append(label);

  return el;
}

// ---------- Экран ребёнка ----------
// cards    — карточки, которые родитель разрешил показывать
// selected — карточка, выбранная сейчас (или null)
// Если карточка одна, она сразу большая и ряда выбора нет:
// это первый этап PECS, ребёнок учится только «отдавать» карточку.
export function renderChild(bigEl, choicesEl, cards, selected, onChoose, onBigTap) {
  bigEl.replaceChildren();
  choicesEl.replaceChildren();

  const shown = cards.length === 1 ? cards[0] : selected;
  if (shown) {
    const big = createCardElement(shown);
    big.addEventListener('click', () => onBigTap(shown));
    bigEl.append(big);
  }

  choicesEl.hidden = cards.length <= 1;
  if (cards.length <= 1) return;

  cards.forEach((card) => {
    const el = createCardElement(card);
    if (selected && selected.id === card.id) el.classList.add('selected');
    el.addEventListener('click', () => onChoose(card));
    choicesEl.append(el);
  });
}

// ---------- Родительский режим ----------

// Небольшая кнопка-инструмент на карточке
function toolButton(text, title, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.title = title;
  button.addEventListener('click', (event) => {
    event.stopPropagation(); // чтобы не открылся редактор
    onClick();
  });
  return button;
}

// Все карточки. Нажатие открывает редактор, стрелки меняют порядок,
// плитка «+» добавляет новую карточку.
export function renderBoard(container, cards, { onEdit, onMove, onAdd }) {
  container.replaceChildren();

  cards.forEach((card, index) => {
    const el = createCardElement(card);
    el.addEventListener('click', () => onEdit(card));

    if (card.active) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = 'на экране';
      el.append(badge);
    }
    else {
      el.classList.add('inactive');
    }

    if (card.audio) {
      const audio = document.createElement('span');
      audio.className = 'badge audio';
      audio.textContent = '🎙';
      audio.title = 'Записан голос';
      el.append(audio);
    }

    const tools = document.createElement('div');
    tools.className = 'tools';
    if (index > 0) tools.append(toolButton('◀', 'Переместить левее', () => onMove(card, -1)));
    if (index < cards.length - 1) tools.append(toolButton('▶', 'Переместить правее', () => onMove(card, 1)));
    el.append(tools);

    container.append(el);
  });

  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'card add';
  add.textContent = '+';
  add.setAttribute('aria-label', 'Добавить карточку');
  add.addEventListener('click', onAdd);
  container.append(add);
}
