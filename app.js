"use strict";

// Acceso al DOM e iconos
const $ = (id) => document.getElementById(id);
const all = (selector) => [...document.querySelectorAll(selector)];
const icons = {
    sun: "M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2 M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0",
    ble: "M5 6l13 12-6 5V1l6 5L5 18",
    power: "M12 2v10M6 5a9 9 0 1 0 12 0",
    grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    wave: "M2 10v4m4-8v12m4-16v20m4-14v8m4-11v14m4-9v4",
    chip: "M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3",
    rgb: "M12 13a5.5 5.5 0 1 0-.01 0M8 21a5.5 5.5 0 1 0-.01 0M16 21a5.5 5.5 0 1 0-.01 0",
    tune: "M3 7h5m4 0h9M3 17h10m4 0h4M8 4h4v6H8zM13 14h4v6h-4z",
};

function icon(key) {
    return (
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
        icons[key] +
        '"/></svg>'
    );
}
for (const el of all("button,h2,.logo"))
    el.innerHTML = el.innerHTML.replace(/@(\w+)/g, (_, key) => icon(key));

// Creación de los controles a partir de la plantilla HTML
const channels = [1, 2],
    bands = [1, 2, 3, 4, 5];
for (const n of channels) {
    const markup = $("lampTemplate").innerHTML.replaceAll("{{canal}}", String(n));
    $("lamps").insertAdjacentHTML("beforeend", markup);
}
const colors = [
    "#ff525e",
    "#ff982e",
    "#ffdf65",
    "#4be48a",
    "#35dbe4",
    "#5389ff",
    "#ac73ff",
    "#ff69bf",
    "#ffffff",
];
for (const color of colors) {
    $("picker").insertAdjacentHTML(
        "beforebegin",
        '<button aria-label="' +
            color +
            '" style="--color:' +
            color +
            '" data-color="' +
            color +
            '"></button>',
    );
}
for (const i of bands) {
    $("leds").insertAdjacentHTML("beforeend", "<i></i>");
    $("meters").insertAdjacentHTML("beforeend", "<div><i></i>B" + i + "</div>");
    $("plates").insertAdjacentHTML(
        "beforeend",
        '<button data-send="placa ' + i + '">' + i + "</button>",
    );
}

// Modos y estado inicial de demostración
const musical = ["audio", "ritmo", "onda"],
    modes = ["fijo", ...musical];
const initial = () => ({
    nombre: "LucesC3-ABC123",
    seq: 0,
    res: "inicio",
    drop: 0,
    ms: 0,
    notify: 1000,
    modo: "ritmo",
    brillo: 180,
    placa: 0,
    color: "auto",
    rgb: [0, 0, 0],
    led: [180, 130, 200, 90, 45],
    mic: 1,
    monitor: 0,
    rms: 43500,
    hz: 94,
    sens: 0.5,
    umbral: 120,
    puerta: "abierta",
    filtro: 50,
    ruido: "espera",
    eventos: 0,
    zero: 1,
    dt: 10000,
    ancho: 1230,
    t1: ["fase", 7500, "unico", 45, 93],
    t2: ["fase", 4000, "tren", 45, 93],
});
let s = initial(),
    session = null,
    busy = false,
    connecting = false,
    pendingOff = false,
    timer;
let last = [0, 50, 50],
    chosen = "#ff982e",
    brightness = 150,
    audioColor = null;

// Actualización de la interfaz
const txt = (id, text) => ($(id).textContent = text);

function notice(message) {
    clearTimeout(timer);
    txt("notice", message);
    $("notice").hidden = false;
    timer = setTimeout(() => ($("notice").hidden = true), 5600);
}

function record(line) {
    txt(
        "log",
        (new Date().toLocaleTimeString() + "  " + line + "\n" + $("log").textContent).slice(
            0,
            4000,
        ),
    );
}

function toggle(id, on) {
    $(id).classList.toggle("active", !!on);
    $(id).setAttribute("aria-pressed", !!on);
}

function select(id, index) {
    [...$(id).children].forEach((b, i) => {
        b.classList.toggle("active", i === index);
        b.setAttribute("aria-pressed", i === index);
    });
}

