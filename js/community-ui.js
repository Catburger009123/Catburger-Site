// ================================
// ACCOUNT UI + ADMIN UI
// ================================
// All forms call account.py / admin.py documented actions.
// Visibility of the admin panel is driven by admin.py list_users:
// 200 => admin, 403 => logged-in non-admin, 401 => guest.

(function (global) {
    "use strict";

    const api = global.CatburgerAPI;
    const auth = global.CatburgerAuth;
    const { escapeHtml, decodeHtmlEntities, t, getUserId, getCommentId } = global.CatburgerUtil;

    let accountModal = null;
    let accountContent = null;
    let adminContent = null;
    let adminNavBtn = null;
    let accountNavStatus = null;

    let pendingAccountNotice = null;
    let pendingAccountDelete = false;
    let accountDeleteTimer = null;

    let adminTab = "users";
    let adminState = { users: [], comments: [], loaded: false, loading: false, editingId: null };
    let pendingAdminUserDelete = null;
    let pendingAdminCommentDelete = null;
    let adminDeleteTimer = null;

    // ---- Small helpers ----------------------------------------------------

    function showNotice(container, message, kind) {
        if (!container) return;
        container.textContent = message || "";
        container.className = "community-status" + (message ? " status-" + (kind || "info") : "");
    }

    function flagsHtml(user) {
        const flags = [];
        if (user.is_admin) flags.push(`<span class="admin-flag flag-admin">${escapeHtml(t("account.badgeAdmin"))}</span>`);
        if (user.is_cool) flags.push(`<span class="admin-flag flag-cool">✦ ${escapeHtml(t("account.badgeCool"))}</span>`);
        if (user.is_verified) flags.push(`<span class="admin-flag flag-verified">✓ ${escapeHtml(t("account.badgeVerified"))}</span>`);
        if (user.is_lox || user.lox || user.is_loh || user.loh) flags.push(`<span class="admin-flag flag-loh">⚠ ${escapeHtml(t("comments.loh"))}</span>`);
        return flags.length ? flags.join(" ") : `<span class="admin-flag flag-none">—</span>`;
    }

    function shortText(text, limit) {
        const decoded = decodeHtmlEntities(text);
        return decoded.length > limit ? decoded.slice(0, limit) + "…" : decoded;
    }

    function handleAuthError(err) {
        if (err instanceof api.ApiError && (err.status === 401 || err.status === 403)) {
            auth.refresh();
            return true;
        }
        return false;
    }

    // ---- Account modal ----------------------------------------------------

    function openAccountModal() {
        if (!accountModal) return;
        renderAccount();
        accountModal.classList.add("open");
    }

    function closeAccountModal() {
        if (accountModal) accountModal.classList.remove("open");
        pendingAccountDelete = false;
    }

    function renderAccount() {
        if (!accountContent) return;
        if (!auth.checked) {
            accountContent.innerHTML = `<div class="admin-empty">${escapeHtml(t("common.loading"))}</div>`;
            return;
        }
        const notice = pendingAccountNotice;
        pendingAccountNotice = null;
        const noticeHtml = notice
            ? `<div class="community-status status-${escapeHtml(notice.kind || "info")}">${escapeHtml(notice.message)}</div>`
            : "";

        if (!auth.authenticated) {
            const offlineNote = !auth.available
                ? `<div class="community-status status-error">${escapeHtml(t("account.apiUnavailable"))} <code>${escapeHtml(api.endpoint("account.py"))}</code></div>`
                : "";
            const registrationOpen = global.SITE_ALLOW_REGISTRATION !== false;
            const registerBlock = registrationOpen ? `
                    <div class="account-card">
                        <span class="tiny-label" data-i18n="account.registerLabel">NEW ACCOUNT</span>
                        <h2 data-i18n="account.register">Register</h2>
                        <form id="accountRegisterForm" class="community-form">
                            <label class="field-label">
                                <span data-i18n="account.username">Username</span>
                                <input class="community-input" type="text" name="username" required maxlength="40" autocomplete="username">
                            </label>
                            <label class="field-label">
                                <span data-i18n="account.password">Password</span>
                                <input class="community-input" type="password" name="password" required minlength="4" autocomplete="new-password">
                            </label>
                            <label class="field-label">
                                <span data-i18n="account.confirmPassword">Confirm password</span>
                                <input class="community-input" type="password" name="confirm" required minlength="4" autocomplete="new-password">
                            </label>
                            <div class="community-status" data-role="register-status" aria-live="polite"></div>
                            <button class="aero-button" type="submit" data-i18n="account.createAccount">Create account ?</button>
                        </form>
                        <p class="account-note" data-i18n="account.firstAdminNote"></p>
                    </div>` : `
                    <div class="account-card">
                        <span class="tiny-label" data-i18n="account.registerLabel">NEW ACCOUNT</span>
                        <h2 data-i18n="account.register">Register</h2>
                        <p class="account-note" data-i18n="account.registrationClosed">Registration is currently closed. If you need an account, contact the site owner.</p>
                    </div>`;

            accountContent.innerHTML = `
                ${noticeHtml}
                ${offlineNote}
                <div class="account-auth-layout">
                    <div class="account-card">
                        <span class="tiny-label" data-i18n="account.signInLabel">SIGN IN</span>
                        <h2 data-i18n="account.login">Login</h2>
                        <form id="accountLoginForm" class="community-form">
                            <label class="field-label">
                                <span data-i18n="account.username">Username</span>
                                <input class="community-input" type="text" name="username" required maxlength="40" autocomplete="username">
                            </label>
                            <label class="field-label">
                                <span data-i18n="account.password">Password</span>
                                <input class="community-input" type="password" name="password" required autocomplete="current-password">
                            </label>
                            <div class="community-status" data-role="login-status" aria-live="polite"></div>
                            <button class="aero-button" type="submit" data-i18n="account.signIn">Sign in ?</button>
                        </form>
                    </div>
                    ${registerBlock}
                </div>
            `;

            const loginForm = accountContent.querySelector("#accountLoginForm");
            const registerForm = accountContent.querySelector("#accountRegisterForm");

            loginForm.addEventListener("submit", async (e) => {
                e.preventDefault();
                const status = loginForm.querySelector('[data-role="login-status"]');
                const btn = loginForm.querySelector('button[type="submit"]');
                const fd = new FormData(loginForm);
                showNotice(status, t("common.loading"), "");
                btn.disabled = true;
                try {
                    await auth.login(String(fd.get("username") || "").trim(), String(fd.get("password") || ""));
                    closeAccountModal();
                } catch (err) {
                    showNotice(status, t("common.error") + " " + (err.message || ""), "error");
                } finally {
                    btn.disabled = false;
                }
            });

            if (registerForm) registerForm.addEventListener("submit", async (e) => {
                e.preventDefault();
                const status = registerForm.querySelector('[data-role="register-status"]');
                const btn = registerForm.querySelector('button[type="submit"]');
                const fd = new FormData(registerForm);
                const username = String(fd.get("username") || "").trim();
                const password = String(fd.get("password") || "");
                const confirm = String(fd.get("confirm") || "");
                if (password !== confirm) {
                    showNotice(status, t("account.passwordMismatch"), "error");
                    return;
                }
                showNotice(status, t("common.loading"), "");
                btn.disabled = true;
                try {
                    await auth.register(username, password);
                    closeAccountModal();
                } catch (err) {
                    showNotice(status, t("common.error") + " " + (err.message || ""), "error");
                } finally {
                    btn.disabled = false;
                }
            });
            return;
        }

        const me = auth.getUserFlags();
        const badges = [];
        if (me.is_admin) badges.push(`<span class="admin-flag flag-admin">${escapeHtml(t("account.badgeAdmin"))}</span>`);
        if (me.is_cool) badges.push(`<span class="admin-flag flag-cool">✦ ${escapeHtml(t("account.badgeCool"))}</span>`);
        if (me.is_verified) badges.push(`<span class="admin-flag flag-verified">✓ ${escapeHtml(t("account.badgeVerified"))}</span>`);

        accountContent.innerHTML = `
            ${noticeHtml}
            <div class="account-profile">
                <div class="account-profile-header">
                    <div class="account-avatar" aria-hidden="true">${escapeHtml((auth.username || "?").slice(0, 1).toUpperCase())}</div>
                    <div class="account-identity">
                        <span class="tiny-label" data-i18n="account.profile">YOUR ACCOUNT</span>
                        <h2>${escapeHtml(auth.username || t("account.badgeAdmin"))}</h2>
                        <div class="account-badges">${badges.join(" ")}</div>
                    </div>
                    <button class="aero-button secondary" type="button" id="accountLogoutBtn" data-i18n="account.logout">Log out</button>
                </div>

                ${auth.isAdmin ? `<button class="aero-button admin-shortcut" type="button" id="openAdminFromAccount" data-i18n="account.openAdmin">⚙ Open admin panel →</button>` : ""}

                <div class="account-settings-grid">
                    <form id="changeUsernameForm" class="account-card community-form">
                        <span class="tiny-label" data-i18n="account.changeUsername">CHANGE USERNAME</span>
                        <label class="field-label">
                            <span data-i18n="account.newUsername">New username</span>
                            <input class="community-input" type="text" name="new_username" required maxlength="40" value="${escapeHtml(auth.username)}">
                        </label>
                        <div class="community-status" data-role="username-status" aria-live="polite"></div>
                        <button class="aero-button" type="submit" data-i18n="common.save">Save</button>
                    </form>

                    <form id="changePasswordForm" class="account-card community-form">
                        <span class="tiny-label" data-i18n="account.changePassword">CHANGE PASSWORD</span>
                        <label class="field-label">
                            <span data-i18n="account.oldPassword">Current password</span>
                            <input class="community-input" type="password" name="old_password" required autocomplete="current-password">
                        </label>
                        <label class="field-label">
                            <span data-i18n="account.newPassword">New password</span>
                            <input class="community-input" type="password" name="new_password" required minlength="4" autocomplete="new-password">
                        </label>
                        <div class="community-status" data-role="password-status" aria-live="polite"></div>
                        <button class="aero-button" type="submit" data-i18n="common.save">Save</button>
                    </form>
                </div>

                <div class="account-card account-danger">
                    <span class="tiny-label" data-i18n="account.dangerZone">DANGER ZONE</span>
                    <p data-i18n="account.deleteAccountDesc">Deleting your account also removes your sessions and your comments. This cannot be undone.</p>
                    <button class="aero-button danger-btn" type="button" id="deleteAccountBtn">${escapeHtml(pendingAccountDelete ? t("account.confirmDeleteAccount") : t("account.deleteAccount"))}</button>
                </div>
            </div>
        `;

        accountContent.querySelector("#accountLogoutBtn").addEventListener("click", async () => {
            try {
                await auth.logout();
                closeAccountModal();
            } catch (err) {
                pendingAccountNotice = { message: t("common.error") + " " + (err.message || ""), kind: "error" };
                renderAccount();
            }
        });

        const adminShortcut = accountContent.querySelector("#openAdminFromAccount");
        if (adminShortcut) {
            adminShortcut.addEventListener("click", () => {
                closeAccountModal();
                if (typeof global.switchPage === "function") global.switchPage("admin");
                renderAdmin();
            });
        }

        const usernameForm = accountContent.querySelector("#changeUsernameForm");
        usernameForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const status = usernameForm.querySelector('[data-role="username-status"]');
            const btn = usernameForm.querySelector('button[type="submit"]');
            const fd = new FormData(usernameForm);
            showNotice(status, t("common.loading"), "");
            btn.disabled = true;
            try {
                await api.account.changeUsername(String(fd.get("new_username") || "").trim());
                pendingAccountNotice = { message: t("account.usernameUpdated"), kind: "success" };
                auth.username = String(fd.get("new_username") || "").trim();
                auth.save();
                await auth.refresh();
                adminState.loaded = false;
            } catch (err) {
                showNotice(status, t("common.error") + " " + (err.message || ""), "error");
            } finally {
                btn.disabled = false;
            }
        });

        const passwordForm = accountContent.querySelector("#changePasswordForm");
        passwordForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const status = passwordForm.querySelector('[data-role="password-status"]');
            const btn = passwordForm.querySelector('button[type="submit"]');
            const fd = new FormData(passwordForm);
            showNotice(status, t("common.loading"), "");
            btn.disabled = true;
            try {
                await api.account.changePassword(String(fd.get("old_password") || ""), String(fd.get("new_password") || ""));
                passwordForm.reset();
                showNotice(status, t("account.passwordUpdated"), "success");
            } catch (err) {
                showNotice(status, t("common.error") + " " + (err.message || ""), "error");
            } finally {
                btn.disabled = false;
            }
        });

        const deleteBtn = accountContent.querySelector("#deleteAccountBtn");
        deleteBtn.addEventListener("click", async () => {
            if (!pendingAccountDelete) {
                pendingAccountDelete = true;
                deleteBtn.textContent = t("account.confirmDeleteAccount");
                if (accountDeleteTimer) global.clearTimeout(accountDeleteTimer);
                accountDeleteTimer = global.setTimeout(() => {
                    pendingAccountDelete = false;
                    if (accountContent && accountContent.contains(deleteBtn)) {
                        deleteBtn.textContent = t("account.deleteAccount");
                    }
                }, 5000);
                return;
            }
            pendingAccountDelete = false;
            deleteBtn.disabled = true;
            try {
                await auth.deleteMyAccount();
                adminState.loaded = false;
                closeAccountModal();
            } catch (err) {
                pendingAccountNotice = { message: t("common.error") + " " + (err.message || ""), kind: "error" };
                deleteBtn.disabled = false;
                renderAccount();
            }
        });
    }

    // ---- Admin page -------------------------------------------------------

    async function loadAdminData(force) {
        if (!auth.isAdmin) return;
        if (adminState.loading) return;
        if (adminState.loaded && !force) return;
        adminState.loading = true;
        renderAdmin();
        const [usersResult, commentsResult] = await Promise.allSettled([
            api.admin.listUsers(),
            api.admin.listComments()
        ]);
        adminState.loading = false;

        if (usersResult.status === "rejected" || commentsResult.status === "rejected") {
            const err = (usersResult.status === "rejected" ? usersResult.reason : commentsResult.reason);
            if (!handleAuthError(err)) {
                pendingAccountNotice = { message: t("common.error") + " " + (err.message || ""), kind: "error" };
                renderAdmin();
            }
            return;
        }
        adminState.users = (usersResult.value && usersResult.value.users) || [];
        adminState.comments = (commentsResult.value && commentsResult.value.comments) || [];
        adminState.loaded = true;
        renderAdmin();
    }

    function renderAdmin() {
        if (!adminContent) return;

        if (!auth.checked) {
            adminContent.innerHTML = `<div class="admin-empty">${escapeHtml(t("common.loading"))}</div>`;
            return;
        }

        if (!auth.isAdmin) {
            adminContent.innerHTML = `
                <div class="admin-locked">
                    <span class="tiny-label" data-i18n="admin.label">ADMIN PANEL</span>
                    <h1 data-i18n="admin.locked">Admin access required</h1>
                    <p data-i18n="admin.lockedDesc">Sign in with an administrator account to manage users and comments.</p>
                    <button class="aero-button" type="button" id="adminSignInBtn" data-i18n="nav.account">Account</button>
                </div>
            `;
            const btn = adminContent.querySelector("#adminSignInBtn");
            if (btn) btn.addEventListener("click", openAccountModal);
            return;
        }

        const notice = pendingAccountNotice;
        pendingAccountNotice = null;
        const noticeHtml = notice
            ? `<div class="community-status status-${escapeHtml(notice.kind || "info")}">${escapeHtml(notice.message)}</div>`
            : "";

        const tabsHtml = `
            <div class="admin-tabs">
                <button class="filter-button ${adminTab === "users" ? "active" : ""}" type="button" data-admin-tab="users" data-i18n="admin.usersTab">Users</button>
                <button class="filter-button ${adminTab === "comments" ? "active" : ""}" type="button" data-admin-tab="comments" data-i18n="admin.commentsTab">Comments</button>
                <button class="text-button admin-refresh" type="button" id="adminRefreshBtn">↻ <span data-i18n="admin.refresh">Refresh</span></button>
            </div>
        `;

        adminContent.innerHTML = `
            <div class="section-heading">
                <div>
                    <span class="tiny-label" data-i18n="admin.label">ADMIN PANEL</span>
                    <h1 data-i18n="admin.title">Site control ✦</h1>
                    <p data-i18n="admin.desc">Manage accounts and comments from the CGI backend.</p>
                </div>
            </div>
            ${noticeHtml}
            ${tabsHtml}
            <div id="adminTabContent">${adminTab === "users" ? renderAdminUsers() : renderAdminComments()}</div>
        `;

        adminContent.querySelectorAll("[data-admin-tab]").forEach(btn => {
            btn.addEventListener("click", () => {
                adminTab = btn.dataset.adminTab;
                adminState.editingId = null;
                renderAdmin();
            });
        });
        adminContent.querySelector("#adminRefreshBtn").addEventListener("click", () => loadAdminData(true));
        bindAdminTabEvents();
    }

    function renderAdminUsers() {
        if (adminState.loading && !adminState.loaded) {
            return `<div class="admin-empty">${escapeHtml(t("common.loading"))}</div>`;
        }

        const editing = adminState.users.find(u => String(getUserId(u)) === String(adminState.editingId));
        const editPanel = editing ? `
            <form id="adminEditUserForm" class="account-card community-form admin-edit-form">
                <span class="tiny-label" data-i18n="admin.editUser">EDIT USER</span> <span class="admin-edit-id">#${escapeHtml(getUserId(editing))}</span>
                <div class="admin-flags-row">
                    <label class="field-label">
                        <span data-i18n="account.username">Username</span>
                        <input class="community-input" type="text" name="username" required maxlength="40" value="${escapeHtml(editing.username)}">
                    </label>
                    <label class="field-label">
                        <span data-i18n="admin.newPasswordOptional">New password (optional)</span>
                        <input class="community-input" type="password" name="password" minlength="4" autocomplete="new-password">
                    </label>
                </div>
                <div class="admin-checkboxes">
                    <label><input type="checkbox" name="is_admin" ${editing.is_admin ? "checked" : ""}> ${escapeHtml(t("admin.isAdmin"))}</label>
                    <label><input type="checkbox" name="is_cool" ${editing.is_cool ? "checked" : ""}> ${escapeHtml(t("admin.isCool"))}</label>
                    <label><input type="checkbox" name="is_verified" ${editing.is_verified ? "checked" : ""}> ${escapeHtml(t("admin.isVerified"))}</label>
                    <label><input type="checkbox" name="is_lox" ${(editing.is_lox || editing.lox || editing.is_loh || editing.loh) ? "checked" : ""}> ${escapeHtml(t("comments.loh"))}</label>
                </div>
                <div class="community-status" data-role="edit-status" aria-live="polite"></div>
                <div class="community-form-footer">
                    <button class="aero-button" type="submit" data-i18n="common.save">Save</button>
                    <button class="aero-button secondary" type="button" id="adminCancelEdit" data-i18n="admin.cancel">Cancel</button>
                </div>
            </form>
        ` : "";

        const rows = adminState.users.map(user => {
            const id = getUserId(user);
            const pending = pendingAdminUserDelete === id;
            return `
                <tr>
                    <td class="admin-cell-id">#${escapeHtml(id)}</td>
                    <td><strong>${escapeHtml(user.username)}</strong></td>
                    <td>${flagsHtml(user)}</td>
                    <td class="admin-cell-actions">
                        <button class="admin-action-btn" type="button" data-edit-user="${escapeHtml(id)}" data-i18n="admin.edit">Edit</button>
                        <button class="admin-action-btn danger-btn ${pending ? "is-confirming" : ""}" type="button" data-delete-user="${escapeHtml(id)}">${escapeHtml(pending ? t("admin.confirmDelete") : t("admin.delete"))}</button>
                    </td>
                </tr>
            `;
        }).join("");

        return `
            ${editPanel}
            <form id="adminCreateUserForm" class="account-card community-form admin-create-form">
                <span class="tiny-label" data-i18n="admin.createUserTitle">CREATE USER</span>
                <div class="admin-flags-row">
                    <label class="field-label">
                        <span data-i18n="account.username">Username</span>
                        <input class="community-input" type="text" name="username" required maxlength="40">
                    </label>
                    <label class="field-label">
                        <span data-i18n="account.password">Password</span>
                        <input class="community-input" type="password" name="password" required minlength="4" autocomplete="new-password">
                    </label>
                </div>
                <div class="admin-checkboxes">
                    <label><input type="checkbox" name="is_admin"> ${escapeHtml(t("admin.isAdmin"))}</label>
                    <label><input type="checkbox" name="is_cool"> ${escapeHtml(t("admin.isCool"))}</label>
                    <label><input type="checkbox" name="is_verified"> ${escapeHtml(t("admin.isVerified"))}</label>
                    <label><input type="checkbox" name="is_lox"> ${escapeHtml(t("comments.loh"))}</label>
                </div>
                <div class="community-status" data-role="create-status" aria-live="polite"></div>
                <button class="aero-button" type="submit" data-i18n="admin.createUser">Create user ✦</button>
            </form>

            <div class="admin-table-wrap">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th data-i18n="admin.id">ID</th>
                            <th data-i18n="admin.user">User</th>
                            <th data-i18n="admin.flags">Flags</th>
                            <th data-i18n="admin.actions">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows || `<tr><td colspan="4" class="admin-empty">${escapeHtml(t("admin.noUsers"))}</td></tr>`}
                    </tbody>
                </table>
            </div>
        `;
    }

    function renderAdminComments() {
        if (adminState.loading && !adminState.loaded) {
            return `<div class="admin-empty">${escapeHtml(t("common.loading"))}</div>`;
        }
        const rows = adminState.comments.map(comment => {
            const id = getCommentId(comment);
            const pending = pendingAdminCommentDelete === id;
            const authorName = comment.name ?? comment.guest_name ?? "Anonymous";
            const authorId = (comment.userid !== undefined && comment.userid !== null)
                ? comment.userid
                : (comment.user_id !== undefined && comment.user_id !== null ? comment.user_id : -1);
            const customVal = (comment.comment_custom ?? comment.custom ?? "");
            const userCustomVal = (comment.user_custom ?? "");
            const customPreview = String(customVal || "").trim();
            return `
                <tr>
                    <td class="admin-cell-id">#${escapeHtml(id)}</td>
                    <td class="admin-post-cell">${escapeHtml(shortText(comment.post, 60))}</td>
                    <td>${escapeHtml(decodeHtmlEntities(authorName))} <small>(${escapeHtml(authorId === null ? -1 : authorId)})</small></td>
                    <td class="admin-text-cell">
                        <div>${escapeHtml(shortText(comment.text, 140))}</div>
                        ${userCustomVal ? `<div class="admin-custom-preview"><span class="tiny-label">user custom</span> ${escapeHtml(shortText(userCustomVal, 80))}</div>` : ""}
                        ${customPreview ? `<div class="admin-custom-preview"><span class="tiny-label">comment custom</span> ${escapeHtml(shortText(customPreview, 80))}</div>` : ""}
                    </td>
                    <td class="admin-cell-actions">
                        <button class="admin-action-btn" type="button" data-edit-comment="${escapeHtml(id)}">${escapeHtml(t("admin.editCustom"))}</button>
                        <button class="admin-action-btn danger-btn ${pending ? "is-confirming" : ""}" type="button" data-delete-comment="${escapeHtml(id)}">${escapeHtml(pending ? t("admin.confirmDelete") : t("admin.delete"))}</button>
                    </td>
                </tr>
            `;
        }).join("");

        return `
            <div class="admin-table-wrap">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th data-i18n="admin.id">ID</th>
                            <th data-i18n="admin.post">Post</th>
                            <th data-i18n="admin.author">Author</th>
                            <th data-i18n="admin.text">Text</th>
                            <th data-i18n="admin.actions">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows || `<tr><td colspan="5" class="admin-empty">${escapeHtml(t("admin.noComments"))}</td></tr>`}
                    </tbody>
                </table>
            </div>
            <div class="admin-edit-form" id="adminCommentEditWrap" style="display:none; margin-top:10px;">
                <span class="tiny-label">EDIT COMMENT CUSTOM</span>
                <div class="field-label" style="margin-top:8px;">
                    <span>Comment ID</span>
                    <input class="community-input" id="adminEditCommentId" type="text" readonly>
                </div>
                <label class="field-label" style="margin-top:8px;">
                    <span>comment.custom (admin-only, verbatim)</span>
                    <textarea class="community-input" id="adminEditCommentCustom" rows="3" placeholder="e.g. lox  or  <span class='badge'>VIP</span>"></textarea>
                </label>
                <div class="community-status" data-role="comment-edit-status" aria-live="polite"></div>
                <div class="admin-checkboxes" style="margin-top:8px;">
                    <button class="aero-button" type="button" id="adminSaveCommentCustom">Save</button>
                    <button class="aero-button secondary" type="button" id="adminClearCommentCustom">Clear</button>
                </div>
            </div>
        `;
    }

    function bindAdminTabEvents() {
        if (adminTab === "users") {
            const createForm = adminContent.querySelector("#adminCreateUserForm");
            if (createForm) {
                createForm.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const status = createForm.querySelector('[data-role="create-status"]');
                    const btn = createForm.querySelector('button[type="submit"]');
                    const fd = new FormData(createForm);
                    showNotice(status, t("common.loading"), "");
                    btn.disabled = true;
                    try {
                        await api.admin.createUser({
                            username: String(fd.get("username") || "").trim(),
                            password: String(fd.get("password") || ""),
                            is_admin: fd.has("is_admin"),
                            is_cool: fd.has("is_cool"),
                            is_verified: fd.has("is_verified"),
                            is_lox: fd.has("is_lox")
                        });
                        createForm.reset();
                        await loadAdminData(true);
                        pendingAccountNotice = { message: t("admin.userCreated"), kind: "success" };
                        renderAdmin();
                    } catch (err) {
                        if (!handleAuthError(err)) showNotice(status, t("common.error") + " " + (err.message || ""), "error");
                        btn.disabled = false;
                    }
                });
            }

            const editForm = adminContent.querySelector("#adminEditUserForm");
            if (editForm) {
                editForm.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const status = editForm.querySelector('[data-role="edit-status"]');
                    const btn = editForm.querySelector('button[type="submit"]');
                    const fd = new FormData(editForm);
                    const editedId = adminState.editingId;
                    const payload = {
                        id: Number(editedId),
                        username: String(fd.get("username") || "").trim(),
                        is_admin: fd.has("is_admin"),
                        is_cool: fd.has("is_cool"),
                        is_verified: fd.has("is_verified"),
                        is_lox: fd.has("is_lox")
                    };
                    const password = String(fd.get("password") || "");
                    if (password) payload.password = password;
                    showNotice(status, t("common.loading"), "");
                    btn.disabled = true;
                    try {
                        await api.admin.updateUser(payload);
                        adminState.editingId = null;
                        if (String(auth.userId) === String(editedId)) {
                            auth.username = payload.username;
                            auth.save();
                        }
                        await auth.refresh();
                        adminState.loaded = false;
                        await loadAdminData(true);
                        pendingAccountNotice = { message: t("admin.userUpdated"), kind: "success" };
                        renderAdmin();
                    } catch (err) {
                        if (!handleAuthError(err)) showNotice(status, t("common.error") + " " + (err.message || ""), "error");
                        btn.disabled = false;
                    }
                });
                const cancelBtn = adminContent.querySelector("#adminCancelEdit");
                if (cancelBtn) cancelBtn.addEventListener("click", () => {
                    adminState.editingId = null;
                    renderAdmin();
                });
            }

            adminContent.querySelectorAll("[data-edit-user]").forEach(btn => {
                btn.addEventListener("click", () => {
                    adminState.editingId = btn.dataset.editUser;
                    renderAdmin();
                });
            });

            adminContent.querySelectorAll("[data-delete-user]").forEach(btn => {
                btn.addEventListener("click", async () => {
                    const id = btn.dataset.deleteUser;
                    if (String(pendingAdminUserDelete) !== String(id)) {
                        pendingAdminUserDelete = id;
                        if (adminDeleteTimer) global.clearTimeout(adminDeleteTimer);
                        adminDeleteTimer = global.setTimeout(() => {
                            pendingAdminUserDelete = null;
                            renderAdmin();
                        }, 4000);
                        renderAdmin();
                        return;
                    }
                    pendingAdminUserDelete = null;
                    try {
                        await api.admin.deleteUser(Number(id));
                        if (String(auth.userId) === String(id)) auth.clear();
                        adminState.loaded = false;
                        await auth.refresh();
                        await loadAdminData(true);
                        if (global.CatburgerComments) global.CatburgerComments.refreshAll();
                    } catch (err) {
                        if (!handleAuthError(err)) {
                            pendingAccountNotice = { message: t("common.error") + " " + (err.message || ""), kind: "error" };
                            renderAdmin();
                        }
                    }
                });
            });
        } else {
            const editWrap = adminContent.querySelector("#adminCommentEditWrap");
            const editId = adminContent.querySelector("#adminEditCommentId");
            const editCustom = adminContent.querySelector("#adminEditCommentCustom");
            const saveBtn = adminContent.querySelector("#adminSaveCommentCustom");
            const clearBtn = adminContent.querySelector("#adminClearCommentCustom");
            const editStatus = adminContent.querySelector('[data-role="comment-edit-status"]');

            adminContent.querySelectorAll("[data-edit-comment]").forEach(btn => {
                btn.addEventListener("click", () => {
                    const id = Number(btn.dataset.editComment);
                    const c = adminState.comments.find(x => Number(getCommentId(x)) === id);
                    if (!c) return;
                    editWrap.style.display = "block";
                    editId.value = String(id);
                    editCustom.value = String(c.comment_custom ?? c.custom ?? "");
                    showNotice(editStatus, "", "");
                    editWrap.scrollIntoView({ block: "nearest" });
                });
            });

            async function saveCommentCustom(nextValue) {
                const id = Number(editId.value);
                if (!id) return;
                showNotice(editStatus, t("common.loading"), "");
                if (saveBtn) saveBtn.disabled = true;
                if (clearBtn) clearBtn.disabled = true;
                try {
                    await api.admin.updateComment({ id, custom: String(nextValue ?? "") });
                    showNotice(editStatus, t("admin.commentUpdated"), "success");
                    await loadAdminData(true);
                    if (global.CatburgerComments) global.CatburgerComments.refreshAll();
                } catch (err) {
                    if (!handleAuthError(err)) showNotice(editStatus, t("common.error") + " " + (err.message || ""), "error");
                } finally {
                    if (saveBtn) saveBtn.disabled = false;
                    if (clearBtn) clearBtn.disabled = false;
                }
            }
            if (saveBtn) saveBtn.addEventListener("click", () => saveCommentCustom(editCustom.value));
            if (clearBtn) clearBtn.addEventListener("click", () => { editCustom.value = ""; saveCommentCustom(""); });

            adminContent.querySelectorAll("[data-delete-comment]").forEach(btn => {
                btn.addEventListener("click", async () => {
                    const id = btn.dataset.deleteComment;
                    if (String(pendingAdminCommentDelete) !== String(id)) {
                        pendingAdminCommentDelete = id;
                        if (adminDeleteTimer) global.clearTimeout(adminDeleteTimer);
                        adminDeleteTimer = global.setTimeout(() => {
                            pendingAdminCommentDelete = null;
                            renderAdmin();
                        }, 4000);
                        renderAdmin();
                        return;
                    }
                    pendingAdminCommentDelete = null;
                    try {
                        await api.admin.deleteComment(Number(id));
                        await loadAdminData(true);
                        if (global.CatburgerComments) global.CatburgerComments.refreshAll();
                    } catch (err) {
                        if (!handleAuthError(err)) {
                            pendingAccountNotice = { message: t("common.error") + " " + (err.message || ""), kind: "error" };
                            renderAdmin();
                        }
                    }
                });
            });
        }
    }

    // ---- Sidebar state + init ---------------------------------------------

    function syncNav() {
        if (adminNavBtn) adminNavBtn.hidden = !auth.isAdmin;
        if (accountNavStatus) {
            if (!auth.checked) {
                accountNavStatus.textContent = "…";
            } else if (auth.authenticated && auth.username) {
                accountNavStatus.textContent = "@" + auth.username;
            } else if (auth.isAdmin) {
                accountNavStatus.textContent = t("account.badgeAdmin");
            } else {
                accountNavStatus.textContent = t("account.guest");
            }
        }
    }

    function init() {
        accountModal = document.getElementById("accountModal");
        accountContent = document.getElementById("accountModalContent");
        adminContent = document.getElementById("adminContent");
        adminNavBtn = document.getElementById("adminNavBtn");
        accountNavStatus = document.getElementById("accountNavStatus");

        const openAccountBtn = document.getElementById("openAccountBtn");
        const accountModalClose = document.getElementById("accountModalClose");
        const accountModalBackdrop = document.getElementById("accountModalBackdrop");

        if (openAccountBtn) openAccountBtn.addEventListener("click", openAccountModal);
        if (accountModalClose) accountModalClose.addEventListener("click", closeAccountModal);
        if (accountModalBackdrop) accountModalBackdrop.addEventListener("click", closeAccountModal);

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && accountModal && accountModal.classList.contains("open")) {
                closeAccountModal();
            }
        });

        auth.subscribe(() => {
            syncNav();
            renderAccount();
            if (auth.isAdmin) {
                loadAdminData();
            } else {
                adminState.loaded = false;
                adminState.users = [];
                adminState.comments = [];
                adminState.editingId = null;
            }
            renderAdmin();
        });
    }

    global.CatburgerCommunityUI = {
        init,
        openAccount: openAccountModal,
        closeAccount: closeAccountModal,
        renderAll() {
            syncNav();
            renderAccount();
            renderAdmin();
        },
        refreshAdmin: () => loadAdminData(true)
    };
})(window);
