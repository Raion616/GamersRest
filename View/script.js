const API_BASE = "http://localhost:3000";

function normalizeCategory(value) {
    return String(value || "").toLowerCase().replace(/\s+/g, "");
}

function formatCategoryLabel(value) {
    const key = normalizeCategory(value);
    if (key === "devnews") return "Dev News";
    if (key === "openworld") return "Open World";
    if (!key) return "News";
    return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatDate(raw) {
    if (!raw) return "RECENT";
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return raw;
    return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
    });
}

async function fetchJson(endpoint) {
    const res = await fetch(`${API_BASE}${endpoint}`);
    if (!res.ok) {
        throw new Error(`HTTP ${res.status} on ${endpoint}`);
    }
    return res.json();
}
const token = localStorage.getItem("gamersrest_token");
if (token) {
    if (document.getElementById("login-nav")) {
        document.getElementById("login-nav").style.display = "none";
    }
}else{
    if (document.getElementById("logout-nav")) {
        document.getElementById("logout-nav").style.display = "none";
    }
}
if (document.getElementById("logout-nav")) {
    document.getElementById("logout-nav").addEventListener("click", async () => {
        localStorage.removeItem("gamersrest_token");
    })
}
// ---------- SINGLE ARTICLE PAGE (article.html) ----------
const fullArticle = document.getElementById("full-article");
if (fullArticle) {
    (async () => {
        const params = new URLSearchParams(window.location.search);
        const articleId = params.get("id");
        const bodyContainer = document.getElementById("article-body");

        try {
            let data;
            if (articleId) {
                data = await fetchJson(`/articles/${encodeURIComponent(articleId)}`);
            } else {
                const list = await fetchJson("/articles");
                data = list[0];
            }

            if (!data) {
                document.getElementById("article-title").textContent = "Article not found";
                bodyContainer.innerHTML = "<p>No article found for this ID.</p>";
                return;
            }

            const categoryText = formatCategoryLabel(data.category).toUpperCase();
            const dateText = formatDate(data.pub_date).toUpperCase();

            document.title = `${data.title} | GamersRest`;
            document.getElementById("article-meta").textContent = `${categoryText} · ${dateText}`;
            document.getElementById("article-title").textContent = data.title;

            const image = document.getElementById("article-img");
            if (data.img_src) {
                image.src = data.img_src;
                image.alt = data.title;
                image.style.display = "block";
            } else {
                image.style.display = "none";
            }

            bodyContainer.innerHTML = "";
            const paragraphs = String(data.summary || "")
                .split(/\n\s*\n/)
                .map((p) => p.trim())
                .filter(Boolean);

            if (paragraphs.length === 0) {
                const p = document.createElement("p");
                p.textContent = "No content available for this article.";
                bodyContainer.appendChild(p);
            } else {
                paragraphs.forEach((text) => {
                    const p = document.createElement("p");
                    p.textContent = text;
                    bodyContainer.appendChild(p);
                });
            }

            if (data.link) {
                const sourceP = document.createElement("p");
                const link = document.createElement("a");
                link.href = data.link;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                link.className = "back-link";
                link.textContent = "Read original source →";
                sourceP.appendChild(link);
                bodyContainer.appendChild(sourceP);
            }
        } catch (err) {
            console.error("Failed to load article:", err);
            document.getElementById("article-title").textContent = "Could not load article";
            bodyContainer.innerHTML = "<p>Make sure <code>server.js</code> is running on http://localhost:3000.</p>";
        }
    })();
}