function slide(input, value) {
    input.value = value;
    input.style.setProperty("--v", (input.value / input.max) * 100 + "%");
}

function number(n, value) {
    $("number" + n).innerHTML = Number(value).toLocaleString("es-AR") + "<span>%</span>";
    $("lamp" + n).style.setProperty("--glow", value * 0.004);
    $("glassGroup" + n).style.opacity = value ? 0.55 + value * 0.0045 : 0.17;
}

function meters() {
    all("#meters i").forEach((el, i) => {
        el.style.setProperty("--v", (s.led[i] / 255) * 100 + "%");
        el.title = s.led[i] + " / 255";
        const led = $("leds").children[i];
        led.style.color = s.color === "auto" ? colors[[0, 1, 3, 4, 6][i]] : hex(s.rgb);
        const power = musical.includes(s.modo)
            ? s.led[i] / 255
            : s.modo === "placa"
              ? Number(i + 1 === s.placa)
              : 1;
        led.style.opacity = 0.13 + (0.87 * power * s.brillo) / 255;
    });
    txt("rms", s.rms.toLocaleString("es-AR"));
    txt("hz", s.hz + " Hz");
    txt("gate", s.puerta);
    txt("sound", s.rms + " RMS · " + s.hz + " Hz · Puerta " + s.puerta);
    txt("noise", s.ruido + " · " + s.eventos + " eventos");
}
const hex = (rgb) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
const rgb = (color) =>
    color
        .slice(1)
        .match(/../g)
        .map((v) => parseInt(v, 16));

function fields(cmd, ...values) {
    const f = document.querySelector('[data-cmd="' + cmd + '"]');
    if (!f.dataset.dirty) values.forEach((v, i) => (f.elements[i].value = v));
}

// El firmware informa la consigna de fase en centésimas de porcentaje.
// Invertimos EscalaFase para que el control muestre el brillo de usuario.
function userLevel([mode, value, , min, max]) {
    if (!value) return 0;
    if (mode === "rafaga") return Math.round(value / 100);
    const level = 1 + Math.round(((value - 100 * min) * 99) / (100 * (max - min)));
    return Math.max(1, Math.min(100, level));
}

function triacCommand(channel, level, mode) {
    return mode === "rafaga" ? `t ${channel} r ${level}` : `brillo ${channel} ${level}`;
}

let pendingColor = null;

function previewColor(color) {
    $("previewHex").style.setProperty("--sample", color);
    txt("previewHex", color.toUpperCase());
}

// El nombre leído por GATT tiene prioridad sobre el que recuerda el navegador.
let savingName = false;

function boardName() {
    return s.nombre || session?.device?.name || "LucesC3";
}

function showBoard() {
    const name = boardName();
    const supported = typeof s.nombre === "string" && name.startsWith("LucesC3-");
    txt("boardName", name);
    txt("editName", supported ? "Editar nombre" : "Solo lectura");
    $("boardEditor").inert = connecting || savingName;
    $("nameForm").hidden = $("aliasHelp").hidden = $("factoryName").parentElement.hidden = !supported;
    if (!$("nameForm").dataset.dirty) {
        const alias = supported ? name.slice(8) : "";
        if ($("alias").value !== alias) $("alias").value = alias;
        txt("aliasCount", alias.length + " / 13");
        txt("aliasStatus", !supported ? "La placa no informa el nombre. Se requiere firmware v13."
            : session ? "Se guarda en la placa y se conserva al reiniciar."
                      : "Modo demo. Los cambios son simulados.");
    }
}

