// ============================================================
//  UAH Converter — content.js
//  Парсит выделенный текст, показывает попап с курсом НБУ
// ============================================================

// ── Символы и коды валют ──────────────────────────────────
const SYMBOL_MAP = {
  '$':  'USD',
  '€':  'EUR',
  '£':  'GBP',
  '¥':  'JPY',
  '₣':  'CHF',
  'Fr': 'CHF',
  'zł': 'PLN',
  'Kč': 'CZK',
  'kr': 'SEK', // приоритет SEK, но уточняем контекстом
  '₽':  'RUB',
  '₴':  'UAH',
};

// Поддерживаемые ISO-коды (добавь любые нужные)
const ISO_CODES = [
  'USD','EUR','GBP','JPY','CHF','PLN','CZK','SEK','NOK','DKK',
  'HUF','RON','BGN','HRK','RSD','TRY','RUB','BYN','GEL',
  'CNY','KRW','CAD','AUD','SGD','HKD','INR',
];

// ── Регулярки ─────────────────────────────────────────────

// "$155"  "€ 1,200.50"  "£12.99"  "¥3000"
const SYMBOL_BEFORE = /([€£¥₽₴₣]|\$)\s*([\d]{1,3}(?:[,\s]?\d{3})*(?:[.,]\d{1,4})?)/;
// "155 $"  "1 200 €"  "99.99$"
const SYMBOL_AFTER  = /([\d]{1,3}(?:[,\s]?\d{3})*(?:[.,]\d{1,4})?)\s*([€£¥₽₴₣$]|zł|Fr|Kč|kr)/;
// "155 USD"  "1,200.00 EUR"  "USD 155"
const ISO_BEFORE    = new RegExp(
  `(${ISO_CODES.join('|')})\\s*([\\d]{1,3}(?:[,\\s]?\\d{3})*(?:[.,]\\d{1,4})?)`, 'i'
);
const ISO_AFTER     = new RegExp(
  `([\\d]{1,3}(?:[,\\s]?\\d{3})*(?:[.,]\\d{1,4})?)\\s*(${ISO_CODES.join('|')})`, 'i'
);

function parseAmount(raw) {
  // "1,200.50" или "1 200,50" → 1200.50
  let s = raw.replace(/\s/g, '');
  // Определяем формат: если последний разделитель запятая — европейский
  const lastComma = s.lastIndexOf(',');
  const lastDot   = s.lastIndexOf('.');
  if (lastComma > lastDot) {
    // Европейский: 1.200,50
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    // Американский: 1,200.50
    s = s.replace(/,/g, '');
  }
  return parseFloat(s);
}

function detectCurrency(text) {
  let amount = null;
  let code   = null;

  // 1. Символ перед числом
  let m = text.match(SYMBOL_BEFORE);
  if (m) {
    code   = SYMBOL_MAP[m[1]] || null;
    amount = parseAmount(m[2]);
  }

  // 2. Символ после числа
  if (!code) {
    m = text.match(SYMBOL_AFTER);
    if (m) {
      amount = parseAmount(m[1]);
      code   = SYMBOL_MAP[m[2]] || null;
    }
  }

  // 3. ISO-код перед числом
  if (!code) {
    m = text.match(ISO_BEFORE);
    if (m) {
      code   = m[1].toUpperCase();
      amount = parseAmount(m[2]);
    }
  }

  // 4. ISO-код после числа
  if (!code) {
    m = text.match(ISO_AFTER);
    if (m) {
      amount = parseAmount(m[1]);
      code   = m[2].toUpperCase();
    }
  }

  if (!code || isNaN(amount)) return null;
  return { amount, code };
}

// ── Попап ────────────────────────────────────────────────

let popup = null;
let hideTimer = null;

function showPopup(x, y, html) {
  removePopup();

  popup = document.createElement('div');
  popup.id = 'uah-converter-popup';
  popup.innerHTML = html;
  document.body.appendChild(popup);

  // Позиционируем рядом с курсором / выделением
  const pw = popup.offsetWidth  || 260;
  const ph = popup.offsetHeight || 80;
  const vw = window.innerWidth;
  const vh = window.innerHeight + window.scrollY;

  let left = x + window.scrollX + 12;
  let top  = y + window.scrollY + 20;

  if (left + pw > vw + window.scrollX - 10) left = x + window.scrollX - pw - 12;
  if (top  + ph > vh - 10)                  top  = y + window.scrollY - ph - 12;

  popup.style.left = `${left}px`;
  popup.style.top  = `${top}px`;

  // Исчезает через 6 сек или при клике
  clearTimeout(hideTimer);
  hideTimer = setTimeout(removePopup, 6000);

  popup.addEventListener('click', (e) => e.stopPropagation());
}

