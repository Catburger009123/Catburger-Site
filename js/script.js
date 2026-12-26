// ================================
// PROJECTS ARCHIVE RENDER
// ================================

const projectsGrid = document.getElementById("projectsGrid");

function renderProjects() {
    if (!projectsGrid || typeof projects === "undefined") return;

    projectsGrid.innerHTML = "";

    projects.forEach(project => {
        const card = document.createElement("div");
        card.className = "project-card";

        card.innerHTML = `
            <div>
                <div class="project-header">
                    <div class="project-icon">${project.icon || "💾"}</div>
                    <div class="project-title-box">
                        <span class="tiny-label">${project.category || "SOFTWARE"}</span>
                        <h3>${project.title}</h3>
                    </div>
                </div>

                ${project.preview ? `<img class="project-preview" src="${project.preview}" alt="${project.title} preview" onerror="this.style.display='none'">` : ""}

                <p class="project-description">${project.description}</p>
            </div>

            <div class="project-footer">
                <span class="file-size">${project.fileSize || "ZIP"}</span>
                <a href="${project.downloadUrl}" class="aero-button download-btn" download>
                    <span>💾 Download</span>
                </a>
            </div>
        `;

        projectsGrid.appendChild(card);
    });
}

// ================================
// LOCALIZATION MECHANICS
// ================================

let currentLang = localStorage.getItem("site_lang") || "en";

function updateTosDownloadLink(lang) {
    const tosBtn = document.getElementById("downloadTosBtn");
    if (!tosBtn) return;

    const fileName = lang === "ru" ? "Terms of Service RU.txt" : "Terms of Service EN.txt";
    tosBtn.setAttribute("href", fileName);
    tosBtn.setAttribute("download", fileName);
}

function setLanguage(lang) {
    if (typeof translations === "undefined" || !translations[lang]) {
        console.error("Translations dictionary missing or invalid lang:", lang);
        return;
    }

    currentLang = lang;
    window.CATBURGER_LANG = lang;
    localStorage.setItem("site_lang", lang);

    // Переводим все статичные элементы с атрибутом data-i18n
    document.querySelectorAll("[data-i18n]").forEach(el => {
        const key = el.dataset.i18n;
        if (translations[lang][key] !== undefined) {
            el.innerHTML = translations[lang][key];
        }
    });

    // Переводим aria-подписи
    document.querySelectorAll("[data-i18n-aria]").forEach(el => {
        const key = el.dataset.i18nAria;
        if (translations[lang][key] !== undefined) {
            el.setAttribute("aria-label", translations[lang][key]);
        }
    });

    // Переключаем активную подсветку у кнопок языка
    document.querySelectorAll(".lang-btn").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.lang === lang);
    });

    // Обновляем ссылку на файл TOS
    updateTosDownloadLink(lang);

    // Перерисовываем динамические галереи/проекты, если для них есть функции
    if (typeof renderFeatured === "function") renderFeatured();
    if (typeof renderGallery === "function") renderGallery();
    if (typeof renderProjects === "function") renderProjects();
    if (typeof updateLocalTimeWidget === "function") updateLocalTimeWidget();
    if (typeof scheduleLangSticker === "function") scheduleLangSticker();
    if (typeof scheduleRopeSticker === "function") scheduleRopeSticker();
    if (typeof renderCommunityUI === "function") renderCommunityUI();
}

function renderCommunityUI() {
    if (window.CatburgerCommunityUI) window.CatburgerCommunityUI.renderAll();
    if (window.CatburgerComments) window.CatburgerComments.refreshAll();
}



// ================================
// COMMISSIONS VISIBILITY / COVER
// ================================

const COMMISSIONS_VISIBLE_DEFAULT = true;

function isCommissionsVisible() {
    if (typeof window === "undefined") return COMMISSIONS_VISIBLE_DEFAULT;
    if (typeof window.SITE_COMMISSIONS_VISIBLE === "boolean") return window.SITE_COMMISSIONS_VISIBLE;
    const raw = String(window.SITE_COMMISSIONS_VISIBLE ?? "").trim().toLowerCase();
    if (raw === "false" || raw === "0" || raw === "off" || raw === "no") return false;
    if (raw === "true" || raw === "1" || raw === "on" || raw === "yes") return true;
    return COMMISSIONS_VISIBLE_DEFAULT;
}

function applyCommissionsVisibility() {
    const cover = document.getElementById("commissionsCover");
    const layout = document.getElementById("commissionsLayout");
    if (!cover || !layout) return;

    const visible = isCommissionsVisible();
    window.__COMMISSIONS_VISIBLE__ = visible;
    cover.classList.toggle("is-visible", !visible);
}


// ================================
// PAGE NAVIGATION
// ================================

const pages = document.querySelectorAll(".page");
const navButtons = document.querySelectorAll("[data-page]");
const goPageButtons = document.querySelectorAll("[data-go-page]");