function render() {
    showBoard();
    for (const n of channels) {
        const [type, val, pulse, min, max] = s["t" + n];
        const level = userLevel(s["t" + n]);
        if (val) last[n] = level;
        txt(
            "output" + n,
            type === "fase"
                ? "Fase solicitada · " + (val / 100).toLocaleString("es-AR") + " %"
                : "Ciclos activos · " + level + " %",
        );
        const form = document.querySelector('[data-cmd="brillo ' + n + '"]');
        form.hidden = type !== "fase";
        fields("brillo " + n, level);
        toggle("toggle" + n, val);
        const el = $("value" + n);
        if (!el.dataset.drag) {
            slide(el, level);
            number(n, level);
        }
        select("type" + n, type === "fase" ? 0 : 1);
        $("pulse" + n).value = pulse;
        fields("rango " + n, min, max);
    }
    const music = musical.includes(s.modo);
    if (s.modo === "fijo" || s.color === "comun") chosen = hex(s.rgb);
    if (s.brillo && s.modo !== "placa") brightness = s.brillo;
    toggle("rgbSwitch", s.modo !== "off");
    select("modes", modes.indexOf(s.modo));
    select("plates", s.placa - 1);
    if (!$("level").dataset.drag) {
        slide($("level"), s.brillo);
        txt("levelText", s.brillo + " / 255");
    }
    $("level").disabled = s.modo === "placa";
    $("auto").disabled = !music;
    txt("auto", s.color === "auto" ? "✓ Automático" : "Automático");
    txt(
        "colorText",
        s.modo === "placa"
            ? "Prueba LED " + s.placa
            : s.color === "auto"
              ? "Color por banda"
              : s.modo === "off"
                ? "RGB apagado"
                : chosen.toUpperCase(),
    );
    // La lectura periódica no debe reemplazar una selección en curso.
    if (pendingColor === null) {
        $("picker").value = chosen;
        previewColor(chosen);
    }
    all("[data-color]").forEach((b) =>
        b.classList.toggle(
            "active",
            s.color !== "auto" && s.modo !== "off" && b.dataset.color === chosen,
        ),
    );
    txt("mic", s.mic ? "● I²S activo" : "I²S inactivo");
    $("mic").style.color = s.mic ? "var(--mint)" : "salmon";
    txt(
        "zero",
        s.zero
            ? "● ZERO sincronizado · " + (s.dt / 1000).toFixed(2) + " ms"
            : "● Sin sincronismo ZERO",
    );
    $("zero").style.color = s.zero ? "var(--mint)" : "salmon";
    fields("sens", s.sens);
    fields("umbral", s.umbral);
    fields("notify", s.notify);
    txt("filter", s.filtro ? "Filtro " + s.filtro + " Hz · ON" : "Filtro · OFF");
    txt("detect", s.ruido === "off" ? "Activar detector" : "Desactivar detector");
    txt("monitor", s.monitor ? "Monitor USB · ON" : "Monitor USB · OFF");
    txt(
        "diag",
        "ZERO " +
            (s.zero ? "OK" : "sin señal") +
            " · Semiciclo " +
            s.dt +
            " µs · Pulso " +
            s.ancho +
            " µs · Inicio hace " +
            Math.floor(s.ms / 1000) +
            " s · Órdenes " +
            s.seq +
            " · Descartes " +
            s.drop +
            " · Resultado " +
            s.res,
    );
    txt("raw", JSON.stringify(s, null, 2));
    meters();
}

// Transporte GATT. Una sola operación en vuelo por conexión.
const uuid = (i) => "8ade100" + i + "-77a4-42a4-91f1-a83554990c31";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function check(c) {
    if (c !== session || !c.device.gatt.connected) throw Error("Enlace interrumpido");
}

async function read(c) {
    check(c);
    const view = await guarded(c, () => c.state.readValue());
    check(c);
    const data = JSON.parse(new TextDecoder().decode(view));
    if (
        !Number.isInteger(data.seq) ||
        !data.t1 ||
        !data.t2 ||
        data.led?.length !== 5 ||
        data.rgb?.length !== 3
    )
        throw Error("Estado incompleto. Verificá el firmware v12.1.");
    s = data;
    render();
}

// Avisos binarios de 20 bytes del firmware v12.1

