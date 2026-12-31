
/* =========================================
   MERIDIAN
   MEDIA DETAIL ENGINE
   Supports:
   - Existing Meridian media: ?id=123
   - External media: ?provider=omdb&external_id=tt1234567
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    const db = window.meridianSupabase;
    const params = new URLSearchParams(window.location.search);

    const mediaId = params.get("id");
    const provider = params.get("provider");
    const externalId = params.get("external_id");

    const elements = {
        loading: document.getElementById("mediaLoading"),
        error: document.getElementById("mediaError"),
        errorMessage: document.getElementById("mediaErrorMessage"),
        content: document.getElementById("mediaContent"),

        hero: document.getElementById("mediaHero"),
        poster: document.getElementById("mediaPoster"),
        title: document.getElementById("mediaTitle"),
        type: document.getElementById("mediaTypeLabel"),
        tagline: document.getElementById("mediaTagline"),
        metadata: document.getElementById("mediaMetadata"),
        genres: document.getElementById("mediaGenres"),
        overview: document.getElementById("mediaOverview"),
        homepage: document.getElementById("mediaHomepage"),

        libraryStatus: document.getElementById("libraryStatus"),
        signInNotice: document.getElementById("signInNotice"),
        personalControls: document.getElementById("personalControls"),

        status: document.getElementById("mediaStatus"),
        review: document.getElementById("personalReview"),
        startedAt: document.getElementById("startedAt"),
        completedAt: document.getElementById("completedAt"),

        save: document.getElementById("saveMedia"),
        remove: document.getElementById("removeMedia"),

        information: document.getElementById("informationGrid"),
        platformSection: document.getElementById("platformSection"),
        platforms: document.getElementById("mediaPlatforms"),
        peopleSection: document.getElementById("peopleSection"),
        people: document.getElementById("mediaPeople"),

       spectrumSection: document.getElementById("spectrumSection"),
         spectrumChart: document.getElementById("spectrumChart"),
         spectrumGrid: document.getElementById("spectrumGrid"),
         spectrumPoints: document.getElementById("spectrumPoints"),
         spectrumPreview: document.getElementById("spectrumPreview"),
         
         spectrumRatingCount: document.getElementById("spectrumRatingCount"),
         spectrumSelected: document.getElementById("spectrumSelected"),
         spectrumEditor: document.getElementById("spectrumEditor"),
         
         spectrumQualityValue: document.getElementById("spectrumQualityValue"),
         spectrumEnjoymentValue: document.getElementById("spectrumEnjoymentValue"),
         
         spectrumSave: document.getElementById("saveSpectrumRating"),
         spectrumFeedback: document.getElementById("spectrumFeedback"),
         
         spectrumHistory: document.getElementById("spectrumHistory")
    };


    const SEARCH_FUNCTIONS = {
        omdb: "meridian-search-omdb",
        tvmaze: "meridian-search-tvmaze",
        rawg: "meridian-search-rawg"
    };


    let currentMedia = null;
    let currentUser = null;
    let libraryEntry = null;
    let currentMediaId = mediaId ? Number(mediaId) : null;
    let externalMedia = false;
   let spectrumRatings = [];
let spectrumDraft = null;
let selectedSpectrumRating = null;



const missingElements = Object.entries(elements)
    .filter(([key, element]) => element === null)
    .map(([key]) => key);

if (missingElements.length > 0) {
    console.error(
        "MERIDIAN: Missing HTML elements:",
        missingElements
    );
} else {
    console.log("MERIDIAN: All mapped HTML elements found.");
}
   
    /* =====================================
       UTILITIES
    ===================================== */

    function escapeHTML(value = "") {

        return String(value).replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);

    }



