
/* =========================================
   MERIDIAN
   COLLECTION ENGINE
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    const db = window.meridianSupabase;

    const elements = {
        searchInput: document.getElementById("searchInput"),
        searchButton: document.getElementById("searchButton"),
        searchResults: document.getElementById("searchResults"),
        catalogueResults: document.getElementById("catalogueResults"),
        catalogueEmpty: document.getElementById("catalogueEmpty"),
        statusMessage: document.getElementById("statusMessage"),
        resultCount: document.getElementById("resultCount"),
        collectionCount: document.getElementById("collectionCount"),
        refreshButton: document.getElementById("refreshCatalogue"),
        tabs: document.querySelectorAll(".collection-tab")
    };

    const {
        searchInput,
        searchButton,
        searchResults,
        catalogueResults,
        catalogueEmpty,
        statusMessage,
        resultCount,
        collectionCount,
        refreshButton,
        tabs
    } = elements;

    if (!db) {
        console.error("Meridian Supabase client is missing.");

        statusMessage.textContent =
            "Supabase failed to initialize. Check js/supabase.js.";

        statusMessage.classList.add("error");
        return;
    }

    const requiredElements = [
        searchInput,
        searchButton,
        searchResults,
        catalogueResults,
        catalogueEmpty,
        statusMessage,
        resultCount,
        collectionCount,
        refreshButton
    ];

    if (requiredElements.some(element => !element)) {
        console.error("Collection HTML is missing required elements.");
        return;
    }

    let activeType = "all";
    let results = [];
    let searchVersion = 0;

    const FUNCTIONS = {
        omdb: "meridian-search-omdb",
        tvmaze: "meridian-search-tvmaze",
        rawg: "meridian-search-rawg",
        importer: "meridian-import-media"
    };

    function setStatus(message, error = false) {
        statusMessage.textContent = message;
        statusMessage.classList.toggle("error", error);
    }

    function escapeHTML(value = "") {
        return String(value).replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    function getResults(data) {
        if (Array.isArray(data)) return data;
        if (Array.isArray(data?.Search)) return data.Search;
        if (Array.isArray(data?.results)) return data.results;
        if (Array.isArray(data?.data)) return data.data;
        return [];
    }

    function normalizeResult(item, provider) {

        if (provider === "omdb") {
            return {
                provider,
                provider_id: item.imdbID,
                title: item.Title,
                type: item.Type === "series" ? "series" : "film",
                year: item.Year,
                poster: item.Poster,
                overview: null
            };
        }

        if (provider === "tvmaze") {
            return {
                provider,
                provider_id: item.provider_id ?? item.id,
                title: item.title ?? item.name,
                type: "series",
                year: item.release_date ?? item.premiered ?? null,
                poster: item.poster_url ?? item.image?.medium ?? item.image?.original,
                overview: item.overview ?? item.summary
            };
        }

        return {
            provider,
            provider_id: item.provider_id ?? item.id,
            title: item.title ?? item.name,
            type: "game",
            year: item.release_date ?? item.released ?? null,
            poster: item.poster_url ?? item.background_image,
            overview: item.overview
        };
    }

    async function searchProvider(provider, query, type) {

        const body = { query };

        if (provider === "omdb") {
            body.type = type === "series" ? "series" : "movie";
        }

        const { data, error } = await db.functions.invoke(
            FUNCTIONS[provider],
            { body }
        );

        if (error) {
            throw new Error(error.message);
        }

        return getResults(data)
            .map(item => normalizeResult(item, provider))
            .filter(item => item.provider_id && item.title)
            .filter(item => type === "all" || item.type === type);
    }

    async function searchCollection() {

        const query = searchInput.value.trim();

        if (!query) {
            setStatus("Enter a title to start searching.", true);
            return;
        }

        const currentSearch = ++searchVersion;

        searchButton.disabled = true;
        searchResults.innerHTML = "";
        results = [];

        resultCount.textContent = "SEARCHING...";
        setStatus("Searching OMDb, TVmaze and RAWG...");

        try {

            const providers = ["omdb", "tvmaze", "rawg"];

            const responses = await Promise.allSettled(
                providers.map(provider =>
                    searchProvider(provider, query, activeType)
                )
            );

            if (currentSearch !== searchVersion) return;

            const errors = [];

            responses.forEach((response, index) => {

                if (response.status === "fulfilled") {
                    results.push(...response.value);
                } else {
                    errors.push(providers[index]);
                    console.error(
                        `${providers[index]} search failed:`,
                        response.reason
                    );
                }
            });

            const unique = new Map();

            results.forEach(item => {
                unique.set(
                    `${item.provider}:${item.provider_id}`,
                    item
                );
            });

            results = Array.from(unique.values());

            renderSearchResults();

            if (results.length) {
                setStatus(
                    errors.length
                        ? `Found ${results.length} results. Some providers failed.`
                        : `Found ${results.length} results across Meridian's providers.`
                );
            } else {
                setStatus(
                    errors.length === 3
                        ? "All search providers failed. Check your Edge Functions."
                        : "No results found. Try another search.",
                    errors.length === 3
                );
            }

        } catch (error) {
            console.error("Search failed:", error);
            setStatus(error.message || "Search failed.", true);

        } finally {
            if (currentSearch === searchVersion) {
                searchButton.disabled = false;
            }
        }
    }

    function renderSearchResults() {

        resultCount.textContent = `${results.length} RESULTS`;

        if (!results.length) {
            searchResults.innerHTML = "";
            return;
        }

        searchResults.innerHTML = results.map((item, index) => {

            const poster = item.poster && item.poster !== "N/A"
                ? `<img src="${escapeHTML(item.poster)}" alt="" loading="lazy">`
                : `<div class="poster-placeholder">M</div>`;

            return `
                <article class="media-card">

                    <div class="media-poster">
                        ${poster}
                        <span class="media-type">
                            ${escapeHTML(item.type)}
                        </span>
                    </div>

                    <div class="media-card-content">
                        <span class="media-provider">
                            ${escapeHTML(item.provider)}
                        </span>

                        <h3>${escapeHTML(item.title)}</h3>

                        <p>
                            ${escapeHTML(item.year || "Release date unavailable")}
                        </p>

                        <button
                            class="import-button"
                            data-index="${index}"
                        >
                            Import to Meridian +
                        </button>
                    </div>

                </article>
            `;
        }).join("");

        searchResults.querySelectorAll(".import-button")
            .forEach(button => {
                button.addEventListener("click", () => {
                    importResult(Number(button.dataset.index), button);
                });
            });
    }

    async function importResult(index, button) {

        const item = results[index];

        if (!item) return;

        button.disabled = true;
        button.textContent = "Importing...";

        try {

            const { data: sessionData, error: sessionError } =
                await db.auth.getSession();

            if (sessionError) throw sessionError;

            if (!sessionData.session) {
                throw new Error("Please sign in before importing titles.");
            }

            const payload = {
                provider: item.provider,
                external_id: String(item.provider_id),
                media_type: item.type
            };

            const { data, error } = await db.functions.invoke(
                FUNCTIONS.importer,
                { body: payload }
            );

            if (error) {
                let message = error.message;

                if (error.context) {
                    try {
                        const details = await error.context.json();
                        message = details.error || details.message || message;
                    } catch (_) {}
                }

                throw new Error(message);
            }

            if (data?.already_imported) {
                button.textContent = "Already imported";
                setStatus(`${item.title} is already in Meridian.`);
            } else if (data?.success) {
                button.textContent = "Imported ✓";
                setStatus(`${item.title} was successfully imported.`);
                await loadCatalogue();
            } else {
                throw new Error(data?.error || "Import failed.");
            }

        } catch (error) {
            console.error("Import failed:", error);

            button.disabled = false;
            button.textContent = "Try again";

            setStatus(error.message || "Import failed.", true);
        }
    }

    async function loadCatalogue() {

        refreshButton.disabled = true;
        refreshButton.textContent = "Loading...";

        try {

            // RLS controls visibility:
            // admins can see drafts; public users see published media.
            const { data, error } = await db
                .from("media")
                .select("id, title, media_type, release_date, poster_url, overview, status")
                .order("created_at", { ascending: false });

            if (error) throw error;

            const items = data || [];

            collectionCount.textContent = items.length;

            catalogueEmpty.style.display =
                items.length ? "none" : "block";


catalogueResults.innerHTML = items.map(item => {

    const poster = item.poster_url
        ? `<img src="${escapeHTML(item.poster_url)}" alt="" loading="lazy">`
        : `<div class="poster-placeholder">M</div>`;

    return `
        <article class="media-card">

            <a
                href="./media/?id=${encodeURIComponent(item.id)}"
                class="catalogue-media-link"
                aria-label="View ${escapeHTML(item.title)}"
            >

                <div class="media-poster">
                    ${poster}

                    <span class="media-type">
                        ${escapeHTML(item.media_type)}
                    </span>
                </div>

                <div class="media-card-content">

                    <span class="media-provider">
                        MERIDIAN
                    </span>

                    <h3>${escapeHTML(item.title)}</h3>

                    <p>
                        ${escapeHTML(item.release_date || "Release date unavailable")}
                    </p>

                </div>

            </a>

            <a
                href="./media/?id=${encodeURIComponent(item.id)}"
                class="media-details-button"
            >
                View details →
            </a>

        </article>
    `;

}).join("");


        } catch (error) {
            console.error("Catalogue loading failed:", error);
            setStatus("Could not load the Meridian catalogue: " + error.message, true);

        } finally {
            refreshButton.disabled = false;
            refreshButton.textContent = "Refresh catalogue ↻";
        }
    }

    searchButton.addEventListener("click", searchCollection);

    searchInput.addEventListener("keydown", event => {
        if (event.key === "Enter") searchCollection();
    });

    tabs.forEach(tab => {
        tab.addEventListener("click", () => {

            tabs.forEach(item => item.classList.remove("active"));
            tab.classList.add("active");

            activeType = tab.dataset.type;

            if (searchInput.value.trim()) {
                searchCollection();
            }
        });
    });

    refreshButton.addEventListener("click", loadCatalogue);

    loadCatalogue();

    console.log("Meridian Collection Engine initialized.");

});
