/**
 * =========================================================================
 * CareSync ERP - Common UI, Date, Code & Search Utilities
 * =========================================================================
 */

function showToast(message, type = 'success') {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.innerText = message;
    toast.className = "toast show " + type;
    setTimeout(() => {
        toast.className = toast.className.replace("show", "");
    }, 3000);
}

function requestNotifications() {
    if ("Notification" in window && Notification.permission !== "granted" && Notification.permission !== "denied") {
        Notification.requestPermission();
    }
}

function playBeep() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gainNode = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(800, ctx.currentTime);
        gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
        osc.connect(gainNode);
        gainNode.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
    } catch (e) {}
}

/**
 * Normalizes both numeric (e.g. "123" -> "000123") and alphanumeric ("PRD-123456") product codes.
 * Fixes NaN === NaN bugs across POS, STN, Audit, Returns & QR Generator.
 */
function normalizeCode(val) {
    const str = String(val === undefined || val === null ? "" : val).trim().toUpperCase();
    if (!str || str === "-" || str === "NAN") return "";
    if (/^\d+$/.test(str)) {
        return str.padStart(6, "0");
    }
    return str;
}

function codesMatch(codeA, codeB) {
    const a = normalizeCode(codeA);
    const b = normalizeCode(codeB);
    return a !== "" && a === b;
}

function formatCDate(dateStr) {
    try {
        let d;
        if (typeof dateStr === 'string' && dateStr.includes('/')) {
            const parts = dateStr.split(" ");
            const dp = parts[0].split("/");
            if (dp.length === 3 && dp[2].length === 4) {
                const tp = parts[1] ? parts[1].split(":") : ["00", "00"];
                const isPM = parts[2] && parts[2].toUpperCase() === 'PM';
                let hrs = parseInt(tp[0], 10);
                if (isPM && hrs < 12) hrs += 12;
                if (!isPM && hrs === 12) hrs = 0;
                d = new Date(dp[2], parseInt(dp[1], 10) - 1, dp[0], hrs, parseInt(tp[1], 10));
            } else {
                d = new Date(dateStr);
            }
        } else {
            d = new Date(dateStr);
        }

        if (!isNaN(d.getTime())) {
            let hh = d.getHours();
            const ampm = hh >= 12 ? 'PM' : 'AM';
            hh = hh % 12;
            hh = hh ? hh : 12;
            const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
            return `${days[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(hh).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${ampm}`;
        }
        return dateStr;
    } catch (e) {
        return dateStr;
    }
}

function parseSheetDate(dStr) {
    if (!dStr) return 0;
    const str = String(dStr).trim();
    if (str.includes('/')) {
        const parts = str.split(" ")[0].split('/');
        if (parts.length === 3) {
            return new Date(parts[2], parseInt(parts[1], 10) - 1, parts[0]).getTime();
        }
    }
    const d = new Date(str);
    return isNaN(d.getTime()) ? 0 : d.getTime();
}

function setupSmartSearch(inputId, dropdownId, dataArrayRef) {
    const inputEl = document.getElementById(inputId);
    const dropdownEl = document.getElementById(dropdownId);
    if (!inputEl || !dropdownEl) return;
    let currentFocus = -1;

    inputEl.addEventListener('keydown', function (e) {
        const x = dropdownEl.getElementsByClassName("med-item");
        if (!x || x.length === 0) return;
        if (e.key === "ArrowDown") {
            currentFocus++;
            addActive(x);
            e.preventDefault();
        } else if (e.key === "ArrowUp") {
            currentFocus--;
            addActive(x);
            e.preventDefault();
        } else if (e.key === "Enter") {
            e.preventDefault();
            if (currentFocus > -1) x[currentFocus].click();
        }
    });

    function addActive(x) {
        for (let i = 0; i < x.length; i++) x[i].classList.remove("autocomplete-active");
        if (currentFocus >= x.length) currentFocus = 0;
        if (currentFocus < 0) currentFocus = x.length - 1;
        x[currentFocus].classList.add("autocomplete-active");
        x[currentFocus].scrollIntoView({ block: "nearest", behavior: "smooth" });
    }

    inputEl.addEventListener('input', function () {
        currentFocus = -1;
        const val = this.value.toUpperCase().trim();
        dropdownEl.innerHTML = '';
        if (!val) {
            dropdownEl.style.display = 'none';
            return;
        }

        let targetArray = globalPatients;
        if (dataArrayRef === 'doctors') targetArray = globalDoctors;
        if (dataArrayRef === 'vendors') targetArray = globalVendors;

        let count = 0;
        for (let i = 0; i < targetArray.length; i++) {
            if (String(targetArray[i]).toUpperCase().includes(val)) {
                const itemVal = targetArray[i];
                const div = document.createElement('div');
                div.className = "med-item";
                div.innerHTML = `<strong>${itemVal}</strong>`;
                div.addEventListener('click', function () {
                    inputEl.value = itemVal;
                    dropdownEl.style.display = 'none';
                });
                dropdownEl.appendChild(div);
                count++;
            }
            if (count > 15) break;
        }
        dropdownEl.style.display = count > 0 ? 'block' : 'none';
    });

    document.addEventListener('click', function (e) {
        if (e.target !== inputEl) dropdownEl.style.display = 'none';
    });
}
