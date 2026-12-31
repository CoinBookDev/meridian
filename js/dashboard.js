
/* =========================================================
   THE MERIDIAN PROJECT
   MY MERIDIAN DASHBOARD
   ========================================================= */

(() => {
    "use strict";

    const supabase = window.meridianSupabase;

    const $ = id => document.getElementById(id);

    const loading = $("dashboardLoading");
    const errorPanel = $("dashboardError");
    const errorMessage = $("dashboardErrorMessage");
    const content = $("dashboardContent");

    let currentUser = null;
    let libraryRows = [];
    let selectedFavouritePosition = null;
    let favouriteRecords = [];

    /* ---------------------------------------------------------
       DISPLAY HELPERS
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
        return value === null ? "—" : value.toFixed(1);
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

        if (data?.avatar_url) {
            const avatar = $("profileAvatar");
            const image = document.createElement("img");

            image.src = data.avatar_url;
            image.alt = "";
            image.referrerPolicy = "no-referrer";

            avatar.replaceChildren(image);
        }

        $("publicProfileLink").href =
            `../profile/?username=${encodeURIComponent(username)}`;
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

        const ratings = rows.filter(row =>
            row.quality_rating !== null &&
            row.quality_rating !== undefined ||
            row.enjoyment_rating !== null &&
            row.enjoyment_rating !== undefined ||
            row.personal_rating !== null &&
            row.personal_rating !== undefined
        );

        setText("statFilms", countType("film"));
        setText("statSeries", countType("series"));
        setText("statGames", countType("game"));
        setText("statRatings", ratings.length);
        setText("statWatchlist", rows.filter(row => row.status === "planned").length);
        setText("statLibrary", rows.length);
    }

    /* ---------------------------------------------------------
       DEEP STATISTICS
    --------------------------------------------------------- */

    async function renderDeepStatistics(rows) {
        const rated = rows.filter(row =>
            row.quality_rating !== null &&
            row.quality_rating !== undefined &&
            row.enjoyment_rating !== null &&
            row.enjoyment_rating !== undefined
        );

        const qualityAverage = average(
            rated.map(row => Number(row.quality_rating))
        );

        const enjoymentAverage = average(
            rated.map(row => Number(row.enjoyment_rating))
        );

        const summary = $("ratingSummary");

        if (summary) {
            summary.innerHTML = rated.length
                ? `
                    <div class="rating-average">
                        <span>Average quality</span>
                        <strong>${displayScore(qualityAverage)}<small>/10</small></strong>
                    </div>
                    <div class="rating-average">
                        <span>Average enjoyment</span>
                        <strong>${displayScore(enjoymentAverage)}<small>/10</small></strong>
                    </div>
                    <p>${rated.length} titles rated on both scales.</p>
                `
                : `<p>Rate titles on both scales to see your personal rating profile.</p>`;
        }

        renderRatingDistribution(rows);
        renderMediaBreakdown(rows);
        await renderGenres(rows);
        renderMonthlyActivity(rows);
    }

    function renderRatingDistribution(rows) {
        const container = $("ratingDistribution");
        if (!container) return;

        const ratings = rows
            .map(row => Number(row.quality_rating))
            .filter(Number.isFinite);

        if (!ratings.length) {
            container.textContent = "No quality ratings yet.";
            return;
        }

        const ranges = [
            { label: "0–2", min: 0, max: 2 },
            { label: "2–4", min: 2, max: 4 },
            { label: "4–6", min: 4, max: 6 },
            { label: "6–8", min: 6, max: 8 },
            { label: "8–10", min: 8, max: 10.1 }
        ];

        container.innerHTML = ranges.map(range => {
            const count = ratings.filter(value =>
                value >= range.min && value < range.max
            ).length;

            const width = ratings.length
                ? count / ratings.length * 100
                : 0;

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

    async function renderGenres(rows) {
        const container = $("genreStatistics");
        if (!container) return;

        const mediaIds = rows
            .filter(row => row.quality_rating !== null ||
                           row.enjoyment_rating !== null)
            .map(row => row.media_id);

        if (!mediaIds.length) {
            container.textContent = "Rate some titles to reveal your genre preferences.";
            return;
        }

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

                if (!counts.has(name)) counts.set(name, { count: 0, quality: [], enjoyment: [] });

                const entry = counts.get(name);
                const row = rows.find(r => r.media_id === item.media_id);

                entry.count++;

                if (row?.quality_rating !== null && row?.quality_rating !== undefined) {
                    entry.quality.push(Number(row.quality_rating));
                }

                if (row?.enjoyment_rating !== null && row?.enjoyment_rating !== undefined) {
                    entry.enjoyment.push(Number(row.enjoyment_rating));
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
                (b.enjoyment ?? b.quality ?? 0) -
                (a.enjoyment ?? a.quality ?? 0)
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
            console.warn("Favourites unavailable:", error.message);
            setText("pyramidNote", "Apply the favourites database migration to enable your pyramid.");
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
                console.warn("Favourite media unavailable:", mediaError.message);
            } else {
                mediaMap = new Map((media || []).map(item => [item.id, item]));
            }
        }

        document.querySelectorAll(".favourite-slot").forEach(slot => {
            const position = Number(slot.dataset.position);
            const record = favouriteRecords.find(item => item.position === position);
            const film = record ? mediaMap.get(record.media_id) : null;

            slot.classList.remove("has-film");
            slot.style.backgroundImage = "";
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

        $("favouriteModal").hidden = false;
        $("favouriteSearch").value = "";
        $("favouriteSearchResults").innerHTML =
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

        $("removeFavourite").hidden = !existing;
        $("favouriteSearch").focus();
    }

    function closeFavouriteModal() {
        $("favouriteModal").hidden = true;
        selectedFavouritePosition = null;
    }

    async function searchFavouriteFilms(query) {
        const results = $("favouriteSearchResults");

        if (query.trim().length < 2) {
            results.innerHTML = `<p class="empty-state">Enter at least two characters.</p>`;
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
            results.innerHTML = `<p class="empty-state">Search failed: ${escapeHTML(error.message)}</p>`;
            return;
        }

        if (!data?.length) {
            results.innerHTML = `<p class="empty-state">No matching imported films found. Add the film to Meridian first.</p>`;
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
        results.innerHTML = `<p class="empty-state">Saving your favourite...</p>`;

        // Remove the same film from any other position first.
        const { error: removeError } = await supabase
            .from("user_favourite_media")
            .delete()
            .eq("user_id", currentUser.id)
            .eq("media_id", mediaId);

        if (removeError) {
            results.innerHTML = `<p class="empty-state">Could not update favourite: ${escapeHTML(removeError.message)}</p>`;
            return;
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
            results.innerHTML = `<p class="empty-state">Could not save favourite: ${escapeHTML(error.message)}</p>`;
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
       RATING WORKBENCH
    --------------------------------------------------------- */

    function setupRatingControls(rows) {
        const select = $("ratingMediaSelect");
        const quality = $("qualityRating");
        const enjoyment = $("enjoymentRating");

        if (!select || !quality || !enjoyment) return;

        const eligible = rows.filter(row => row.media);

        select.innerHTML = `
            <option value="">Select a title...</option>
            ${eligible.map(row => `
                <option value="${row.id}">
                    ${escapeHTML(row.media.title)}
                </option>
            `).join("")}
        `;

        function updatePreview() {
            setText("qualityRatingValue", `${Number(quality.value).toFixed(1)} / 10`);
            setText("enjoymentRatingValue", `${Number(enjoyment.value).toFixed(1)} / 10`);

            const q = Number(quality.value);
            const e = Number(enjoyment.value);

            let description;

            if (q >= 7 && e >= 7) description = "A great experience, and genuinely enjoyable.";
            else if (q >= 7 && e < 7) description = "Well made, but it didn't quite entertain you.";
            else if (q < 7 && e >= 7) description = "Not necessarily brilliant, but you had fun.";
            else description = "Neither the quality nor the experience impressed you.";

            setText("ratingPreview", description);
        }

        quality.addEventListener("input", updatePreview);
        enjoyment.addEventListener("input", updatePreview);

        select.addEventListener("change", () => {
            const row = eligible.find(item => String(item.id) === select.value);

            $("saveRating").disabled = !row;
            $("ratingSaveMessage").textContent = "";

            quality.value = row?.quality_rating ?? 5;
            enjoyment.value = row?.enjoyment_rating ?? 5;

            updatePreview();
        });

        $("saveRating").addEventListener("click", async () => {
            const row = eligible.find(item => String(item.id) === select.value);
            if (!row) return;

            $("saveRating").disabled = true;
            setText("ratingSaveMessage", "Saving rating...");

            const { error } = await supabase
                .from("user_media")
                .update({
                    quality_rating: Number(quality.value),
                    enjoyment_rating: Number(enjoyment.value),
                    updated_at: new Date().toISOString()
                })
                .eq("id", row.id)
                .eq("user_id", currentUser.id);

            if (error) {
                setText("ratingSaveMessage", `Could not save: ${error.message}`);
                $("saveRating").disabled = false;
                return;
            }

            row.quality_rating = Number(quality.value);
            row.enjoyment_rating = Number(enjoyment.value);

            setText("ratingSaveMessage", "Rating saved successfully.");
            $("saveRating").disabled = false;

            renderDeepStatistics(libraryRows);
            renderStatistics(libraryRows, true);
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

        $("favouriteSearch").addEventListener("input", event => {
            searchFavouriteFilms(event.target.value);
        });

        $("favouriteSearchResults").addEventListener("click", event => {
            const button = event.target.closest("[data-film-id]");
            if (!button) return;

            saveFavourite(Number(button.dataset.filmId));
        });

        document.querySelectorAll("[data-close-favourites]").forEach(element => {
            element.addEventListener("click", closeFavouriteModal);
        });

        $("removeFavourite").addEventListener("click", removeFavourite);

        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && !$("favouriteModal").hidden) {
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
            showError("Supabase could not be found. Check that supabase.js loads before dashboard.js.");
            return;
        }

        try {
            const { data, error } = await supabase.auth.getSession();

            if (error) {
                throw new Error("We couldn't verify your session. Please sign in again.");
            }

            if (!data.session?.user) {
                window.location.replace("../auth/login/");
                return;
            }

            currentUser = data.session.user;

            await loadProfile(currentUser);

            const library = await loadLibrary(currentUser);
            libraryRows = library.rows;

            renderStatistics(library.rows, library.available);
            renderActivity(library.rows, library.available);

            if (library.available) {
                setupRatingControls(library.rows);
                await renderDeepStatistics(library.rows);
            } else {
                setText("ratingSummary", "Your library is not available yet.");
                setText("genreStatistics", "Your library is not available yet.");
                setText("monthlyActivity", "Your library is not available yet.");
                setText("ratingDistribution", "Your library is not available yet.");
                setText("mediaBreakdown", "Your library is not available yet.");
            }

            await loadFavourites();
            setupFavouriteEvents();

            showContent();

        } catch (error) {
            console.error("My Meridian dashboard error:", error);
            showError(error.message || "Something went wrong while loading your dashboard.");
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
