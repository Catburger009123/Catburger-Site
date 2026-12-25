// ================================
// CGI API CLIENT + AUTH STATE
// ================================
// Zero-dependency client for comment.py, account.py and admin.py.
// Sessions are kept by the browser via the HttpOnly cgi_session cookie,
// so every request must include credentials.

(function (global) {
    "use strict";

    const DEFAULT_API_BASE = "https://ivan2282.com/cgi-bin/catburger/";
    const USERNAME_STORAGE_KEY = "catburger_account_username";
    const USERID_STORAGE_KEY = "catburger_account_userid";

    function normalizeBase(value) {
        let base = String(value || "").trim();
        if (!base) base = DEFAULT_API_BASE;
        if (!base.endsWith("/")) base += "/";
        return base;
    }

    function getApiBase() {
        // Optional runtime override: ?api=https://localhost/cgi-bin/
        try {
            const params = new URLSearchParams(global.location.search);
            const override = params.get("api");
            if (override) return normalizeBase(override);
        } catch (_) {
            // location.search unavailable
        }
        return normalizeBase(global.CATBURGER_API_BASE || DEFAULT_API_BASE);
    }

    function endpoint(script) {
        return getApiBase() + String(script).replace(/^\/+/, "");
    }

    class ApiError extends Error {
        constructor(status, message, data) {
            super(message || ("HTTP " + status));
            this.name = "ApiError";
            this.status = status;
            this.data = data;
        }
    }

    async function post(script, payload) {
        const response = await fetch(endpoint(script), {
            method: "POST",
            credentials: "include",
            headers: {
                "Content-Type": "application/json; charset=utf-8"
            },
            body: JSON.stringify(payload || {})
        });

        let data = null;
        try {
            data = await response.json();
        } catch (_) {
            data = null;
        }

        if (!response.ok) {
            const message =
                (data && (data.error || data.message || data.detail)) ||
                response.statusText ||
                ("HTTP " + response.status);
            throw new ApiError(response.status, message, data);
        }
        return data;
    }

    const api = {
        ApiError,
        post,
        endpoint,
        getApiBase,
        comments: {
            list: (postId) => post("comment.py", { post: postId }),
            create: (postId, text, name) => {
                const payload = { post: postId, text };
                if (name !== undefined) payload.name = name;
                return post("comment.py", payload);
            },
            remove: (commentId) => post("comment.py", { delete: commentId })
        },
        account: {
            register: (username, password) =>
                post("account.py", { action: "register", username, password }),
            login: (username, password) =>
                post("account.py", { action: "login", username, password }),
            logout: () => post("account.py", { action: "logout" }),
            changePassword: (oldPassword, newPassword) =>
                post("account.py", { action: "changepassword", old_password: oldPassword, new_password: newPassword }),
            changeUsername: (newUsername) =>
                post("account.py", { action: "changeusername", new_username: newUsername }),
            deleteMyAccount: () => post("account.py", { action: "deletemyacount" })
        },
        admin: {
            listUsers: () => post("admin.py", { action: "list_users" }),
            createUser: (fields) => post("admin.py", Object.assign({ action: "create_user" }, fields)),
            updateUser: (fields) => post("admin.py", Object.assign({ action: "update_user" }, fields)),
            deleteUser: (id) => post("admin.py", { action: "delete_user", id }),
            listComments: () => post("admin.py", { action: "list_comments" }),
            updateComment: (fields) => post("admin.py", Object.assign({ action: "update_comment" }, fields)),
            deleteComment: (id) => post("admin.py", { action: "delete_comment", id })
        }
    };

    // ---- Helpers shared by UI modules -------------------------------------

    function escapeHtml(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    // Server returns HTML-escaped comment fields. Decode them into plain text
    // and render with textContent so nothing can ever be injected as HTML.
    function decodeHtmlEntities(value) {
        const el = document.createElement("textarea");
        el.innerHTML = String(value ?? "");
        return el.value;
    }

    function t(key) {
        // translations / currentLang are top-level const/let in classic scripts,
        // so they are NOT properties of window; read them lexically first.
        const dicts = global.CATBURGER_TRANSLATIONS ||
            (typeof translations !== "undefined" ? translations : null);
        const lang = (typeof currentLang !== "undefined" && currentLang) ||
            global.CATBURGER_LANG || "en";
        if (dicts) {
            const dict = dicts[lang] || {};
            if (dict[key] !== undefined) return dict[key];
            const fallback = dicts.en || {};
            if (fallback[key] !== undefined) return fallback[key];
        }
        return key;
    }

    function slugify(value) {
        return String(value || "")
            .normalize("NFKD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 48);
    }

    function getUserId(user) {
        if (!user) return null;
        const value = user.id ?? user.userid ?? user.user_id;
        return value === undefined || value === null ? null : value;
    }

    function getCommentId(comment) {
        if (!comment) return null;
        const value = comment.commentid ?? comment.id;
        return value === undefined || value === null ? null : value;
    }

    function shortHash(value) {
        let hash = 5381;
        const str = String(value || "");
        for (let i = 0; i < str.length; i++) {
            hash = ((hash << 5) + hash + str.charCodeAt(i)) | 0;
        }
        return (hash >>> 0).toString(36).slice(0, 6);
    }

    // Stable post identifier for each artwork, independent of array order.
    // Prefer an explicit artworkid/post field when the artwork has one.
    function artworkPostId(artwork) {
        if (!artwork) return "";
        if (artwork.artworkid !== undefined && artwork.artworkid !== null && artwork.artworkid !== "") {
            return String(artwork.artworkid);
        }
        if (artwork.post) return String(artwork.post);
        const key = [
            artwork && artwork.title,
            artwork && artwork.image,
            artwork && artwork.description
        ].join("|");
        const slug = slugify((artwork && artwork.title) || (artwork && artwork.image)) || "art";
        return "art:" + slug + "-" + shortHash(key);
    }

    // ---- Auth state --------------------------------------------------------

    function readStored(key) {
        try { return global.localStorage.getItem(key); } catch (_) { return null; }
    }

    function writeStored(key, value) {
        try {
            if (value === null || value === undefined || value === "") {
                global.localStorage.removeItem(key);
            } else {
                global.localStorage.setItem(key, String(value));
            }
        } catch (_) {
            // storage disabled
        }
    }

    function extractUserFields(data, fallbackUsername) {
        const source = (data && data.user) || (data && data.account) || data || {};
        const username = source.username || source.name || fallbackUsername || "";
        const id = source.id ?? source.userid ?? source.user_id ?? null;
        return { username: String(username || ""), userId: id };
    }

    const listeners = new Set();

    const auth = {
        username: readStored(USERNAME_STORAGE_KEY) || "",
        userId: readStored(USERID_STORAGE_KEY) || null,
        isAdmin: false,
        authenticated: false,
        available: false, // true when the CGI API responded
        checked: false,   // true once the initial session probe has finished
        users: [],

        subscribe(fn) {
            listeners.add(fn);
            try { fn(this); } catch (err) { console.error(err); }
            return () => listeners.delete(fn);
        },

        notify() {
            listeners.forEach(fn => {
                try { fn(this); } catch (err) { console.error(err); }
            });
        },

        save() {
            writeStored(USERNAME_STORAGE_KEY, this.username);
            writeStored(USERID_STORAGE_KEY, this.userId);
        },

        clear() {
            this.username = "";
            this.userId = null;
            this.isAdmin = false;
            this.authenticated = false;
            this.users = [];
            this.save();
        },

        applyUserPayload(data, fallbackUsername) {
            const info = extractUserFields(data, fallbackUsername);
            if (info.username) this.username = info.username;
            if (info.userId !== null && info.userId !== undefined) this.userId = info.userId;
            if (data && typeof data.is_admin === "boolean") this.isAdmin = data.is_admin;
            this.save();
        },

        // The documented API has no /me endpoint. admin.py list_users reveals
        // admin status (200 = admin, 403 = logged-in non-admin, 401 = guest) and,
        // for admins, the user table with ids and flags. A bare 403 is never
        // treated as proof of a session unless a username came from a real login.
        async refresh() {
            try {
                const data = await api.admin.listUsers();
                this.available = true;
                const users = (data && Array.isArray(data.users)) ? data.users : [];
                const me = users.find(u =>
                    this.username && String(u.username || "").toLowerCase() === this.username.toLowerCase()
                );

                // A 200 with an empty or unrecognizable user list is not a
                // trustworthy admin session, so stay in guest mode.
                if (!users.length || (this.username && !me)) {
                    this.authenticated = false;
                    this.isAdmin = false;
                    this.users = [];
                    this.clear();
                } else {
                    this.authenticated = true;
                    this.isAdmin = true;
                    this.users = users;
                    if (me) {
                        this.username = String(me.username || this.username);
                        const id = getUserId(me);
                        if (id !== null) this.userId = id;
                        // If the backend ever returns 200 to a non-admin, trust our own row's flag.
                        if (Object.prototype.hasOwnProperty.call(me, "is_admin")) {
                            this.isAdmin = !!me.is_admin;
                        }
                    }
                    this.save();
                }
            } catch (err) {
                if (err instanceof ApiError && err.status === 403) {
                    this.available = true;
                    this.users = [];
                    this.isAdmin = false;
                    // 403 may be returned to guests by some CGI setups; only
                    // treat it as a logged-in non-admin with a known username.
                    if (this.username) {
                        this.authenticated = true;
                    } else {
                        this.clear();
                    }
                } else if (err instanceof ApiError && err.status === 401) {
                    this.available = true;
                    this.clear();
                } else {
                    // API unreachable / unexpected response
                    this.available = false;
                    this.authenticated = false;
                    this.isAdmin = false;
                    this.users = [];
                }
            }
            this.checked = true;
            this.notify();
            return this;
        },

        async login(username, password) {
            const data = await api.account.login(username, password);
            this.applyUserPayload(data, username);
            await this.refresh();
            return data;
        },

        async register(username, password) {
            const data = await api.account.register(username, password);
            this.applyUserPayload(data, username);
            await this.refresh();
            return data;
        },

        async logout() {
            await api.account.logout();
            this.clear();
            this.notify();
        },

        async deleteMyAccount() {
            await api.account.deleteMyAccount();
            this.clear();
            this.notify();
        },

        getUserFlags() {
            const me = this.users.find(u =>
                this.username && String(u.username || "").toLowerCase() === this.username.toLowerCase()
            );
            return {
                is_admin: this.isAdmin,
                is_cool: !!(me && me.is_cool),
                is_verified: !!(me && me.is_verified)
            };
        }
    };

    global.CatburgerAPI = api;
    global.CatburgerAuth = auth;
    global.CatburgerUtil = {
        escapeHtml, decodeHtmlEntities, t, slugify, shortHash, artworkPostId,
        getUserId, getCommentId
    };
})(window);