function packet(c, v) {
    if (c !== session || !c.ready || v.byteLength !== 20 || v.getUint8(0) !== 1) return;
    const flags = v.getUint8(2),
        reason = v.getUint8(1);
    s.zero = flags & 1;
    s.mic = (flags >> 1) & 1;
    s.puerta = flags & 8 ? "calibrando" : flags & 4 ? "abierta" : "cerrada";
    s.led = bands.map((i) => v.getUint8(14 + i));
    if (reason & 8) record("Evento de ruido #" + v.getUint16(9, true));
    if (reason & 16) record(s.zero ? "ZERO recuperado" : "Pérdida de ZERO");
    if (reason & 64) record("Revisá I²S y descartes");
    meters();
    if (reason & 252) poll(c);
}

function connectionUI() {
    const live = session?.ready;
    showBoard();
    const retrying = connecting && !!session?.attempt;
    $("connect").disabled = connecting && !retrying;
    $("off").disabled = connecting;
    for (const section of all("main section")) section.inert = connecting;
    if (retrying) {
        $("connect").innerHTML = icon("ble") + "Cancelar";
        $("status").classList.remove("online");
        txt("status", "● Sin enlace");
        const wait = session.delay ? " en " + session.delay + " s" : " en curso";
        txt("info", "Reconexión " + session.attempt + wait +
            " · Última lectura. Las salidas pueden seguir activas.");
        return;
    }
    $("connect").innerHTML =
        icon("ble") + (connecting ? "Vinculando…" : live ? "Desconectar" : "Conectar BLE");
    $("status").classList.toggle("online", !!live);
    txt("status", live ? "● Conectada" : "● Demo");
    txt(
        "info",
        connecting
            ? "Elegí la placa LucesC3 que querés controlar."
            : live
              ? "ESP32-C3 · " +
                (session.notify ? "Avisos BLE y lectura activa" : "Lectura cada segundo") +
                " · Desconectar conserva las salidas."
              : "Datos simulados · Conectá tu ESP32-C3 para empezar.",
    );
}

function resetUI() {
    $("boardEditor").open = false;
    pendingColor = null;
    last = [0, 50, 50];
    chosen = "#ff982e";
    brightness = 150;
    audioColor = null;
    for (const f of all("form")) {
        f.reset();
        delete f.dataset.dirty;
    }
    for (const el of all("[type=range]")) delete el.dataset.drag;
    txt("log", "");
}

// Cada intento usa su propia sesión. Una respuesta tardía de una conexión
// anterior nunca puede confirmar una orden ni actualizar el panel actual.
function release(c) {
    clearInterval(c.interval);
    clearTimeout(c.retryTimer);
    clearTimeout(c.watchdog);
    if (c.onLoss) c.device.removeEventListener("gattserverdisconnected", c.onLoss);
    if (c.onPacket) c.state.removeEventListener("characteristicvaluechanged", c.onPacket);
    c.ready = false;
    try {
        c.device?.gatt?.disconnect();
    } catch (error) {
        record(error.message);
    }
}

function disconnect(c, message) {
    if (c !== session) return;
    session = null;
    release(c);
    busy = pendingOff = connecting = false;
    resetUI();
    s = initial();
    render();
    connectionUI();
    notice(message);
    record(message);
}

function retry(c, reason) {
    if (c !== session) return;
    const attempt = c.ready ? 1 : c.attempt + 1;
    const seconds = Math.min(15, 2 ** Math.min(attempt - 1, 4));
    const next = { device: c.device, attempt, ready: false, reading: false, failures: 0 };
    session = next;
    release(c);
    connecting = true;
    busy = pendingOff = false;
    for (const el of all("[type=range]")) delete el.dataset.drag;
    render();
    next.delay = seconds;
    connectionUI();
    record(reason + " · Reintento " + attempt + " en " + seconds + " s");
    next.retryTimer = setTimeout(() => openLink(next), seconds * 1000);
}

// También cubre operaciones que quedan pendientes sin emitir el evento de corte.
async function guarded(c, operation) {
    check(c);
    if (!c.ready) return operation();
    const timerId = setTimeout(() => retry(c, "BLE sin respuesta"), 12000);
    c.watchdog = timerId;
    try {
        return await operation();
    } finally {
        clearTimeout(timerId);
    }
}