function switchPage(pageName) {
    // Скрываем все страницы
    pages.forEach(page => page.classList.remove("active"));
    
    // Показываем нужную страницу
    const targetPage = document.getElementById(`page-${pageName}`);
    if (targetPage) {
        targetPage.classList.add("active");
    }

    // Обновляем активную кнопку в меню
    navButtons.forEach(btn => {
        if (btn.dataset.page === pageName) {
            btn.classList.add("active");
        } else {
            btn.classList.remove("active");
        }
    });

    // Прокручиваем вверх при смене страницы
    window.scrollTo({ top: 0, behavior: "smooth" });
}

// Слушатели для бокового меню
navButtons.forEach(button => {
    button.addEventListener("click", () => {
        const target = button.dataset.page;
        switchPage(target);
    });
});

// Слушатели для внутренних кнопок
document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-go-page]");
    if (btn) {
        switchPage(btn.dataset.goPage);
    }
});


// ================================
// NEWS MODAL MECHANICS
// ================================

const newsModal = document.getElementById("newsModal");
const openNewsBtn = document.getElementById("openNewsBtn");
const newsModalClose = document.getElementById("newsModalClose");
const newsModalBackdrop = document.getElementById("newsModalBackdrop");

function openNewsModal() {
    if (newsModal) newsModal.classList.add("open");
    if (window.CatburgerComments) {
        window.CatburgerComments.show(
            document.getElementById("newsComments"),
            window.CatburgerComments.postIds.news
        );
    }
}

function closeNewsModal() {
    if (newsModal) newsModal.classList.remove("open");
}

if (openNewsBtn) openNewsBtn.addEventListener("click", openNewsModal);
if (newsModalClose) newsModalClose.addEventListener("click", closeNewsModal);
if (newsModalBackdrop) newsModalBackdrop.addEventListener("click", closeNewsModal);


// ================================
// FEATURED ARTWORKS (RECENT WORK)
// ================================

const featuredGrid = document.getElementById("featuredGrid");

function renderFeatured() {
    if (!featuredGrid || typeof artworks === "undefined" || artworks.length === 0) return;

    featuredGrid.innerHTML = "";
    
    const recent = artworks.slice(-3).reverse();

    recent.forEach(artwork => {
        const item = document.createElement("div");
        item.className = "featured-item art-card";
        
        item.innerHTML = `
            <div class="art-thumb-wrap">
                <img 
                    class="art-card-image" 
                    src="${artwork.image}" 
                    alt="${artwork.title}" 
                    loading="lazy"
                    draggable="false"
                    onerror="this.src='https://via.placeholder.com/400x400?text=No+Image'"
                >
                <div class="art-watermark art-watermark-card" aria-hidden="true">
                    <span>CATBURGER</span>
                </div>
            </div>
            ${
                artwork.nsfw
                ? `
                    <div class="nsfw-cover">
                        <div class="nsfw-content">
                            <span class="nsfw-badge">18+ NSFW</span>
                            <h3>Sensitive Content</h3>
                            <button class="reveal-button">Click to Reveal</button>
                        </div>
                    </div>
                `
                : ""
            }
        `;

        item.addEventListener("click", (e) => {
            if (e.target.classList.contains("reveal-button")) {
                e.stopPropagation();
                item.querySelector(".nsfw-cover").style.display = "none";
                return;
            }
            openModal(artwork);
        });

        featuredGrid.appendChild(item);
    });
}


// ================================
// ARTWORK GALLERY RENDER
// ================================

const artGrid = document.getElementById("artGrid");
const artCount = document.getElementById("artCount");

