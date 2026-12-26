(() => {
  const CFG = window.SITE_CONFIG || {};
  // Стартовые слоты: 12:00–21:00 (22:00 появляется «фантомом» справа, когда выбран 21:00)
  const BASE_START_HOURS = (CFG.allHours || ["12:00","13:00","14:00","15:00","16:00","17:00","18:00","19:00","20:00","21:00"])
    .filter(h => h !== "22:00");

  function nextHour(hStr) {
    const h = parseInt(String(hStr).split(":")[0], 10);
    if (isNaN(h) || h >= 23) return "";
    return `${String(h + 1).padStart(2, "0")}:00`;
  }

  // Fallback расписание (если открыть index.html напрямую с диска без локального сервера)
  const FALLBACK_SLOTS = {
    timezoneLabel: "МСК (UTC+3)",
    weeklyTemplate: {
      "1": ["13:00", "15:00", "17:00", "19:00", "21:00"],
      "2": ["12:00", "14:00", "18:00", "20:00", "22:00"],
      "3": ["13:00", "16:00", "18:00", "20:00", "21:00"],
      "4": ["12:00", "15:00", "17:00", "19:00", "22:00"],
      "5": ["14:00", "16:00", "18:00", "20:00"],
      "6": ["12:00", "14:00", "16:00", "19:00", "21:00"],
      "0": ["13:00", "15:00", "17:00", "19:00", "21:00"]
    },
    dateOverrides: {}
  };

  // 0. Захват UTM-меток из URL (сохраняем в sessionStorage на время визита)
  const urlParams = new URLSearchParams(window.location.search);
  const utmSource = urlParams.get("utm_source");
  const utmCampaign = urlParams.get("utm_campaign");
  if (utmSource || utmCampaign) {
    sessionStorage.setItem("sr_utm", [utmSource, utmCampaign].filter(Boolean).join(" / "));
  }
  const savedUtm = sessionStorage.getItem("sr_utm") || "";

  // 1. Mobile burger menu
  const burgerBtn = document.getElementById("burgerBtn");
  const navLinks = document.getElementById("navLinks");
  if (burgerBtn && navLinks) {
    burgerBtn.addEventListener("click", () => navLinks.classList.toggle("open"));
    navLinks.querySelectorAll("a").forEach(a => a.addEventListener("click", () => navLinks.classList.remove("open")));
  }

  // 2. Promo YouTube embed (если указан promoYoutubeId в config.js)
  if (CFG.promoYoutubeId) {
    const box = document.getElementById("promoVideoBox");
    if (box) {
      box.innerHTML = `<iframe src="https://www.youtube.com/embed/${encodeURIComponent(CFG.promoYoutubeId)}" title="Промо-видео тренера str1V1ng" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    }
  }

  // 3. Footer links hydration
  document.querySelectorAll("#footerLinks a[data-link]").forEach(a => {
    const key = a.dataset.link;
    const url = CFG.links && CFG.links[key];
    if (url) {
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.classList.remove("link-soon");
      a.textContent = a.textContent.replace(" (скоро)", "");
    } else {
      a.addEventListener("click", e => e.preventDefault());
    }
  });

  // 4. Format category tabs
  const tabBtns = document.querySelectorAll(".tab-btn");
  const views = {
    all: document.getElementById("formatsMain"),
    base: document.getElementById("formatsBase"),
    maps: document.getElementById("formatsMaps")
  };
  tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      tabBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const filter = btn.dataset.filter;
      Object.entries(views).forEach(([k, el]) => {
        if (el) el.classList.toggle("hidden", k !== filter);
      });
    });
  });

  // 5. Select course button -> scroll to booking + set dropdown
  const courseSelect = document.getElementById("fCourse");
  document.querySelectorAll(".select-course-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.course;
      if (courseSelect && val) {
        let matched = Array.from(courseSelect.options).find(o => o.value === val);
        if (!matched) {
          const opt = new Option(val, val, true, true);
          courseSelect.add(opt);
        } else {
          courseSelect.value = val;
        }
      }
      document.getElementById("booking")?.scrollIntoView({ behavior: "smooth" });
    });
  });

  // 6. Accordions (Program & FAQ)
  document.querySelectorAll(".acc-trigger").forEach(trigger => {
    trigger.addEventListener("click", () => {
      const item = trigger.closest(".acc-item");
      item.classList.toggle("open");
    });
  });

  // 6.5 Reviews Lightbox
  const lightbox = document.getElementById("reviewLightbox");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxClose = document.getElementById("lightboxClose");
  if (lightbox && lightboxImg) {
    document.querySelectorAll("[data-lightbox]").forEach(el => {
      el.addEventListener("click", () => {
        lightboxImg.src = el.dataset.lightbox;
        lightbox.classList.remove("hidden");
      });
    });
    const closeLb = () => { lightbox.classList.add("hidden"); lightboxImg.src = ""; };
    lightboxClose?.addEventListener("click", closeLb);
    lightbox.addEventListener("click", e => { if (e.target === lightbox) closeLb(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeLb(); });
  }

  // 7. Available Slots Window (7 days ahead, MSK)
  const DAYS_SHORT = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

  let slotsData = FALLBACK_SLOTS;
  let activeDayIso = null;
  let selectedSlot = null;
  let selectedSlotDate = "";
  let selectedSlotTime = "";

  const daysStrip = document.getElementById("daysStrip");
  const hoursGrid = document.getElementById("hoursGrid");
  const slotBanner = document.getElementById("selectedSlotBanner");
  const slotHidden = document.getElementById("fSlotValue");

  function pad(n) { return String(n).padStart(2, "0"); }
  function toIso(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }

  function getMskDateParts(offsetDays = 0) {
    // Вычисляем текущую дату строго в часовом поясе Europe/Moscow (UTC+3), независимо от страны ученика
    const mskNow = new Date(Date.now() + offsetDays * 86400000);
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Moscow",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(mskNow);
    const y = Number(parts.find(p => p.type === "year").value);
    const m = Number(parts.find(p => p.type === "month").value);
    const d = Number(parts.find(p => p.type === "day").value);
    const iso = `${y}-${pad(m)}-${pad(d)}`;
    const dow = new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
    return { iso, dow, day: d, month: m - 1 };
  }

  function getUpcomingDays(count = 7) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const p = getMskDateParts(i);
      out.push({
        iso: p.iso,
        dow: String(p.dow),
        shortDay: i === 0 ? "Сегодня" : DAYS_SHORT[p.dow],
        label: `${p.day} ${MONTHS_SHORT[p.month]}`
      });
    }
    return out;
  }

  function getRawOpenHoursSet(dayObj) {
    let base = [];
    if (slotsData.dateOverrides && Object.prototype.hasOwnProperty.call(slotsData.dateOverrides, dayObj.iso)) {
      base = slotsData.dateOverrides[dayObj.iso] || [];
    } else {
      base = (slotsData.weeklyTemplate && slotsData.weeklyTemplate[dayObj.dow]) || [];
    }
    const bookedForDay = new Set(
      (slotsData.bookedSlots || [])
        .filter(b => b.date === dayObj.iso)
        .map(b => b.time)
    );
    return {
      openSet: new Set(base.filter(h => !bookedForDay.has(h))),
      bookedSet: bookedForDay
    };
  }

  // Возвращает только те стартовые слоты (12:00–21:00), где свободны 2 часа подряд (H и H+1).
  // Одиночные «дырки» между занятыми окнами автоматически скрываются, а при отмене брони сами возвращаются.
  function getFreeHoursForDay(dayObj) {
    const { openSet, bookedSet } = getRawOpenHoursSet(dayObj);
    return BASE_START_HOURS.filter(h => {
      if (!openSet.has(h)) return false;
      const nh = nextHour(h);
      if (bookedSet.has(nh)) return false;
      // Для 21:00 слот 22:00 — фантомный до 23:00 (главное, чтобы сам 22:00 не был занят бронью)
      if (h === "21:00") return true;
      return openSet.has(nh);
    });
  }

  function renderSlots() {
    const days = getUpcomingDays(7);
    if (!activeDayIso) activeDayIso = days[0].iso;

    daysStrip.innerHTML = "";
    days.forEach(d => {
      const freeHours = getFreeHoursForDay(d);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "day-btn" + (d.iso === activeDayIso ? " active" : "");
      btn.innerHTML = `<small>${d.shortDay}</small><strong>${d.label}</strong><span class="day-count">${freeHours.length} окн.</span>`;
      btn.addEventListener("click", () => {
        activeDayIso = d.iso;
        renderSlots();
      });
      daysStrip.appendChild(btn);
    });

    const currentDay = days.find(d => d.iso === activeDayIso) || days[0];
    const freeSet = new Set(getFreeHoursForDay(currentDay));
    const isSelectedDay = selectedSlotDate === currentDay.iso;
    const selectedNextHour = isSelectedDay && selectedSlotTime ? nextHour(selectedSlotTime) : "";

    // Если выбран 21:00 — добавляем фантомный слот 22:00 справа для визуализации 2-часового блока
    const displayHours = [...BASE_START_HOURS];
    const showPhantom22 = isSelectedDay && selectedSlotTime === "21:00";
    if (showPhantom22) {
      displayHours.push("22:00");
    }

    hoursGrid.innerHTML = "";
    displayHours.forEach(hour => {
      const isPhantom = hour === "22:00";
      const isSelected = isSelectedDay && selectedSlotTime === hour;
      const isSelectedNext = isSelectedDay && selectedNextHour === hour;
      const isFree = !isPhantom && freeSet.has(hour);
      const endHour = nextHour(nextHour(hour));
      const slotKey = `${currentDay.label} (${currentDay.shortDay}), ${hour}–${endHour} МСК (~90 мин)`;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.innerHTML = isSelectedNext
        ? `${hour} <small class="slot-plus">+2-й ч.</small>`
        : hour;

      if (isSelected) {
        btn.className = "hour-btn free selected";
      } else if (isSelectedNext) {
        btn.className = "hour-btn selected-next" + (isPhantom ? " phantom" : "");
        btn.disabled = true;
        btn.title = "Второй час выбранного занятия (бронируется вместе со стартовым слотом)";
      } else if (isFree) {
        btn.className = "hour-btn free";
      } else {
        btn.className = "hour-btn busy";
        btn.disabled = true;
        btn.title = "Время недоступно (требуется 2 часа подряд)";
      }

      if (isFree && !isSelectedNext) {
        btn.addEventListener("click", () => {
          selectedSlot = slotKey;
          selectedSlotDate = currentDay.iso;
          selectedSlotTime = hour;
          slotHidden.value = slotKey;
          slotBanner.textContent = `Выбран слот: ${slotKey}`;
          slotBanner.classList.add("has-slot");
          renderSlots();
        });
      }
      hoursGrid.appendChild(btn);
    });
  }

  // Загружаем живые слоты из Google Apps Script (если указан telegramWebhookUrl), иначе из slots.json
  const slotsSourceUrl = (CFG.telegramWebhookUrl && CFG.telegramWebhookUrl.includes("script.google.com"))
    ? `${CFG.telegramWebhookUrl}${CFG.telegramWebhookUrl.includes("?") ? "&" : "?"}t=${Date.now()}`
    : "slots.json";

  fetch(slotsSourceUrl, { cache: "no-store" })
    .then(r => (r.ok ? r.json() : FALLBACK_SLOTS))
    .then(data => {
      if (data && data.weeklyTemplate) {
        slotsData = data;
      } else if (data && Array.isArray(data.bookedSlots)) {
        slotsData = { ...FALLBACK_SLOTS, bookedSlots: data.bookedSlots };
      }
      renderSlots();
    })
    .catch(() => {
      fetch("slots.json", { cache: "no-store" })
        .then(r => (r.ok ? r.json() : FALLBACK_SLOTS))
        .then(d => { if (d && d.weeklyTemplate) slotsData = d; renderSlots(); })
        .catch(() => renderSlots());
    });

  // 8. Booking Form Submission -> Telegram Webhook (or safe fallback)
  const form = document.getElementById("bookingForm");
  const statusBox = document.getElementById("formStatus");
  const submitBtn = document.getElementById("submitBtn");

  if (form) {
    let lastSubmitTs = 0;
    form.addEventListener("submit", async e => {
      e.preventDefault();
      statusBox.className = "form-status";

      const contactVal = document.getElementById("fContact").value.trim();
      const faceitVal = document.getElementById("fFaceit").value.trim();

      // 1. Обязательный выбор слота
      if (!selectedSlotDate || !selectedSlotTime) {
        slotBanner.classList.add("slot-error");
        statusBox.classList.add("warn");
        statusBox.innerHTML = "⚠️ <strong>Сначала выбери свободное время</strong> в календаре слева (кликни на любой оранжевый/свободный час).";
        document.querySelector(".slots-panel")?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      slotBanner.classList.remove("slot-error");

      // 2. Проверка контакта и ранга (без пустых пробелов и 1-буквенного мусора)
      if (contactVal.length < 3) {
        statusBox.classList.add("warn");
        statusBox.innerHTML = "⚠️ Укажи корректный Telegram (<code>@username</code>) или Discord (минимум 3 символа).";
        document.getElementById("fContact").focus();
        return;
      }
      if (faceitVal.length < 2) {
        statusBox.classList.add("warn");
        statusBox.innerHTML = "⚠️ Укажи ссылку на FACEIT или свой текущий ранг (например, <code>4 lvl</code>).";
        document.getElementById("fFaceit").focus();
        return;
      }

      // 3. Защита от случайного двойного клика (30 сек кулдаун)
      if (Date.now() - lastSubmitTs < 30000) {
        statusBox.classList.add("warn");
        statusBox.innerHTML = "⏳ Заявка уже отправлена. Подожди 30 секунд перед повторной отправкой.";
        return;
      }

      const bookingId = "B" + Date.now();
      const payload = {
        id: bookingId,
        contact: contactVal,
        faceit: faceitVal,
        course: document.getElementById("fCourse").value,
        payment: document.getElementById("fPayment").value,
        slot: slotHidden.value || "Не выбран (подберём в личке)",
        slotDate: selectedSlotDate,
        slotTime: selectedSlotTime,
        source: savedUtm ? `Сайт (${savedUtm})` : "Сайт",
        comment: document.getElementById("fComment").value.trim() || "—",
        createdAt: new Intl.DateTimeFormat("ru-RU", {
          timeZone: "Europe/Moscow",
          day: "2-digit", month: "2-digit", year: "numeric",
          hour: "2-digit", minute: "2-digit"
        }).format(new Date()) + " МСК"
      };

      const textSummary = [
        "🔥 Новая заявка — SyncRound Coaching",
        `👤 Контакт: ${payload.contact}`,
        `🎯 FACEIT / Ранг: ${payload.faceit}`,
        `📚 Курс: ${payload.course}`,
        `🗓 Слот: ${payload.slot}`,
        `💳 Оплата: ${payload.payment}`,
        `📍 Источник: ${payload.source}`,
        `💬 Комментарий: ${payload.comment}`
      ].join("\n");

      statusBox.className = "form-status";

      if (CFG.telegramWebhookUrl) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Отправляем...";
        try {
          const isGoogleScript = CFG.telegramWebhookUrl.includes("script.google.com");
          if (isGoogleScript) {
            await fetch(CFG.telegramWebhookUrl, {
              method: "POST",
              mode: "no-cors",
              headers: { "Content-Type": "text/plain;charset=utf-8" },
              body: JSON.stringify({ ...payload, text: textSummary })
            });
          } else {
            const res = await fetch(CFG.telegramWebhookUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ...payload, text: textSummary })
            });
            if (!res.ok) throw new Error("Webhook error");
          }
          lastSubmitTs = Date.now();
          statusBox.classList.add("ok");
          const botName = CFG.telegramBotUsername || "TimeTable_coachingBot";
          const tgDeepLink = `https://t.me/${encodeURIComponent(botName)}?start=${encodeURIComponent(bookingId)}`;
          statusBox.innerHTML = `✅ <strong>Заявка отправлена!</strong> Слот временно забронирован за тобой.` +
            `<div style="margin-top:10px;"><a href="${tgDeepLink}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" style="display:inline-flex;">🔔 Получить подтверждение в Telegram</a></div>` +
            `<div style="margin-top:6px;font-size:0.78rem;opacity:0.85;">Нажми кнопку и «Запустить» в боте — он сразу пришлёт уведомление, как только тренер подтвердит слот.</div>`;
          if (selectedSlotDate && selectedSlotTime) {
            slotsData.bookedSlots = slotsData.bookedSlots || [];
            slotsData.bookedSlots.push({ date: selectedSlotDate, time: selectedSlotTime, status: "pending" });
            const nh = nextHour(selectedSlotTime);
            if (nh) slotsData.bookedSlots.push({ date: selectedSlotDate, time: nh, status: "pending" });
          }
          form.reset();
          selectedSlot = null;
          selectedSlotDate = "";
          selectedSlotTime = "";
          slotHidden.value = "";
          slotBanner.textContent = "Слот не выбран — кликни на свободное время слева";
          slotBanner.classList.remove("has-slot");
          renderSlots();
        } catch (err) {
          statusBox.classList.add("warn");
          statusBox.innerHTML = `⚠️ Не удалось отправить автоматически. Скопируй заявку и напиши тренеру на <a href="${CFG.links.funpay}" target="_blank" style="text-decoration:underline;color:#ff8224;">FunPay</a>.`;
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = "Отправить заявку";
        }
      } else {
        // Если вебхук ещё не подключен — копируем заявку в буфер обмена и показываем статус
        try { await navigator.clipboard.writeText(textSummary); } catch (_) {}
        statusBox.classList.add("warn");
        statusBox.innerHTML = `✅ <strong>Заявка сформирована и скопирована в буфер!</strong><br>Пока Telegram-бот подключается, просто отправь скопированный текст тренеру на <a href="${CFG.links.funpay}" target="_blank" style="text-decoration:underline;color:#ff8224;">FunPay</a>.`;
      }
    });
  }

  // 9. Teaser waveform + Interactive Demo Modal ("Выход под два угла")
  const wavePath = document.getElementById("teaserWaveBars");
  if (wavePath) {
    const heights = [6,12,18,9,24,14,28,11,20,30,16,8,22,26,14,19,29,12,9,21,15,25,11,17,8,13,20,10,16,7];
    let d = "";
    heights.forEach((h, i) => {
      const x = 8 + i * 8.4;
      d += `M${x} ${22 - h/2} V${22 + h/2} `;
    });
    wavePath.setAttribute("d", d.trim());
  }

  const demoModal = document.getElementById("demoModal");
  const openDemoBtn = document.getElementById("openDemoBtn");
  const closeDemoBtn = document.getElementById("closeDemoBtn");
  const demoStage = document.getElementById("demoStage");
  const demoStepTitle = document.getElementById("demoStepTitle");
  const demoStepDesc = document.getElementById("demoStepDesc");
  const demoNextBtn = document.getElementById("demoNextBtn");
  const demoStepBtns = document.querySelectorAll(".demo-step-btn");

  const DEMO_STEPS = [
    {
      title: "01. Ошибка: широкий выход сразу под Гробы и Фонтан/Тёмную",
      desc: "Ты вываливаешься на открытое пространство, где тебя одновременно встречают и Гробы (01), и Фонтан / Тёмная (02). Даже с сильным аимом перестрелять кроссфайр вдвоём невозможно — это ошибка геометрии."
    },
    {
      title: "02. Первый стрейф — открываемся только под Гробы (01)",
      desc: "Делаем короткий стрейф строго через A/D и изолируем Гробы (01), оставляя Фонтан и Тёмную (02) полностью закрытыми за левой стеной. Прицел уже на уровне головы — чистая дуэль 1-на-1."
    },
    {
      title: "03. Второй стрейф — добираем Фонтан и Тёмную (02)",
      desc: "После зачистки Гробов (01) делаем следующий шаг нарезки «ёлочкой»: переводим преэйм влево и забираем Фонтан / Тёмную (02) с чётким контр-стрейфом, не подставляясь под лишние углы."
    }
  ];

  let demoStep = 0;
  function setDemoStep(idx) {
    demoStep = idx % DEMO_STEPS.length;
    if (demoStage) demoStage.setAttribute("data-step", String(demoStep));
    if (demoStepTitle) demoStepTitle.textContent = DEMO_STEPS[demoStep].title;
    if (demoStepDesc) demoStepDesc.textContent = DEMO_STEPS[demoStep].desc;
    demoStepBtns.forEach(b => b.classList.toggle("active", Number(b.dataset.step) === demoStep));
  }

  if (demoModal && openDemoBtn) {
    setDemoStep(0);
    openDemoBtn.addEventListener("click", () => {
      setDemoStep(0);
      if (typeof demoModal.showModal === "function") demoModal.showModal();
      else demoModal.setAttribute("open", "");
    });
    closeDemoBtn?.addEventListener("click", () => demoModal.close());
    demoModal.addEventListener("click", e => { if (e.target === demoModal) demoModal.close(); });
    demoStepBtns.forEach(b => b.addEventListener("click", () => setDemoStep(Number(b.dataset.step))));
    demoNextBtn?.addEventListener("click", () => setDemoStep(demoStep + 1));
  }

  // 10. 3D Tactical Modal ("Inferno B — Изоляция зон")
  const tactic3dModal = document.getElementById("tactic3dModal");
  const open3dBtn = document.getElementById("open3dBtn");
  const tactic3dFrame = document.getElementById("tactic3dFrame");
  if (tactic3dModal && open3dBtn && tactic3dFrame) {
    open3dBtn.addEventListener("click", () => {
      if (tactic3dFrame.getAttribute("src") === "about:blank") {
        tactic3dFrame.setAttribute("src", "inferno-b.html");
      }
      if (typeof tactic3dModal.showModal === "function") tactic3dModal.showModal();
      else tactic3dModal.setAttribute("open", "");
    });
    tactic3dModal.addEventListener("click", e => { if (e.target === tactic3dModal) tactic3dModal.close(); });
    window.addEventListener("message", e => {
      if (e.data === "syncround:close" && tactic3dModal.open) tactic3dModal.close();
    });
  }
})();
