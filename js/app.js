/* =========================================
   THE MERIDIAN PROJECT
   APPLICATION ENTRY POINT
========================================= */

document.addEventListener("DOMContentLoaded", async () => {
    console.log("Meridian initialized.");

    const accountLink = document.querySelector(".account-button");
    const supabase = window.meridianSupabase;

    if (!accountLink || !supabase) return;

    const baseUrl = `${window.location.origin}/meridian/`;

    async function updateAccountLink(session) {
        if (!session?.user) {
            accountLink.href = `${baseUrl}auth/login/`;
            accountLink.textContent = "Sign in";
            accountLink.removeAttribute("aria-label");
            return;
        }

        accountLink.href = `${baseUrl}my/`;
        accountLink.textContent = "My Meridian";
        accountLink.setAttribute("aria-label", "Open My Meridian dashboard");
    }

    const { data: { session } } = await supabase.auth.getSession();
    await updateAccountLink(session);

    supabase.auth.onAuthStateChange((_event, nextSession) => {
        updateAccountLink(nextSession);
    });
});