function showError(message) {

    console.error("MERIDIAN MEDIA ERROR:", message);

    if (elements.loading) {
        elements.loading.hidden = true;
    }

    if (elements.content) {
        elements.content.hidden = true;
    }

    if (elements.error) {
        elements.error.hidden = false;
    }

    if (elements.errorMessage) {
        elements.errorMessage.textContent = message;
    } else {
        console.error("Missing element: mediaErrorMessage");
    }

}



    function safeImageURL(value) {

        if (!value || typeof value !== "string") {
            return null;
        }

        try {

            const url = new URL(value);

            if (
                url.protocol !== "https:" &&
                url.protocol !== "http:"
            ) {
                return null;
            }

            return url.href;

        } catch {
            return null;
        }

    }


    function formatDate(value) {

        if (!value) return null;

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return value;
        }

        return date.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric"
        });

    }


    function addMetadata(value) {

        if (value === null || value === undefined || value === "") {
            return "";
        }

        return `
            <span class="metadata-item">
                ${escapeHTML(value)}
            </span>
        `;

    }


    function normalizeDate(value) {

        if (!value || value === "N/A") return null;

        const date = String(value).trim();

        if (/^\d{4}$/.test(date)) {
            return `${date}-01-01`;
        }

        if (/^\d{4}-\d{2}$/.test(date)) {
            return `${date}-01`;
        }

        return /^\d{4}-\d{2}-\d{2}$/.test(date)
            ? date
            : null;

    }


    function parseRuntime(value) {

        if (!value) return null;

        const match = String(value).match(/\d+/);

        return match ? Number(match[0]) : null;

    }


    function normalizeGenres(genres) {

        if (!Array.isArray(genres)) return [];

        return genres.map(genre => {

            if (typeof genre === "string") {
                return genre;
            }

            return genre.name || "";

        }).filter(Boolean);

    }


    /* =====================================
       EXTERNAL PROVIDER SEARCH
    ===================================== */



