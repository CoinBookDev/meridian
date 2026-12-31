
/* =========================================================
   THE MERIDIAN PROJECT
   MY MERIDIAN DASHBOARD
   Personal Spectrum + Favourites Pyramid
   ========================================================= */

(() => {
    "use strict";

    const supabase = window.meridianSupabase;
    const $ = id => document.getElementById(id);

    const loading = $("dashboardLoading");
    const errorPanel = $("dashboardError");
    const content = $("dashboardContent");

    let currentUser = null;
    let libraryRows = [];
    let spectrumRatings = [];
    let selectedFavouritePosition = null;
    let favouriteRecords = [];
    let spectrumFilter = "all";

    /* ---------------------------------------------------------
       HELPERS
    --------------------------------------------------------- */

    function setText(id, value) {
        const element = $(id);
        if (element) element.textContent = value;
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    function formatDate(value) {
        if (!value) return "Unknown date";

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? "Unknown date"
            : date.toLocaleDateString(undefined, {
                day: "numeric",
                month: "short",
                year: "numeric"
            });
    }

    function initials(name) {
        return String(name || "Meridian Member")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(part => part[0] || "")
            .join("")
            .toUpperCase() || "M";
    }

    function average(values) {
        const valid = values.filter(Number.isFinite);

        return valid.length
            ? valid.reduce((sum, value) => sum + value, 0) / valid.length
            : null;
    }

    function displayScore(value) {
        return value === null || !Number.isFinite(value)
            ? "—"
            : value.toFixed(1);
    }

    function showLoading() {
        if (loading) {
            loading.hidden = false;
            loading.style.display = "grid";
        }

        if (content) {
            content.hidden = true;
            content.style.display = "none";
        }

        if (errorPanel) {
            errorPanel.hidden = true;
            errorPanel.style.display = "none";
        }
    }

    function showContent() {
        if (loading) {
            loading.hidden = true;
            loading.style.display = "none";
        }

        if (errorPanel) {
            errorPanel.hidden = true;
            errorPanel.style.display = "none";
        }

        if (content) {
            content.hidden = false;
            content.style.display = "block";
        }
    }

    function showError(message) {
        if (loading) {
            loading.hidden = true;
            loading.style.display = "none";
        }

        if (content) {
            content.hidden = true;
            content.style.display = "none";
        }

        if (errorPanel) {
            errorPanel.hidden = false;
            errorPanel.style.display = "block";
        }

        setText("dashboardErrorMessage", message);
    }

    /* ---------------------------------------------------------
       PROFILE
    --------------------------------------------------------- */

    async function loadProfile(user) {
        const { data, error } = await supabase
            .from("profiles")
            .select("username, display_name, avatar_url, created_at")
            .eq("id", user.id)
            .maybeSingle();

        if (error) {
            throw new Error(`Could not load your profile: ${error.message}`);
        }

        const metadata = user.user_metadata || {};

        const username =
            data?.username ||
            metadata.username ||
            "member";

        const displayName =
            data?.display_name ||
            metadata.display_name ||
            username;

        setText("profileDisplayName", displayName);
        setText("profileUsername", `@${username}`);
        setText("avatarInitials", initials(displayName));

        setText(
            "memberSince",
            data?.created_at
                ? `Member since ${new Date(data.created_at).toLocaleDateString(undefined, {
                    month: "long",
                    year: "numeric"
                })}`
                : "Meridian member"
        );

        setText(
            "welcomeMessage",
            `Welcome back, ${displayName}. Here's your Meridian.`
        );

        const avatar = $("profileAvatar");

        if (avatar) {
            avatar.replaceChildren();

            if (data?.avatar_url) {
                const image = document.createElement("img");
                image.src = data.avatar_url;
                image.alt = "";
                image.referrerPolicy = "no-referrer";
                avatar.appendChild(image);
            }
        }

        const profileLink = $("publicProfileLink");

        if (profileLink) {
            profileLink.href =
                `../profile/?username=${encodeURIComponent(username)}`;
        }
    }

    /* ---------------------------------------------------------
       LIBRARY
    --------------------------------------------------------- */

    async function loadLibrary(user) {
        const pageSize = 500;
        const rows = [];

        for (let start = 0; ; start += pageSize) {
            const { data, error } = await supabase
                .from("user_media")
                .select(`
                    id,
                    media_id,
                    status,
                    personal_rating,
                    quality_rating,
                    enjoyment_rating,
                    review,
                    created_at,
                    updated_at
                `)
                .eq("user_id", user.id)
                .order("updated_at", { ascending: false })
                .range(start, start + pageSize - 1);

            if (error) {
                if (error.code === "42P01" || error.code === "PGRST205") {
                    return { rows: [], available: false };
                }

                throw new Error(`Could not load your library: ${error.message}`);
            }

            rows.push(...(data || []));

            if (!data || data.length < pageSize) break;
        }

        if (!rows.length) {
            return { rows, available: true };
        }

        const mediaIds = [...new Set(rows.map(row => row.media_id))];
        const mediaMap = new Map();

        for (let start = 0; start < mediaIds.length; start += pageSize) {
            const batch = mediaIds.slice(start, start + pageSize);

            const { data, error } = await supabase
                .from("media")
                .select("id, title, media_type, poster_url, release_date")
                .in("id", batch);

            if (error) {
                console.warn("Media details unavailable:", error.message);
                continue;
            }

            (data || []).forEach(media => mediaMap.set(media.id, media));
        }

        rows.forEach(row => {
            row.media = mediaMap.get(row.media_id) || null;
        });

        return { rows, available: true };
    }

    /* ---------------------------------------------------------
       PERSONAL SPECTRUM DATA
    --------------------------------------------------------- */

    async function loadSpectrum() {
        const pageSize = 500;
        const ratings = [];

        for (let start = 0; ; start += pageSize) {
            const { data, error } = await supabase
                .from("media_spectrum_ratings")
                .select("id, media_id, quality, enjoyment, created_at, updated_at")
                .eq("user_id", currentUser.id)
                .order("updated_at", { ascending: false })
                .range(start, start + pageSize - 1);

            if (error) {
                throw new Error(`Could not load your Spectrum ratings: ${error.message}`);
            }

            ratings.push(...(data || []));

            if (!data || data.length < pageSize) break;
        }

        if (!ratings.length) {
            spectrumRatings = [];
            return;
        }

        const mediaIds = [...new Set(ratings.map(row => row.media_id))];
        const mediaMap = new Map();

        for (let start = 0; start < mediaIds.length; start += pageSize) {
            const batch = mediaIds.slice(start, start + pageSize);

            const { data, error } = await supabase
                .from("media")
                .select("id, title, media_type, poster_url, release_date")
                .in("id", batch);

            if (error) {
                throw new Error(`Could not load Spectrum media details: ${error.message}`);
            }

            (data || []).forEach(media => mediaMap.set(media.id, media));
        }

        spectrumRatings = ratings.map(rating => ({
            ...rating,
            media: mediaMap.get(rating.media_id) || null
        })).filter(rating => rating.media);
    }

    /* ---------------------------------------------------------
       BASIC STATISTICS
    --------------------------------------------------------- */

    function renderStatistics(rows, available) {
        if (!available) {
            [
                "statFilms", "statSeries", "statGames",
                "statRatings", "statWatchlist", "statLibrary"
            ].forEach(id => setText(id, "—"));

            return;
        }

        const completed = rows.filter(row => row.status === "completed");

        const countType = type =>
            completed.filter(row => row.media?.media_type === type).length;

        setText("statFilms", countType("film"));
        setText("statSeries", countType("series"));
        setText("statGames", countType("game"));
        setText("statRatings", spectrumRatings.length);
        setText("statWatchlist", rows.filter(row => row.status === "planned").length);
        setText("statLibrary", rows.length);
    }

    /* ---------------------------------------------------------
       DEEP STATISTICS
    --------------------------------------------------------- */

    async function renderDeepStatistics(rows) {
        const qualityAverage = average(
            spectrumRatings.map(row => Number(row.quality))
        );

        const enjoymentAverage = average(
            spectrumRatings.map(row => Number(row.enjoyment))
        );

        const summary = $("ratingSummary");

        if (summary) {
            summary.innerHTML = spectrumRatings.length
                ? `
                    <div class="rating-average">
                        <span>Average quality</span>
                        <strong>${displayScore(qualityAverage)}<small>/100</small></strong>
                    </div>
                    <div class="rating-average">
                        <span>Average enjoyment</span>
                        <strong>${displayScore(enjoymentAverage)}<small>/100</small></strong>
                    </div>
                    <p>${spectrumRatings.length} titles rated on your personal Spectrum.</p>
                `
                : `<p>Your personal Spectrum will take shape as you rate titles.</p>`;
        }

        renderRatingDistribution();
        renderMediaBreakdown(rows);
        await renderGenres();
        renderMonthlyActivity(rows);
    }

    function renderRatingDistribution() {
        const container = $("ratingDistribution");
        if (!container) return;

        const ratings = spectrumRatings.map(row => Number(row.quality));

        if (!ratings.length) {
            container.textContent = "No Spectrum ratings yet.";
            return;
        }

        const ranges = [
            { label: "0–20", min: 0, max: 20 },
            { label: "20–40", min: 20, max: 40 },
            { label: "40–60", min: 40, max: 60 },
            { label: "60–80", min: 60, max: 80 },
            { label: "80–100", min: 80, max: 101 }
        ];

        container.innerHTML = ranges.map(range => {
            const count = ratings.filter(value =>
                value >= range.min && value < range.max
            ).length;

            const width = count / ratings.length * 100;

            return `
                <div class="distribution-row">
                    <span>${range.label}</span>
                    <div class="distribution-track">
                        <span style="width:${width}%"></span>
                    </div>
                    <strong>${count}</strong>
                </div>
            `;
        }).join("");
    }

    function renderMediaBreakdown(rows) {
        const container = $("mediaBreakdown");
        if (!container) return;

        const completed = rows.filter(row => row.status === "completed");

        const types = [
            ["Films", "film"],
            ["Series", "series"],
            ["Games", "game"]
        ];

        container.innerHTML = types.map(([label, type]) => {
            const count = completed.filter(
                row => row.media?.media_type === type
            ).length;

            return `
                <div class="breakdown-row">
                    <span>${label}</span>
                    <strong>${count}</strong>
                </div>
            `;
        }).join("");
    }

    async function renderGenres() {
        const container = $("genreStatistics");
        if (!container) return;

        const mediaIds = [...new Set(
            spectrumRatings.map(row => row.media_id)
        )];

        if (!mediaIds.length) {
            container.textContent = "Rate some titles to reveal your genre preferences.";
            return;
        }

        const ratingMap = new Map(
            spectrumRatings.map(row => [row.media_id, row])
        );

        const counts = new Map();

        for (let start = 0; start < mediaIds.length; start += 400) {
            const batch = mediaIds.slice(start, start + 400);

            const { data, error } = await supabase
                .from("media_genres")
                .select("media_id, genre_id, genres(name)")
                .in("media_id", batch);

            if (error) {
                console.warn("Genre statistics unavailable:", error.message);
                container.textContent = "Genre statistics are not available yet.";
                return;
            }

            (data || []).forEach(item => {
                const name = item.genres?.name;
                if (!name) return;

                if (!counts.has(name)) {
                    counts.set(name, {
                        count: 0,
                        quality: [],
                        enjoyment: []
                    });
                }

                const entry = counts.get(name);
                const rating = ratingMap.get(item.media_id);

                entry.count++;

                if (rating) {
                    entry.quality.push(Number(rating.quality));
                    entry.enjoyment.push(Number(rating.enjoyment));
                }
            });
        }

        const sorted = [...counts.entries()]
            .map(([name, value]) => ({
                name,
                count: value.count,
                quality: average(value.quality),
                enjoyment: average(value.enjoyment)
            }))
            .sort((a, b) =>
                (b.enjoyment ?? 0) - (a.enjoyment ?? 0)
            )
            .slice(0, 5);

        container.innerHTML = sorted.length
            ? sorted.map(item => `
                <div class="genre-row">
                    <span>${escapeHTML(item.name)}</span>
                    <strong>${item.enjoyment === null
                        ? `${item.count} titles`
                        : `${item.enjoyment.toFixed(1)} enjoyment`}</strong>
                </div>
            `).join("")
            : "No genre information found.";
    }

    function renderMonthlyActivity(rows) {
        const container = $("monthlyActivity");
        if (!container) return;

        const now = new Date();
        const months = [];

        for (let i = 5; i >= 0; i--) {
            const date = new Date(now.getFullYear(), now.getMonth() - i, 1);

            months.push({
                key: `${date.getFullYear()}-${date.getMonth()}`,
                label: date.toLocaleDateString(undefined, { month: "short" }),
                count: 0
            });
        }

        rows.forEach(row => {
            const date = new Date(row.updated_at || row.created_at);
            if (Number.isNaN(date.getTime())) return;

            const key = `${date.getFullYear()}-${date.getMonth()}`;
            const month = months.find(item => item.key === key);

            if (month) month.count++;
        });

        const max = Math.max(1, ...months.map(month => month.count));

        container.innerHTML = months.map(month => `
            <div class="month-column">
                <strong>${month.count}</strong>
                <div class="month-track">
                    <span style="height:${Math.max(4, month.count / max * 100)}%"></span>
                </div>
                <span>${month.label}</span>
            </div>
        `).join("");
    }

    /* ---------------------------------------------------------
       PERSONAL SPECTRUM GRAPH
    --------------------------------------------------------- */

    function renderPersonalSpectrum() {
        const container = $("personalSpectrumChart");
        if (!container) return;

        const filtered = spectrumRatings.filter(row => {
            if (spectrumFilter === "all") return true;
            return row.media?.media_type === spectrumFilter;
        });

        if (!filtered.length) {
            container.innerHTML = `
                <div class="empty-state">
                    ${spectrumRatings.length
                        ? "No ratings found for this media type."
                        : "Your personal Spectrum is empty. Rate a title to add your first point."}
                </div>
            `;

            setText("spectrumPointDetails", "Select a point to inspect a rating.");
            return;
        }

        const width = 600;
        const height = 420;
        const left = 62;
        const right = 24;
        const top = 24;
        const bottom = 58;
        const plotWidth = width - left - right;
        const plotHeight = height - top - bottom;

        const x = value => left + (value / 100) * plotWidth;
        const y = value => top + (1 - value / 100) * plotHeight;

        const ticks = [0, 20, 40, 60, 80, 100];

        const grid = ticks.map(value => `
            <line
                x1="${left}" y1="${y(value)}"
                x2="${width - right}" y2="${y(value)}"
                stroke="rgba(255,255,255,.09)"
                stroke-width="1"
            />
            <line
                x1="${x(value)}" y1="${top}"
                x2="${x(value)}" y2="${height - bottom}"
                stroke="rgba(255,255,255,.07)"
                stroke-width="1"
            />
            <text
                x="${left - 12}" y="${y(value) + 4}"
                text-anchor="end"
                fill="#858b96"
                font-size="11"
            >${value}</text>
            <text
                x="${x(value)}" y="${height - bottom + 20}"
                text-anchor="middle"
                fill="#858b96"
                font-size="11"
            >${value}</text>
        `).join("");

        const points = filtered.map(row => {
            const type = row.media?.media_type || "other";
            const title = escapeHTML(row.media?.title || "Untitled");
            const quality = Number(row.quality);
            const enjoyment = Number(row.enjoyment);

            return `
                <circle
                    class="spectrum-point"
                    data-rating-id="${row.id}"
                    cx="${x(quality)}"
                    cy="${y(enjoyment)}"
                    r="6"
                    fill="#c5a46d"
                    stroke="#11151c"
                    stroke-width="2"
                    tabindex="0"
                    role="button"
                    aria-label="${title}: quality ${quality}, enjoyment ${enjoyment}"
                >
                    <title>${title} · Quality ${quality} · Enjoyment ${enjoyment}</title>
                </circle>
            `;
        }).join("");

        container.innerHTML = `
            <svg
                class="personal-spectrum-svg"
                viewBox="0 0 ${width} ${height}"
                role="img"
                aria-label="Personal Spectrum scatter plot. Quality horizontally, enjoyment vertically."
            >
                ${grid}

                <line
                    x1="${left}" y1="${top}"
                    x2="${left}" y2="${height - bottom}"
                    stroke="rgba(255,255,255,.35)"
                />

                <line
                    x1="${left}" y1="${height - bottom}"
                    x2="${width - right}" y2="${height - bottom}"
                    stroke="rgba(255,255,255,.35)"
                />

                <text
                    x="${left + plotWidth / 2}"
                    y="${height - 8}"
                    text-anchor="middle"
                    fill="#c5a46d"
                    font-size="12"
                >QUALITY</text>

                <text
                    transform="translate(15 ${top + plotHeight / 2}) rotate(-90)"
                    text-anchor="middle"
                    fill="#c5a46d"
                    font-size="12"
                >ENJOYMENT</text>

                ${points}
            </svg>
        `;

        container.querySelectorAll(".spectrum-point").forEach(point => {
            const selectPoint = () => {
                const rating = filtered.find(
                    row => String(row.id) === point.dataset.ratingId
                );

                if (!rating) return;

                container.querySelectorAll(".spectrum-point").forEach(item => {
                    item.classList.remove("selected");
                    item.setAttribute("r", "6");
                });

                point.classList.add("selected");
                point.setAttribute("r", "9");

                const media = rating.media;

                const details = $("spectrumPointDetails");

                if (details) {
                    details.innerHTML = `
                        <strong>${escapeHTML(media.title)}</strong>
                        <span>Quality: ${Number(rating.quality)}/100</span>
                        <span>Enjoyment: ${Number(rating.enjoyment)}/100</span>
                        <span>Last updated: ${formatDate(rating.updated_at)}</span>
                    `;
                }
            };

            point.addEventListener("click", selectPoint);

            point.addEventListener("keydown", event => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    selectPoint();
                }
            });
        });

        setText(
            "spectrumPointCount",
            `${filtered.length} ${filtered.length === 1 ? "title" : "titles"}`
        );

        setText("spectrumPointDetails", "Select a point to inspect a rating.");
    }

    function setupSpectrumFilters() {
        const filter = $("spectrumFilter");
        if (!filter) return;

        filter.addEventListener("change", () => {
            spectrumFilter = filter.value || "all";
            renderPersonalSpectrum();
        });
    }

    /* ---------------------------------------------------------
       RECENT ACTIVITY
    --------------------------------------------------------- */

    function renderActivity(rows, available) {
        const container = $("recentActivity");
        if (!container) return;

        if (!available) {
            container.innerHTML = `
                <div class="empty-state">
                    Your library table is not available yet.
                    Apply the user_media migration to enable activity tracking.
                </div>
            `;
            return;
        }

        if (!rows.length) {
            container.innerHTML = `
                <div class="empty-state">
                    Nothing here yet. Add a film, series or game to your library.
                </div>
            `;
            return;
        }

        container.innerHTML = rows.slice(0, 6).map(row => `
            <div class="activity-item">
                <div>
                    <div class="activity-title">
                        ${escapeHTML(row.media?.title || "Untitled media")}
                    </div>
                    <div class="activity-meta">
                        ${formatDate(row.updated_at || row.created_at)}
                    </div>
                </div>
                <span class="activity-status">
                    ${escapeHTML(String(row.status || "updated").replaceAll("_", " "))}
                </span>
            </div>
        `).join("");
    }

    /* ---------------------------------------------------------
       FAVOURITES PYRAMID
    --------------------------------------------------------- */

    async function loadFavourites() {
        const { data, error } = await supabase
            .from("user_favourite_media")
            .select("position, media_id")
            .eq("user_id", currentUser.id)
            .order("position");

        if (error) {
            console.error("Favourites unavailable:", error);
            setText("pyramidNote", `Could not load favourites: ${error.message}`);
            return;
        }

        favouriteRecords = data || [];

        const mediaIds = favouriteRecords.map(item => item.media_id);
        let mediaMap = new Map();

        if (mediaIds.length) {
            const { data: media, error: mediaError } = await supabase
                .from("media")
                .select("id, title, poster_url, media_type")
                .in("id", mediaIds);

            if (mediaError) {
                console.error("Favourite media unavailable:", mediaError);
                setText("pyramidNote", `Could not load favourite films: ${mediaError.message}`);
                return;
            }

            mediaMap = new Map((media || []).map(item => [item.id, item]));
        }

        document.querySelectorAll(".favourite-slot").forEach(slot => {
            const position = Number(slot.dataset.position);
            const record = favouriteRecords.find(item => item.position === position);
            const film = record ? mediaMap.get(record.media_id) : null;

            slot.classList.remove("has-film");
            slot.style.backgroundImage = "";
            slot.title = `Choose favourite #${position}`;

            slot.innerHTML = `
                <span class="slot-number">${String(position).padStart(2, "0")}</span>
                <span class="slot-plus">+</span>
                <span class="slot-label">${position === 1 ? "NUMBER ONE" : "FAVOURITE"}</span>
            `;

            if (!film || film.media_type !== "film") return;

            slot.classList.add("has-film");

            slot.innerHTML = `
                <span class="slot-number">${String(position).padStart(2, "0")}</span>
                <span class="favourite-title">${escapeHTML(film.title)}</span>
                <span class="slot-label">YOUR FAVOURITE · EDIT</span>
            `;

            if (film.poster_url) {
                const safeUrl = String(film.poster_url).replace(/["\\]/g, "");

                slot.style.backgroundImage =
                    `linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.88)),url("${safeUrl}")`;
            }

            slot.title = `${film.title} · Select to edit`;
        });

        setText(
            "pyramidNote",
            `${favouriteRecords.length} of 6 positions filled. Select any position to edit it.`
        );
    }

    function openFavouriteModal(position) {
        selectedFavouritePosition = position;

        const existing = favouriteRecords.find(
            item => item.position === position
        );

        const modal = $("favouriteModal");
        const search = $("favouriteSearch");
        const results = $("favouriteSearchResults");

        if (!modal || !search || !results) return;

        modal.hidden = false;
        search.value = "";

        results.innerHTML =
            `<p class="empty-state">Start typing to search the film catalogue.</p>`;

        setText(
            "favouriteModalTitle",
            position === 1 ? "Choose your number one film" : `Choose film #${position}`
        );

        setText(
            "favouriteModalDescription",
            existing
                ? "Choose a replacement or remove the current film."
                : "Search the Meridian catalogue for a film."
        );

        if ($("removeFavourite")) {
            $("removeFavourite").hidden = !existing;
        }

        search.focus();
    }

    function closeFavouriteModal() {
        const modal = $("favouriteModal");
        if (modal) modal.hidden = true;

        selectedFavouritePosition = null;
    }

    let favouriteSearchTimer = null;

    async function searchFavouriteFilms(query) {
        const results = $("favouriteSearchResults");
        if (!results) return;

        if (query.trim().length < 2) {
            results.innerHTML =
                `<p class="empty-state">Enter at least two characters.</p>`;
            return;
        }

        results.innerHTML = `<p class="empty-state">Searching films...</p>`;

        const { data, error } = await supabase
            .from("media")
            .select("id, title, release_date, poster_url")
            .eq("media_type", "film")
            .eq("status", "published")
            .ilike("title", `%${query.trim()}%`)
            .order("title")
            .limit(15);

        if (error) {
            results.innerHTML =
                `<p class="empty-state">Search failed: ${escapeHTML(error.message)}</p>`;
            return;
        }

        if (!data?.length) {
            results.innerHTML =
                `<p class="empty-state">No matching imported films found. Add the film to Meridian first.</p>`;
            return;
        }

        results.innerHTML = data.map(film => `
            <button type="button" class="favourite-result" data-film-id="${film.id}">
                ${film.poster_url
                    ? `<img src="${escapeHTML(film.poster_url)}" alt="" loading="lazy">`
                    : `<span class="result-poster-placeholder">M</span>`}
                <span>
                    <strong>${escapeHTML(film.title)}</strong>
                    <small>${escapeHTML(film.release_date?.slice(0, 4) || "Release year unknown")}</small>
                </span>
                <span class="result-add">+</span>
            </button>
        `).join("");
    }

    async function saveFavourite(mediaId) {
        const position = selectedFavouritePosition;

        if (!position || !currentUser) return;

        const results = $("favouriteSearchResults");
        if (!results) return;

        results.innerHTML =
            `<p class="empty-state">Saving your favourite...</p>`;

        const previousRecord = favouriteRecords.find(
            item => item.media_id === mediaId
        );

        // A film may only occupy one position per user.
        // Remove its previous position before assigning the new one.
        if (previousRecord && previousRecord.position !== position) {
            const { error: removeError } = await supabase
                .from("user_favourite_media")
                .delete()
                .eq("user_id", currentUser.id)
                .eq("media_id", mediaId);

            if (removeError) {
                results.innerHTML =
                    `<p class="empty-state">Could not move favourite: ${escapeHTML(removeError.message)}</p>`;
                return;
            }
        }

        const { error } = await supabase
            .from("user_favourite_media")
            .upsert({
                user_id: currentUser.id,
                media_id: mediaId,
                position
            }, {
                onConflict: "user_id,position"
            });

        if (error) {
            // Restore the film's previous position if the replacement failed.
            if (previousRecord && previousRecord.position !== position) {
                await supabase
                    .from("user_favourite_media")
                    .upsert({
                        user_id: currentUser.id,
                        media_id: mediaId,
                        position: previousRecord.position
                    }, {
                        onConflict: "user_id,position"
                    });
            }

            results.innerHTML =
                `<p class="empty-state">Could not save favourite: ${escapeHTML(error.message)}</p>`;
            return;
        }

        closeFavouriteModal();
        await loadFavourites();
    }

    async function removeFavourite() {
        const position = selectedFavouritePosition;
        if (!position) return;

        const { error } = await supabase
            .from("user_favourite_media")
            .delete()
            .eq("user_id", currentUser.id)
            .eq("position", position);

        if (error) {
            setText("pyramidNote", `Could not remove favourite: ${error.message}`);
            return;
        }

        closeFavouriteModal();
        await loadFavourites();
    }

    /* ---------------------------------------------------------
       SPECTRUM RATING WORKBENCH
    --------------------------------------------------------- */

    function setupRatingControls(rows) {
        const select = $("ratingMediaSelect");
        const quality = $("qualityRating");
        const enjoyment = $("enjoymentRating");
        const saveButton = $("saveRating");

        if (!select || !quality || !enjoyment || !saveButton) return;

        const eligible = rows.filter(row => row.media);

        select.innerHTML = `
            <option value="">Select a title...</option>
            ${eligible.map(row => `
                <option value="${row.media_id}">
                    ${escapeHTML(row.media.title)}
                </option>
            `).join("")}
        `;

        quality.min = 0;
        quality.max = 100;
        quality.step = 1;

        enjoyment.min = 0;
        enjoyment.max = 100;
        enjoyment.step = 1;

        quality.value = 50;
        enjoyment.value = 50;

        function updatePreview() {
            const q = Number(quality.value);
            const e = Number(enjoyment.value);

            setText("qualityRatingValue", `${q} / 100`);
            setText("enjoymentRatingValue", `${e} / 100`);

            let description;

            if (q >= 70 && e >= 70) {
                description = "High quality and highly enjoyable.";
            } else if (q >= 70 && e < 70) {
                description = "Strong quality, but less enjoyable for you.";
            } else if (q < 70 && e >= 70) {
                description = "An enjoyable experience despite its flaws.";
            } else {
                description = "Neither quality nor enjoyment scored particularly highly.";
            }

            setText("ratingPreview", description);
        }

        function loadSelectedRating() {
            const mediaId = Number(select.value);

            const rating = spectrumRatings.find(
                item => item.media_id === mediaId
            );

            quality.value = rating?.quality ?? 50;
            enjoyment.value = rating?.enjoyment ?? 50;

            saveButton.disabled = !mediaId;
            setText("ratingSaveMessage", "");

            updatePreview();
        }

        quality.addEventListener("input", updatePreview);
        enjoyment.addEventListener("input", updatePreview);
        select.addEventListener("change", loadSelectedRating);

        saveButton.addEventListener("click", async () => {
            const mediaId = Number(select.value);
            if (!mediaId) return;

            saveButton.disabled = true;
            setText("ratingSaveMessage", "Saving Spectrum rating...");

            const now = new Date().toISOString();

            const { data, error } = await supabase
                .from("media_spectrum_ratings")
                .upsert({
                    user_id: currentUser.id,
                    media_id: mediaId,
                    quality: Number(quality.value),
                    enjoyment: Number(enjoyment.value),
                    updated_at: now
                }, {
                    onConflict: "user_id,media_id"
                })
                .select("id, media_id, quality, enjoyment, created_at, updated_at")
                .single();

            if (error) {
                setText("ratingSaveMessage", `Could not save: ${error.message}`);
                saveButton.disabled = false;
                return;
            }

            const libraryRow = eligible.find(
                row => row.media_id === mediaId
            );

            const media = libraryRow?.media ||
                spectrumRatings.find(row => row.media_id === mediaId)?.media;

            const updatedRating = {
                ...data,
                media
            };

            const existingIndex = spectrumRatings.findIndex(
                row => row.media_id === mediaId
            );

            if (existingIndex >= 0) {
                spectrumRatings[existingIndex] = updatedRating;
            } else {
                spectrumRatings.push(updatedRating);
            }

            setText("ratingSaveMessage", "Spectrum rating saved successfully.");

            saveButton.disabled = false;

            renderStatistics(libraryRows, true);
            await renderDeepStatistics(libraryRows);
            renderPersonalSpectrum();
        });

        updatePreview();
    }

    /* ---------------------------------------------------------
       EVENT LISTENERS
    --------------------------------------------------------- */

    function setupFavouriteEvents() {
        document.querySelectorAll(".favourite-slot").forEach(slot => {
            slot.addEventListener("click", () => {
                openFavouriteModal(Number(slot.dataset.position));
            });
        });

        const search = $("favouriteSearch");

        if (search) {
            search.addEventListener("input", event => {
                clearTimeout(favouriteSearchTimer);

                const query = event.target.value;

                favouriteSearchTimer = setTimeout(() => {
                    searchFavouriteFilms(query);
                }, 250);
            });
        }

        const results = $("favouriteSearchResults");

        if (results) {
            results.addEventListener("click", event => {
                const button = event.target.closest("[data-film-id]");
                if (!button) return;

                saveFavourite(Number(button.dataset.filmId));
            });
        }

        document.querySelectorAll("[data-close-favourites]").forEach(element => {
            element.addEventListener("click", closeFavouriteModal);
        });

        const removeButton = $("removeFavourite");

        if (removeButton) {
            removeButton.addEventListener("click", removeFavourite);
        }

        document.addEventListener("keydown", event => {
            if (
                event.key === "Escape" &&
                $("favouriteModal") &&
                !$("favouriteModal").hidden
            ) {
                closeFavouriteModal();
            }
        });
    }

    /* ---------------------------------------------------------
       INITIALISATION
    --------------------------------------------------------- */

    async function initialiseDashboard() {
        showLoading();

        if (!supabase) {
            showError(
                "Supabase could not be found. Check that supabase.js loads before dashboard.js."
            );
            return;
        }

        try {
            const { data, error } = await supabase.auth.getSession();

            if (error) {
                throw new Error(
                    "We couldn't verify your session. Please sign in again."
                );
            }

            if (!data.session?.user) {
                window.location.replace("../auth/login/");
                return;
            }

            currentUser = data.session.user;

            await loadProfile(currentUser);

            const library = await loadLibrary(currentUser);
            libraryRows = library.rows;

            await loadSpectrum();

            renderStatistics(libraryRows, library.available);
            renderActivity(libraryRows, library.available);

            if (library.available) {
                setupRatingControls(libraryRows);
                await renderDeepStatistics(libraryRows);
            } else {
                setText("ratingSummary", "Your library is not available yet.");
                setText("genreStatistics", "Your library is not available yet.");
                setText("monthlyActivity", "Your library is not available yet.");
                setText("ratingDistribution", "Your library is not available yet.");
                setText("mediaBreakdown", "Your library is not available yet.");
            }

            renderPersonalSpectrum();
            setupSpectrumFilters();

            await loadFavourites();
            setupFavouriteEvents();

            showContent();

        } catch (error) {
            console.error("My Meridian dashboard error:", error);
            showError(
                error.message ||
                "Something went wrong while loading your dashboard."
            );
        }
    }

    initialiseDashboard();

    if (supabase) {
        supabase.auth.onAuthStateChange(event => {
            if (event === "SIGNED_OUT") {
                window.location.replace("../auth/login/");
            }
        });
    }

})();
