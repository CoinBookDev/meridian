
/* =========================================
   MERIDIAN
   MEDIA DETAIL ENGINE
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    const db = window.meridianSupabase;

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
        rating: document.getElementById("personalRating"),
        review: document.getElementById("personalReview"),
        startedAt: document.getElementById("startedAt"),
        completedAt: document.getElementById("completedAt"),

        save: document.getElementById("saveMedia"),
        remove: document.getElementById("removeMedia"),

        information: document.getElementById("informationGrid"),
        platformSection: document.getElementById("platformSection"),
        platforms: document.getElementById("mediaPlatforms"),
        peopleSection: document.getElementById("peopleSection"),
        people: document.getElementById("mediaPeople")
    };


    const mediaId = new URLSearchParams(
        window.location.search
    ).get("id");


    let currentMedia = null;
    let currentUser = null;
    let libraryEntry = null;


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

        elements.loading.hidden = true;
        elements.content.hidden = true;
        elements.error.hidden = false;

        elements.errorMessage.textContent = message;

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

        const date = new Date(value + "T00:00:00");

        if (Number.isNaN(date.getTime())) {
            return value;
        }

        return date.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric"
        });

    }


    function addMetadata(label, value) {

        if (!value) return "";

        return `
            <span class="metadata-item">
                ${escapeHTML(value)}
            </span>
        `;

    }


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

        }


        if (backdropURL) {

            elements.hero.style.backgroundImage =
                `url("${backdropURL.replace(/["\\]/g, "")}")`;

        }


        const metadata = [
            media.release_date
                ? addMetadata("Release", formatDate(media.release_date))
                : "",

            media.runtime_minutes
                ? addMetadata(
                    "Runtime",
                    `${media.runtime_minutes} minutes`
                )
                : "",

            media.age_rating
                ? addMetadata("Age rating", media.age_rating)
                : "",

            media.original_language
                ? addMetadata(
                    "Language",
                    media.original_language.toUpperCase()
                )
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


        renderGenres(media.media_genres || []);
        renderPlatforms(media.media_platforms || []);
        renderPeople(media.media_people || []);

        renderInformation(media);

    }


    function renderGenres(relationships) {

        const genres = relationships
            .map(item => item.genres?.name)
            .filter(Boolean);

        if (!genres.length) {
            elements.genres.innerHTML = "";
            return;
        }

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

        if (!platforms.length) return;

        elements.platformSection.hidden = false;

        elements.platforms.innerHTML = platforms.map(platform => `
            <span class="platform-tag">
                ${escapeHTML(platform)}
            </span>
        `).join("");

    }


    function renderPeople(people) {

        if (!people.length) return;

        elements.peopleSection.hidden = false;

        const sorted = [...people].sort((a, b) => {
            return (a.display_order ?? 999) - (b.display_order ?? 999);
        });

        elements.people.innerHTML = sorted.map(person => {

            const role = person.role || person.department || "Contributor";

            return `
                <article class="person-card">

                    <strong>
                        ${escapeHTML(person.name)}
                    </strong>

                    <span>
                        ${escapeHTML(role)}
                    </span>

                    ${person.character_name ? `
                        <span>
                            as ${escapeHTML(person.character_name)}
                        </span>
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
            .filter(([label, value]) => value !== null && value !== undefined && value !== "")
            .map(([label, value]) => `
                <div class="information-item">
                    <span>${escapeHTML(label)}</span>
                    <strong>${escapeHTML(value)}</strong>
                </div>
            `)
            .join("");

    }


    async function loadMedia() {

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
            .eq("id", mediaId)
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            throw new Error(
                "This title does not exist or is not accessible."
            );
        }

        currentMedia = data;

        renderMedia(data);

    }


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
            .select("*")
            .eq("user_id", currentUser.id)
            .eq("media_id", mediaId)
            .maybeSingle();

        if (error) throw error;

        libraryEntry = data;

        if (libraryEntry) {

            elements.status.value = libraryEntry.status;
            elements.rating.value =
                libraryEntry.personal_rating ?? "";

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

        const ratingValue = elements.rating.value.trim();

        const rating = ratingValue === ""
            ? null
            : Number(ratingValue);

        if (
            rating !== null &&
            (
                !Number.isFinite(rating) ||
                rating < 0 ||
                rating > 10 ||
                rating * 2 !== Math.round(rating * 2)
            )
        ) {
            throw new Error(
                "Enter a rating between 0 and 10 in increments of 0.5."
            );
        }


        const payload = {
            user_id: currentUser.id,
            media_id: Number(mediaId),

            status: elements.status.value,

            personal_rating: rating,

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
            .eq("media_id", mediaId);

        if (error) throw error;

        libraryEntry = null;

        elements.rating.value = "";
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


    async function initialize() {

        if (!db) {
            showError("Supabase could not initialize.");
            return;
        }

        if (!mediaId || !/^\d+$/.test(mediaId)) {
            showError("The media URL is missing a valid ID.");
            return;
        }

        try {

            await loadMedia();
            await loadPersonalLibrary();

            elements.loading.hidden = true;
            elements.error.hidden = true;
            elements.content.hidden = false;

        } catch (error) {

            console.error("Media page failed:", error);

            showError(error.message || "Could not load this title.");

        }

    }


    elements.save.addEventListener("click", handleSave);
    elements.remove.addEventListener("click", handleRemove);

    initialize();

    console.log("Meridian Media Engine initialized.");

});