async function fetchExternalMedia() {

    if (!SEARCH_FUNCTIONS[provider]) {
        throw new Error("Unsupported media provider.");
    }

    if (!externalId) {
        throw new Error("The external media ID is missing.");
    }

    const query = params.get("title") || externalId;
    let requestBody;

    if (provider === "omdb") {
        requestBody = {
            external_id: externalId
        };
    } else {
        requestBody = {
            query,
            type: params.get("type") || "movie"
        };
    }

    const { data, error } = await db.functions.invoke(
        SEARCH_FUNCTIONS[provider],
        {
            body: requestBody
        }
    );

    if (error) {
        console.error(`${provider} lookup failed:`, error);
        throw new Error(
            `Could not retrieve information from ${provider.toUpperCase()}.`
        );
    }

    console.log(`${provider.toUpperCase()} response:`, data);

    if (provider === "omdb") {

        if (
            data?.Response === "False" ||
            !data?.imdbID
        ) {
            throw new Error(
                data?.Error || "OMDb did not return this IMDb title."
            );
        }

        if (String(data.imdbID) !== String(externalId)) {
            throw new Error(
                "OMDb returned a different IMDb title."
            );
        }

        return normalizeOMDb(data);
    }

    let items = [];

    if (provider === "tvmaze" || provider === "rawg") {
        items = Array.isArray(data?.results)
            ? data.results
            : Array.isArray(data)
                ? data
                : [];
    }

    const result = items.find(item =>
        String(item.provider_id ?? item.id) === String(externalId)
    );

    if (!result) {
        console.error("External result not found:", {
            provider,
            externalId,
            query,
            response: data
        });

        throw new Error(
            `The requested title was not returned by ${provider.toUpperCase()}.`
        );
    }

    if (provider === "tvmaze") {
        return normalizeTVmaze(result);
    }

    if (provider === "rawg") {
        return normalizeRAWG(result);
    }

    throw new Error("Unsupported media provider.");
}




    function normalizeOMDb(item) {

        return {
            title: item.Title,
            original_title: item.Title,
            media_type: item.Type === "series" ? "series" : "film",
            overview: null,
            tagline: null,
            release_date: normalizeDate(item.Year),
            runtime_minutes: parseRuntime(item.Runtime),
            original_language: null,
            poster_url: item.Poster !== "N/A" ? item.Poster : null,
            backdrop_url: null,
            homepage_url: null,
            age_rating: item.Rated !== "N/A" ? item.Rated : null,
            production_status: null,
            vote_average: item.imdbRating !== "N/A"
                ? Number(item.imdbRating)
                : null,
            vote_count: item.imdbVotes !== "N/A"
                ? Number(String(item.imdbVotes).replace(/,/g, ""))
                : null,
            developer: null,
            publisher: null,
            external_genres: normalizeGenres(
                item.Genre?.split(",") || []
            )
        };

    }


    function normalizeTVmaze(item) {

        return {
            title: item.title || item.name,
            original_title: item.title || item.name,
            media_type: "series",
            overview: item.overview || item.summary || null,
            tagline: null,
            release_date: normalizeDate(
                item.release_date || item.premiered
            ),
            runtime_minutes: parseRuntime(item.runtime_minutes || item.runtime),
            original_language: item.original_language || item.language || null,
            poster_url: item.poster_url || item.image?.original || item.image?.medium || null,
            backdrop_url: null,
            homepage_url: item.homepage_url || item.officialSite || null,
            age_rating: item.age_rating || item.rating?.average || null,
            production_status: item.status || null,
            vote_average: item.rating?.average ?? null,
            vote_count: null,
            developer: null,
            publisher: null,
            external_genres: normalizeGenres(item.genres || [])
        };

    }


    function normalizeRAWG(item) {

        return {
            title: item.title || item.name,
            original_title: item.title || item.name,
            media_type: "game",
            overview: item.overview || item.description_raw || null,
            tagline: null,
            release_date: normalizeDate(
                item.release_date || item.released
            ),
            runtime_minutes: null,
            original_language: null,
            poster_url: item.poster_url || item.background_image || null,
            backdrop_url: item.background_image || null,
            homepage_url: item.website || null,
            age_rating: null,
            production_status: null,
            vote_average: item.rating ?? null,
            vote_count: item.rating_count ?? null,
            developer: Array.isArray(item.developers)
                ? item.developers.map(person => person.name).join(", ")
                : item.developers || null,
            publisher: Array.isArray(item.publishers)
                ? item.publishers.map(person => person.name).join(", ")
                : item.publishers || null,
            external_genres: normalizeGenres(item.genres || []),
            external_platforms: Array.isArray(item.platforms)
                ? item.platforms.map(platform =>
                    platform.platform?.name || platform.name
                ).filter(Boolean)
                : []
        };

    }


    /* =====================================
       CHECK WHETHER EXTERNAL TITLE EXISTS
    ===================================== */

    async function findImportedMedia() {

        const { data, error } = await db
            .from("media_external_ids")
            .select("media_id")
            .eq("provider", provider)
            .eq("external_id", externalId)
            .maybeSingle();

        if (error) throw error;

        return data?.media_id || null;

    }


    /* =====================================
       RENDER MEDIA
    ===================================== */

    function renderMedia(media) {

        document.title = `${media.title} — Meridian`;

        elements.title.textContent = media.title;

        elements.type.textContent =
            String(media.media_type || "media").toUpperCase();


        elements.tagline.textContent = media.tagline || "";
        elements.tagline.hidden = !media.tagline;


        const posterURL = safeImageURL(media.poster_url);
        const backdropURL = safeImageURL(media.backdrop_url);

        if (posterURL) {

            elements.poster.innerHTML = `
                <img
                    src="${escapeHTML(posterURL)}"
                    alt="${escapeHTML(media.title)} poster"
                >
            `;

        } else {
            elements.poster.innerHTML = "";
        }


        if (backdropURL) {

            elements.hero.style.backgroundImage =
                `url("${backdropURL.replace(/["\\]/g, "")}")`;

        } else {
            elements.hero.style.backgroundImage = "";
        }


        const metadata = [
            media.release_date
                ? addMetadata(formatDate(media.release_date))
                : "",

            media.runtime_minutes
                ? addMetadata(`${media.runtime_minutes} minutes`)
                : "",

            media.age_rating
                ? addMetadata(media.age_rating)
                : "",

            media.original_language
                ? addMetadata(media.original_language.toUpperCase())
                : ""
        ].filter(Boolean);

        elements.metadata.innerHTML = metadata.join("");


        elements.overview.textContent =
            media.overview || "No synopsis is currently available.";

        elements.homepage.innerHTML = "";

        const homepage = safeImageURL(media.homepage_url);

        if (homepage) {

            elements.homepage.innerHTML = `
                <a
                    href="${escapeHTML(homepage)}"
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    Visit official website ↗
                </a>
            `;

        }


        if (media.media_genres) {
            renderGenres(media.media_genres);
        } else {
            renderGenres(
                (media.external_genres || []).map(name => ({
                    genres: { name }
                }))
            );
        }

        if (media.media_platforms) {
            renderPlatforms(media.media_platforms);
        } else {
            renderPlatforms(
                (media.external_platforms || []).map(name => ({
                    platforms: { name }
                }))
            );
        }

        renderPeople(media.media_people || []);
        renderInformation(media);

    }


    function renderGenres(relationships) {

        const genres = relationships
            .map(item => item.genres?.name)
            .filter(Boolean);

        elements.genres.innerHTML = genres.map(genre => `
            <span class="genre-tag">
                ${escapeHTML(genre)}
            </span>
        `).join("");

    }


    function renderPlatforms(relationships) {

        const platforms = relationships
            .map(item => item.platforms?.name)
            .filter(Boolean);

        if (!platforms.length) {
            elements.platformSection.hidden = true;
            return;
        }

        elements.platformSection.hidden = false;

        elements.platforms.innerHTML = platforms.map(platform => `
            <span class="platform-tag">
                ${escapeHTML(platform)}
            </span>
        `).join("");

    }


    function renderPeople(people) {

        if (!people.length) {
            elements.peopleSection.hidden = true;
            return;
        }

        elements.peopleSection.hidden = false;

        const sorted = [...people].sort((a, b) => {
            return (a.display_order ?? 999) - (b.display_order ?? 999);
        });

        elements.people.innerHTML = sorted.map(person => {

            const role = person.role || person.department || "Contributor";

            return `
                <article class="person-card">
                    <strong>${escapeHTML(person.name)}</strong>
                    <span>${escapeHTML(role)}</span>

                    ${person.character_name ? `
                        <span>as ${escapeHTML(person.character_name)}</span>
                    ` : ""}
                </article>
            `;

        }).join("");

    }


    function renderInformation(media) {

        const information = [
            ["Media type", media.media_type],
            ["Original title", media.original_title],
            ["Release date", formatDate(media.release_date)],
            ["Production status", media.production_status],
            ["Average rating", media.vote_average != null
                ? `${media.vote_average} / 10`
                : null],
            ["Number of ratings", media.vote_count],
            ["Developer", media.developer],
            ["Publisher", media.publisher]
        ];

        elements.information.innerHTML = information
            .filter(([label, value]) =>
                value !== null &&
                value !== undefined &&
                value !== ""
            )
            .map(([label, value]) => `
                <div class="information-item">
                    <span>${escapeHTML(label)}</span>
                    <strong>${escapeHTML(value)}</strong>
                </div>
            `)
            .join("");

    }


    /* =====================================
       LOAD IMPORTED MEDIA
    ===================================== */

    async function loadMedia(id) {

        const { data, error } = await db
            .from("media")
            .select(`
                id,
                title,
                original_title,
                media_type,
                overview,
                tagline,
                release_date,
                runtime_minutes,
                original_language,
                poster_url,
                backdrop_url,
                homepage_url,
                age_rating,
                production_status,
                vote_average,
                vote_count,
                developer,
                publisher,
                media_genres (
                    genres (
                        name
                    )
                ),
                media_platforms (
                    release_date,
                    platforms (
                        name
                    )
                ),
                media_people (
                    name,
                    role,
                    department,
                    character_name,
                    display_order
                )
            `)
            .eq("id", id)
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            throw new Error(
                "This title does not exist or is not accessible."
            );
        }

        currentMedia = data;
        currentMediaId = data.id;

        renderMedia(data);

    }


    /* =====================================
       ADD TO MERIDIAN
    ===================================== */

    function createImportButton() {

        const button = document.createElement("button");

        button.id = "addToMeridian";
        button.className = "account-button";
        button.type = "button";
        button.textContent = "Add to Meridian";

        button.style.marginBottom = "20px";

        elements.libraryStatus.parentElement.insertBefore(
            button,
            elements.libraryStatus
        );

        button.addEventListener("click", importMedia);

        return button;

    }


    async function importMedia() {

        const button = document.getElementById("addToMeridian");

        if (!currentUser) {
            alert("Please sign in before adding media to Meridian.");
            return;
        }

        button.disabled = true;
        button.textContent = "Adding to Meridian...";

        try {

            const request = {
                provider,
                external_id: externalId
            };

            if (provider === "omdb") {
                request.media_type =
                    currentMedia.media_type === "series"
                        ? "series"
                        : "film";
            }

            const { data, error } = await db.functions.invoke(
                "meridian-import-media",
                {
                    body: request
                }
            );

            if (error) throw error;

            if (!data?.media_id) {
                throw new Error(
                    data?.error || "The media could not be imported."
                );
            }

            currentMediaId = Number(data.media_id);

            // Switch to the normal Meridian URL.
            window.location.replace(
                `./?id=${encodeURIComponent(currentMediaId)}`
            );

        } catch (error) {

            console.error("Media import failed:", error);

            alert(
                error.message ||
                "Could not add this title to Meridian."
            );

            button.disabled = false;
            button.textContent = "Add to Meridian";

        }

    }


    /* =====================================
       PERSONAL LIBRARY
    ===================================== */

    async function loadPersonalLibrary() {

        const { data: authData, error: authError } =
            await db.auth.getUser();

        if (authError) throw authError;

        currentUser = authData.user;

        if (!currentUser) {

            elements.signInNotice.hidden = false;
            elements.personalControls.hidden = true;

            return;

        }

        elements.signInNotice.hidden = true;
        elements.personalControls.hidden = false;


        const { data, error } = await db
            .from("user_media")
            .select(`
                      user_id,
                      media_id,
                      status,
                      review,
                      started_at,
                      completed_at,
                      updated_at
                  `)
            .eq("user_id", currentUser.id)
            .eq("media_id", currentMediaId)
            .maybeSingle();

        if (error) throw error;

        libraryEntry = data;

        if (libraryEntry) {

            elements.status.value = libraryEntry.status;

            elements.review.value =
                libraryEntry.review ?? "";

            elements.startedAt.value =
                libraryEntry.started_at ?? "";

            elements.completedAt.value =
                libraryEntry.completed_at ?? "";

            elements.libraryStatus.textContent =
                libraryEntry.status.replace("_", " ").toUpperCase();

            elements.libraryStatus.classList.add("in-library");

            elements.save.textContent = "Save changes";
            elements.remove.hidden = false;

        } else {

            elements.libraryStatus.textContent = "NOT IN LIBRARY";
            elements.libraryStatus.classList.remove("in-library");

            elements.save.textContent = "Add to my library";
            elements.remove.hidden = true;

        }

    }



