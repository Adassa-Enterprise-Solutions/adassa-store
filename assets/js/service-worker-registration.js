/**
 * ADASSA STORE
 * Service Worker Registration
 */

if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register(
        "/service-worker.js",
        {
            updateViaCache: "none"
        }
    )
        .then(registration => {
            console.log("PWA: Service Worker registered");

            registration.update().catch(error => {
                console.warn("PWA: Service Worker update check failed", error);
            });
        })
        .catch(error => {
            console.error("PWA: registration failed", error);
        });
}