function renderGallery(filterCategory = "all") {
    if (!artGrid || typeof artworks === "undefined") return;

    artGrid.innerHTML = "";

    const targetFilter = filterCategory.toLowerCase();

    const filtered = filterCategory === "all" 
        ? artworks 
        : artworks.filter(item => {
            if (targetFilter === "nsfw") return item.nsfw;

            const matchCategory = item.category && item.category.toLowerCase() === targetFilter;

            const matchTags = item.tags && item.tags.some(tag => {
                const normalizedTag = tag.toLowerCase().replace(/\s+/g, '');
                const normalizedFilter = targetFilter.replace(/\s+/g, '');
                return normalizedTag === normalizedFilter;
            });

            return matchCategory || matchTags;
        });

    if (artCount) artCount.textContent = filtered.length;

    if (filtered.length === 0) {
        artGrid.innerHTML = `<div class="empty-gallery">No artworks found in this category.</div>`;
        return;
    }

    // Разворачиваем массив .slice().reverse(), чтобы новые элементы из конца массива рендерились первыми
    filtered.slice().reverse().forEach((artwork) => {
        const card = document.createElement("article");
        card.className = "art-card";

        card.innerHTML = `
            <div class="art-thumb-wrap">
                <img 
                    class="art-card-image" 
                    src="${artwork.image}" 
                    alt="${artwork.title}"
                    loading="lazy"
                    draggable="false"
                    onerror="this.src='https://via.placeholder.com/300x300?text=No+Image'"
                >
                <div class="art-watermark art-watermark-card" aria-hidden="true">
                    <span>CATBURGER</span>
                </div>
            </div>
            ${
                artwork.nsfw
                ? `
                    <div class="nsfw-cover">
                        <div class="nsfw-content">
                            <span class="nsfw-badge">18+ NSFW</span>
                            <h3>Sensitive Content</h3>
                            <button class="reveal-button">Click to Reveal</button>
                        </div>
                    </div>
                `
                : ""
            }
            <div class="art-card-info">
                <div class="art-card-title">${artwork.title}</div>
            </div>
        `;

        card.addEventListener("click", (e) => {
            if (e.target.classList.contains("reveal-button")) {
                e.stopPropagation();
                card.querySelector(".nsfw-cover").style.display = "none";
                return;
            }
            openModal(artwork);
        });

        artGrid.appendChild(card);
    });
}


// ================================
// GALLERY FILTERS
// ================================

const filterButtons = document.querySelectorAll(".filter-button");

filterButtons.forEach(btn => {
    btn.addEventListener("click", () => {
        filterButtons.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        renderGallery(btn.dataset.filter);
    });
});


// ================================
// ARCHIVE FILTERING
// ================================

const archiveButtons = document.querySelectorAll(".archive-entry");

archiveButtons.forEach(btn => {
    btn.addEventListener("click", () => {
        const year = btn.dataset.filterYear;
        switchPage("gallery");
        
        filterButtons.forEach(b => {
            if (b.dataset.filter.toLowerCase() === year.toLowerCase()) {
                b.classList.add("active");
            } else {
                b.classList.remove("active");
            }
        });

        renderGallery(year);
    });
});


// ================================
// MODAL WINDOW MECHANICS + ART PROTECTION
// ================================

const modal = document.getElementById("artModal");
const modalClose = document.getElementById("modalClose");
const modalBackdrop = document.querySelector(".modal-backdrop");
const modalImageCanvas = document.getElementById("modalImageCanvas");
const modalImageContainer = document.getElementById("modalImageContainer");
const watermarkFlyLayer = document.getElementById("watermarkFlyLayer");
const modalImageFallback = document.getElementById("modalImage");

const WATERMARK_TEXT = "CATBURGER";
let modalImageRequestId = 0;

function openModal(artwork) {
    if (!modal) return;

    modalImageRequestId += 1;
    const requestId = modalImageRequestId;

    const title = artwork.title || "Artwork";
    document.getElementById("modalTitle").textContent = title;
    document.getElementById("modalCategory").textContent = artwork.category || "ARTWORK";
    document.getElementById("modalDescription").textContent = artwork.description || "";

    const tagsContainer = document.getElementById("modalTags");
    tagsContainer.innerHTML = "";
    if (artwork.tags) {
        artwork.tags.forEach(tag => {
            const tagSpan = document.createElement("span");
            tagSpan.className = "modal-tag";
            tagSpan.textContent = `#${tag}`;
            tagsContainer.appendChild(tagSpan);
        });
    }

    // Fallback hidden img (kept for compatibility/accessibility hooks, not shown)
    if (modalImageFallback) {
        modalImageFallback.alt = title;
        modalImageFallback.removeAttribute("src");
    }

    clearModalArtwork();
    modal.classList.add("open");
    startFlyingWatermarks();

    loadProtectedImage(artwork.image, title, requestId);

    // Per-artwork comments, keyed by a stable post identifier.
    if (window.CatburgerComments && window.CatburgerUtil) {
        window.CatburgerComments.show(
            document.getElementById("artComments"),
            window.CatburgerUtil.artworkPostId(artwork)
        );
    }
}

function closeModal() {
    if (modal) modal.classList.remove("open");
    modalImageRequestId += 1;
    stopFlyingWatermarks();
    clearModalArtwork();
    if (window.CatburgerComments) {
        window.CatburgerComments.hide(document.getElementById("artComments"));
    }
}

function clearModalArtwork() {
    if (modalImageCanvas) {
        const ctx = modalImageCanvas.getContext("2d");
        if (ctx) ctx.clearRect(0, 0, modalImageCanvas.width, modalImageCanvas.height);
        // Keep last size to avoid layout jump flicker; will be replaced on next load.
    }
}