async function saveToLibrary() {

    if (!currentUser) {
        throw new Error("Please sign in first.");
    }

    const payload = {
        user_id: currentUser.id,
        media_id: currentMediaId,
        status: elements.status.value,
        review: elements.review.value.trim() || null,
        started_at: elements.startedAt.value || null,
        completed_at: elements.completedAt.value || null,
        updated_at: new Date().toISOString()
    };

    const { data, error } = await db
        .from("user_media")
        .upsert(payload, {
            onConflict: "user_id,media_id"
        })
        .select()
        .single();

    if (error) throw error;

    libraryEntry = data;

    await loadPersonalLibrary();

}


    async function removeFromLibrary() {

        if (!currentUser || !libraryEntry) return;

        const confirmed = window.confirm(
            "Remove this title from your Meridian library?"
        );

        if (!confirmed) return;

        const { error } = await db
            .from("user_media")
            .delete()
            .eq("user_id", currentUser.id)
            .eq("media_id", currentMediaId);

        if (error) throw error;

        libraryEntry = null;
       
        elements.review.value = "";
        elements.startedAt.value = "";
        elements.completedAt.value = "";
        elements.status.value = "planned";

        await loadPersonalLibrary();

    }


    async function handleSave() {

        elements.save.disabled = true;
        elements.save.textContent = "Saving...";

        try {

            await saveToLibrary();

            elements.save.textContent = "Saved ✓";

        } catch (error) {

            console.error("Could not save library entry:", error);

            alert(error.message || "Could not save your changes.");

            elements.save.textContent =
                libraryEntry ? "Save changes" : "Add to my library";

        } finally {

            elements.save.disabled = false;

        }

    }


    async function handleRemove() {

        elements.remove.disabled = true;

        try {

            await removeFromLibrary();

        } catch (error) {

            console.error("Could not remove library entry:", error);

            alert(error.message || "Could not remove this title.");

        } finally {

            elements.remove.disabled = false;

        }

    }