function removePopup() {
  if (popup) {
    popup.remove();
    popup = null;
  }
  clearTimeout(hideTimer);
}

document.addEventListener('click', removePopup);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') removePopup();
});

// ── Форматирование числа ─────────────────────────────────

function fmt(n) {
  return n.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function currencyName(code) {
  const names = {
    USD:'Долар США', EUR:'Євро', GBP:'Фунт стерлінгів',
    JPY:'Єна', CHF:'Франк', PLN:'Злотий', CZK:'Крона (CZ)',
    SEK:'Крона (SE)', NOK:'Крона (NO)', DKK:'Крона (DK)',
    TRY:'Ліра', RUB:'Рубль', CNY:'Юань', CAD:'Канадський $',
    AUD:'Австралійський $', UAH:'Гривня',
  };
  return names[code] || code;
}

// ── Основная логика ───────────────────────────────────────

async function convertSelection(mouseX, mouseY) {
  const selected = window.getSelection()?.toString()?.trim();
  if (!selected) return;

  const detected = detectCurrency(selected);
  if (!detected) {
    showPopup(mouseX, mouseY, `
      <div class="uah-header">🔍 Валюта не распознана</div>
      <div class="uah-sub">"${selected.slice(0, 40)}"</div>
    `);
    return;
  }

  const { amount, code } = detected;

  if (code === 'UAH') {
    showPopup(mouseX, mouseY, `
      <div class="uah-header">₴ ${fmt(amount)}</div>
      <div class="uah-sub">Это уже гривны 🙂</div>
    `);
    return;
  }

  // Запрашиваем курсы у background
  showPopup(mouseX, mouseY, `
    <div class="uah-header">⏳ Загружаем курс НБУ...</div>
  `);

  const resp = await browser.runtime.sendMessage({ type: 'GET_RATES' });

  if (!resp || !resp.rates) {
    showPopup(mouseX, mouseY, `
      <div class="uah-header">❌ Нет связи с НБУ</div>
      <div class="uah-sub">Проверьте интернет-соединение</div>
    `);
    return;
  }

  const rate = resp.rates[code];

  if (!rate) {
    showPopup(mouseX, mouseY, `
      <div class="uah-header">❓ ${code} не найден</div>
      <div class="uah-sub">НБУ не публикует курс этой валюты</div>
    `);
    return;
  }

  const uah       = amount * rate;
  const dateLabel = new Date().toLocaleDateString('uk-UA', { day:'numeric', month:'long' });

  showPopup(mouseX, mouseY, `
    <div class="uah-flag">🇺🇦</div>
    <div class="uah-result">
      <span class="uah-amount">${fmt(uah)} ₴</span>
    </div>
    <div class="uah-detail">
      ${fmt(amount)} ${code} · курс ${fmt(rate)} ₴/${code}
    </div>
    <div class="uah-footer">НБУ · ${dateLabel}</div>
  `);
}

// ── Триггеры ─────────────────────────────────────────────

// Хоткей Alt+C (команда приходит из background)
browser.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'HOTKEY_TRIGGERED') {
    const sel    = window.getSelection();
    let x = window.innerWidth  / 2;
    let y = window.innerHeight / 2;

    if (sel && sel.rangeCount > 0) {
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      x = rect.right;
      y = rect.bottom;
    }

    convertSelection(x, y);
  }
});

// Автоматически после mouseup (если выделен текст с валютой)
document.addEventListener('mouseup', (e) => {
  // Небольшая задержка, чтобы выделение устоялось
  setTimeout(() => {
    const sel = window.getSelection()?.toString()?.trim();
    if (!sel || sel.length < 2) return;

    // Быстрая проверка — есть ли что-то похожее на валюту
    const hasHint = /[\$€£¥₽₴]|USD|EUR|GBP|PLN|CHF|JPY|CNY|RUB/i.test(sel);
    if (!hasHint) return;

    convertSelection(e.clientX, e.clientY);
  }, 80);
});
