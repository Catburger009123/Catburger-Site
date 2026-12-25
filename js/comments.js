// ================================
// REUSABLE COMMENT THREAD COMPONENT
// ================================
// Mounted on the guestbook page, inside the artwork modal and inside the news modal.
// All requests go through comment.py using the stable `post` identifier.

(function (global) {
    "use strict";

    const api = global.CatburgerAPI;
    const auth = global.CatburgerAuth;
    const { escapeHtml, decodeHtmlEntities, t, artworkPostId, getCommentId } = global.CatburgerUtil;
    const GUEST_NAME_KEY = "catburger_guest_name";
    const LOH_MARKS_KEY = "catburger_loh_marks_v1";
    const panels = new Map();

    function loadLohMarks() {
        try {
            const raw = global.localStorage.getItem(LOH_MARKS_KEY);
            const parsed = raw ? JSON.parse(raw) : null;
            if (parsed && typeof parsed === "object") {
                return {
                    commentIds: parsed.commentIds && typeof parsed.commentIds === "object" ? parsed.commentIds : {},
                    userKeys: parsed.userKeys && typeof parsed.userKeys === "object" ? parsed.userKeys : {}
                };
            }
        } catch (_) {}
        return { commentIds: {}, userKeys: {} };
    }

    function saveLohMarks(marks) {
        try { global.localStorage.setItem(LOH_MARKS_KEY, JSON.stringify(marks)); } catch (_) {}
    }

    function commentUserKey(comment) {
        const uid = comment && comment.userid;
        if (uid !== undefined && uid !== null && String(uid) !== "-1" && String(uid) !== "") {
            return "user:" + String(uid);
        }
        const name = decodeHtmlEntities(comment && comment.name).trim().toLowerCase();
        return name ? "name:" + name : "";
    }

    function truthyFlag(v) {
        return v === true || v === 1 || v === "1" || v === "true";
    }
    function hasServerLoh(comment) {
        return comment && (
            Object.prototype.hasOwnProperty.call(comment, "is_lox") ||
            Object.prototype.hasOwnProperty.call(comment, "lox") ||
            Object.prototype.hasOwnProperty.call(comment, "isLox") ||
            Object.prototype.hasOwnProperty.call(comment, "is_loh") ||
            Object.prototype.hasOwnProperty.call(comment, "loh") ||
            Object.prototype.hasOwnProperty.call(comment, "isLoh")
        );
    }
    function hasServerAdmin(comment) {
        return comment && (Object.prototype.hasOwnProperty.call(comment, "is_admin") || Object.prototype.hasOwnProperty.call(comment, "admin"));
    }

    function commentCustomValue(comment) {
        if (!comment) return "";
        const v = comment.comment_custom ?? comment.custom ?? "";
        return String(v || "");
    }

    function hasLoxMarkerInCustom(value) {
        const s = String(value || "").trim();
        if (!s) return false;
        if (s.toLowerCase() === "lox" || s.toLowerCase() === "loh") return true;
        return /(^|\s|;)lox(\s|;|$)|\[\[lox\]\]/i.test(s);
    }

    function cleanCustomForDisplay(value) {
        let s = String(value || "");
        if (!s) return "";
        // Hide internal marker used for guest-comment server marking.
        if (s.trim().toLowerCase() === "lox" || s.trim().toLowerCase() === "loh") return "";
        s = s.replace(/\s*\[\[lox\]\]\s*/ig, " ").trim();
        return s;
    }

    function isLohMarked(comment) {
        if (!comment) return false;
        if (truthyFlag(comment.is_lox) || truthyFlag(comment.lox) || truthyFlag(comment.isLox) ||
            truthyFlag(comment.is_loh) || truthyFlag(comment.loh) || truthyFlag(comment.isLoh)) return true;

        // Guest comment marker stored server-side in comment_custom (admin-only field).
        if (hasLoxMarkerInCustom(commentCustomValue(comment))) return true;

        const isGuest = comment.userid === -1 || comment.userid === "-1" || comment.userid === null || comment.userid === undefined;
        // Server is source of truth for real accounts when field is present.
        if (hasServerLoh(comment) && !isGuest) return false;

        // Local fallback (mainly for old backend / offline).
        const marks = loadLohMarks();
        const cid = getCommentId(comment);
        if (cid !== null && cid !== undefined && marks.commentIds[String(cid)]) return true;
        const uk = commentUserKey(comment);
        return !!(uk && marks.userKeys[uk]);
    }

    function setLohMarked(comment, marked) {
        const marks = loadLohMarks();
        const cid = getCommentId(comment);
        const uk = commentUserKey(comment);
        if (cid !== null && cid !== undefined) {
            if (marked) marks.commentIds[String(cid)] = true;
            else delete marks.commentIds[String(cid)];
        }
        if (uk) {
            if (marked) marks.userKeys[uk] = true;
            else delete marks.userKeys[uk];
        }
        saveLohMarks(marks);
    }

    function isAdminComment(comment) {
        if (!comment) return false;
        if (truthyFlag(comment.is_admin) || truthyFlag(comment.admin)) return true;
        // If server explicitly provided the field, trust it.
        if (hasServerAdmin(comment)) return false;
        const uid = comment.userid;
        if (uid !== undefined && uid !== null && String(uid) !== "-1") {
            const me = Array.isArray(auth.users) ? auth.users.find(u => String(u.id ?? u.userid ?? u.user_id) === String(uid)) : null;
            if (me && me.is_admin) return true;
        }
        // Best-effort: current logged-in admin's own comments.
        if (auth.isAdmin && auth.username) {
            const name = decodeHtmlEntities(comment.name);
            if (name === auth.username) {
                if (auth.userId === null || auth.userId === undefined) return true;
                if (String(uid) === String(auth.userId) || String(uid) === "-1") return true;
            }
        }
        return false;
    }

    function canDelete(comment) {
        if (!auth.authenticated) return false;
        if (auth.isAdmin) return true;
        if (auth.userId !== null && auth.userId !== undefined &&
            String(comment.userid) === String(auth.userId)) {
            return true;
        }
        // Fallback when the login response didn't expose a numeric id.
        if (comment.userid !== -1 && comment.userid !== null && comment.userid !== undefined &&
            auth.username && decodeHtmlEntities(comment.name) === auth.username) {
            return true;
        }
        return false;
    }

        function canModerate() {
        return !!auth.isAdmin;
    }

    function renderBadges(comment) {
        const badges = [];
        if (isAdminComment(comment)) badges.push(`<span class="comment-badge badge-admin" title="${escapeHtml(t("comments.adminBadge"))}">&#9733; ${escapeHtml(t("comments.adminBadge"))}</span>`);
        if (isLohMarked(comment)) badges.push(`<span class="comment-badge badge-loh" title="${escapeHtml(t("comments.loh"))}">&#9888; ${escapeHtml(t("comments.loh"))}</span>`);
        if (comment.verified) badges.push(`<span class="comment-badge badge-verified" title="${escapeHtml(t("comments.verified"))}">&#10003; ${escapeHtml(t("comments.verified"))}</span>`);
        if (comment.cool) badges.push(`<span class="comment-badge badge-cool" title="${escapeHtml(t("comments.cool"))}">&#10022; ${escapeHtml(t("comments.cool"))}</span>`);
        return badges.join("");
    }

    function createPanel(container, postId) {
        container.innerHTML = `
            <div class="comments-panel">
                <div class="comments-header">
                    <div class="comments-header-title">
                        <span class="tiny-label" data-i18n="comments.title">COMMENTS</span>
                        <span class="comments-count" data-role="count">0</span>
                    </div>
                    <button class="comments-refresh" type="button" data-role="refresh" title="${escapeHtml(t("comments.refresh"))}" aria-label="${escapeHtml(t("comments.refresh"))}">↻</button>
                </div>

                <form class="comment-form" data-role="form" novalidate>
                    <div class="comment-form-as" data-role="as"></div>
                    <input class="comment-input comment-name" type="text" data-role="name"
                           maxlength="40" autocomplete="nickname"
                           placeholder="${escapeHtml(t("comments.namePlaceholder"))}">
                    <textarea class="comment-input comment-text" data-role="text"
                              rows="3" maxlength="2000" required
                              placeholder="${escapeHtml(t("comments.textPlaceholder"))}"></textarea>

                    <!-- Honeypot: real people never see/fill this. Bots often do. -->
                    <div class="hp-field" aria-hidden="true">
                        <label>Website</label>
                        <input class="comment-input" type="text" data-role="hp" name="website" tabindex="-1" autocomplete="off">
                    </div>

                    <div class="comment-human-check" data-role="human-wrap">
                        <label class="comment-human-label">
                            <span data-role="human-question"></span>
                            <input class="comment-input comment-human-input" type="text" data-role="human-answer"
                                   inputmode="numeric" autocomplete="off" maxlength="8"
                                   placeholder="${escapeHtml(t("comments.humanPlaceholder"))}">
                        </label>
                        <button class="comment-human-refresh" type="button" data-role="human-refresh" title="${escapeHtml(t("comments.newQuestion"))}" aria-label="${escapeHtml(t("comments.newQuestion"))}">↻</button>
                    </div>

                    <p class="comment-login-note is-hidden" data-role="login-note"></p>

                    <div class="comment-form-footer">
                        <span class="comment-status" data-role="status" aria-live="polite"></span>
                        <button class="aero-button comment-submit" type="submit" data-i18n="comments.post">Post comment</button>
                    </div>
                </form>

                <div class="comments-list" data-role="list"></div>
            </div>
        `;

        const panel = {
            container,
            postId,
            root: container.querySelector(".comments-panel"),
            countEl: container.querySelector('[data-role="count"]'),
            refreshBtn: container.querySelector('[data-role="refresh"]'),
            form: container.querySelector('[data-role="form"]'),
            asEl: container.querySelector('[data-role="as"]'),
            nameEl: container.querySelector('[data-role="name"]'),
            textEl: container.querySelector('[data-role="text"]'),
            hpEl: container.querySelector('[data-role="hp"]'),
            humanWrap: container.querySelector('[data-role="human-wrap"]'),
            humanQuestionEl: container.querySelector('[data-role="human-question"]'),
            humanAnswerEl: container.querySelector('[data-role="human-answer"]'),
            humanRefreshBtn: container.querySelector('[data-role="human-refresh"]'),
            loginNoteEl: container.querySelector('[data-role="login-note"]'),
            statusEl: container.querySelector('[data-role="status"]'),
            submitBtn: container.querySelector('[data-role="submit"], .comment-submit'),
            listEl: container.querySelector('[data-role="list"]'),
            comments: [],
            busy: false,
            pendingDeleteId: null,
            formReadyAt: Date.now(),
            challenge: { a: 0, b: 0, answer: 0 }
        };

        try {
            panel.nameEl.value = global.localStorage.getItem(GUEST_NAME_KEY) || "";
        } catch (_) {
            // storage disabled
        }

        panel.setStatus = function (message, kind) {
            this.statusEl.textContent = message || "";
            this.statusEl.className = "comment-status" + (kind ? " status-" + kind : "");
        };

        panel.newChallenge = function () {
            const a = 2 + Math.floor(Math.random() * 9);
            const b = 1 + Math.floor(Math.random() * 9);
            this.challenge = { a, b, answer: a + b };
            this.humanQuestionEl.textContent = t("comments.humanQuestion")
                .replace("{a}", String(a))
                .replace("{b}", String(b));
            this.humanAnswerEl.value = "";
        };

        panel.updateLabels = function () {
            this.nameEl.placeholder = t("comments.namePlaceholder");
            this.textEl.placeholder = t("comments.textPlaceholder");
            this.humanAnswerEl.placeholder = t("comments.humanPlaceholder");
            this.humanRefreshBtn.title = t("comments.newQuestion");
            this.humanRefreshBtn.setAttribute("aria-label", t("comments.newQuestion"));
            this.refreshBtn.title = t("comments.refresh");
            this.refreshBtn.setAttribute("aria-label", t("comments.refresh"));
            this.submitBtn.textContent = t("comments.post");
            this.loginNoteEl.textContent = t("comments.loginRequired");
            this.humanQuestionEl.textContent = t("comments.humanQuestion")
                .replace("{a}", String(this.challenge.a))
                .replace("{b}", String(this.challenge.b));
        };

        panel.syncAuth = function () {
            const requireLogin = !!global.SITE_COMMENTS_REQUIRE_LOGIN;
            if (auth.authenticated) {
                this.nameEl.classList.add("is-hidden");
                this.asEl.classList.remove("is-hidden");
                this.asEl.textContent = t("comments.postedAs") + " " + (auth.username || "…");
            } else {
                this.nameEl.classList.remove("is-hidden");
                this.asEl.classList.add("is-hidden");
                this.asEl.textContent = "";
            }

            const guestBlocked = requireLogin && !auth.authenticated;
            this.loginNoteEl.classList.toggle("is-hidden", !guestBlocked);
            this.form.classList.toggle("is-locked", guestBlocked);
            this.nameEl.disabled = guestBlocked;
            this.textEl.disabled = guestBlocked;
            this.submitBtn.disabled = guestBlocked;
            this.humanAnswerEl.disabled = guestBlocked;
            // Human check is only shown for guests (logged-in users are already verified by session).
            this.humanWrap.classList.toggle("is-hidden", auth.authenticated || guestBlocked);

            this.pendingDeleteId = null;
            this.renderList();
        };

        panel.renderList = function () {
            const list = this.listEl;
            list.innerHTML = "";

            if (!this.comments.length) {
                const empty = document.createElement("div");
                empty.className = "comments-empty";
                empty.textContent = t("comments.empty");
                list.appendChild(empty);
                return;
            }

            this.comments.forEach(comment => {
                const commentId = getCommentId(comment);
                const item = document.createElement("div");
                item.className = "comment-item";
                item.dataset.commentid = String(commentId ?? "");
                const adminComment = isAdminComment(comment);
                const lohMarked = isLohMarked(comment);
                if (adminComment) item.classList.add("is-admin");
                if (lohMarked) item.classList.add("is-loh");

                const header = document.createElement("div");
                header.className = "comment-meta";

                const author = document.createElement("span");
                author.className = "comment-author";
                author.textContent = decodeHtmlEntities(comment.name) || t("comments.anonymous");
                header.appendChild(author);

                const badges = renderBadges(comment);
                if (badges) {
                    const badgeWrap = document.createElement("span");
                    badgeWrap.className = "comment-badges";
                    badgeWrap.innerHTML = badges;
                    header.appendChild(badgeWrap);
                }

                // Optional server-side custom badges/markup (admin-only field). Not escaped by server by design.
                const userCustom = cleanCustomForDisplay(comment.user_custom || "");
                const commentCustom = cleanCustomForDisplay(comment.comment_custom || comment.custom || "");
                if (userCustom) {
                    const uc = document.createElement("span");
                    uc.className = "comment-custom comment-user-custom";
                    uc.innerHTML = userCustom;
                    header.appendChild(uc);
                }
                if (commentCustom) {
                    const cc = document.createElement("span");
                    cc.className = "comment-custom comment-comment-custom";
                    cc.innerHTML = commentCustom;
                    header.appendChild(cc);
                }

                const idTag = document.createElement("span");
                idTag.className = "comment-id";
                idTag.textContent = "#" + commentId;
                header.appendChild(idTag);

                const text = document.createElement("div");
                text.className = "comment-text";
                // Comment text is already HTML-escaped by comment.py; decoding first
                // and using textContent renders it faithfully without any HTML injection.
                text.textContent = decodeHtmlEntities(comment.text);

                item.appendChild(header);
                item.appendChild(text);



                const canDel = canDelete(comment);
                const canMod = canModerate();
                if (canDel || canMod) {
                    const actions = document.createElement("div");
                    actions.className = "comment-actions";

                    if (canMod) {
                        const markBtn = document.createElement("button");
                        markBtn.type = "button";
                        markBtn.className = "comment-mark-loh" + (lohMarked ? " is-active" : "");
                        markBtn.textContent = lohMarked ? t("comments.unmarkLoh") : t("comments.markLoh");
                        markBtn.title = markBtn.textContent;
                        markBtn.addEventListener("click", async () => {
                            const next = !lohMarked;
                            const uid = comment.userid ?? comment.user_id;
                            const uidNum = Number(uid);
                            const isGuest = uid === -1 || uid === "-1" || uid === null || uid === undefined || !Number.isFinite(uidNum) || uidNum <= 0;

                            markBtn.disabled = true;
                            this.setStatus(t("common.loading"), "");
                            try {
                                if (!isGuest) {
                                    // Real account: mark the account so ALL their comments (including future) are marked for everyone.
                                    const payload = { id: uidNum, is_lox: next };
                                    const known = Array.isArray(auth.users)
                                        ? auth.users.find(u => String(u.id ?? u.userid ?? u.user_id) === String(uidNum))
                                        : null;
                                    if (known) {
                                        payload.username = known.username;
                                        if (typeof known.is_admin === "boolean") payload.is_admin = known.is_admin;
                                        if (typeof known.is_cool === "boolean") payload.is_cool = known.is_cool;
                                        if (typeof known.is_verified === "boolean") payload.is_verified = known.is_verified;
                                        if (typeof known.custom === "string") payload.custom = known.custom;
                                    }
                                    try {
                                        await api.admin.updateUser(payload);
                                    } catch (e) {
                                        // Fallback: if account update fails (e.g. user missing), mark this comment instead.
                                        const existing = String(comment.comment_custom || comment.custom || "").trim();
                                        const customValue = next
                                            ? (existing ? (/(?:^|\s|;)lox(?:$|\s|;)|\[\[lox\]\]/i.test(existing) ? existing : existing + " [[lox]]") : "lox")
                                            : (existing.toLowerCase() === "lox" ? "" : existing.replace(/\s*\[\[lox\]\]\s*/ig, " ").trim());
                                        await api.admin.updateComment({ id: Number(commentId), custom: customValue });
                                    }
                                } else {
                                    // Guest / no account: mark THIS comment server-side by commentid (comment.custom).
                                    if (commentId === null || commentId === undefined || Number.isNaN(Number(commentId))) {
                                        throw new Error("missing comment id");
                                    }
                                    const existing = String(comment.comment_custom || comment.custom || "").trim();
                                    let customValue = existing;
                                    if (next) {
                                        if (!existing) customValue = "lox";
                                        else if (!/(?:^|\s|;)lox(?:$|\s|;)|\[\[lox\]\]/i.test(existing)) customValue = existing + " [[lox]]";
                                    } else {
                                        if (existing.toLowerCase() === "lox" || existing.toLowerCase() === "loh") customValue = "";
                                        else customValue = existing.replace(/\s*\[\[lox\]\]\s*/ig, " ").trim();
                                    }
                                    await api.admin.updateComment({ id: Number(commentId), custom: customValue });
                                }

                                // Keep local cache in sync as fallback.
                                setLohMarked(comment, next);
                                this.setStatus(next ? t("comments.markedLoh") : t("comments.unmarkedLoh"), "success");
                                await this.refresh();
                                panels.forEach(p => { if (p !== this) p.refresh(); });
                            } catch (err) {
                                // Last-resort local fallback so moderator action is not lost in this browser.
                                setLohMarked(comment, next);
                                this.renderList();
                                this.setStatus(t("comments.error") + " " + (err.message || ""), "error");
                            } finally {
                                markBtn.disabled = false;
                            }
                        });
                        actions.appendChild(markBtn);
                    }

                    if (canDel) {
                        const del = document.createElement("button");
                        del.type = "button";
                        del.className = "comment-delete";
                        const isPending = this.pendingDeleteId === commentId;
                        del.textContent = isPending ? t("comments.confirmDelete") : t("comments.delete");
                        if (isPending) del.classList.add("is-confirming");
                        del.addEventListener("click", () => {
                            if (this.pendingDeleteId !== commentId) {
                                this.pendingDeleteId = commentId;
                                this.renderList();
                                global.setTimeout(() => {
                                    if (this.pendingDeleteId === commentId) {
                                        this.pendingDeleteId = null;
                                        this.renderList();
                                    }
                                }, 4000);
                                return;
                            }
                            this.deleteComment(commentId);
                        });
                        actions.appendChild(del);
                    }

                    item.appendChild(actions);
                }

                list.appendChild(item);
            });
        };

        panel.refresh = async function () {
            if (!this.postId) return;
            this.listEl.classList.add("is-loading");
            try {
                const data = await api.comments.list(this.postId);
                this.comments = Array.isArray(data) ? data : [];
                this.countEl.textContent = String(this.comments.length);
                this.renderList();
            } catch (err) {
                this.comments = [];
                this.countEl.textContent = "—";
                this.listEl.innerHTML = `<div class="comments-empty is-error">${escapeHtml(t("comments.loadError"))} ${escapeHtml(err.message || "")}</div>`;
            } finally {
                this.listEl.classList.remove("is-loading");
            }
        };

        panel.deleteComment = async function (commentId) {
            this.pendingDeleteId = null;
            this.setStatus(t("comments.deleting"), "");
            try {
                await api.comments.remove(commentId);
                this.setStatus("", "");
                await this.refresh();
            } catch (err) {
                this.setStatus(t("comments.error") + " " + (err.message || ""), "error");
                this.renderList();
            }
        };

        panel.form.addEventListener("submit", async (e) => {
            e.preventDefault();
            if (panel.busy) return;

            const requireLogin = !!global.SITE_COMMENTS_REQUIRE_LOGIN;
            if (requireLogin && !auth.authenticated) {
                panel.setStatus(t("comments.loginRequired"), "error");
                return;
            }

            // Honeypot: hidden field, humans leave it empty.
            if (panel.hpEl && panel.hpEl.value.trim()) {
                panel.textEl.value = "";
                panel.setStatus(t("comments.blocked"), "error");
                return;
            }

            // Basic anti-bot timing: form must be filled for a moment.
            const minFill = Number(global.SITE_COMMENTS_MIN_FILL_MS || 0);
            if (minFill > 0 && (Date.now() - panel.formReadyAt) < minFill) {
                panel.setStatus(t("comments.tooFast"), "error");
                return;
            }

            // Per-browser cooldown.
            const cdSec = Number(global.SITE_COMMENTS_COOLDOWN_SECONDS || 0);
            const cdKey = "catburger_comment_last_" + (auth.authenticated ? "user" : "guest");
            let last = 0;
            try { last = Number(global.localStorage.getItem(cdKey) || 0); } catch (_) {}
            if (cdSec > 0 && last && (Date.now() - last) < cdSec * 1000) {
                const left = Math.max(1, Math.ceil((cdSec * 1000 - (Date.now() - last)) / 1000));
                panel.setStatus(t("comments.cooldown").replace("{s}", String(left)), "error");
                return;
            }

            const text = panel.textEl.value.trim();
            if (!text) {
                panel.setStatus(t("comments.emptyText"), "error");
                panel.textEl.focus();
                return;
            }

            const maxLinks = Number(global.SITE_COMMENTS_MAX_LINKS);
            const linkLimit = Number.isFinite(maxLinks) ? maxLinks : 3;
            const linkCount = (text.match(/https?:\/\/|www\.|\[url/gi) || []).length;
            if (linkLimit >= 0 && linkCount > linkLimit) {
                panel.setStatus(t("comments.tooManyLinks"), "error");
                return;
            }

            // Simple human check for guests only.
            if (!auth.authenticated) {
                const answer = String(panel.humanAnswerEl.value || "").trim();
                if (!answer || Number(answer) !== panel.challenge.answer) {
                    panel.setStatus(t("comments.humanFail"), "error");
                    panel.newChallenge();
                    panel.humanAnswerEl.focus();
                    return;
                }
            }

            const name = auth.authenticated ? undefined : (panel.nameEl.value.trim() || "Anonymous");
            if (!auth.authenticated && name) {
                try { global.localStorage.setItem(GUEST_NAME_KEY, name); } catch (_) {}
            }

            panel.busy = true;
            panel.submitBtn.disabled = true;
            panel.setStatus(t("comments.posting"), "");
            try {
                await api.comments.create(panel.postId, text, name);
                try { global.localStorage.setItem(cdKey, String(Date.now())); } catch (_) {}
                panel.textEl.value = "";
                panel.humanAnswerEl.value = "";
                panel.formReadyAt = Date.now();
                panel.newChallenge();
                panel.setStatus("", "");
                await panel.refresh();
            } catch (err) {
                panel.setStatus(t("comments.error") + " " + (err.message || ""), "error");
            } finally {
                panel.busy = false;
                panel.syncAuth();
            }
        });

        panel.humanRefreshBtn.addEventListener("click", () => {
            panel.newChallenge();
            panel.humanAnswerEl.focus();
        });
        panel.textEl.addEventListener("input", () => {
            // First real typing marks the form as actively used.
            if (!panel._touched) {
                panel._touched = true;
                panel.formReadyAt = Math.min(panel.formReadyAt, Date.now() - 0);
            }
        });

        panel.refreshBtn.addEventListener("click", () => panel.refresh());
        panel.newChallenge();
        panel.updateLabels();
        panel.syncAuth();
        return panel;
    }

    function showComments(container, postId) {
        if (!container || !postId) return null;
        let panel = panels.get(container);
        if (panel && panel.postId === postId) {
            panel.syncAuth();
            panel.refresh();
            return panel;
        }
        if (panel) {
            panel.postId = postId;
            panel.pendingDeleteId = null;
            panel.setStatus("", "");
            panel.countEl.textContent = "…";
            panel.listEl.innerHTML = "";
            panel.refresh();
            return panel;
        }
        panel = createPanel(container, postId);
        panels.set(container, panel);
        panel.refresh();
        return panel;
    }

    function hideComments(container) {
        const panel = panels.get(container);
        if (panel) {
            panel.pendingDeleteId = null;
            panel.setStatus("", "");
        }
    }

    function refreshCommentsUI() {
        panels.forEach(panel => {
            panel.updateLabels();
            panel.syncAuth();
            panel.refresh();
        });
    }

    global.CatburgerComments = {
        show: showComments,
        hide: hideComments,
        refreshAll: refreshCommentsUI,
        artworkPostId,
        postIds: {
            guestbook: "guestbook",
            news: "news:theme-visual-update-2026"
        }
    };

    auth.subscribe(() => {
        panels.forEach(panel => panel.syncAuth());
    });
})(window);