/* =====================================
   YOUR SPECTRUM
===================================== */

const SPECTRUM = {
    width: 600,
    height: 400,
    padding: 20
};


function spectrumCoordinates(quality, enjoyment) {

    const x = SPECTRUM.padding +
        (quality / 100) *
        (SPECTRUM.width - SPECTRUM.padding * 2);

    const y = SPECTRUM.height - SPECTRUM.padding -
        (enjoyment / 100) *
        (SPECTRUM.height - SPECTRUM.padding * 2);

    return { x, y };

}


function initializeSpectrumGrid() {

    const lines = [];

    for (let i = 0; i <= 4; i++) {

        const x = 20 + i * 140;
        const y = 20 + i * 90;

        lines.push(`
            <line
                x1="${x}"
                y1="20"
                x2="${x}"
                y2="380"
                class="spectrum-grid-line"
            />
        `);

        lines.push(`
            <line
                x1="20"
                y1="${y}"
                x2="580"
                y2="${y}"
                class="spectrum-grid-line"
            />
        `);

    }

    elements.spectrumGrid.innerHTML = lines.join("");

}


function renderSpectrumPoints() {

    const points = spectrumRatings.map(rating => {

        const position = spectrumCoordinates(
            rating.quality,
            rating.enjoyment
        );

        const isCurrent =
            Number(rating.media_id) === Number(currentMediaId);

        return `
            <circle
                cx="${position.x}"
                cy="${position.y}"
                r="${isCurrent ? 9 : 6}"
                class="${isCurrent
                    ? "spectrum-point spectrum-point-current"
                    : "spectrum-point"}"
                data-rating-id="${rating.id}"
                tabindex="0"
                role="button"
                aria-label="${escapeHTML(rating.media?.title || "Rated media")}"
            >
                <title>
                    ${escapeHTML(rating.media?.title || "Rated media")}
                    | Quality: ${rating.quality}
                    | Enjoyment: ${rating.enjoyment}
                </title>
            </circle>
        `;

    });

    elements.spectrumPoints.innerHTML = points.join("");

    elements.spectrumRatingCount.textContent =
        `${spectrumRatings.length} RATINGS`;

    elements.spectrumPoints
        .querySelectorAll("[data-rating-id]")
        .forEach(point => {

            const selectPoint = () => {

                const rating = spectrumRatings.find(item =>
                    String(item.id) === point.dataset.ratingId
                );

                if (rating) {
                    selectSpectrumRating(rating);
                }

            };

            point.addEventListener("click", event => {
    event.stopPropagation();
    selectPoint();
});

            point.addEventListener("keydown", event => {

                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    selectPoint();
                }

            });

        });

}