// ---------- HOME & CATEGORY GRID (index.html) ----------
const newsGrid = document.querySelector(".news-grid");
if (newsGrid) {
    (async () => {
        const params = new URLSearchParams(window.location.search);
        const selectedCategory = params.get("category");
        const pageHeader = document.getElementById("page-header");

        try {
            const articles = await fetchJson("/articles");

            const searchQuery = params.get("search")?.trim() || "";

            let list = articles;
            if (selectedCategory) {
                const target = normalizeCategory(selectedCategory);
                if (pageHeader) {
                    pageHeader.textContent = `${formatCategoryLabel(selectedCategory)} News`;
                }
                list = list.filter((a) => normalizeCategory(a.category) === target);
            }

            if (searchQuery) {
                const q = searchQuery.toLowerCase();
                if (pageHeader) {
                    pageHeader.textContent = `Search results for "${searchQuery}"`;
                }
                list = list.filter((a) =>
                    String(a.title || "").toLowerCase().includes(q) ||
                    String(a.summary || "").toLowerCase().includes(q) ||
                    String(a.category || "").toLowerCase().includes(q)
                );
            }

            newsGrid.innerHTML = "";

            if (list.length === 0) {
                const message = document.createElement("p");
                message.className = "alert-404";
                message.textContent = selectedCategory
                    ? "There are no articles in this category yet."
                    : "No articles in the database yet.";
                newsGrid.appendChild(message);
                return;
            }

            list.forEach((article) => {
                const link = document.createElement("a");
                link.href = `article.html?id=${encodeURIComponent(article.id)}`;

                const card = document.createElement("article");
                card.className = "card";

                if (article.img_src) {
                    const img = document.createElement("img");
                    img.src = article.img_src;
                    img.alt = article.title;
                    img.loading = "lazy";
                    card.appendChild(img);
                }

                const h2 = document.createElement("h2");
                h2.textContent = article.title;
                card.appendChild(h2);

                const p = document.createElement("p");
                p.textContent = `${formatCategoryLabel(article.category).toUpperCase()} · ${formatDate(article.pub_date).toUpperCase()}`;
                card.appendChild(p);

                link.appendChild(card);
                newsGrid.appendChild(link);
            });
        } catch (err) {
            console.error("Failed to load articles:", err);
            newsGrid.innerHTML = '<p class="alert-404">Could not reach the API. Start <code>server.js</code> on http://localhost:3000.</p>';
        }
        // ---------- HEADER ARTICLE SEARCH (index.html & article.html) ----------
        const headerSearchForm = document.querySelector("header .search:not(#offers-search)");
        if (headerSearchForm) {
            const searchInput = headerSearchForm.querySelector('input[type="search"]');
            const currentSearch = new URLSearchParams(window.location.search).get("search");
            if (currentSearch && searchInput) {
                searchInput.value = currentSearch;
            }

            headerSearchForm.addEventListener("submit", (e) => {
                e.preventDefault();
                const query = searchInput ? searchInput.value.trim() : "";
                window.location.href = query
                    ? `index.html?search=${encodeURIComponent(query)}`
                    : "index.html";
            });
        }
    })();
}

// ---------- DEALS / OFFERS HELPERS ----------
async function loadGames() {
    return fetchJson("/games");
}

async function loadOffers(gameId) {
    const query = gameId ? `?game_id=${encodeURIComponent(gameId)}` : "";
    return fetchJson(`/offers${query}`);
}