async function openLink(c) {
    if (session !== c) return;
    c.delay = 0;
    connectionUI();
    c.watchdog = setTimeout(() => {
        if (c.attempt) retry(c, "La placa no respondió");
        else disconnect(c, "Tiempo de vinculación agotado. Volvé a conectar.");
    }, c.attempt ? 15000 : 60000);

    try {
        const server = await c.device.gatt.connect();
        if (session !== c) {
            if (session?.device !== c.device) c.device.gatt.disconnect();
            return;
        }
        c.onLoss = () => {
            if (c.device.gatt.connected) return;
            if (c.ready || c.attempt) retry(c, "Enlace BLE perdido");
            else disconnect(c, "Vinculación interrumpida. Revisá Bluetooth y volvé a conectar.");
        };
        c.device.addEventListener("gattserverdisconnected", c.onLoss);
        check(c);
        const service = await server.getPrimaryService(uuid(0));
        check(c);
        c.write = await service.getCharacteristic(uuid(1));
        check(c);
        c.state = await service.getCharacteristic(uuid(2));
        check(c);
        if (!c.attempt) resetUI();
        try {
            await read(c);
        } catch {
            check(c);
            await sleep(750);
            await read(c);
        }
        check(c);
        c.onPacket = (event) => packet(c, event.target.value);
        c.state.addEventListener("characteristicvaluechanged", c.onPacket);
        try {
            await c.state.startNotifications();
            c.notify = true;
        } catch {
            check(c);
            record("Avisos no disponibles. Lectura periódica activa.");
        }
        check(c);
        clearTimeout(c.watchdog);
        c.ready = true;
        connecting = false;
        connectionUI();
        if (c.attempt) notice("Conexión recuperada · Estado actualizado");
        record((c.attempt ? "Reconectado a " : "Conectado a ") + boardName());
        c.interval = setInterval(() => poll(c), 1000);
    } catch (error) {
        if (session !== c) return;
        if (c.attempt) retry(c, error.message);
        else disconnect(c, "No se pudo vincular. Revisá Bluetooth. " + error.message);
    }
}

// El selector del navegador se usa solo cuando el usuario inicia la conexión.
$("connect").onclick = async () => {
    if (session) {
        const action = session.ready ? "Desconectado." : "Reconexión cancelada.";
        return disconnect(session, action + " Las salidas pueden seguir activas. Modo demo.");
    }
    if (!window.isSecureContext || !navigator.bluetooth) {
        $("guide").hidden = false;
        return notice("Web Bluetooth no disponible. Abrí la página por HTTPS en Chrome con Bluetooth habilitado.");
    }
    const c = { ready: false, reading: false, failures: 0, attempt: 0 };
    session = c;
    connecting = true;
    connectionUI();
    try {
        c.device = await navigator.bluetooth.requestDevice({
            filters: [{ namePrefix: "LucesC3" }, { services: [uuid(0)] }],
            optionalServices: [uuid(0)],
        });
    } catch (error) {
        return disconnect(c, error.name === "NotFoundError"
            ? "Sin dispositivo seleccionado. Modo demo."
            : "No se pudo seleccionar la placa. " + error.message);
    }
    return openLink(c);
};

document.addEventListener("visibilitychange", () => {
    if (document.hidden || !session) return;
    if (session.delay) {
        clearTimeout(session.retryTimer);
        openLink(session);
    } else if (session.ready) {
        if (!session.device.gatt.connected) retry(session, "Enlace BLE perdido");
        else poll(session);
    }
});

async function poll(c) {
    if (!c?.ready || c !== session || busy || c.reading) return;
    c.reading = true;
    try {
        await read(c);
        if (c.failures) connectionUI();
        c.failures = 0;
    } catch (e) {
        if (c !== session) return;
        txt("info", "Lectura interrumpida · Estado sin actualizar");
        if (!c.device.gatt.connected || ++c.failures >= 3) retry(c, "Lectura BLE interrumpida");
    } finally {
        c.reading = false;
    }
}

// El acuse de escritura GATT se completa con la lectura de seq y res.