function renderSpectrumHistory() {

    if (!spectrumRatings.length) {

        elements.spectrumHistory.innerHTML = `
            <p class="spectrum-empty">
                You haven't submitted any Spectrum ratings yet.
            </p>
        `;

        return;

    }

    elements.spectrumHistory.innerHTML = spectrumRatings
        .map(rating => {

            const isCurrent =
                Number(rating.media_id) === Number(currentMediaId);

            const title = rating.media?.title || "Unknown title";

            return `
                <button
                    type="button"
                    class="spectrum-history-item ${isCurrent ? "is-current" : ""}"
                    data-rating-id="${rating.id}"
                >

                    <span class="spectrum-history-title">
                        ${escapeHTML(title)}
                        ${isCurrent ? '<span class="spectrum-current-label">CURRENT</span>' : ""}
                    </span>

                    <span class="spectrum-history-type">
                        ${escapeHTML(rating.media?.media_type || "MEDIA")}
                    </span>

                    <span class="spectrum-history-scores">
                        Q ${rating.quality}
                        <span>·</span>
                        E ${rating.enjoyment}
                    </span>

                    <span class="spectrum-history-date">
                        ${escapeHTML(formatDate(rating.updated_at))}
                    </span>

                </button>
            `;

        }).join("");

    elements.spectrumHistory
        .querySelectorAll("[data-rating-id]")
        .forEach(button => {

            button.addEventListener("click", () => {

                const rating = spectrumRatings.find(item =>
                    String(item.id) === button.dataset.ratingId
                );

                if (rating) {
                    selectSpectrumRating(rating);
                }

            });

        });

}


function selectSpectrumRating(rating) {

    selectedSpectrumRating = rating;
    spectrumDraft = null;

    elements.spectrumPreview.innerHTML = "";

    elements.spectrumSelected.innerHTML = `

        <h3>${escapeHTML(rating.media?.title || "Unknown title")}</h3>

        <p>
            ${escapeHTML(rating.media?.media_type || "MEDIA")}
        </p>

        <div class="spectrum-selected-scores">

            <div>
                <span>QUALITY</span>
                <strong>${rating.quality}/100</strong>
            </div>

            <div>
                <span>ENJOYMENT</span>
                <strong>${rating.enjoyment}/100</strong>
            </div>

        </div>

        <p>
            Last updated ${escapeHTML(formatDate(rating.updated_at))}
        </p>

    `;

    if (Number(rating.media_id) === Number(currentMediaId)) {

        elements.spectrumQualityValue.textContent = rating.quality;
        elements.spectrumEnjoymentValue.textContent = rating.enjoyment;

        elements.spectrumSave.textContent =
    selectedSpectrumRating
        ? "Update Spectrum"
        : "Submit Spectrum";
        elements.spectrumSave.disabled = false;

        spectrumDraft = {
            quality: rating.quality,
            enjoyment: rating.enjoyment
        };

    } else {

        elements.spectrumSave.disabled = true;

        elements.spectrumFeedback.textContent =
            "Open this title to edit its rating.";

    }

    renderSpectrumPoints();

}


