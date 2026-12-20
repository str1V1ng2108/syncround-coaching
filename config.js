// Основные настройки сайта SyncRound Coaching
// Редактируй этот файл, чтобы поменять ссылки, видео или подключить Telegram-бота
window.SITE_CONFIG = {
  brandName: "SyncRound Coaching",
  coachName: "Александр «str1V1ng»",
  // Ссылки (пока пустые заглушки — просто вставь свои URL, когда будешь готов)
  links: {
    funpay: "https://funpay.com/users/21915006/",
    telegram: "",   // например: "https://t.me/your_username"
    discord: "",    // например: "https://discord.gg/your_invite"
    youtube: ""     // например: "https://www.youtube.com/playlist?list=PLA3MsC1b9ETkTGeR9K_0csAcgPxbTMK6C"
  },
  // ID готового 2-минутного промо-видео на YouTube (когда смонтируешь и зальёшь, вставь сюда ID, например "dQw4w9WgXcQ")
  promoYoutubeId: "",
  // URL твоего серверного вебхука (Cloudflare Worker / Yandex Cloud Function) для отправки заявок в Telegram-бота
  // Не вставляй сюда напрямую токен Telegram-бота! Подробная инструкция в DEPLOY_AND_TG_BOT.md
  telegramWebhookUrl: "",
  // Все часы сетки (последний слот 22:00 заканчивается в 23:00 МСК)
  allHours: ["12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00"]
};