async function send(cmd) {
    if (connecting) return notice("Esperá a que finalice la vinculación.");
    if (busy) {
        if (cmd === "off") {
            pendingOff = true;
            return notice("Apagado pendiente de envío.");
        }
        render();
        return notice("Esperá la confirmación y repetí el ajuste.");
    }
    const c = session;
    busy = true;
    record("→ " + cmd);
    try {
        if (c) {
            while (c.reading) {
                await sleep(20);
                check(c);
            }
            check(c);
            const seq = s.seq;
            await guarded(c, () => c.write.writeValueWithResponse(new TextEncoder().encode(cmd)));
            for (let i = 0; i < 10; i++) {
                await sleep(i ? 200 : 80);
                await read(c);
                if (s.seq !== seq) break;
            }
            if (s.seq === seq) throw Error("Sin confirmación. Revisá el estado antes de repetir.");
        } else {
            simulate(cmd);
            render();
        }
        record("← " + s.res + " · " + s.seq);
        if (s.res === "memoria") throw Error("La placa no pudo guardar el nombre en memoria.");
        if (!["ok", "calibrando"].includes(s.res))
            throw Error(
                s.res === "sin_sync"
                    ? "Sin sincronismo. Revisá ZERO y el temporizador."
                    : "Orden rechazada · " + s.res,
            );
        if (s.res === "calibrando") notice("Calibrando durante 5 segundos…");
        else if (cmd === "off")
            notice(c ? "Apagado confirmado por la placa." : "Demo · Todo apagado");
        else if (!c) txt("info", "Demo · " + cmd + " · Sin conexión a la placa");
        else txt("info", "LucesC3 · Orden confirmada · " + cmd + " · #" + s.seq);
        return true;
    } catch (e) {
        if (c && c === session && !c.device.gatt.connected) retry(c, "Orden sin confirmar");
        if (c === session) {
            record(e.message);
            notice(e.message);
            render();
        }
        return false;
    } finally {
        if (c === session) {
            busy = false;
            if (pendingOff) {
                pendingOff = false;
                send("off");
            }
        }
    }
}

// Simulación local. Nunca se reenvían ajustes de la demo al vincular.

function simulate(cmd) {
    const [op, a, b, d, e] = cmd.split(" "),
        t = s["t" + a];
    s.seq++;
    s.res = "ok";
    if (op === "nombre") {
        const alias = cmd.slice(7).trim();
        if (alias.toLowerCase() === "reset") s.nombre = "LucesC3-ABC123";
        else if (alias) s.nombre = "LucesC3-" + alias;
        return;
    }
    if (op === "off" || op === "fijo" || op === "placa" || musical.includes(op)) {
        s.placa = 0;
        s.modo = op;
        s.color = "fijo";
        s.led.fill(0);
        if (op === "off") {
            s.t1[1] = s.t2[1] = s.brillo = 0;
            s.rgb = [0, 0, 0];
        } else if (op === "placa") {
            s.placa = +a;
            s.rgb = [255, 0, 0];
            s.brillo = 40;
        } else if (op === "fijo") {
            s.rgb = [+a, +b, +d];
            s.brillo = +e;
            if (!s.brillo) s.modo = "off";
        } else {
            s.brillo = +(a ?? 150);
            s.rgb = audioColor || [0, 0, 0];
            s.color = audioColor ? "comun" : "auto";
        }
    } else if (op === "color") {
        audioColor = a === "auto" ? null : [+a, +b, +d];
        if (musical.includes(s.modo)) {
            s.color = audioColor ? "comun" : "auto";
            s.rgb = audioColor || [0, 0, 0];
        }
    } else if (op === "t" && t) {
        t[0] = b === "f" ? "fase" : "rafaga";
        t[1] = d * 100;
    } else if (op === "rango" && t) {
        t[3] = +b;
        t[4] = +d;
    } else if (op === "brillo" && t) {
        t[0] = "fase";
        t[1] = +b ? 100 * t[3] + Math.round(((b - 1) * (t[4] - t[3]) * 100) / 99) : 0;
    } else if (op === "disparo" && t) t[2] = b;
    else if (["sens", "umbral", "notify"].includes(op)) s[op] = +a;
    else if (op === "mic") s.monitor = 1 - s.monitor;
    else if (op === "filtro") s.filtro = a === "on" ? 50 : 0;
    else if (op === "ruido" && ["on", "off"].includes(a)) s.ruido = a === "on" ? "armado" : "off";
    else if (op === "calibrar") {
        s.puerta = s.res = "calibrando";
        const demo = s;
        setTimeout(() => {
            demo.puerta = "abierta";
        }, 5000);
    }
}
setInterval(() => {
    if (session) return;
    s.ms += 200;
    const x = s.ms / 500;
    const active = s.puerta !== "calibrando";
    s.rms = active ? Math.round(40000 + 14000 * Math.sin(x)) : 0;
    s.hz = active ? Math.round(95 + 4 * Math.sin(x)) : 0;
    if (musical.includes(s.modo))
        s.led = bands.map((i) =>
            active ? Math.round(135 + 90 * Math.sin(i * 1.5 + x * i * 0.36)) : 0,
        );
    meters();
    if (s.ms % 1000 === 0) render();
}, 200);

