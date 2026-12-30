/* =========================================
   MERIDIAN AUTHENTICATION
========================================= */

document.addEventListener("DOMContentLoaded", () => {
    const supabase = window.meridianSupabase;
    const page = document.body.dataset.authPage;
    const notice = document.getElementById("authNotice");

    if (!supabase) {
        showNotice("The account service could not be initialized. Check the Supabase client script.", "error");
        return;
    }

    const BASE_URL = `${window.location.origin}/meridian/`;

    function showNotice(message, state = "info") {
        if (!notice) return;
        notice.textContent = message;
        notice.dataset.state = state;
        notice.hidden = false;
    }

    function setLoading(button, loading, label) {
        if (!button) return;
        if (!button.dataset.originalLabel) {
            button.dataset.originalLabel = button.innerHTML;
        }
        button.disabled = loading;
        button.innerHTML = loading ? "Please wait…" : (label || button.dataset.originalLabel);
    }

    function friendlyError(error) {
        const message = error?.message || "Something went wrong. Please try again.";
        if (/already registered|already been registered/i.test(message)) {
            return "An account with this email address already exists. Try signing in instead.";
        }
        if (/invalid login credentials/i.test(message)) {
            return "The email address or password is incorrect.";
        }
        if (/username/i.test(message) && /duplicate|unique/i.test(message)) {
            return "That username is already taken. Please choose another one.";
        }
        return message;
    }

    async function redirectIfSignedIn() {
        const { data } = await supabase.auth.getSession();
        if (data.session && page !== "reset") {
            window.location.replace(`${BASE_URL}my/`);
        }
    }

    redirectIfSignedIn();

    if (page === "login") {
        const form = document.getElementById("loginForm");
        const button = document.getElementById("authSubmit");

        const params = new URLSearchParams(window.location.search);
        if (params.get("verified") === "1") {
            showNotice("Your email has been confirmed. You can now sign in.", "success");
        }

        form?.addEventListener("submit", async (event) => {
            event.preventDefault();
            const email = form.email.value.trim();
            const password = form.password.value;

            setLoading(button, true);
            const { error } = await supabase.auth.signInWithPassword({ email, password });
            setLoading(button, false);

            if (error) {
                showNotice(friendlyError(error), "error");
                return;
            }

            window.location.replace(`${BASE_URL}my/`);
        });
    }

    if (page === "register") {
        const form = document.getElementById("registerForm");
        const button = document.getElementById("authSubmit");

        form?.addEventListener("submit", async (event) => {
            event.preventDefault();

            const username = form.username.value.trim();
            const displayName = form.displayName.value.trim() || username;
            const email = form.email.value.trim();
            const password = form.password.value;

            if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
                showNotice("Your username must be 3–20 characters and contain only letters, numbers or underscores.", "error");
                return;
            }

            if (password.length < 8) {
                showNotice("Your password must contain at least 8 characters.", "error");
                return;
            }

            setLoading(button, true);

            // Friendly pre-check. The database's unique index remains the
            // authoritative protection against duplicate usernames.
            const { data: existing, error: lookupError } = await supabase
                .from("profiles")
                .select("id")
                .ilike("username", username)
                .limit(1);

            if (lookupError) {
                setLoading(button, false);
                showNotice("We couldn't check username availability. Please try again.", "error");
                return;
            }

            if (existing?.length) {
                setLoading(button, false);
                showNotice("That username is already taken. Please choose another one.", "error");
                return;
            }

            const { data, error } = await supabase.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        username,
                        display_name: displayName
                    },
                    emailRedirectTo: `${BASE_URL}auth/login/?verified=1`
                }
            });

            setLoading(button, false);

            if (error) {
                showNotice(friendlyError(error), "error");
                return;
            }

            if (data.session) {
                window.location.replace(`${BASE_URL}my/`);
                return;
            }

            form.reset();
            showNotice("Your account has been created. Check your email for the confirmation link, then sign in to Meridian.", "success");
        });
    }

    if (page === "reset") {
        const requestForm = document.getElementById("resetRequestForm");
        const passwordForm = document.getElementById("newPasswordForm");
        const requestButton = document.getElementById("resetRequestSubmit");

        requestForm?.addEventListener("submit", async (event) => {
            event.preventDefault();
            const email = requestForm.email.value.trim();

            setLoading(requestButton, true);
            const { error } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: `${BASE_URL}auth/reset-password/`
            });
            setLoading(requestButton, false);

            if (error) {
                showNotice(friendlyError(error), "error");
                return;
            }

            showNotice("If an account exists for that email, a password recovery link will arrive shortly.", "success");
        });

        supabase.auth.onAuthStateChange((event) => {
            if (event === "PASSWORD_RECOVERY") {
                requestForm.hidden = true;
                passwordForm.hidden = false;
                showNotice("Choose a new password for your Meridian account.", "info");
            }
        });

        passwordForm?.addEventListener("submit", async (event) => {
            event.preventDefault();
            const password = passwordForm.newPassword.value;

            if (password.length < 8) {
                showNotice("Your password must contain at least 8 characters.", "error");
                return;
            }

            const { error } = await supabase.auth.updateUser({ password });

            if (error) {
                showNotice(friendlyError(error), "error");
                return;
            }

            await supabase.auth.signOut();
            window.location.replace(`${BASE_URL}auth/login/?password=updated`);
        });

        const params = new URLSearchParams(window.location.search);
        if (params.get("error_description")) {
            showNotice("That recovery link is invalid or has expired. Request a new one.", "error");
        }
        if (params.get("password") === "updated") {
            showNotice("Your password has been updated. You can now sign in.", "success");
        }
    }
});
