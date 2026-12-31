
/* =========================================
   MERIDIAN
   DISCOVERY ENGINE
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    const db = window.meridianSupabase;

    const elements = {
        searchInput: document.getElementById("searchInput"),
        searchButton: document.getElementById("searchButton"),
        grid: document.getElementById("discoveryGrid"),
        status: document.getElementById("statusMessage"),
        empty: document.getElementById("discoveryEmpty"),
        count: document.getElementById("collectionCount"),
        heading: document.getElementById("resultsHeading"),
        description: document.getElementById("resultsDescription"),
        filters: document.querySelectorAll(".discovery-filter")
    };

    if (!db) {
        elements.status.textContent =
            "Supabase could not initialize.";
        return;
    }


    const FUNCTIONS = {
        omdb: "meridian-search-omdb",
        tvmaze: "meridian-search-tvmaze",
        rawg: "meridian-search-rawg"
    };


    // 24 curated discoveries.
    // These are search terms, not assumed database IDs.

    const FEATURED = [

        // FILMS

        { title: "Inception", provider: "omdb", type: "film" },
        { title: "Interstellar", provider: "omdb", type: "film" },
        { title: "The Dark Knight", provider: "omdb", type: "film" },
        { title: "Avengers: Endgame", provider: "omdb", type: "film" },
        { title: "The Matrix", provider: "omdb", type: "film" },
        { title: "Dune: Part Two", provider: "omdb", type: "film" },
        { title: "Oppenheimer", provider: "omdb", type: "film" },
        { title: "Spider-Man: No Way Home", provider: "omdb", type: "film" },

        // SERIES

        { title: "Breaking Bad", provider: "tvmaze", type: "series" },
        { title: "Game of Thrones", provider: "tvmaze", type: "series" },
        { title: "Stranger Things", provider: "tvmaze", type: "series" },
        { title: "The Boys", provider: "tvmaze", type: "series" },
        { title: "The Last of Us", provider: "tvmaze", type: "series" },
        { title: "Sherlock", provider: "tvmaze", type: "series" },
        { title: "Arcane", provider: "tvmaze", type: "series" },
        { title: "The Office", provider: "tvmaze", type: "series" },

        // GAMES

        { title: "Minecraft", provider: "rawg", type: "game" },
        { title: "Grand Theft Auto V", provider: "rawg", type: "game" },
        { title: "The Witcher 3: Wild Hunt", provider: "rawg", type: "game" },
        { title: "Red Dead Redemption 2", provider: "rawg", type: "game" },
        { title: "Elden Ring", provider: "rawg", type: "game" },
        { title: "Cyberpunk 2077", provider: "rawg", type: "game" },
        { title: "Portal 2", provider: "rawg", type: "game" },
        { title: "Baldur's Gate 3", provider: "rawg", type: "game" }

    ];


    let activeType = "all";
    let currentResults = [];
    let searchVersion = 0;
    let showingSearch = false;


    function escapeHTML(value = "") {

        return String(value).replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);

    }


    function setStatus(message) {
        elements.status.textContent = message;
    }


    function normalize(item, provider) {

        if (provider === "omdb") {

            return {
                provider,
                external_id: item.imdbID,
                title: item.Title,
                type: item.Type === "series" ? "series" : "film",
                year: item.Year,
                poster: item.Poster !== "N/A" ? item.Poster : null
            };

        }


        if (provider === "tvmaze") {

            return {
                provider,
                external_id: String(item.provider_id ?? item.id),
                title: item.title ?? item.name,
                type: "series",
                year: item.release_date ?? item.premiered ?? null,
                poster: item.poster_url ?? item.image?.medium ?? null
            };

        }


        return {
            provider,
            external_id: String(item.provider_id ?? item.id),
            title: item.title ?? item.name,
            type: "game",
            year: item.release_date ?? item.released ?? null,
            poster: item.poster_url ?? item.background_image ?? null
        };

    }


    async function searchProvider(provider, query) {

        const { data, error } = await db.functions.invoke(
            FUNCTIONS[provider],
            {
                body: {
                    query,
                    type: "movie"
                }
            }
        );

        if (error) throw error;

        let items = [];

        if (Array.isArray(data)) {
            items = data;
        } else if (Array.isArray(data?.Search)) {
            items = data.Search;
        } else if (Array.isArray(data?.results)) {
            items = data.results;
        } else if (Array.isArray(data?.data)) {
            items = data.data;
        }

        return items
            .map(item => normalize(item, provider))
            .filter(item => item.external_id && item.title);

    }


    async function getFeaturedTitle(featured) {

        try {

            const results = await searchProvider(
                featured.provider,
                featured.title
            );

            if (!results.length) return null;

            const normalizedTitle = featured.title.toLowerCase();

            const exact = results.find(item =>
                item.title.toLowerCase() === normalizedTitle
            );

            return exact || results[0];

        } catch (error) {

            console.error(
                `Could not load ${featured.title}:`,
                error
            );

            return null;

        }

    }


    async function loadFeatured() {

        const version = ++searchVersion;

        showingSearch = false;

        elements.heading.textContent = "Popular discoveries.";
        elements.description.textContent =
            "A selection of titles to get you started.";

        elements.grid.innerHTML = "";
        elements.empty.hidden = true;

        setStatus("Loading featured titles...");

        const visible = FEATURED.filter(item =>
            activeType === "all" || item.type === activeType
        );

        const results = await Promise.all(
            visible.map(getFeaturedTitle)
        );

        if (version !== searchVersion) return;

        currentResults = results.filter(Boolean);

        renderResults();

        setStatus(
            currentResults.length
                ? `${currentResults.length} featured titles loaded.`
                : "Featured titles could not be loaded."
        );

    }


    async function searchCollection() {

        const query = elements.searchInput.value.trim();

        if (!query) {
            loadFeatured();
            return;
        }

        const version = ++searchVersion;

        showingSearch = true;

        elements.heading.textContent = "Search results.";
        elements.description.textContent =
            `Discovering titles matching "${query}".`;

        elements.grid.innerHTML = "";
        elements.empty.hidden = true;

        elements.searchButton.disabled = true;

        setStatus("Searching Meridian's providers...");

        const providers = ["omdb", "tvmaze", "rawg"];

        try {

            const responses = await Promise.allSettled(
                providers.map(provider =>
                    searchProvider(provider, query)
                )
            );

            if (version !== searchVersion) return;

            currentResults = [];

            responses.forEach(response => {

                if (response.status === "fulfilled") {
                    currentResults.push(...response.value);
                }

            });

            currentResults = currentResults.filter(item =>
                activeType === "all" || item.type === activeType
            );

            const unique = new Map();

            currentResults.forEach(item => {
                unique.set(
                    `${item.provider}:${item.external_id}`,
                    item
                );
            });

            currentResults = [...unique.values()];

            renderResults();

            setStatus(
                currentResults.length
                    ? `${currentResults.length} results found.`
                    : "No results found."
            );

        } catch (error) {

            console.error(error);
            setStatus("Search failed. Please try again.");

        } finally {

            if (version === searchVersion) {
                elements.searchButton.disabled = false;
            }

        }

    }


    function renderResults() {

        const results = currentResults.filter(item =>
            activeType === "all" || item.type === activeType
        );

        elements.count.textContent = "—";

        elements.empty.hidden = results.length !== 0;

        if (!results.length) {
            elements.grid.innerHTML = "";
            return;
        }


        elements.grid.innerHTML = results.map((item, index) => {

            const poster = item.poster
                ? `<img src="${escapeHTML(item.poster)}" alt="${escapeHTML(item.title)}" loading="lazy">`
                : `<div class="discovery-poster-placeholder">M</div>`;

            return `
                <article class="discovery-card">

                    <a
                        class="discovery-card-link"
                        href="./media/?provider=${encodeURIComponent(item.provider)}&external_id=${encodeURIComponent(item.external_id)}&title=${encodeURIComponent(item.title)}&type=${encodeURIComponent(item.type)}"
                        aria-label="View ${escapeHTML(item.title)}"
                    >

                        <div class="discovery-poster">

                            ${poster}

                            <span class="discovery-type">
                                ${escapeHTML(item.type)}
                            </span>

                        </div>

                        <div class="discovery-card-info">

                            <span class="discovery-provider">
                                ${escapeHTML(item.provider)}
                            </span>

                            <h3>${escapeHTML(item.title)}</h3>

                            <p>
                                ${escapeHTML(item.year || "Release date unavailable")}
                            </p>

                        </div>

                    </a>

                </article>
            `;

        }).join("");

    }


    // Filters

    elements.filters.forEach(button => {

        button.addEventListener("click", () => {

            elements.filters.forEach(filter =>
                filter.classList.remove("active")
            );

            button.classList.add("active");

            activeType = button.dataset.type;

            if (showingSearch) {
                searchCollection();
            } else {
                loadFeatured();
            }

        });

    });


    // Search

    elements.searchButton.addEventListener(
        "click",
        searchCollection
    );

    elements.searchInput.addEventListener(
        "keydown",
        event => {
            if (event.key === "Enter") {
                searchCollection();
            }
        }
    );


    // Database count

    async function loadDatabaseCount() {

        const { count, error } = await db
            .from("media")
            .select("*", {
                count: "exact",
                head: true
            });

        if (!error) {
            elements.count.textContent = count ?? 0;
        }

    }


    loadFeatured();
    loadDatabaseCount();

    console.log("Meridian Discovery initialized.");

});