// Navegación y botones generales

function tab(i) {
    all("section").forEach((el, j) => (el.hidden = i !== j));
    all("nav button").forEach((el, j) => el.classList.toggle("active", i === j));
}
all("nav button").forEach((b, i) => (b.onclick = () => tab(i)));
$("toAudio").onclick = () => {
    tab(1);
    scrollTo(0, 0);
};
$("help").onclick = () => {
    $("guide").hidden = !$("guide").hidden;
    $("guide").scrollIntoView({ block: "nearest" });
};
$("off").onclick = () => send("off");
$("refresh").onclick = () => (session ? poll(session) : render());
$("filter").onclick = () => send("filtro " + (s.filtro ? "off" : "on"));
$("detect").onclick = () => send("ruido " + (s.ruido === "off" ? "on" : "off"));
$("auto").onclick = () => send("color auto");
all("[data-send]").forEach((b) => (b.onclick = () => send(b.dataset.send)));

function slider(el, show, apply) {
    el.oninput = () => {
        el.dataset.drag = 1;
        slide(el, el.value);
        show(+el.value);
    };
    el.onchange = () => {
        delete el.dataset.drag;
        apply(+el.value);
    };
    el.onpointercancel = () => {
        delete el.dataset.drag;
        render();
    };
}

// Controles independientes de los TRIAC
for (const n of channels) {
    const triac = (value, mode = s["t" + n][0]) => send(triacCommand(n, value, mode));
    $("toggle" + n).onclick = () => triac(s["t" + n][1] ? 0 : last[n]);
    slider($("value" + n), (v) => number(n, v), triac);
    [...$("type" + n).children].forEach((button, index) => {
        button.onclick = () => triac(userLevel(s["t" + n]), index ? "rafaga" : "fase");
    });
    $("pulse" + n).onchange = (e) => send("disparo " + n + " " + e.target.value);
}

// Color y brillo RGB
const fixed = (v) => "fijo " + rgb(chosen).join(" ") + " " + v;

function effect(mode, v) {
    send(musical.includes(mode) ? mode + " " + v : fixed(v));
}
$("rgbSwitch").onclick = () => send(s.modo === "off" ? fixed(brightness) : "fijo 0 0 0 0");
all("#modes button").forEach((b, i) => (b.onclick = () => effect(modes[i], brightness)));
slider(
    $("level"),
    (v) => txt("levelText", v + " / 255"),
    (v) => effect(s.modo, v),
);

function chooseColor(color) {
    pendingColor = color;
    $("picker").value = color;
    previewColor(color);
}

async function changeColor(color) {
    chooseColor(color);
    const components = rgb(color).join(" ");
    const cmd = musical.includes(s.modo)
        ? "color " + components
        : "fijo " + components + " " + brightness;
    if ((await send(cmd)) && pendingColor === color) {
        pendingColor = null;
        render();
        notice((session ? "Color confirmado · " : "Demo · ") + color.toUpperCase());
    }
}

