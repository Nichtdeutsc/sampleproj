// ============================================================
// Главный файл: состояние приложения и связь всех частей
// ============================================================

import {
  getAllCards, saveCard, deleteCard, replaceAllCards,
  getSettings, saveSettings, requestPersistentStorage,
} from './db.js';
import { renderChild, renderBoard } from './board.js';
import { sayCard, stopAll } from './speech.js';
import { openCardEditor, setSettingsProvider } from './editor.js';
import { openSettings, askPin } from './settings.js';
import { exportBackup, importBackup } from './backup.js';

const $ = (id) => document.getElementById(id);

// Больше карточек внизу не помещается на экране телефона
const MAX_CHOICES = 6;

// ---------- Состояние ----------

const state = {
  cards: [],        // все карточки по порядку
  selectedId: null, // какую карточку ребёнок выбрал (она показана большой)
  settings: null,
  parentMode: false,
};

setSettingsProvider(() => state.settings);

// Карточки, которые видит ребёнок
function childCards() {
  return state.cards.filter((card) => card.active).slice(0, MAX_CHOICES);
}

// ---------- Отрисовка ----------

function render() {
  const parent = state.parentMode;
  $('child-view').hidden = parent;
  $('board').hidden = !parent;
  $('btn-done').hidden = !parent;
  $('btn-settings').hidden = !parent;
  $('btn-parent').hidden = parent;

  if (parent) {
    const count = state.cards.filter((card) => card.active).length;
    $('mode-label').textContent = count > MAX_CHOICES
      ? `Ребёнок видит только первые ${MAX_CHOICES} карточек «на экране»`
      : 'Нажмите карточку, чтобы изменить её';
    renderBoard($('board'), state.cards, {
      onEdit: editCard,
      onMove: moveCard,
      onAdd: () => editCard(null),
    });
  }
  else {
    $('mode-label').textContent = '';
    renderChildView();
  }
}

function renderChildView() {
  const cards = childCards();
  const selected = cards.find((card) => card.id === state.selectedId) || null;
  $('empty-hint').hidden = cards.length > 0;
  renderChild($('big'), $('choices'), cards, selected, onChoose, onBigTap);
}

// ---------- Экран ребёнка ----------

// Ребёнок выбрал карточку внизу — она становится большой
function onChoose(card) {
  state.selectedId = card.id;
  renderChildView();
  if (state.settings.speakOnTap) sayCard(card, state.settings);
}

// Нажатие на большую карточку повторяет слово
function onBigTap(card) {
  sayCard(card, state.settings);
}

// ---------- Вход в родительский режим ----------
// Кнопку нужно удерживать 2 секунды. Случайное нажатие ничего не сделает.

const HOLD_MS = 2000;
const parentButton = $('btn-parent');
let holdTimer = null;

function startHold(event) {
  event.preventDefault();
  parentButton.classList.add('holding');
  holdTimer = setTimeout(async () => {
    cancelHold();
    if (await askPin(state.settings.pin)) {
      state.parentMode = true;
      stopAll();
      render();
    }
  }, HOLD_MS);
}

function cancelHold() {
  clearTimeout(holdTimer);
  holdTimer = null;
  parentButton.classList.remove('holding');
}

parentButton.addEventListener('pointerdown', startHold);
['pointerup', 'pointerleave', 'pointercancel'].forEach((type) => {
  parentButton.addEventListener(type, cancelHold);
});
parentButton.addEventListener('contextmenu', (event) => event.preventDefault());

$('btn-done').addEventListener('click', () => {
  state.parentMode = false;
  state.selectedId = null; // ребёнок начинает с чистого экрана
  render();
});

// ---------- Родительский режим: карточки ----------

async function editCard(card) {
  const nextOrder = state.cards.length ? state.cards[state.cards.length - 1].order + 1 : 0;
  const result = await openCardEditor(card, nextOrder);
  if (!result) return;

  if (result.deleted) {
    await deleteCard(result.card.id);
    state.cards = state.cards.filter((c) => c.id !== result.card.id);
  }
  else {
    await saveCard(result.card);
    const index = state.cards.findIndex((c) => c.id === result.card.id);
    if (index >= 0) state.cards[index] = result.card;
    else state.cards.push(result.card);
  }
  render();
}

async function moveCard(card, direction) {
  const index = state.cards.findIndex((c) => c.id === card.id);
  const other = state.cards[index + direction];
  if (!other) return;

  [card.order, other.order] = [other.order, card.order];
  state.cards[index] = other;
  state.cards[index + direction] = card;
  await Promise.all([saveCard(card), saveCard(other)]);
  render();
}

// ---------- Родительский режим: настройки ----------

$('btn-settings').addEventListener('click', () => {
  openSettings(state.settings, {
    async onChange(settings) {
      state.settings = settings;
      await saveSettings(settings);
    },
    async onExport() {
      await exportBackup(state.cards);
    },
    async onImport(file) {
      try {
        const cards = await importBackup(file);
        if (!confirm(`Заменить текущие карточки на ${cards.length} из файла?`)) return;
        await replaceAllCards(cards);
        state.cards = await getAllCards();
        render();
      }
      catch (error) {
        alert('Не удалось загрузить файл: ' + error.message);
      }
    },
    async onReset() {
      await replaceAllCards([]);
      state.cards = [];
      render();
    },
  });
});

// ---------- Запуск ----------

async function init() {
  state.settings = await getSettings();
  state.cards = await getAllCards();
  render();
  requestPersistentStorage();

  // Подключаем работу без интернета
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

init();
