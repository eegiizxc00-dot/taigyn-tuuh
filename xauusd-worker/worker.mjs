const MIN = 60_000;
const M15 = 15 * MIN;
const M30 = 30 * MIN;
const H1 = 60 * MIN;
const H4 = 4 * H1;
const FRAMES = [['15min', M15, 64], ['30min', M30, 64], ['1h', H1, 32], ['4h', H4, 125]];

async function load(env, [interval, duration, count], now) {
  const url = new URL('https://api.twelvedata.com/time_series');
  url.search = new URLSearchParams({
    symbol: 'XAU/USD', interval, timezone: 'UTC', outputsize: String(count)
  });
  const res = await fetch(url, {
    headers: { Authorization: 'apikey ' + env.TWELVE_DATA_API_KEY },
    signal: AbortSignal.timeout(10_000)
  });
  if (!res.ok) throw new Error('Price API HTTP ' + res.status);
  const data = await res.json();
  if (!Array.isArray(data.values)) throw new Error('Price API rejected ' + interval);
  const bars = data.values.map(row => ({
    end: Date.parse(row.datetime.replace(' ', 'T') + 'Z') + duration,
    open: Number(row.open), high: Number(row.high),
    low: Number(row.low), close: Number(row.close)
  }));
  if (bars.some(b => !Object.values(b).every(Number.isFinite) ||
      b.low <= 0 || b.high < Math.max(b.open, b.close) ||
      b.low > Math.min(b.open, b.close))) throw new Error('Invalid OHLC data');
  return bars.filter(b => b.end <= now).sort((a, b) => a.end - b.end);
}

function ema(bars, period) {
  const alpha = 2 / (period + 1);
  return bars.slice(1).reduce((v, b) => v + alpha * (b.close - v), bars[0].close);
}

function context(hourly, fourHourly, at) {
  const h4 = fourHourly.filter(b => b.end <= at);
  const h1 = hourly.filter(b => b.end <= at);
  if (h4.length < 50 || h1.length < 10) return 0;
  const fast = ema(h4, 20), slow = ema(h4, 50), close = h4.at(-1).close;
  const side = close > fast && fast > slow ? 1 : close < fast && fast < slow ? -1 : 0;
  const leg = side * (h1.at(-4).close - h1.at(-10).close);
  const pullback = side * (h1.at(-4).close - h1.at(-1).close) / leg;
  return leg > 0 && pullback >= .15 && pullback <= .80 &&
    Math.abs(pullback - .50) >= .05 ? side : 0;
}

function atr(bars) {
  const ranges = bars.slice(1).map((b, i) => Math.max(
    b.high - b.low, Math.abs(b.high - bars[i].close), Math.abs(b.low - bars[i].close)
  ));
  return ranges.slice(14).reduce((v, r) => (13 * v + r) / 14,
    ranges.slice(0, 14).reduce((a, b) => a + b, 0) / 14);
}

export function scan(m15, m30, h1, h4, now) {
  const latest = m15.at(-1);
  if (!latest || latest.end !== Math.floor(now / M15) * M15) return null;
  let setup;
  let index = 0;
  for (let j = 1; j < m15.length; j++) {
    const bar = m15[j];
    while (index < m30.length && m30[index].end <= bar.end) {
      const i = index++;
      const b = m30[i];
      if (i < 14) continue;
      if (setup && b.end - setup.swept > 8 * M30) setup = undefined;
      if (!setup) {
        const side = context(h1, h4, b.end);
        if (!side) continue;
        const prior = m30.slice(i - 12, i);
        const high = Math.max(...prior.map(x => x.high));
        const low = Math.min(...prior.map(x => x.low));
        const width = atr(m30.slice(0, i + 1));
        if (high - low < width || high - low > 6 * width ||
            b.close <= low || b.close >= high) continue;
        const extreme = side > 0 ? b.low : b.high;
        if (side > 0 ? extreme >= low : extreme <= high) continue;
        const local = prior.slice(-4);
        const level = side > 0 ? Math.max(...local.map(x => x.high)) :
          Math.min(...local.map(x => x.low));
        if (side * (b.close - level) >= 0) continue;
        setup = { side, extreme, level, width, swept: b.end };
        continue;
      }
      const { side, extreme, level, width } = setup;
      const wick = side > 0 ? b.low : b.high;
      if (side * (wick - extreme) < 0) {
        setup = undefined;
        continue;
      }
      if (side * (b.close - level) <= 0) continue;
      if (!setup.bos) setup.bos = b.end;
      else if (!setup.retest && Math.abs(wick - level) <= .15 * width)
        setup.retest = b.end;
    }
    if (!setup?.retest || bar.end <= setup.retest) continue;
    const { side, extreme, level, width, retest } = setup;
    const wick = side > 0 ? bar.low : bar.high;
    if (bar.end - retest > 3 * M15 || side * (wick - extreme) < 0) {
      setup = undefined;
      continue;
    }
    const prior = m15[j - 1];
    const edge = side > 0 ? prior.high : prior.low;
    if (side * (bar.close - edge) <= 0 || side * (bar.close - level) <= 0 ||
        side * (bar.close - bar.open) <= 0) continue;
    setup = undefined;
    if (bar !== latest) continue;
    const round = (price, up) =>
      (up ? Math.ceil(price * 1000) : Math.floor(price * 1000)) / 1000;
    const entry = round(bar.close, side > 0);
    const sl = round(extreme - side * .20 * width, side < 0);
    if (side * (entry - sl) <= 0) continue;
    const tp = round(entry + 2 * (entry - sl), side > 0);
    return { end: bar.end, side: side > 0 ? 'BUY' : 'SELL', entry, sl, tp };
  }
  return null;
}

export class SignalDelivery {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    const signal = await request.json();
    return this.state.blockConcurrencyWhile(async () => {
      const last = await this.state.storage.get('lastSent');
      if (last && last.end >= signal.end) return new Response('Already processed');
      const message = [
        'XAU/USD A+ ' + signal.side,
        'Лавлах үнэ: ' + signal.entry.toFixed(3),
        'SL: ' + signal.sl.toFixed(3),
        'TP: ' + signal.tp.toFixed(3),
        'M15 (UTC): ' + new Date(signal.end).toISOString()
      ].join('\n');
      const res = await fetch('https://api.telegram.org/bot' +
        this.env.TELEGRAM_BOT_TOKEN + '/sendMessage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: this.env.TELEGRAM_CHAT_ID, text: message }),
        signal: AbortSignal.timeout(8_000)
      }).catch(() => null);
      if (!res?.ok || !(await res.json()).ok)
        return new Response('Telegram delivery failed', { status: 502 });
      await this.state.storage.put('lastSent', signal);
      return new Response('Sent');
    });
  }
}

export default {
  async scheduled(controller, env) {
    if (!env.TWELVE_DATA_API_KEY || !env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID)
      throw new Error('Configure the price API and Telegram secrets');
    const now = controller.scheduledTime;
    const frames = await Promise.all(FRAMES.map(frame => load(env, frame, now)));
    const signal = scan(...frames, now);
    if (!signal) return;
    const delivery = env.SIGNAL_DELIVERY.getByName('xauusd');
    const result = await delivery.fetch('https://internal/signal', {
      method: 'POST', body: JSON.stringify(signal)
    });
    if (!result.ok) throw new Error('Signal delivery failed');
  }
};