// ========== JOSEPH CODE START (OFFERS PAGE) ==========
const offersGrid = document.getElementById("offers-grid");
if (offersGrid) {
    const details = document.getElementById("game-details");
    const heading = document.getElementById("offers-heading");
    const intro = document.getElementById("offers-intro");
    const back = document.getElementById("offers-back");
    const searchForm = document.getElementById("offers-search");
    let cachedGames = [];

    function renderGames(searchTerm = "") {
        offersGrid.innerHTML = "";
        const query = searchTerm.toLowerCase();
        const matchingGames = cachedGames.filter((game) =>
            String(game.title || "").toLowerCase().includes(query)
        );

        if (!matchingGames.length) {
            offersGrid.innerHTML = '<p class="offers-empty">No games match your search.</p>';
            return;
        }

        matchingGames.forEach((game) => {
            const card = document.createElement("a");
            card.className = "offer-card";
            card.href = `offers.html?game=${encodeURIComponent(game.id)}`;

            const info = document.createElement("div");
            info.className = "offer-card-info";

            const kicker = document.createElement("p");
            kicker.className = "offer-kicker";
            kicker.textContent = game.best_discount
                ? `BEST DEAL · -${game.best_discount}%`
                : "GAME OFFER";

            const h2 = document.createElement("h2");
            h2.textContent = game.title;

            const linkText = document.createElement("span");
            linkText.className = "offer-card-link";
            const priceLabel = game.best_price !== null && game.best_price !== undefined
                ? `$${Number(game.best_price).toFixed(2)} · `
                : "";
            linkText.textContent = `${priceLabel}Compare ${game.offer_count || 0} offer(s) →`;

            info.append(kicker, h2, linkText);
            card.appendChild(info);
            offersGrid.appendChild(card);
        });
    }

    async function renderGameDetails(gameId) {
        const game = cachedGames.find((g) => String(g.id) === String(gameId) || g.slug === gameId);
        if (!game) {
            heading.textContent = "Game not found";
            intro.textContent = "This game is not available in the offers list.";
            offersGrid.hidden = true;
            back.hidden = false;
            return;
        }

        document.title = `${game.title} Offers | GamersRest`;
        heading.textContent = "Compare game prices";
        intro.textContent = "Choose a store to visit its deal page.";
        offersGrid.hidden = true;
        details.hidden = false;
        back.hidden = false;

        const detailImg = document.getElementById("detail-image");
        if (detailImg) {
            detailImg.style.display = "none";
        }
        document.getElementById("detail-title").textContent = game.title;
        document.getElementById("detail-description").textContent =
            game.best_price !== null && game.best_price !== undefined
                ? `Best price: $${Number(game.best_price).toFixed(2)} (-${game.best_discount || 0}%) across ${game.offer_count || 0} store(s).`
                : "Compare available store offers below.";

        const list = document.getElementById("platform-list");
        list.innerHTML = "";

        const offers = await loadOffers(game.id);
        if (!offers.length) {
            list.innerHTML = '<p class="offers-empty">No store offers found for this game.</p>';
            return;
        }

        offers.forEach((offer) => {
            const row = document.createElement("div");
            row.className = "platform-row";

            const info = document.createElement("div");
            info.className = "platform-info";

            const store = document.createElement("strong");
            store.textContent = offer.store_name;

            const discountMeta = document.createElement("span");
            const couponText = offer.coupon ? ` · Coupon: ${offer.coupon}` : "";
            discountMeta.textContent = `-${offer.discount_pct}% off${couponText}`;
            info.append(store, discountMeta);

            const price = document.createElement("strong");
            price.className = "platform-price";
            price.textContent = `$${Number(offer.price).toFixed(2)}`;

            const link = document.createElement("a");
            link.className = "store-link";
            link.href = offer.store_url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = "Visit store ↗";

            row.append(info, price, link);
            list.appendChild(row);
        });
    }

    if (searchForm) {
        searchForm.addEventListener("submit", (event) => {
            event.preventDefault();
            const query = document.getElementById("offer-search-input").value.trim();
            details.hidden = true;
            offersGrid.hidden = false;
            back.hidden = true;
            heading.textContent = query ? `Search results for "${query}"` : "Game Offers";
            intro.textContent = "Find a game and compare its store links and prices across platforms.";
            renderGames(query);
        });
    }

    (async () => {
        try {
            cachedGames = await loadGames();
            const selectedGame = new URLSearchParams(window.location.search).get("game");
            if (selectedGame) {
                await renderGameDetails(selectedGame);
            } else {
                renderGames();
            }
        } catch (err) {
            console.error("Failed to load offers:", err);
            offersGrid.innerHTML = '<p class="offers-empty">Could not reach the API. Start <code>server.js</code> on http://localhost:3000.</p>';
        }
    })();
}
// ========== JOSEPH CODE END ==========
const signupPage = document.getElementById("signup-form");
let signUpError = false;
let errorElement = document.getElementById("auth-error");
function authErrorView(msg){
    errorElement.innerHTML += `${msg}.\n`;
    errorElement.hidden = false;
    signUpError = true;
}
if (signupPage) {
    signupPage.addEventListener("submit", async (event) => {
        event.preventDefault();
        errorElement.textContent = "";
        errorElement.hidden = true;
        signUpError = false;
        const usernameRegex = /^[A-Za-z0-9_]{3,20}$/;
        const emailRegex    = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{6,}$/;
        const password = document.getElementById("signup-password").value;
        const email = document.getElementById("signup-email").value;
        const username = document.getElementById("signup-username").value.trim();
        const confirmPassword = document.getElementById("signup-confirm").value;

        if(!usernameRegex.test(username)) {
            authErrorView("invalid username");
        }
        if (!emailRegex.test(email)) {
            authErrorView("invalid email");
        }
        if (!passwordRegex.test(password)) {
            authErrorView("invalid password");
        }
        if (!(password === confirmPassword)) {
            authErrorView("passwords do not match");
        }
        if(!signUpError) {
            try {

                const res = await fetch(`${API_BASE}/auth/signup`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ username, email, password, confirmPassword })
                });

                const data = await res.json();

                if (!res.ok) {
                    errorElement.textContent = data.error || "Sign up failed.";
                    errorElement.hidden = false;
                    return;
                }

                localStorage.setItem("gamersrest_token", data.token);
                window.location.href = "index.html";
            } catch (err) {
                errorElement.textContent = "Could not reach server.";
                errorElement.hidden = false;
            }
        }
    })
}
const loginPage = document.getElementById("login-form");
if (loginPage) {
    loginPage.addEventListener("submit", async (event) => {
        event.preventDefault();

        const errorEl = document.getElementById("auth-error");
        const username = document.getElementById("login-username").value.trim();
        const password = document.getElementById("login-password").value;

        errorEl.hidden = true;

        if (!username || !password) {
            errorEl.textContent = "Please enter both username and password.";
            errorEl.hidden = false;
            return;
        }

        try {
            const res = await fetch(`${API_BASE}/auth/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username, password })
            });

            const data = await res.json();

            if (!res.ok) {
                errorEl.textContent = data.error || "Invalid username or password.";
                errorEl.hidden = false;
                return;
            }

            localStorage.setItem("gamersrest_token", data.token);
            window.location.href = "index.html";
        } catch (err) {
            errorEl.textContent = "Could not reach server.";
            errorEl.hidden = false;
        }
    });
}