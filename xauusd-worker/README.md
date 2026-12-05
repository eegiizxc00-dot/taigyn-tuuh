# XAU/USD A+ — TradingView → Telegram

1. Cloudflare → Worker Settings → Runtime variables and secrets хэсэгт `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TRADINGVIEW_WEBHOOK_KEY` нэм. Webhook key нь 32–128 тэмдэгттэй санамсаргүй утга байх бөгөөд A–Z, a–z, 0–9, _ болон - тэмдэгт ашиглана. Telegram token-оос тусдаа утга хэрэглэ.
2. Worker-ийн Overview дээрээс HTTPS `workers.dev` хаягийг хуул. Хэрэв аккаунтын workers.dev дэд домэйн тохируулаагүй бол эхлээд Cloudflare дээр тохируулна.
3. TradingView-ийн 15m XAU/USD график дээр Pine Editor нээгээд `tradingview.pine` кодыг хуул. Save → Add to chart.
4. Alert үүсгэхдээ “XAU/USD A+ Telegram” → “Any alert() function call” сонго. Notifications → Webhook URL хэсэгт `https://<worker-host>/tradingview/<TRADINGVIEW_WEBHOOK_KEY>` оруул. TradingView-д 2FA болон webhook дэмждэг багц хэрэгтэй. Бүтэн webhook URL-г нууцална.
5. Дохио ирэхэд Cloudflare Worker Telegram-д мэдэгдэл хүргэнэ. Дохио хүрээгүй бол TradingView-ийн alert log болон Cloudflare Worker logs шалгана. HTTP 202 нь Worker хүсэлтийг хүлээн авсныг илэрхийлнэ.

TradingView-ийн сонгосон графикийн ханш FTMO-Demo MT5-аас зөрж болно. Лавлах үнэ нь баталгаажсан M15 лааны хаалт. Pine Script-ийн эрх болон хөрвүүлэлтийг TradingView дээр шалгана.
