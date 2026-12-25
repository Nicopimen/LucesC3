"use strict";

// La instalación y la caché no necesitan acceder al dispositivo BLE.
(() => {
    const button = document.getElementById("installApp");
    const status = document.getElementById("offlineStatus");
    const standalone = window.matchMedia?.("(display-mode: standalone)");
    let invitation = null;

    window.addEventListener("beforeinstallprompt", (event) => {
        if (standalone?.matches) return;
        event.preventDefault();
        invitation = event;
        button.hidden = false;
    });

    button.addEventListener("click", async () => {
        if (!invitation) return;
        const request = invitation;
        invitation = null;
        button.hidden = true;
        try {
            await request.prompt();
            await request.userChoice;
        } catch {
            status.textContent = "Usá la opción Instalar del menú del navegador.";
        }
    });

    window.addEventListener("appinstalled", () => {
        invitation = null;
        button.hidden = true;
    });

    async function prepareOffline() {
        if (!("serviceWorker" in navigator) || !window.isSecureContext) {
            status.textContent = "Modo sin Internet no disponible en este navegador.";
            return;
        }

        status.textContent = "Guardando la aplicación en este dispositivo…";
        try {
            const registration = await navigator.serviceWorker.register("./sw.js", {
                scope: "./",
                updateViaCache: "none"
            });

            function watch(worker) {
                if (!worker) return;
                worker.addEventListener("statechange", () => {
                    if (worker.state === "redundant" && !registration.active) {
                        status.textContent = "No se pudo guardar la app. Recargá con Internet.";
                    }
                    if (worker.state === "installed" && registration.active) {
                        status.textContent = "Actualización lista. Cerrá todas las ventanas de LucesC3 y volvé a abrirla.";
                    }
                });
            }

            watch(registration.installing);
            registration.addEventListener("updatefound", () => watch(registration.installing));
            await navigator.serviceWorker.ready;
            status.textContent = registration.waiting
                ? "Actualización lista. Cerrá todas las ventanas de LucesC3 y volvé a abrirla."
                : "LucesC3 v5 · Lista para usar sin Internet";
        } catch {
            status.textContent = "No se pudo guardar la app. Recargá con Internet.";
        }
    }

    prepareOffline();
})();