function renderSpectrumPreview() {

    if (!spectrumDraft) {
        elements.spectrumPreview.innerHTML = "";
        return;
    }

    const position = spectrumCoordinates(
        spectrumDraft.quality,
        spectrumDraft.enjoyment
    );

    elements.spectrumPreview.innerHTML = `

        <circle
            cx="${position.x}"
            cy="${position.y}"
            r="13"
            class="spectrum-point-preview"
        />

    `;

    elements.spectrumQualityValue.textContent =
        spectrumDraft.quality;

    elements.spectrumEnjoymentValue.textContent =
        spectrumDraft.enjoyment;

    elements.spectrumSave.disabled = false;

    elements.spectrumSave.textContent =
        selectedSpectrumRating
            ? "Update Spectrum"
            : "Submit Spectrum";

}


function handleSpectrumClick(event) {

    if (!currentUser || externalMedia || !currentMediaId) {
        return;
    }

    const svg = elements.spectrumChart;
    const rect = svg.getBoundingClientRect();

    const scaleX = SPECTRUM.width / rect.width;
    const scaleY = SPECTRUM.height / rect.height;

    const x = (event.clientX - rect.left) * scaleX;
    const y = (event.clientY - rect.top) * scaleY;

    const usableWidth =
        SPECTRUM.width - SPECTRUM.padding * 2;

    const usableHeight =
        SPECTRUM.height - SPECTRUM.padding * 2;

    const quality = Math.round(
        Math.max(0, Math.min(100,
            ((x - SPECTRUM.padding) / usableWidth) * 100
        ))
    );

    const enjoyment = Math.round(
        Math.max(0, Math.min(100,
            (1 - (y - SPECTRUM.padding) / usableHeight) * 100
        ))
    );

selectedSpectrumRating = spectrumRatings.find(rating =>
    Number(rating.media_id) === Number(currentMediaId)
) || null;
   
    spectrumDraft = { quality, enjoyment };

    elements.spectrumFeedback.textContent = "";

    renderSpectrumPreview();

}


async function loadSpectrumHistory() {

    if (!currentUser) {

        elements.spectrumSelected.innerHTML = `
            <h3>Sign in to use Your Spectrum</h3>
            <p>Your personal rating history is available to signed-in users.</p>
        `;

        elements.spectrumSave.disabled = true;

        return;

    }

    const { data: ratings, error } = await db
        .from("media_spectrum_ratings")
        .select("*")
        .eq("user_id", currentUser.id)
        .order("updated_at", { ascending: false });

    if (error) throw error;

    const mediaIds = [...new Set(
        ratings.map(rating => rating.media_id)
    )];

    let mediaRecords = [];

    if (mediaIds.length) {

        const { data, error: mediaError } = await db
            .from("media")
            .select("id, title, media_type, poster_url")
            .in("id", mediaIds);

        if (mediaError) throw mediaError;

        mediaRecords = data || [];

    }

    const mediaMap = new Map(
        mediaRecords.map(media => [
            String(media.id),
            media
        ])
    );

    spectrumRatings = ratings.map(rating => ({
        ...rating,
        media: mediaMap.get(String(rating.media_id)) || null
    }));

    renderSpectrumPoints();
    renderSpectrumHistory();

    const currentRating = spectrumRatings.find(rating =>
        Number(rating.media_id) === Number(currentMediaId)
    );

    if (currentRating) {

        selectSpectrumRating(currentRating);

    } else {

        elements.spectrumSelected.innerHTML = `
            <h3>${escapeHTML(currentMedia?.title || "Current title")}</h3>
            <p>You haven't rated this title yet. Click the spectrum to place your rating.</p>
        `;

        spectrumDraft = null;

        elements.spectrumQualityValue.textContent = "--";
        elements.spectrumEnjoymentValue.textContent = "--";

        elements.spectrumSave.textContent = "Submit Spectrum";
        elements.spectrumSave.disabled = true;

    }

}



