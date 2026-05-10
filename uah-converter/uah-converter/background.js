// ============================================================
//  UAH Converter — background.js
//  Получает курсы НБУ (кешируем на день) и отвечает на запросы
// ============================================================

let ratesCache  = null;
let cacheDateKey = null;

const NBU_API = 'https://bank.gov.ua/NBU_Exchange/exchange_site?json';

async function fetchRates() {
  const todayKey = new Date().toISOString().slice(0, 10);

  if (ratesCache && cacheDateKey === todayKey) {
    return ratesCache;
  }

  try {
    const response = await fetch(NBU_API);
    const data     = await response.json();

    // data = [ { cc: "USD", rate: 41.5, ... }, ... ]
    const rates = {};
    for (const item of data) {
      if (item.cc && item.rate) {
        rates[item.cc.toUpperCase()] = item.rate;
      }
    }

    // Нужны часто — добавим сразу для удобства
    // UAH → UAH (коэффициент 1)
    rates['UAH'] = 1;

    ratesCache   = rates;
    cacheDateKey = todayKey;

    return rates;
  } catch (e) {
    console.error('[UAH Converter] Ошибка получения курсов НБУ:', e);
    return null;
  }
}

// Слушаем запросы от content script
browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'GET_RATES') {
    fetchRates().then(rates => sendResponse({ rates }));
    return true; // Async response
  }
});

// Горячая клавиша → говорим content script "конвертируй"
browser.commands.onCommand.addListener((command) => {
  if (command === 'convert-currency') {
    browser.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        browser.tabs.sendMessage(tabs[0].id, { type: 'HOTKEY_TRIGGERED' });
      }
    });
  }
});

// Прогрев при старте
fetchRates();
