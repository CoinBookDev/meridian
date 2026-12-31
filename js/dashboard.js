
/* =========================================
   THE MERIDIAN PROJECT
   MY MERIDIAN DASHBOARD
========================================= */

(() => {

    const supabase = window.meridianSupabase;

    const loading = document.getElementById("dashboardLoading");
    const errorPanel = document.getElementById("dashboardError");
    const errorMessage = document.getElementById("dashboardErrorMessage");
    const content = document.getElementById("dashboardContent");


    /* =========================================
       GENERAL HELPERS
    ========================================= */

    function setText(id, value) {
        const element = document.getElementById(id);

        if (element) {
            element.textContent = value;
        }
    }


    function showError(message) {
        loading.hidden = true;
        content.hidden = true;
        errorPanel.hidden = false;

        errorMessage.textContent = message;
    }


    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
    }


    function getInitials(name) {
        return String(name || "Meridian Member")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(part => part[0] || "")
            .join("")
            .toUpperCase() || "M";
    }


    function formatMemberDate(value) {
        if (!value) return "Member since —";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Member since —";
        }

        return `Member since ${date.toLocaleDateString(undefined, {
            month: "long",
            year: "numeric"
        })}`;
    }


    /* =========================================
       PROFILE
    ========================================= */

    async function loadProfile(user) {

        const { data, error } = await supabase
            .from("profiles")
            .select(`
                username,
                display_name,
                avatar_url,
                created_at
            `)
            .eq("id", user.id)
            .maybeSingle();

        if (error) {
            throw new Error(
                `Could not load your profile: ${error.message}`
            );
        }

        const metadata = user.user_metadata || {};

        const username =
            data?.username ||
            metadata.username ||
            user.email?.split("@")[0] ||
            "member";

        const displayName =
            data?.display_name ||
            metadata.display_name ||
            username;

        setText("profileDisplayName", displayName);
        setText("profileUsername", `@${username}`);
        setText("avatarInitials", getInitials(displayName));

        setText(
            "memberSince",
            formatMemberDate(data?.created_at || user.created_at)
        );

        setText(
            "welcomeMessage",
            `Welcome back, ${displayName}. Here's your Meridian.`
        );

        if (data?.avatar_url) {
            document.getElementById("profileAvatar").innerHTML =
                `<img src="${escapeHTML(data.avatar_url)}" alt="">`;
        }

        document.getElementById("publicProfileLink").href =
            `../profile/?username=${encodeURIComponent(username)}`;
    }


    /* =========================================
       LIBRARY DATA
    ========================================= */

    async function loadLibrary(user) {

        const { data, error } = await supabase
            .from("user_media")
            .select(`
                id,
                media_id,
                status,
                personal_rating,
                review,
                updated_at,
                created_at
            `)
            .eq("user_id", user.id)
            .order("updated_at", {
                ascending: false
            })
            .limit(100);

        if (error) {
            console.warn(
                "Meridian library data unavailable:",
                error.message
            );

            return {
                rows: [],
                available: false
            };
        }

        const rows = data || [];

        if (!rows.length) {
            return {
                rows: [],
                available: true
            };
        }

        /*
         * Fetch media separately.
         * This avoids depending on a particular PostgREST
         * relationship alias.
         */

        const mediaIds = [...new Set(
            rows.map(row => row.media_id)
        )];

        const { data: mediaData, error: mediaError } = await supabase
            .from("media")
            .select(`
                id,
                title,
                media_type,
                poster_url,
                release_date
            `)
            .in("id", mediaIds);

        if (mediaError) {
            console.warn("Could not retrieve media details:", mediaError.message);
        }

        const mediaMap = new Map(
            (mediaData || []).map(media => [media.id, media])
        );

        rows.forEach(row => {
            row.media = mediaMap.get(row.media_id) || null;
        });

        return {
            rows,
            available: true
        };
    }


    /* =========================================
       STATISTICS
    ========================================= */

    function renderStatistics(rows, available) {

        if (!available) {
            [
                "statFilms",
                "statSeries",
                "statGames",
                "statRatings",
                "statWatchlist",
                "statLibrary"
            ].forEach(id => setText(id, "—"));

            return;
        }

        const completed = rows.filter(
            row => row.status === "completed"
        );

        const countCompleted = type => completed.filter(
            row => row.media?.media_type === type
        ).length;

        const ratings = rows.filter(
            row => row.personal_rating !== null &&
                   row.personal_rating !== undefined
        ).length;

        const planned = rows.filter(
            row => row.status === "planned"
        ).length;

        setText("statFilms", countCompleted("film"));
        setText("statSeries", countCompleted("series"));
        setText("statGames", countCompleted("game"));

        setText("statRatings", ratings);
        setText("statWatchlist", planned);
        setText("statLibrary", rows.length);
    }


    /* =========================================
       RECENT ACTIVITY
    ========================================= */

    function renderActivity(rows, available) {

        const container = document.getElementById("recentActivity");

        if (!available) {
            container.innerHTML = `
                <div class="empty-state">
                    Your library data isn't available yet.
                    Check that the user_media migration has been run.
                </div>
            `;

            return;
        }

        if (!rows.length) {
            container.innerHTML = `
                <div class="empty-state">
                    Nothing here yet. Add a film, series or game
                    to your library and your activity will appear here.
                </div>
            `;

            return;
        }

        container.innerHTML = rows.slice(0, 5).map(row => {

            const title = escapeHTML(
                row.media?.title || "Untitled media"
            );

            const status = escapeHTML(
                String(row.status || "updated").replaceAll("_", " ")
            );

            const date = row.updated_at
                ? new Date(row.updated_at).toLocaleDateString()
                : "";

            return `
                <div class="activity-item">

                    <div>
                        <div class="activity-title">${title}</div>
                        <div class="activity-meta">${date}</div>
                    </div>

                    <span class="activity-status">
                        ${status}
                    </span>

                </div>
            `;

        }).join("");
    }


    /* =========================================
       FAVOURITES PYRAMID
    ========================================= */

    async function renderFavourites(user) {

        const { data, error } = await supabase
            .from("user_favourite_media")
            .select("position, media_id")
            .eq("user_id", user.id)
            .order("position", {
                ascending: true
            });

        if (error) {

            console.warn(
                "Favourite films table unavailable:",
                error.message
            );

            setText(
                "pyramidNote",
                "Run the favourites database migration to save your six films."
            );

            return;
        }

        const favourites = data || [];

        if (!favourites.length) return;

        const mediaIds = favourites.map(item => item.media_id);

        const { data: mediaData, error: mediaError } = await supabase
            .from("media")
            .select("id, title, poster_url, media_type")
            .in("id", mediaIds);

        if (mediaError) {
            console.warn("Could not load favourite films:", mediaError.message);
            return;
        }

        const mediaMap = new Map(
            (mediaData || []).map(media => [media.id, media])
        );

        document.querySelectorAll(".favourite-slot").forEach(slot => {

            const position = Number(slot.dataset.position);

            const favourite = favourites.find(
                item => item.position === position
            );

            const film = favourite
                ? mediaMap.get(favourite.media_id)
                : null;

            if (!film || film.media_type !== "film") return;

            slot.classList.add("has-film");

            slot.innerHTML = `
                <span class="slot-number">
                    ${String(position).padStart(2, "0")}
                </span>

                <span class="favourite-title">
                    ${escapeHTML(film.title)}
                </span>

                <span class="slot-label">
                    YOUR FAVOURITE
                </span>
            `;

            if (film.poster_url) {
                slot.style.backgroundImage =
                    `linear-gradient(
                        180deg,
                        rgba(0,0,0,.08),
                        rgba(0,0,0,.8)
                    ), url("${String(film.poster_url).replace(/["\\]/g, "")}")`;
            }

            slot.title = film.title;

        });

        setText(
            "pyramidNote",
            "Your current six-film ranking."
        );
    }


    /* =========================================
       INITIALISATION
    ========================================= */

    async function initialiseDashboard() {

        if (!supabase) {
            showError(
                "Supabase could not be found. Check that supabase.js loads before dashboard.js."
            );

            return;
        }

        const {
            data: { session },
            error
        } = await supabase.auth.getSession();

        if (error) {
            showError("We couldn't verify your session. Please sign in again.");
            return;
        }

        if (!session?.user) {
            window.location.replace("../auth/login/");
            return;
        }

        try {

            await loadProfile(session.user);

            const library = await loadLibrary(session.user);

            renderStatistics(
                library.rows,
                library.available
            );

            renderActivity(
                library.rows,
                library.available
            );

            await renderFavourites(session.user);

            loading.hidden = true;
            content.hidden = false;

        } catch (error) {

            console.error(error);

            showError(
                error.message ||
                "Something went wrong while loading your dashboard."
            );
        }
    }


    initialiseDashboard();

    supabase?.auth.onAuthStateChange(event => {

        if (event === "SIGNED_OUT") {
            window.location.replace("../auth/login/");
        }

    });

})();

/* Ensure hidden dashboard panels stay hidden.
   This overrides display declarations on their classes. */

[hidden] {
    display: none !important;
}