async function saveSpectrumRating() {

    if (!currentUser || !currentMediaId || !spectrumDraft) {
        return;
    }

    elements.spectrumSave.disabled = true;
    elements.spectrumSave.textContent = "Saving...";

    try {

        const now = new Date().toISOString();

        const existingRating = spectrumRatings.find(rating =>
            Number(rating.media_id) === Number(currentMediaId)
        );

        let error;

        if (existingRating) {

            const result = await db
                .from("media_spectrum_ratings")
                .update({
                    quality: spectrumDraft.quality,
                    enjoyment: spectrumDraft.enjoyment,
                    updated_at: now
                })
                .eq("user_id", currentUser.id)
                .eq("media_id", currentMediaId);

            error = result.error;

        } else {

            const result = await db
                .from("media_spectrum_ratings")
                .insert({
                    user_id: currentUser.id,
                    media_id: currentMediaId,
                    quality: spectrumDraft.quality,
                    enjoyment: spectrumDraft.enjoyment,
                    created_at: now,
                    updated_at: now
                });

            error = result.error;

        }

        if (error) throw error;

        elements.spectrumFeedback.textContent =
            "Your Spectrum rating has been saved.";

        await loadSpectrumHistory();

    } catch (error) {

        console.error("Spectrum rating failed:", error);

        elements.spectrumFeedback.textContent =
            error.message || "Could not save your rating.";

    } finally {

    elements.spectrumSave.disabled = false;

    const hasRating = spectrumRatings.some(rating =>
        Number(rating.media_id) === Number(currentMediaId)
    );

    elements.spectrumSave.textContent =
        hasRating ? "Update Spectrum" : "Submit Spectrum";

}

}


function initializeSpectrum() {

    if (
        !elements.spectrumSection ||
        !elements.spectrumChart ||
        !elements.spectrumGrid ||
        !elements.spectrumPoints ||
        !elements.spectrumPreview ||
        !elements.spectrumSave
    ) {
        console.warn("Spectrum elements are missing from the HTML.");
        return;
    }

    initializeSpectrumGrid();

    elements.spectrumChart.addEventListener(
        "click",
        handleSpectrumClick
    );

    elements.spectrumSave.addEventListener(
        "click",
        saveSpectrumRating
    );

}

    /* =====================================
       INITIALIZATION
    ===================================== */

    async function initialize() {

        if (!db) {
            showError("Supabase could not initialize.");
            return;
        }

        try {

            // CASE 1: Existing internal Meridian ID.

            if (mediaId) {

                if (!/^\d+$/.test(mediaId)) {
                    throw new Error("The media ID is invalid.");
                }

                await loadMedia(Number(mediaId));

                externalMedia = false;

            }

            // CASE 2: External provider URL.

            else if (provider && externalId) {

                if (!SEARCH_FUNCTIONS[provider]) {
                    throw new Error("Unsupported media provider.");
                }

                externalMedia = true;

                // Check whether this provider title is already imported.
                const importedId = await findImportedMedia();

                if (importedId) {

                    await loadMedia(importedId);

                    externalMedia = false;

                } else {

                    currentMedia = await fetchExternalMedia();

                    renderMedia(currentMedia);

                    // Personal tracking requires a Meridian media record.
                    elements.personalControls.hidden = true;
                    elements.remove.hidden = true;

                    const { data: authData, error: authError } =
                        await db.auth.getUser();

                    if (authError) throw authError;

                    currentUser = authData.user;

                    if (currentUser) {

                        elements.signInNotice.hidden = true;

                        createImportButton();

                    } else {

                        elements.signInNotice.hidden = false;

                        elements.signInNotice.textContent =
                            "Sign in to add this title to Meridian.";

                    }

                    elements.libraryStatus.textContent =
                        "NOT YET CATALOGUED";

                }

            } else {

                throw new Error(
                    "The media URL needs either an internal ID or a provider and external ID."
                );

            }


            // Only imported titles have personal library entries.
if (!externalMedia) {
    await loadPersonalLibrary();

    initializeSpectrum();

    await loadSpectrumHistory();
}

            elements.loading.hidden = true;
            elements.error.hidden = true;
            elements.content.hidden = false;

        } catch (error) {

            console.error("Media page failed:", error);

            showError(error.message || "Could not load this title.");

        }

    }


    if (elements.save) {
        elements.save.addEventListener("click", handleSave);
    }

    if (elements.remove) {
        elements.remove.addEventListener("click", handleRemove);
    }

    initialize();

    console.log("Meridian Media Engine initialized.");

});
