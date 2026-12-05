# XAU/USD A+ Telegram дохио

Cloudflare Worker нь UTC цагаар Даваа–Баасан гарагт 15 минут тутам, M15 хаалтаас хоёр минутын дараа ажиллана. Twelve Data-ийн XAU/USD M15, M30, H1, H4 лааг татаж, хаагдсан өгөгдлөөр стратегийг шалгана. BUY/SELL, лавлах үнэ, SL, TP-г Telegram-д илгээнэ. Лавлах үнэ нь M15 хаалт.

## Cloudflare дээр холбох

1. Энэ салбарыг нэгтгэсний дараа Cloudflare → Workers & Pages → Create → Workers → GitHub. `taigyn-tuuh` репозиторийг сонгоод тусдаа Worker үүсгэнэ.
2. Root directory-г `xauusd-worker`, Deploy command-г `npx wrangler deploy` болго. Эсвэл энэ хавтсаас `npx wrangler deploy` ажиллуул.
3. Worker → Settings → Variables and Secrets хэсэгт `TWELVE_DATA_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` утгуудыг Secret хэлбэрээр хадгал.
4. @BotFather-аар арилжааны тусдаа бот үүсгээд мэдэгдэл авах Telegram чатаасаа Start дар. Chat ID-г тус ботын Bot API getUpdates хариуны message.chat.id хэсгээс авна. Токеныг GitHub болон чатад нийтлэхгүй.
5. Twelve Data-ийн эрхээр XAU/USD-ийн дөрвөн интервалын өгөгдөл авч болдгийг шалга. Тохиргоо бүрэн болсны дараа Cloudflare Workers Logs-оор cron ажиллаж буй эсэхийг хяна.

## Дохионы дүрэм

H4 EMA 20/50 → H1 таталт → M30 range, sweep, BOS, retest → M15 баталгаажуулалт. SL нь sweep-ийн туйлын цаана 0.20 ATR, TP нь лавлах үнээс 2R. Durable Object нь амжилттай хүргэсэн M15 дохиог тэмдэглэнэ.

Энэ хувилбар Telegram дохио илгээнэ. Ханшийн өгөгдлийн нийлүүлэгч брокероос өөр тул лааны хаалт, үнэ, дохио зөрж болно. Ажлын өдөрт дөрвөн API хүсэлт × 96 cron ажиллана. XAU/USD эрх, кредитийн хязгаар болон шинэчлэгдэх давтамжийг өөрийн API багцаас шалгана.
