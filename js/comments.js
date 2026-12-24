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
    const panels = new Map();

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

    function renderBadges(comment) {
        const badges = [];
        if (comment.verified) badges.push(`<span class="comment-badge badge-verified" title="${escapeHtml(t("comments.verified"))}">✓ ${escapeHtml(t("comments.verified"))}</span>`);
        if (comment.cool) badges.push(`<span class="comment-badge badge-cool" title="${escapeHtml(t("comments.cool"))}">✦ ${escapeHtml(t("comments.cool"))}</span>`);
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
            statusEl: container.querySelector('[data-role="status"]'),
            submitBtn: container.querySelector('[data-role="submit"], .comment-submit'),
            listEl: container.querySelector('[data-role="list"]'),
            comments: [],
            busy: false,
            pendingDeleteId: null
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

        panel.updateLabels = function () {
            this.nameEl.placeholder = t("comments.namePlaceholder");
            this.textEl.placeholder = t("comments.textPlaceholder");
            this.refreshBtn.title = t("comments.refresh");
            this.refreshBtn.setAttribute("aria-label", t("comments.refresh"));
            this.submitBtn.textContent = t("comments.post");
        };

        panel.syncAuth = function () {
            if (auth.authenticated) {
                this.nameEl.classList.add("is-hidden");
                this.asEl.classList.remove("is-hidden");
                this.asEl.textContent = t("comments.postedAs") + " " + (auth.username || "…");
            } else {
                this.nameEl.classList.remove("is-hidden");
                this.asEl.classList.add("is-hidden");
                this.asEl.textContent = "";
            }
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

                if (canDelete(comment)) {
                    const actions = document.createElement("div");
                    actions.className = "comment-actions";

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
            const text = panel.textEl.value.trim();
            if (!text) {
                panel.setStatus(t("comments.emptyText"), "error");
                panel.textEl.focus();
                return;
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
                panel.textEl.value = "";
                panel.setStatus("", "");
                await panel.refresh();
            } catch (err) {
                panel.setStatus(t("comments.error") + " " + (err.message || ""), "error");
            } finally {
                panel.busy = false;
                panel.submitBtn.disabled = false;
            }
        });

        panel.refreshBtn.addEventListener("click", () => panel.refresh());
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