function loadProtectedImage(src, title, requestId) {
    if (!modalImageCanvas) return;
    const img = new Image();
    img.decoding = "async";
    img.loading = "eager";
    img.alt = title;

    img.onload = async () => {
        if (requestId !== modalImageRequestId || !modal.classList.contains("open")) return;
        try {
            if (document.fonts && document.fonts.load) {
                await document.fonts.load('24px "VCR OSD Mono"');
                await document.fonts.ready;
            }
        } catch (_) {
            // Font fallback is fine.
        }
        if (requestId !== modalImageRequestId || !modal.classList.contains("open")) return;
        drawWatermarkedArtwork(modalImageCanvas, img);
    };

    img.onerror = () => {
        if (requestId !== modalImageRequestId) return;
        drawWatermarkError(modalImageCanvas);
    };

    img.src = src;
}

function drawWatermarkedArtwork(canvas, img) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = img.naturalWidth || img.width || 1200;
    const h = img.naturalHeight || img.height || 1200;
    canvas.width = w;
    canvas.height = h;

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    // Subtle full-image watermark tiling (straight text, diagonal placement).
    const base = Math.max(18, Math.min(w, h) * 0.035);
    const fontSize = Math.round(base);
    const tileW = Math.round(fontSize * 6.6);
    const tileH = Math.round(fontSize * 3.1);
    const diagonalOffset = tileW * 0.45;

    ctx.save();
    ctx.font = `${fontSize}px "VCR OSD Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.strokeStyle = "rgba(0, 0, 0, 0.10)";
    ctx.lineWidth = Math.max(1, fontSize * 0.06);

    for (let y = -tileH; y < h + tileH; y += tileH) {
        const rowIndex = Math.floor(y / tileH);
        const shift = ((rowIndex % 2) * diagonalOffset);
        for (let x = -tileW; x < w + tileW; x += tileW) {
            const drawX = x + shift;
            const drawY = y;
            ctx.strokeText(WATERMARK_TEXT, drawX, drawY);
            ctx.fillText(WATERMARK_TEXT, drawX, drawY);
        }
    }

    // A few stronger corner/center marks for extra deterrence without ruining viewing too much.
    ctx.fillStyle = "rgba(255, 255, 255, 0.10)";
    ctx.strokeStyle = "rgba(0, 0, 0, 0.10)";
    const big = Math.round(Math.max(28, Math.min(w, h) * 0.06));
    ctx.font = `${big}px "VCR OSD Mono", monospace`;
    const positions = [
        [w * 0.2, h * 0.2],
        [w * 0.8, h * 0.2],
        [w * 0.5, h * 0.5],
        [w * 0.2, h * 0.8],
        [w * 0.8, h * 0.8]
    ];
    positions.forEach(([px, py]) => {
        ctx.strokeText(WATERMARK_TEXT, px, py);
        ctx.fillText(WATERMARK_TEXT, px, py);
    });

    ctx.restore();
}

function drawWatermarkError(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = 1200;
    canvas.height = 800;
    ctx.fillStyle = "#2a1f28";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#fff";
    ctx.font = '28px "VCR OSD Mono", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LOST SINGNAL", canvas.width / 2, canvas.height / 2);
}

function startFlyingWatermarks() {
    if (!watermarkFlyLayer) return;
    stopFlyingWatermarks();

    const rows = 6;
    const cols = 5;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const mark = document.createElement("span");
            mark.className = "flying-watermark";
            mark.textContent = WATERMARK_TEXT;

            const x = -10 + c * 24 + (r % 2) * 10;
            const y = -10 + r * 20;
            const delay = -((r * 1.7 + c * 0.9) % 12);
            const duration = 12 + ((r + c) % 4) * 1.5;

            mark.style.left = x + "%";
            mark.style.top = y + "%";
            mark.style.animationDelay = delay + "s";
            mark.style.animationDuration = duration + "s";
            mark.style.opacity = (0.10 + ((r + c) % 3) * 0.03).toFixed(2);

            watermarkFlyLayer.appendChild(mark);
        }
    }
}

function stopFlyingWatermarks() {
    if (!watermarkFlyLayer) return;
    watermarkFlyLayer.innerHTML = "";
}

function setupArtworkProtection() {
    document.addEventListener("contextmenu", (e) => {
        if (e.target.closest(".protected-art, .art-card, .art-thumb-wrap, #artModal")) {
            e.preventDefault();
        }
    });

    document.addEventListener("dragstart", (e) => {
        if (e.target.closest("img, .protected-art, .art-card, .art-thumb-wrap, #artModal")) {
            e.preventDefault();
        }
    });
}

setupArtworkProtection();

if (modalClose) modalClose.addEventListener("click", closeModal);
if (modalBackdrop) modalBackdrop.addEventListener("click", closeModal);

// ================================
// THEME (configured in js/theme-config.js)
// ================================
// Чтобы сменить тему сайта: открой js/theme-config.js и измени window.SITE_THEME.
// Доступные темы: "pink", "halloween", "winter" (новые добавляются в SITE_THEMES ниже).

const SITE_THEMES = {
    pink: "pink",
    "pink-aero": "pink",
    "pink aero": "pink",
    halloween: "halloween",
    winter: "winter",
    "winter-aero": "winter",
    "winter aero": "winter",
    snow: "winter"
};

function resolveSiteTheme(value) {
    const key = String(value || "").trim().toLowerCase();
    return SITE_THEMES[key] || "pink";
}

function applySiteTheme() {
    const selected = (typeof window !== "undefined" && window.SITE_THEME) ? window.SITE_THEME : "pink";
    const theme = resolveSiteTheme(selected);
    document.body.setAttribute("data-theme", theme);
    // Удобный хук для отладки/проверки в консоли
    window.__ACTIVE_SITE_THEME__ = theme;
    applyThemeDecor(theme);
    initThemeEffects(theme);
    applyCommissionsVisibility();
}

function applyThemeDecor(theme) {
    const sparkles = document.getElementById("sparkles");
    if (!sparkles) return;

    const presets = {
        pink: ["✦", "✧", "✦", "⋆", "✧"],
        halloween: ["✦", "🎃", "✧", "🦇", "✦"],
        winter: ["❄", "✦", "❅", "✧", "❆"]
    };
    const chars = presets[theme] || presets.pink;
    const spans = sparkles.querySelectorAll("span");
    spans.forEach((span, i) => {
        span.textContent = chars[i % chars.length];
    });
}

const LOCAL_TIME_ZONE = "Europe/Warsaw";
let localTimeTimer = null;

function updateLocalTimeWidget() {
    const valueEl = document.getElementById("localTimeValue");
    const metaEl = document.getElementById("localTimeMeta");
    if (!valueEl && !metaEl) return;

    const locale = currentLang === "ru" ? "ru-RU" : "en-US";
    const now = new Date();

    const timeText = new Intl.DateTimeFormat(locale, {
        timeZone: LOCAL_TIME_ZONE,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
    }).format(now);

    const dateText = new Intl.DateTimeFormat(locale, {
        timeZone: LOCAL_TIME_ZONE,
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric"
    }).format(now);

    if (valueEl) valueEl.textContent = timeText;
    if (metaEl) metaEl.textContent = dateText;
}

function startLocalTimeWidget() {
    if (localTimeTimer) clearInterval(localTimeTimer);
    updateLocalTimeWidget();
    localTimeTimer = setInterval(updateLocalTimeWidget, 1000);
}

// ================================
// LANGUAGE STICKER (points at the language buttons, click to dismiss)
// ================================

let langStickerFrame = null;
let langStickerMode = "";
let langStickerWidth = 0;
let langStickerTarget = null;

// Widths/heights used by the responsive sticker layout.
const LANG_STICKER_SIDE_WIDTH = 230;
const LANG_STICKER_COMPACT_MIN = 132;
const LANG_STICKER_COMPACT_MAX = 186;
const LANG_STICKER_BELOW_WIDTH = 220;
const LANG_STICKER_EDGE = 6;

function positionLangSticker() {
    const sticker = document.getElementById("langSticker");
    const switcher = document.querySelector(".lang-switcher");
    if (!sticker || !switcher) return;
    if (sticker.classList.contains("is-dismissing")) return;

    const rect = switcher.getBoundingClientRect();
    if (!rect.width) {
        sticker.classList.add("is-hidden");
        return;
    }

    // How much room is left of the language buttons?
    // wide screen -> full note on the left,
    // tighter room -> smaller note with a slightly larger font,
    // no room -> move below the buttons with the arrow pointing up.
    const gap = rect.left;
    let mode = "below";
    let width = LANG_STICKER_BELOW_WIDTH;

    if (gap >= LANG_STICKER_SIDE_WIDTH + 22) {
        mode = "side";
        width = LANG_STICKER_SIDE_WIDTH;
    } else if (gap >= LANG_STICKER_COMPACT_MIN + 14) {
        mode = "compact";
        width = Math.max(
            LANG_STICKER_COMPACT_MIN,
            Math.min(LANG_STICKER_COMPACT_MAX, Math.floor(gap - 22))
        );
    }

    if (mode !== langStickerMode) {
        langStickerMode = mode;
        sticker.classList.toggle("is-compact", mode === "compact");
        sticker.classList.toggle("is-below", mode === "below");
        langStickerTarget = null;
    }
    if (mode === "below") {
        if (langStickerWidth !== 0) {
            langStickerWidth = 0;
            sticker.style.width = "";
            langStickerTarget = null;
        }
    } else if (width !== langStickerWidth) {
        langStickerWidth = width;
        sticker.style.width = width + "px";
        langStickerTarget = null;
    }

    sticker.classList.remove("is-hidden");

    const below = mode === "below";
    const marker = below
        ? sticker.querySelector(".lang-sticker-arrow-up-tip")
        : sticker.querySelector(".lang-sticker-arrow-tip");
    if (!marker) return;

    const tip = marker.getBoundingClientRect();
    const targetX = below
        ? rect.left + (rect.width / 2)
        : rect.left - 14;
    const targetY = below
        ? rect.bottom + 26
        : rect.top + (rect.height / 2);

    const styles = getComputedStyle(sticker);
    const currentLeft = parseFloat(styles.left) || 0;
    const currentTop = parseFloat(styles.top) || 0;
    const dx = targetX - (tip.left + (tip.width / 2));
    const dy = targetY - (tip.top + (tip.height / 2));

    let nextLeft = Math.round(currentLeft + dx);
    let nextTop = Math.round(currentTop + dy);

    // Keep the whole note inside the window (small screens, big zoom).
    const box = sticker.getBoundingClientRect();
    const left = box.left + (nextLeft - currentLeft);
    const right = box.right + (nextLeft - currentLeft);
    const top = box.top + (nextTop - currentTop);
    let shiftX = 0;
    let shiftY = 0;
    if (left < LANG_STICKER_EDGE) shiftX = LANG_STICKER_EDGE - left;
    else if (right > window.innerWidth - LANG_STICKER_EDGE) {
        shiftX = window.innerWidth - LANG_STICKER_EDGE - right;
    }
    if (top < LANG_STICKER_EDGE) shiftY = LANG_STICKER_EDGE - top;

    nextLeft = Math.round(nextLeft + shiftX);
    nextTop = Math.round(nextTop + shiftY);

    if (
        langStickerTarget
        && langStickerTarget.left === nextLeft
        && langStickerTarget.top === nextTop
    ) {
        return;
    }

    langStickerTarget = { left: nextLeft, top: nextTop };
    sticker.style.left = nextLeft + "px";
    sticker.style.top = nextTop + "px";
}

function scheduleLangSticker() {
    if (typeof requestAnimationFrame !== "function") {
        positionLangSticker();
        return;
    }
    if (langStickerFrame !== null) return;
    langStickerFrame = requestAnimationFrame(() => {
        langStickerFrame = null;
        positionLangSticker();
    });
}

function initStickerDismiss(id) {
    const sticker = document.getElementById(id);
    if (!sticker) return;

    // Dismissal lives only in this page load: a refresh (Ctrl+F5 included)
    // brings the sticker back, navigating inside the site does not.
    sticker.addEventListener("click", () => {
        if (sticker.classList.contains("is-dismissing")) return;
        sticker.classList.add("is-dismissing");
        sticker.disabled = true;

        const remove = () => sticker.remove();
        const reduceMotion = window.matchMedia
            && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduceMotion) {
            remove();
            return;
        }

        sticker.addEventListener("animationend", remove, { once: true });
        setTimeout(remove, 2200);
    });
}

function initLangSticker() {
    initStickerDismiss("langSticker");
}

// ================================
// ROPE STICKER (points at the pull cord, click to dismiss)
// ================================

let ropeStickerFrame = null;
let ropeStickerMode = "";
let ropeStickerWidth = 0;
let ropeStickerTarget = null;

const ROPE_STICKER_SIDE_WIDTH = 210;
const ROPE_STICKER_BELOW_WIDTH = 200;
const ROPE_STICKER_EDGE = 6;

function positionRopeSticker() {
    const sticker = document.getElementById("ropeSticker");
    const win = document.getElementById("cordWindow");
    if (!sticker || !win) return;
    if (sticker.classList.contains("is-dismissing")) return;

    const winRect = win.getBoundingClientRect();
    if (!winRect.width) {
        sticker.classList.add("is-hidden");
        return;
    }

    const knot = win.querySelector(".cord-knot");
    const knotRect = knot ? knot.getBoundingClientRect() : winRect;
    const knotX = knotRect.left + knotRect.width / 2;
    const knotY = knotRect.top + knotRect.height / 2;

    // Wide browser (or low zoom): note on the left of the menu.
    // Narrow browser (or high zoom): note under the menu, arrow pointing up.
    const mode = winRect.left >= ROPE_STICKER_SIDE_WIDTH + 22 ? "side" : "below";
    const width = mode === "side" ? ROPE_STICKER_SIDE_WIDTH : ROPE_STICKER_BELOW_WIDTH;

    if (mode !== ropeStickerMode) {
        ropeStickerMode = mode;
        sticker.classList.toggle("is-below", mode === "below");
        ropeStickerTarget = null;
    }
    if (width !== ropeStickerWidth) {
        ropeStickerWidth = width;
        sticker.style.width = width + "px";
        ropeStickerTarget = null;
    }

    sticker.classList.remove("is-hidden");

    const marker = sticker.querySelector(mode === "below"
        ? ".lang-sticker-arrow-up-tip"
        : ".lang-sticker-arrow-tip");
    if (!marker) return;

    // The arrow ends slightly under the menu edge so the higher z-index
    // cord window covers the sticker when opened.
    const targetX = mode === "below" ? knotX : winRect.left + 4;
    const targetY = mode === "below" ? knotY + 16 : knotY - 4;

    const tip = marker.getBoundingClientRect();
    const styles = getComputedStyle(sticker);
    const currentLeft = parseFloat(styles.left) || 0;
    const currentTop = parseFloat(styles.top) || 0;
    const dx = targetX - (tip.left + tip.width / 2);
    const dy = targetY - (tip.top + tip.height / 2);

    let nextLeft = Math.round(currentLeft + dx);
    let nextTop = Math.round(currentTop + dy);

    // Keep the whole note inside the window (small screens, big zoom).
    const box = sticker.getBoundingClientRect();
    const left = box.left + (nextLeft - currentLeft);
    const right = box.right + (nextLeft - currentLeft);
    const top = box.top + (nextTop - currentTop);
    let shiftX = 0;
    let shiftY = 0;
    if (left < ROPE_STICKER_EDGE) shiftX = ROPE_STICKER_EDGE - left;
    else if (right > window.innerWidth - ROPE_STICKER_EDGE) {
        shiftX = window.innerWidth - ROPE_STICKER_EDGE - right;
    }
    if (top < ROPE_STICKER_EDGE) shiftY = ROPE_STICKER_EDGE - top;

    nextLeft = Math.round(nextLeft + shiftX);
    nextTop = Math.round(nextTop + shiftY);

    if (
        ropeStickerTarget
        && ropeStickerTarget.left === nextLeft
        && ropeStickerTarget.top === nextTop
    ) {
        return;
    }

    ropeStickerTarget = { left: nextLeft, top: nextTop };
    sticker.style.left = nextLeft + "px";
    sticker.style.top = nextTop + "px";
}

function scheduleRopeSticker() {
    if (typeof requestAnimationFrame !== "function") {
        positionRopeSticker();
        return;
    }
    if (ropeStickerFrame !== null) return;
    ropeStickerFrame = requestAnimationFrame(() => {
        ropeStickerFrame = null;
        positionRopeSticker();
    });
}

function initRopeSticker() {
    initStickerDismiss("ropeSticker");
}

function initThemeEffects(theme) {
    const container = document.getElementById("themeEffects");
    if (!container) return;
    container.innerHTML = "";
    container.className = "theme-effects theme-effects-" + theme;

    if (theme === "winter") {
        startSnowfall(container);
        startCursorParticles();
    } else if (theme === "halloween") {
        startCursorParticles();
    }
    // "pink" has no spark trail, so no pointer listener is needed at all.
}

function startSnowfall(container) {
    const layer = document.createElement("div");
    layer.className = "snow-layer";
    container.appendChild(layer);

    const flakeCount = 30;
    for (let i = 0; i < flakeCount; i++) {
        const flake = document.createElement("span");
        flake.className = "snowflake";
        const size = 4 + Math.random() * 8;
        const left = Math.random() * 100;
        const duration = 9 + Math.random() * 10;
        const delay = Math.random() * -duration;
        const drift = (Math.random() - 0.5) * 80;
        const opacity = 0.35 + Math.random() * 0.55;
        flake.style.width = size + "px";
        flake.style.height = size + "px";
        flake.style.left = left + "vw";
        flake.style.animationDuration = duration + "s";
        flake.style.animationDelay = delay + "s";
        flake.style.opacity = String(opacity);
        flake.style.setProperty("--drift", drift.toFixed(1) + "px");
        layer.appendChild(flake);
    }
}

function startCursorParticles() {
    if (window.__themeCursorParticlesBound) return;
    window.__themeCursorParticlesBound = true;

    let last = 0;
    window.addEventListener("pointermove", (e) => {
        const active = window.__ACTIVE_SITE_THEME__ || "pink";
        if (active !== "winter" && active !== "halloween") return;

        const now = performance.now();
        const minInterval = active === "winter" ? 34 : 60;
        if (now - last < minInterval) return;
        if (Math.random() < (active === "winter" ? 0.25 : 0.45)) return;
        last = now;

        spawnCursorParticle(e.clientX, e.clientY, active);
    }, { passive: true });
}

function spawnCursorParticle(x, y, theme) {
    const el = document.createElement("span");
    el.className = "cursor-particle cursor-particle-" + theme;

    if (theme === "winter") {
        const chars = ["✦", "❄", "•", "✧"];
        el.textContent = chars[Math.floor(Math.random() * chars.length)];
        el.style.fontSize = (8 + Math.random() * 10).toFixed(0) + "px";
        el.style.setProperty("--dx", ((Math.random() - 0.5) * 26).toFixed(1) + "px");
        el.style.setProperty("--dy", (10 + Math.random() * 26).toFixed(1) + "px");
        el.style.animationDuration = (700 + Math.random() * 500).toFixed(0) + "ms";
    } else {
        // halloween: tiny warm sparks
        const chars = ["✦", "•", "✧"];
        el.textContent = chars[Math.floor(Math.random() * chars.length)];
        el.style.fontSize = (7 + Math.random() * 8).toFixed(0) + "px";
        el.style.setProperty("--dx", ((Math.random() - 0.5) * 22).toFixed(1) + "px");
        el.style.setProperty("--dy", (-18 - Math.random() * 18).toFixed(1) + "px");
        el.style.animationDuration = (600 + Math.random() * 450).toFixed(0) + "ms";
    }

    el.style.left = x + "px";
    el.style.top = y + "px";
    document.body.appendChild(el);
    el.addEventListener("animationend", () => el.remove(), { once: true });
}

// ================================
// PULL-CORD WINDOW (web buttons from config)
// ================================

function renderWebButtons() {
    const host = document.getElementById("webButtonShelves");
    if (!host) return;
    host.innerHTML = "";

    const html = String(window.SITE_WEB_BUTTONS_HTML || "").trim();
    const sources = Array.isArray(window.SITE_WEB_BUTTONS)
        ? window.SITE_WEB_BUTTONS
        : [html];
    const buttons = [];
    const parser = new DOMParser();

    sources.forEach(source => {
        const text = String(source || "").trim();
        if (!text) return;
        const doc = parser.parseFromString("<div>" + text + "</div>", "text/html");
        const wrap = doc.body.firstElementChild;
        if (wrap) {
            Array.from(wrap.children).forEach(node => {
                buttons.push(document.importNode(node, true));
            });
        }
    });

    // По две кнопки в ряд, под каждым рядом — полоска-полочка.
    for (let i = 0; i < buttons.length; i += 2) {
        const row = document.createElement("div");
        row.className = "web-btn-row";
        buttons.slice(i, i + 2).forEach(node => {
            const slot = document.createElement("div");
            slot.className = "web-btn-slot";
            slot.appendChild(node);
            row.appendChild(slot);
        });
        host.appendChild(row);

        const shelf = document.createElement("div");
        shelf.className = "web-btn-shelf";
        host.appendChild(shelf);
    }
}

function initCordWindow() {
    const win = document.getElementById("cordWindow");
    const pull = document.getElementById("cordPull");
    if (!win || !pull) return;

    renderWebButtons();

    let dragStartY = null;
    let dragged = false;

    const setOpen = (open) => {
        win.classList.toggle("is-open", open);
        pull.setAttribute("aria-expanded", String(open));
        win.classList.remove("is-pulling");
        void win.offsetWidth;
        win.classList.add("is-pulling");
    };

    pull.addEventListener("click", () => {
        if (dragged) {
            dragged = false;
            return;
        }
        setOpen(!win.classList.contains("is-open"));
    });

    pull.addEventListener("pointerdown", (e) => {
        dragStartY = e.clientY;
        dragged = false;
    });

    window.addEventListener("pointermove", (e) => {
        if (dragStartY === null) return;
        const dy = e.clientY - dragStartY;
        if (Math.abs(dy) > 18) dragged = true;
        if (dy > 26 && !win.classList.contains("is-open")) {
            setOpen(true);
            dragStartY = null;
        } else if (dy < -26 && win.classList.contains("is-open")) {
            setOpen(false);
            dragStartY = null;
        }
    });

    window.addEventListener("pointerup", () => {
        dragStartY = null;
    });
}

document.addEventListener("DOMContentLoaded", () => {
    // Язык
    document.querySelectorAll(".lang-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            setLanguage(btn.dataset.lang);
        });
    });
    setLanguage(currentLang);

    // CGI community features: session check, guestbook, account & admin UI
    if (window.CatburgerCommunityUI) window.CatburgerCommunityUI.init();
    if (window.CatburgerComments) {
        window.CatburgerComments.show(
            document.getElementById("guestbookComments"),
            window.CatburgerComments.postIds.guestbook
        );
    }
    if (window.CatburgerAuth) window.CatburgerAuth.refresh();

    // Тема (без UI-переключателя, задаётся в js/theme-config.js)
    applySiteTheme();
    startLocalTimeWidget();
    initCordWindow();

    // Стикер-подсказки (переключатель языка и веревка)
    initLangSticker();
    initRopeSticker();
    positionLangSticker();
    positionRopeSticker();
    const scheduleStickers = () => {
        scheduleLangSticker();
        scheduleRopeSticker();
    };
    window.addEventListener("resize", scheduleStickers);
    window.addEventListener("scroll", scheduleStickers, { passive: true });
    window.addEventListener("load", scheduleStickers);
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(scheduleStickers).catch(() => {});
    }
});