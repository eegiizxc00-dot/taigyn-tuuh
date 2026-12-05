const MIN = 60_000;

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

function authorized(value, secret) {
  if (!secret || !/^[A-Za-z0-9_-]{32,128}$/.test(secret) || !/^[A-Za-z0-9_-]{32,128}$/.test(value) || value.length !== secret.length)
    return false;
  const encode = new TextEncoder();
  return crypto.subtle.timingSafeEqual(encode.encode(value), encode.encode(secret));
}

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (request.method !== 'POST' || !path.startsWith('/tradingview/') ||
        !authorized(path.slice('/tradingview/'.length), env.TRADINGVIEW_WEBHOOK_KEY))
      return new Response('Not found', { status: 404 });
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID)
      return new Response('Telegram is not configured', { status: 503 });
    let signal;
    try {
      const body = await request.text();
      if (body.length > 512) return new Response('Payload too large', { status: 413 });
      signal = JSON.parse(body);
    } catch {
      return new Response('Invalid JSON', { status: 400 });
    }
    if (!signal || !['BUY', 'SELL'].includes(signal.side) ||
        !Number.isSafeInteger(signal.end) || Math.abs(Date.now() - signal.end) > 10 * MIN ||
        ![signal.entry, signal.sl, signal.tp].every(v => Number.isFinite(v) && v > 0) ||
        !(signal.side === 'BUY' ? signal.sl < signal.entry && signal.entry < signal.tp :
          signal.tp < signal.entry && signal.entry < signal.sl))
      return new Response('Invalid signal', { status: 400 });
    const delivery = env.SIGNAL_DELIVERY.getByName('tradingview-xauusd');
    ctx.waitUntil(delivery.fetch('https://internal/signal', {
      method: 'POST', body: JSON.stringify(signal)
    }).then(result => {
      if (!result.ok) console.error('TradingView Telegram delivery failed', result.status);
    }).catch(() => console.error('TradingView Telegram delivery failed')));
    return new Response('Accepted', { status: 202 });
  }
};