// Los colores predefinidos conservan el envío con un toque.
all("[data-color]").forEach((b) => (b.onclick = () => changeColor(b.dataset.color)));
$("picker").oninput = $("picker").onchange = (event) => chooseColor(event.target.value);
$("sendColor").onclick = () => changeColor($("picker").value);

// Firmware v13. La orden completa ocupa como máximo 20 bytes ASCII.
function aliasError(alias) {
    if (!/^[a-zA-Z0-9 _-]{1,13}$/.test(alias))
        return "Ingresá de 1 a 13 caracteres válidos para el alias.";
    if (alias.toLowerCase() === "reset") return "Usá el botón de restauración para volver al nombre de fábrica.";
    return "";
}

$("alias").oninput = () => {
    $("nameForm").dataset.dirty = "1";
    const alias = $("alias").value.trim();
    txt("aliasCount", alias.length + " / 13");
    txt("aliasStatus", aliasError(alias) || "Nombre nuevo · LucesC3-" + alias);
};

async function renameBoard(reset) {
    const alias = reset ? "reset" : $("alias").value.trim();
    const error = reset ? "" : aliasError(alias);
    if (error) return notice(error);
    if (reset && !window.confirm("¿Restaurar el nombre de fábrica de " + boardName() + "?")) return;
    const current = session;
    const editor = $("boardEditor");
    savingName = true;
    editor.inert = true;
    try {
        if (!await send("nombre " + alias) || current !== session) return;
        const verified = reset ? /^LucesC3-[0-9A-F]{6}$/.test(s.nombre)
                               : s.nombre === "LucesC3-" + alias;
        if (!verified) return notice("Verificá el nombre informado por la placa.");
        delete $("nameForm").dataset.dirty;
        showBoard();
        editor.open = false;
        notice((session ? "Nombre guardado · " : "Demo · ") + s.nombre);
    } finally {
        savingName = false;
        editor.inert = connecting;
    }
}

$("nameForm").onsubmit = (event) => {
    event.preventDefault();
    return renameBoard(false);
};
$("factoryName").onclick = () => renameBoard(true);

// Validación y envío de los formularios
for (const f of all("form:not(#nameForm)")) {
    f.oninput = () => (f.dataset.dirty = 1);
    f.onsubmit = async (event) => {
        event.preventDefault();
        const values = [...f.querySelectorAll("input,select")].map((e) => e.value.trim());
        const op = f.dataset.cmd;
        if (op?.startsWith("rango") && +values[0] >= +values[1])
            return notice("El mínimo debe ser menor al máximo.");
        if (op === "notify" && +values[0] > 0 && +values[0] < 100)
            return notice("Usá 0 o al menos 100 ms.");
        let cmd = op ? [op, ...values.map(Number)].join(" ") : values[0].toLowerCase();
        if (!op && /^nombre +/i.test(values[0])) {
            const alias = values[0].slice(7).trim();
            if (alias.toLowerCase() !== "reset" && aliasError(alias)) return notice(aliasError(alias));
            cmd = "nombre " + alias;
        }
        if (!cmd || !/^[ -~]{1,63}$/.test(cmd)) return notice("Usá entre 1 y 63 caracteres ASCII.");
        if (!session && !op) return notice("La consola manual requiere una placa conectada.");
        // El comando rango solo cambia los límites en el ESP32.
        // Reaplicar el brillo únicamente si el canal sigue en fase y encendido.
        const channel = op?.startsWith("rango ") ? Number(op.split(" ")[1]) : null;
        const previous = channel ? s["t" + channel].slice() : null;
        const connection = session;
        if (await send(cmd)) {
            delete f.dataset.dirty;
            f.reset();
            render();
            if (
                previous &&
                previous[0] === "fase" &&
                previous[1] &&
                connection === session &&
                !busy
            ) {
                const current = s["t" + channel];
                if (
                    current[0] === "fase" &&
                    current[1] === previous[1] &&
                    current[3] === +values[0] &&
                    current[4] === +values[1]
                ) {
                    if (!(await send(triacCommand(channel, userLevel(previous), "fase")))) return;
                }
            }
            notice(session ? "Orden confirmada · " + cmd : "Simulación · " + cmd);
        }
    };
}
render();
