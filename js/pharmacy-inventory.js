/**
 * =========================================================================
 * CareSync ERP - Inventory, Audit, Expiry, Indents Tracker, STN, SLA & Returns
 * =========================================================================
 */

let stnSelectedMed = null;
let stnBatchFocus = -1;
let stnItemsList = [];

let auditMedFocus = -1;
let globalExpiryData = [];

let currentConsolidatedData = null;
let fetchedReturnRows = [];

let prtnSelectedMed = null;
let prtnItemsList = [];
let prtn_currentFocus = -1;
let prtnBatchFocus = -1;

// =========================================================================
// 1. INDENT & TRANSFER MANAGEMENT (360° TRACKER, STN, SLA, CONSUMPTION)
// =========================================================================

function switchIMTab(tabId, btnEl) {
    // BUG FIX: Scope tab switching strictly inside #pharmacyView-indents
    const parent = btnEl ? btnEl.closest('.module-shell') : document.getElementById('pharmacyView-indents');
    if (!parent) return;

    parent.querySelectorAll('.im-tab-content').forEach(el => el.classList.remove('active'));
    parent.querySelectorAll('.im-tab-btn').forEach(el => el.classList.remove('active'));

    const target = document.getElementById(tabId);
    if (target) target.classList.add('active');
    if (btnEl) btnEl.classList.add('active');

    if (tabId === 'im-stn') {
        document.getElementById('stnSourceUnit').value = loggedInUnit;
        document.getElementById('stnDate').valueAsDate = new Date();
        const destSelect = document.getElementById('stnDestUnit');
        for (let i = 0; i < destSelect.options.length; i++) {
            destSelect.options[i].style.display = (destSelect.options[i].value === loggedInUnit) ? 'none' : 'block';
        }
    } else if (tabId === 'im-sla') {
        refreshSLAMonitor();
    }
}

function fetchIndentHistory() {
    const btn = document.querySelector('#im-tracker .small-action.primary');
    if (btn) btn.innerHTML = '⏳ Loading...';

    apiGet("getPharmacyIndentHistory", { unitName: loggedInUnit })
        .then(data => {
            if (btn) btn.innerHTML = '<span class="material-symbols-outlined" style="font-size: 16px; vertical-align: middle;">refresh</span> Refresh';
            globalIndentHistory = Array.isArray(data) ? data : [];

            if (!document.getElementById('im_startDate').value) {
                const d = new Date();
                d.setDate(1);
                document.getElementById('im_startDate').valueAsDate = d;
                document.getElementById('im_endDate').valueAsDate = new Date();
            }
            filterIndentHistory();
        })
        .catch(() => {
            if (btn) btn.innerHTML = '<span class="material-symbols-outlined" style="font-size: 16px; vertical-align: middle;">refresh</span> Refresh';
            alert("Error fetching indent history.");
        });
}

function filterIndentHistory() {
    const sDateStr = document.getElementById('im_startDate').value;
    const eDateStr = document.getElementById('im_endDate').value;
    const status = document.getElementById('im_status').value.toUpperCase();
    const search = document.getElementById('im_search').value.toUpperCase().trim();

    const sTime = sDateStr ? new Date(sDateStr + "T00:00:00").getTime() : 0;
    const eTime = eDateStr ? new Date(eDateStr + "T23:59:59").getTime() : Infinity;

    const filtered = globalIndentHistory.filter(ind => {
        let indTime = 0;
        const dStr = String(ind.dateStr || "");
        if (dStr.includes('/')) {
            const p = dStr.split(" ")[0].split("/");
            if (p.length === 3) indTime = new Date(`${p[2]}-${p[1]}-${p[0]}T00:00:00`).getTime();
        } else {
            indTime = new Date(dStr).getTime();
        }

        const tMatch = (indTime >= sTime && indTime <= eTime);
        const sMatch = status === "" || String(ind.status).toUpperCase() === status;
        const pMatch = search === "" ||
            String(ind.patient).toUpperCase().includes(search) ||
            String(ind.ward).toUpperCase().includes(search) ||
            String(ind.indentNo).toUpperCase().includes(search);

        return tMatch && sMatch && pMatch;
    });

    renderIndentHistoryTable(filtered);
}

function renderIndentHistoryTable(data) {
    const tbody = document.getElementById('im_tableBody');
    tbody.innerHTML = '';

    let tTotal = 0, tPend = 0, tDisp = 0, tCanc = 0;

    if (!data || data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" class="center" style="padding: 40px; color: #94a3b8; font-size: 14px;">No records found. Adjust filters and try again.</td></tr>';
    } else {
        data.forEach(ind => {
            tTotal++;
            if (ind.status === 'Dispatched') tDisp++;
            else if (ind.status === 'Cancelled') tCanc++;
            else tPend++;

            const badgeClass = ind.status === 'Dispatched' ? 'badge-dispatched'
                : (ind.status === 'Partial' ? 'badge-partial'
                    : (ind.status === 'Cancelled' ? 'badge-cancelled' : 'badge-pending'));

            const cleanPatient = String(ind.patient).replace(
                "[URGENT] ",
                "<span style='color:#ef4444; font-weight:700; background:#fee2e2; padding:2px 6px; border-radius:4px; font-size:10px; margin-right:6px; border: 1px solid #fecaca;'>URGENT</span> "
            );

            let cleanWard = String(ind.ward || "");
            if (cleanWard.includes(" - ")) cleanWard = cleanWard.split(" - ")[1].trim();

            const hasBill = ind.saleBillNo && String(ind.saleBillNo).trim() !== "";
            const billBtnClass = hasBill ? "success" : "disabled";
            const firstBill = hasBill ? String(ind.saleBillNo).split(',')[0].trim() : "";
            const billBtnAction = hasBill
                ? `onclick="fetchAndPrintSaleBill('${firstBill}', this)"`
                : "disabled title='Bill not generated yet'";

            tbody.innerHTML += `<tr>
                <td style="white-space: nowrap;">
                    <div style="font-weight: 700; color: #1e293b; font-size: 13px;">${ind.indentNo}</div>
                    <div style="font-size: 11px; color: #64748b; margin-top: 4px;">${ind.dateStr}</div>
                </td>
                <td><div style="font-weight: 600; color: #334155; font-size: 13px; line-height: 1.4;">${cleanPatient}</div></td>
                <td style="color: #475569; font-weight: 500; font-size: 13px;">${cleanWard}</td>
                <td class="center"><span style="background:#f1f5f9; padding:4px 12px; border-radius:6px; font-weight:600; color:#3b82f6; border: 1px solid #e2e8f0;">${ind.itemsCount}</span></td>
                <td><span class="status-badge ${badgeClass}">${ind.status}</span></td>
                <td class="center">
                    <button class="action-icon" title="Print Indent" onclick="viewHistoryIndentDetails('${ind.indentNo}')">
                        <span class="material-symbols-outlined">receipt_long</span>
                    </button>
                </td>
                <td class="center">
                    <button class="action-icon ${billBtnClass}" title="${hasBill ? 'Print Sale Bill' : 'Bill Not Ready'}" ${billBtnAction}>
                        <span class="material-symbols-outlined">print</span>
                    </button>
                </td>
                <td class="center">
                    <button class="action-icon danger" title="Report Safety Log" onclick="triggerPharmaSafetyLog('${ind.indentNo}', '${String(ind.ward).replace(/'/g, "\\'")}')">
                        <span class="material-symbols-outlined">warning</span>
                    </button>
                </td>
                <td style="font-size: 12px; color: #64748b; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${ind.remark || '-'}">${ind.remark || '-'}</td>
            </tr>`;
        });
    }

    document.getElementById('im_total').innerText = tTotal;
    document.getElementById('im_pending').innerText = tPend;
    document.getElementById('im_dispatched').innerText = tDisp;
    document.getElementById('im_cancelled').innerText = tCanc;
}

function triggerPharmaSafetyLog(indentNo, ward) {
    currentSelectedIndent = indentNo;
    currentHistoryIndent = null;
    tempPharmaWard = ward;
    openSafetyLog();
}

function viewHistoryIndentDetails(indentNo) {
    const ind = globalIndentHistory.find(i => i.indentNo === indentNo);
    if (!ind) return;

    const cleanPatient = String(ind.patient).replace("[URGENT] ", "").trim();
    const dispUser = (ind.status === 'Dispatched' || ind.status === 'Partial') ? (ind.dispenseUser || "-") : "-";

    populatePrint(cleanPatient, ind.ward, ind.dateStr, ind.indentNo, ind.doctor || "-", ind.medicines || [], ind.submitUser || ind.loginUser || "-", dispUser);

    const dispEl = document.getElementById('prtDispatchTime');
    if (dispEl) {
        dispEl.innerText = ind.dispatchTime || "Pending";
        dispEl.style.color = (ind.status === 'Dispatched') ? '#27ae60' : '#e74c3c';
    }
    if (!ind.medicines || ind.medicines.length === 0) {
        document.getElementById('prtMedicineList').innerHTML = '<tr><td colspan="4" style="text-align:center;">No medicines found.</td></tr>';
    }

    clearAllPrintClasses();
    document.body.classList.add('print-indent-active');
    window.print();
}

// ---------------- STOCK TRANSFER NOTE (STN) ----------------
function handleSTNBatchKey(e) {
    const bDropdown = document.getElementById("stnBatchList");
    if (!bDropdown) return;
    const x = bDropdown.getElementsByClassName("med-item");

    if (e.key === "ArrowDown") {
        stnBatchFocus++;
        highlightDropdownItem_(x, stnBatchFocus, idx => { stnBatchFocus = idx; });
        e.preventDefault();
    } else if (e.key === "ArrowUp") {
        stnBatchFocus--;
        highlightDropdownItem_(x, stnBatchFocus, idx => { stnBatchFocus = idx; });
        e.preventDefault();
    } else if (e.key === "Enter") {
        e.preventDefault();
        if (stnBatchFocus > -1 && x.length > 0) x[stnBatchFocus].click();
    } else if (e.key === "Escape") {
        e.preventDefault();
        bDropdown.style.display = 'none';
        document.getElementById('stnMedSearch').focus();
    }
}

function highlightDropdownItem_(items, focusIdx, setIdx) {
    if (!items || items.length === 0) return;
    for (let i = 0; i < items.length; i++) items[i].classList.remove("autocomplete-active");
    let next = focusIdx;
    if (next >= items.length) next = 0;
    if (next < 0) next = items.length - 1;
    setIdx(next);
    items[next].classList.add("autocomplete-active");
    items[next].scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function addSTNMedicine() {
    const m = stnSelectedMed;
    let qty = parseFloat(document.getElementById('stnQtyInput').value);
    const batchInput = document.getElementById('stnBatchInput');
    const batchExp = batchInput.value;

    if (!m) return alert("Select medicine first!");
    if (!batchExp || batchExp.includes("--") || batchExp === "No Stock") return alert("Select batch!");
    if (isNaN(qty) || qty <= 0) return alert("Enter valid quantity!");

    const stock = parseFloat(batchInput.getAttribute('data-stock')) || 0;
    if (qty > stock) {
        alert(`Insufficient Stock! Available: ${stock}`);
        document.getElementById('stnQtyInput').value = stock;
        return;
    }

    const mrp = parseFloat(batchInput.getAttribute('data-mrp')) || 0;
    const purRate = parseFloat(batchInput.getAttribute('data-purrate')) || 0;
    const totalVal = qty * purRate;

    const bParts = batchExp.split("|");
    const bNo = bParts[0] ? bParts[0].trim() : "-";
    const eNo = bParts[1] ? bParts[1].trim() : "-";

    stnItemsList.push({
        code: m.code,
        name: m.name.split("|")[0].trim(),
        batch: bNo,
        exp: eNo,
        qty: qty,
        mrp: mrp,
        purRate: purRate,
        amount: totalVal,
        fullBatchStr: batchExp
    });

    renderSTNTable();
    stnSelectedMed = null;
    document.getElementById('stnMedSearch').value = "";
    document.getElementById('stnBatchInput').value = "-- Select Batch --";
    document.getElementById('stnQtyInput').value = "";
    document.getElementById('stnMedSearch').focus();
}

function renderSTNTable() {
    const tbody = document.getElementById('stnTableBody');
    tbody.innerHTML = '';
    let grandTotal = 0;

    stnItemsList.forEach((item, idx) => {
        grandTotal += item.amount;
        tbody.innerHTML += `<tr>
            <td>${idx + 1}</td>
            <td><b>${item.name}</b><br><span style="font-size:10px; color:#64748b;">${item.code}</span></td>
            <td class="center">${item.batch}</td>
            <td class="center">${item.exp}</td>
            <td class="center" style="font-weight:bold; color:#15803d; font-size:15px;">${item.qty}</td>
            <td class="center">${item.mrp.toFixed(2)}</td>
            <td class="center">${item.purRate.toFixed(2)}</td>
            <td class="center" style="font-weight:bold; color:#4f46e5;">${item.amount.toFixed(2)}</td>
            <td class="center"><button class="action-icon danger" onclick="stnItemsList.splice(${idx}, 1); renderSTNTable();"><span class="material-symbols-outlined">delete</span></button></td>
        </tr>`;
    });

    document.getElementById('stnTotalValue').innerText = grandTotal.toFixed(2);
}

async function submitSTN() {
    const dest = document.getElementById('stnDestUnit').value;
    const remarks = document.getElementById('stnRemarks').value.trim();
    const totalVal = parseFloat(document.getElementById('stnTotalValue').innerText);

    if (!dest) return alert("Please select Destination Unit (To).");
    if (stnItemsList.length === 0) return alert("Please add at least one medicine to transfer.");
    if (!(await verifyUserPasskey("Inter-Store Stock Transfer"))) return;

    const btn = document.querySelector('#im-stn .btn-dispatch:last-child');
    const origText = btn.innerText;
    btn.innerText = "Generating STN... ⏳";
    btn.disabled = true;

    apiPost("processSTN", {
        sourceUnit: loggedInUnit,
        destUnit: dest,
        date: document.getElementById('stnDate').value,
        remarks: remarks,
        totalValue: totalVal,
        items: stnItemsList,
        operatorName: lastVerifiedUser || loggedInName
    })
        .then(data => {
            if (data.success) {
                showToast("Stock Transfer (STN) Generated Successfully!", "success");
                alert("✅ STN Generated Successfully!\nSTN No: " + data.stnNo);
                stnItemsList = [];
                renderSTNTable();
                document.getElementById('stnRemarks').value = "";
                document.getElementById('stnDestUnit').value = "";
                refreshPharmacyData();
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(err => {
            alert("System Error Processing STN.");
            console.error(err);
        })
        .finally(() => {
            btn.innerText = origText;
            btn.disabled = false;
        });
}

// ---------------- SLA & AGING MONITOR ----------------
function refreshSLAMonitor() {
    const btn = document.getElementById('btnRefreshSLA');
    if (btn) { btn.innerHTML = '⏳ Analyzing...'; btn.disabled = true; }

    apiGet("getPharmacyIndentHistory", { unitName: loggedInUnit })
        .then(data => {
            globalIndentHistory = Array.isArray(data) ? data : [];
            renderSLATable();
        })
        .finally(() => {
            if (btn) {
                btn.innerHTML = '<span class="material-symbols-outlined" style="font-size: 16px; vertical-align: middle;">timer</span> Refresh SLA';
                btn.disabled = false;
            }
        });
}

function renderSLATable() {
    const tbody = document.getElementById('sla_tableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const now = new Date();
    let critical = 0, warning = 0, normal = 0;

    const activeIndents = globalIndentHistory.filter(ind => ind.status === 'Pending' || ind.status === 'Partial');
    const slaData = activeIndents.map(ind => {
        const indTime = parseDateForSLA(ind.dateStr);
        let diffMins = Math.floor((now.getTime() - indTime) / 60000);
        if (diffMins < 0) diffMins = 0;
        return { ...ind, aging: diffMins };
    }).sort((a, b) => b.aging - a.aging);

    if (slaData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="center" style="padding: 40px; color: #10b981; font-size: 16px; font-weight:bold;">🎉 All Clear! You have 0 pending indents.</td></tr>';
        document.getElementById('sla_critical').innerText = "0";
        document.getElementById('sla_warning').innerText = "0";
        document.getElementById('sla_normal').innerText = "0";
        return;
    }

    slaData.forEach(ind => {
        const isUrgent = String(ind.patient).includes("[URGENT]");
        const cleanPat = String(ind.patient).replace("[URGENT] ", "");
        let agingText = "", rowColor = "", alertIcon = "";

        if (ind.aging >= 60 || (isUrgent && ind.aging >= 15)) {
            critical++;
            rowColor = "#fef2f2";
            agingText = `<span style="color:#ef4444; font-weight:900; font-size:16px;">${ind.aging} Mins</span>`;
            alertIcon = `<span class="material-symbols-outlined" style="color:#ef4444; animation: pulse 1.5s infinite; font-size:24px;">emergency</span>`;
        } else if (ind.aging >= 30) {
            warning++;
            rowColor = "#fffbeb";
            agingText = `<span style="color:#f59e0b; font-weight:800; font-size:15px;">${ind.aging} Mins</span>`;
            alertIcon = `<span class="material-symbols-outlined" style="color:#f59e0b; font-size:24px;">warning</span>`;
        } else {
            normal++;
            rowColor = "#ffffff";
            agingText = `<span style="color:#10b981; font-weight:700; font-size:14px;">${ind.aging} Mins</span>`;
            alertIcon = `<span class="material-symbols-outlined" style="color:#10b981; font-size:24px;">check_circle</span>`;
        }

        let cleanWard = String(ind.ward || "");
        if (cleanWard.includes(" - ")) cleanWard = cleanWard.split(" - ")[1].trim();

        tbody.innerHTML += `<tr style="background-color: ${rowColor}; border-bottom: 1px solid #e2e8f0;">
            <td class="center">${alertIcon}</td>
            <td>
                <div style="font-weight: 700; color: #1e293b; font-size: 13px;">${ind.indentNo}</div>
                <div style="font-size: 11px; color: #64748b; margin-top: 4px;">${ind.dateStr}</div>
            </td>
            <td>
                <div style="font-weight: 600; color: #334155; font-size: 13px;">${cleanPat}</div>
                ${isUrgent ? `<span style='color:#ef4444; font-weight:700; background:#fee2e2; padding:2px 6px; border-radius:4px; font-size:9px; border: 1px solid #fecaca; display:inline-block; margin-top:4px;'>URGENT</span>` : ''}
            </td>
            <td style="color: #475569; font-weight: 500; font-size: 13px;">${cleanWard}</td>
            <td class="center"><span style="background:#ffffff; padding:4px 12px; border-radius:6px; font-weight:800; color:#3b82f6; border: 1px solid #cbd5e1;">${ind.itemsCount}</span></td>
            <td class="center">${agingText}</td>
            <td class="center">
                <button class="action-icon" style="background:#4f46e5; color:white; border-radius:6px; padding:6px 14px; font-size:12px; height:auto; width:auto; font-weight:600; box-shadow: 0 2px 4px rgba(79,70,229,0.3);" onclick="processSLAIndent('${ind.indentNo}')">
                    Process Now ➔
                </button>
            </td>
        </tr>`;
    });

    document.getElementById('sla_critical').innerText = critical;
    document.getElementById('sla_warning').innerText = warning;
    document.getElementById('sla_normal').innerText = normal;
}

function processSLAIndent(indentNo) {
    const ind = globalIndentHistory.find(i => i.indentNo === indentNo);
    if (!ind) return;

    showPDetails({
        indentNo: ind.indentNo,
        date: ind.dateStr,
        ward: ind.ward,
        patientName: ind.patient,
        doctor: ind.doctor,
        medicines: ind.medicines
    });
}

function parseDateForSLA(dateStr) {
    try {
        const parts = String(dateStr).trim().split(" ");
        const dParts = parts[0].split("/");
        const tParts = parts[1].split(":");
        const ampm = parts[2] ? parts[2].toUpperCase() : "";
        let hrs = parseInt(tParts[0], 10);
        const mins = parseInt(tParts[1], 10);
        if (ampm === "PM" && hrs < 12) hrs += 12;
        if (ampm === "AM" && hrs === 12) hrs = 0;
        return new Date(dParts[2], parseInt(dParts[1], 10) - 1, dParts[0], hrs, mins, 0).getTime();
    } catch (e) {
        return Date.now();
    }
}

// ---------------- DEPARTMENT CONSUMPTION REPORT ----------------
function loadConsumptionReport() {
    let monthInput = document.getElementById('cons_Month').value;
    if (!monthInput) {
        const now = new Date();
        monthInput = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, '0');
        document.getElementById('cons_Month').value = monthInput;
    }

    const btn = document.querySelector('#im-consumption .btn-dispatch');
    const origText = btn.innerHTML;
    btn.innerHTML = '⏳ Loading...';
    btn.disabled = true;

    const dateObj = new Date(monthInput + "-01");
    document.getElementById('cons_monthLbl').innerText = "For " + dateObj.toLocaleString('default', { month: 'long', year: 'numeric' });

    apiGet("getWardConsumptionReport", { unitName: loggedInUnit, yearMonth: monthInput })
        .then(data => renderConsumptionTable(data))
        .catch(err => {
            alert("Error fetching consumption data.");
            console.error(err);
        })
        .finally(() => {
            btn.innerHTML = origText;
            btn.disabled = false;
        });
}

function renderConsumptionTable(data) {
    const tbody = document.getElementById('cons_tableBody');
    tbody.innerHTML = '';
    let grandTotal = 0;

    if (!data || data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" class="center" style="padding: 40px; color: #94a3b8; font-size: 14px;">No consumption data found for this month.</td></tr>';
        document.getElementById('cons_grandTotal').innerText = "0.00";
        return;
    }

    data.forEach(row => {
        grandTotal += Number(row.amount || 0);
        tbody.innerHTML += `<tr>
            <td><div style="font-weight: 600; color: #334155; font-size: 14px;">${row.ward}</div></td>
            <td class="center"><span style="background:#f1f5f9; padding:4px 12px; border-radius:6px; font-weight:600; color:#475569; border: 1px solid #e2e8f0;">${row.billCount}</span></td>
            <td style="text-align: right; padding-right: 25px; font-weight: 800; color: #4f46e5; font-size: 15px;">₹ ${Number(row.amount || 0).toFixed(2)}</td>
        </tr>`;
    });

    document.getElementById('cons_grandTotal').innerText = grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// =========================================================================
// 2. INVENTORY CONTROL: PHYSICAL STOCK AUDIT & EXPIRY DASHBOARD
// =========================================================================

function switchInvTab(tabId, btnEl) {
    const parent = btnEl.closest('.module-shell');
    if (!parent) return;
    parent.querySelectorAll('.im-tab-content').forEach(el => el.classList.remove('active'));
    parent.querySelectorAll('.im-tab-btn').forEach(el => el.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');
    btnEl.classList.add('active');

    if (tabId === 'inv-expiry') loadExpiryDashboard();
}

function loadMedicineBatchesForAudit(m) {
    const batchesFound = globalBatches.filter(b => codesMatch(b.code, m.code));
    if (batchesFound.length === 0) {
        return alert(`No stock found in system for ${m.name.split("|")[0].trim()}. Cannot audit an empty item!`);
    }

    const tbody = document.getElementById('auditTableBody');
    if (tbody.innerHTML.includes('Search and select')) tbody.innerHTML = '';

    batchesFound.forEach(b => {
        const existingRow = document.querySelector(`#auditTableBody tr[data-code="${m.code}"][data-batch="${b.batchExp}"]`);
        if (!existingRow) {
            const tr = document.createElement('tr');
            tr.setAttribute('data-code', m.code);
            tr.setAttribute('data-batch', b.batchExp);
            tr.innerHTML = `
                <td style="font-weight: bold; color: #64748b;">${m.code}</td>
                <td style="font-weight: bold; color: #2c598f;">${m.name.split("|")[0].trim()}</td>
                <td style="text-align: center; font-weight: 500;">${b.batchExp}</td>
                <td style="text-align: center;" class="aud-mrp">${Number(b.mrp || 0).toFixed(2)}</td>
                <td style="text-align: center; font-size: 16px; font-weight: 900; color: #15803d; background: #e8f5e9;" class="aud-sys-qty">${b.stock}</td>
                <td style="text-align: center; background: #fff5f5;">
                    <input type="number" class="aud-phys-qty" value="${b.stock}" min="0" oninput="calcAuditVariance(this)" onfocus="this.select()" style="width: 80%; padding: 6px; text-align: center; border: 2px solid #e74c3c; border-radius: 4px; outline: none; font-size: 16px; font-weight: bold; color: #c62828;">
                </td>
                <td style="text-align: center; font-weight: bold; font-size: 15px;" class="aud-variance">0</td>
                <td style="text-align: right; font-weight: bold;" class="aud-val-diff">0.00</td>
                <td style="text-align: center;"><button class="action-icon danger" onclick="this.parentElement.parentElement.remove(); calculateAuditNetValue();"><span class="material-symbols-outlined">delete</span></button></td>
            `;
            tbody.prepend(tr);
        }
    });
    calculateAuditNetValue();
}

function calcAuditVariance(inputEl) {
    const tr = inputEl.closest('tr');
    const sysQty = parseFloat(tr.querySelector('.aud-sys-qty').innerText) || 0;
    let physQty = parseFloat(inputEl.value);
    if (isNaN(physQty) || physQty < 0) physQty = 0;

    const variance = physQty - sysQty;
    const mrp = parseFloat(tr.querySelector('.aud-mrp').innerText) || 0;
    const valDiff = variance * (mrp * 0.70);

    const varEl = tr.querySelector('.aud-variance');
    const valEl = tr.querySelector('.aud-val-diff');

    varEl.innerText = variance > 0 ? "+" + variance : variance;
    varEl.style.color = variance > 0 ? '#15803d' : (variance < 0 ? '#c62828' : '#475569');
    valEl.innerText = valDiff.toFixed(2);
    valEl.style.color = variance > 0 ? '#15803d' : (variance < 0 ? '#c62828' : '#475569');

    calculateAuditNetValue();
}

function calculateAuditNetValue() {
    let netValue = 0;
    document.querySelectorAll('#auditTableBody tr[data-code]').forEach(tr => {
        netValue += parseFloat(tr.querySelector('.aud-val-diff').innerText) || 0;
    });

    const displayEl = document.getElementById('auditNetValueDisplay');
    displayEl.innerText = (netValue > 0 ? "+ ₹ " : (netValue < 0 ? "- ₹ " : "₹ ")) + Math.abs(netValue).toFixed(2);
    displayEl.style.color = netValue > 0 ? '#15803d' : (netValue < 0 ? '#c62828' : '#334155');
}

function clearAuditTable() {
    document.getElementById('auditTableBody').innerHTML = '<tr><td colspan="9" style="text-align:center; padding: 40px; color: #94a3b8; font-size: 15px;">Search and select a medicine from above or use Auto Load to start auditing.</td></tr>';
    calculateAuditNetValue();
}

function loadBulkAudit(type) {
    const allStock = globalBatches.map(b => {
        const med = globalMedDetails.find(m => codesMatch(m.code, b.code));
        return {
            code: b.code,
            name: med ? med.name.split("|")[0].trim() : 'Unknown',
            batchExp: b.batchExp,
            stock: parseFloat(b.stock) || 0,
            mrp: parseFloat(b.mrp) || 0,
            rack: med ? med.rack : "",
            value: (parseFloat(b.stock) || 0) * (parseFloat(b.mrp) || 0)
        };
    }).filter(item => item.stock > 0);

    if (allStock.length === 0) return alert("No active stock found in system for this unit.");

    let selectedItems = [];
    if (type === 'HIGH_20') {
        allStock.sort((a, b) => b.value - a.value);
        selectedItems = allStock.slice(0, 20);
        showToast("Loaded Top 20 High Value Products", "success");
    } else if (type === 'FAST_50') {
        const pHist = JSON.parse(localStorage.getItem('careSync_pharmaHistory')) || {};
        allStock.sort((a, b) => (pHist[b.code] || 0) - (pHist[a.code] || 0));
        selectedItems = allStock.slice(0, 50);
        showToast("Loaded Top 50 Fast Moving Products", "success");
    } else if (type === 'RANDOM_50') {
        selectedItems = allStock.sort(() => 0.5 - Math.random()).slice(0, 50);
        showToast("Loaded Random 50 Products", "success");
    } else if (type === 'RACK_WISE') {
        const selRack = document.getElementById('auditRackSelect').value;
        if (!selRack) return alert("Please select a Rack from the dropdown first!");
        selectedItems = allStock.filter(item => item.rack === selRack);
        if (selectedItems.length === 0) return alert(`No active stock found in ${selRack}`);
        selectedItems.sort((a, b) => a.name.localeCompare(b.name));
        showToast(`Loaded ${selectedItems.length} products from ${selRack}`, "success");
    }

    const tbody = document.getElementById('auditTableBody');
    if (tbody.innerHTML.includes('Search and select') || tbody.innerHTML.includes('Auto Load')) tbody.innerHTML = '';

    selectedItems.forEach(b => {
        const existingRow = document.querySelector(`#auditTableBody tr[data-code="${b.code}"][data-batch="${b.batchExp}"]`);
        if (!existingRow) {
            const tr = document.createElement('tr');
            tr.setAttribute('data-code', b.code);
            tr.setAttribute('data-batch', b.batchExp);
            tr.innerHTML = `
                <td style="font-weight: bold; color: #64748b;">${b.code}</td>
                <td style="font-weight: bold; color: #2c598f;">${b.name}</td>
                <td style="text-align: center; font-weight: 500;">${b.batchExp}</td>
                <td style="text-align: center;" class="aud-mrp">${b.mrp.toFixed(2)}</td>
                <td style="text-align: center; font-size: 16px; font-weight: 900; color: #15803d; background: #e8f5e9;" class="aud-sys-qty">${b.stock}</td>
                <td style="text-align: center; background: #fff5f5;">
                    <input type="number" class="aud-phys-qty" value="${b.stock}" min="0" oninput="calcAuditVariance(this)" onfocus="this.select()" style="width: 80%; padding: 6px; text-align: center; border: 2px solid #e74c3c; border-radius: 4px; outline: none; font-size: 16px; font-weight: bold; color: #c62828;">
                </td>
                <td style="text-align: center; font-weight: bold; font-size: 15px;" class="aud-variance">0</td>
                <td style="text-align: right; font-weight: bold;" class="aud-val-diff">0.00</td>
                <td style="text-align: center;"><button class="action-icon danger" onclick="this.parentElement.parentElement.remove(); calculateAuditNetValue();"><span class="material-symbols-outlined">delete</span></button></td>
            `;
            tbody.appendChild(tr);
        }
    });
    calculateAuditNetValue();
}

async function submitStockAudit() {
    const rows = document.querySelectorAll('#auditTableBody tr[data-code]');
    if (rows.length === 0) return alert("Please select and audit at least one medicine.");

    const remarks = document.getElementById('auditRemarks').value.trim();
    const itemsToAudit = [];
    let hasVariance = false;

    rows.forEach(tr => {
        const variance = parseFloat(tr.querySelector('.aud-variance').innerText) || 0;
        if (variance !== 0) hasVariance = true;
        itemsToAudit.push({
            code: tr.getAttribute('data-code'),
            name: tr.cells[1].innerText,
            batch: tr.getAttribute('data-batch'),
            sysStock: parseFloat(tr.querySelector('.aud-sys-qty').innerText) || 0,
            physStock: parseFloat(tr.querySelector('.aud-phys-qty').value) || 0,
            variance: variance,
            valueDiff: parseFloat(tr.querySelector('.aud-val-diff').innerText) || 0
        });
    });

    if (hasVariance && remarks === "") {
        alert("MANDATORY: You have a stock variance. Please enter 'Audit Remarks / Reason' before submitting.");
        document.getElementById('auditRemarks').focus();
        return;
    }

    if (!(await verifyUserPasskey("Physical Stock Audit & Adjustment"))) return;

    const btn = document.querySelector('#inv-audit .btn-dispatch');
    const origText = btn.innerText;
    btn.innerText = "Submitting Audit... ⏳";
    btn.disabled = true;

    apiPost("saveStockAudit", {
        unitName: loggedInUnit,
        auditedBy: loggedInName,
        approvedBy: lastVerifiedUser || loggedInName,
        remarks: remarks,
        items: itemsToAudit
    })
        .then(data => {
            if (data.success) {
                showToast("Stock Audit Completed & Adjusted Successfully!", "success");
                alert(`✅ Audit Successful!\nAudit No: ${data.auditNo}\nLive Stock has been updated in the system.`);
                clearAuditTable();
                document.getElementById('auditRemarks').value = "";
                refreshPharmacyData();
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(() => alert("Connection error while saving audit."))
        .finally(() => {
            btn.innerText = origText;
            btn.disabled = false;
        });
}

// ---------------- EXPIRY & SHELF-LIFE DASHBOARD ----------------
function calculateMonthsLeft(batchString) {
    const match = String(batchString).match(/(0[1-9]|1[0-2])\/\d{2,4}/);
    if (!match) return null;

    const parts = match[0].split('/');
    const expM = parseInt(parts[0], 10);
    let expY = parseInt(parts[1], 10);
    if (expY < 100) expY += 2000;

    const today = new Date();
    const monthsLeft = (expY - today.getFullYear()) * 12 + (expM - (today.getMonth() + 1));
    return { expStr: match[0], monthsLeft: monthsLeft };
}

function loadExpiryDashboard() {
    globalExpiryData = [];
    let totalExpired = 0, totalNear = 0, totalUpcoming = 0;

    globalBatches.filter(b => parseFloat(b.stock) > 0).forEach(b => {
        const mInfo = globalMedDetails.find(m => codesMatch(m.code, b.code));
        if (!mInfo) return;

        const expCalc = calculateMonthsLeft(b.batchExp);
        if (!expCalc) return;

        const estPurRate = parseFloat(b.mrp) * 0.70;
        const stockValue = parseFloat(b.stock) * estPurRate;
        const mLeft = expCalc.monthsLeft;

        let status = "", color = "";
        if (mLeft < 0) {
            status = "Expired"; color = "#ef4444"; totalExpired += stockValue;
        } else if (mLeft >= 0 && mLeft <= 3) {
            status = "Near Expiry"; color = "#f59e0b"; totalNear += stockValue;
        } else if (mLeft >= 4 && mLeft <= 6) {
            status = "Upcoming Expiry"; color = "#10b981"; totalUpcoming += stockValue;
        } else {
            return;
        }

        const bParts = String(b.batchExp).split("|");
        globalExpiryData.push({
            code: b.code,
            name: mInfo.name.split("|")[0].trim(),
            rack: mInfo.rack || "-",
            batch: b.batchExp,
            cleanBatch: bParts[0] ? bParts[0].trim() : b.batchExp,
            expDate: expCalc.expStr,
            qty: b.stock,
            value: stockValue,
            status: status,
            color: color,
            monthsLeft: mLeft,
            purRate: estPurRate,
            gst: parseFloat(mInfo.gst) || 0
        });
    });

    if (document.getElementById('exp_kpiExpired')) document.getElementById('exp_kpiExpired').innerText = "₹ " + totalExpired.toFixed(2);
    if (document.getElementById('exp_kpiNear')) document.getElementById('exp_kpiNear').innerText = "₹ " + totalNear.toFixed(2);
    if (document.getElementById('exp_kpiUpcoming')) document.getElementById('exp_kpiUpcoming').innerText = "₹ " + totalUpcoming.toFixed(2);

    filterExpiryList("ALL");
}

function filterExpiryList(filterType) {
    const filterSel = document.getElementById('expFilterSelect');
    if (filterType !== "ALL" && filterSel) filterSel.value = filterType;

    const tbody = document.getElementById('expTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const selectAllCB = document.getElementById('selectAllExp');
    if (selectAllCB) selectAllCB.checked = false;

    let filteredData = globalExpiryData;
    if (filterType == -1) filteredData = globalExpiryData.filter(i => i.monthsLeft < 0);
    else if (filterType == 3) filteredData = globalExpiryData.filter(i => i.monthsLeft >= 0 && i.monthsLeft <= 3);
    else if (filterType == 6) filteredData = globalExpiryData.filter(i => i.monthsLeft >= 4 && i.monthsLeft <= 6);

    filteredData.sort((a, b) => a.monthsLeft - b.monthsLeft);

    if (filteredData.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding: 30px; font-weight:bold; color: #166534;">🎉 Great! No risk stock found for this category.</td></tr>`;
        return;
    }

    filteredData.forEach(item => {
        const rowBg = item.monthsLeft < 0 ? "#fff5f5" : "transparent";
        const safeName = String(item.name).replace(/"/g, '&quot;');
        tbody.innerHTML += `<tr style="background: ${rowBg};">
            <td style="text-align:center;">
                <input type="checkbox" class="exp-return-cb" style="width:16px; height:16px; accent-color:#e74c3c; cursor:pointer;"
                    data-code="${item.code}" data-name="${safeName}" data-batch="${item.batch}"
                    data-qty="${item.qty}" data-purrate="${item.purRate}" data-gst="${item.gst}" data-stock="${item.qty}">
            </td>
            <td style="font-weight: bold; color: #64748b;">${item.code}</td>
            <td style="font-weight: bold; color: #2c598f;">${item.name}</td>
            <td style="text-align: center; color: #475569;">${item.rack}</td>
            <td style="text-align: center; font-weight: 500;">${item.cleanBatch}</td>
            <td style="text-align: center; font-weight: 900; color: ${item.color};">${item.expDate}</td>
            <td style="text-align: center; font-size: 15px; font-weight: 900; color: #15803d;">${item.qty}</td>
            <td style="text-align: right; font-weight: bold; color: #475569;">${item.value.toFixed(2)}</td>
            <td style="text-align: center;">
                <span style="background: ${item.color}20; color: ${item.color}; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; border: 1px solid ${item.color}40;">
                    ${item.status}
                </span>
            </td>
        </tr>`;
    });
}

function toggleAllExpCB(source) {
    document.querySelectorAll('.exp-return-cb').forEach(cb => { cb.checked = source.checked; });
}

function sendExpiryToReturn() {
    const checkboxes = document.querySelectorAll('.exp-return-cb:checked');
    if (checkboxes.length === 0) return alert("Please select at least one Expired/Near-Expiry medicine to return.");

    checkboxes.forEach(cb => {
        const code = cb.getAttribute('data-code');
        const batch = cb.getAttribute('data-batch');
        const exists = prtnItemsList.find(i => codesMatch(i.code, code) && i.batch === batch);
        if (!exists) {
            prtnItemsList.push({
                id: Date.now() + Math.floor(Math.random() * 1000),
                code: code,
                name: cb.getAttribute('data-name'),
                batch: batch,
                qty: parseFloat(cb.getAttribute('data-qty')) || 0,
                purRate: parseFloat(cb.getAttribute('data-purrate')) || 0,
                gst: parseFloat(cb.getAttribute('data-gst')) || 0,
                stock: parseFloat(cb.getAttribute('data-stock')) || 0
            });
        }
    });

    const sidebarReturnBtn = document.querySelector('.pharmacy-nav button[data-view="returns"]');
    if (sidebarReturnBtn) switchPharmacyView('returns', sidebarReturnBtn);

    setTimeout(() => {
        const vendorTabBtn = document.querySelector('.im-tab-btn[onclick*="rtn-vendor"]');
        if (vendorTabBtn) switchReturnTab('rtn-vendor', vendorTabBtn);
        renderPRTNTable();
        showToast(`${checkboxes.length} items moved to Debit Note list!`, "success");

        const selectAllCB = document.getElementById('selectAllExp');
        if (selectAllCB) selectAllCB.checked = false;
        checkboxes.forEach(cb => { cb.checked = false; });

        const venInp = document.getElementById('prtnVendor');
        if (venInp) venInp.focus();
    }, 300);
}

// =========================================================================
// 3. RETURNS MODULE (PATIENT SALE RETURN + VENDOR DEBIT NOTE)
// =========================================================================

function switchReturnTab(tabId, btnEl) {
    const parent = btnEl.closest('.module-shell');
    if (!parent) return;
    parent.querySelectorAll('.im-tab-content').forEach(el => el.classList.remove('active'));
    parent.querySelectorAll('.im-tab-btn').forEach(el => el.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');
    btnEl.classList.add('active');

    if (tabId === 'rtn-vendor') {
        document.getElementById('prtnDate').valueAsDate = new Date();
    }
}

function searchConsolidatedPatient() {
    const pName = document.getElementById('rtnSearchPatName').value.trim();
    const mrn = document.getElementById('rtnSearchMRN').value.trim();
    const billNo = document.getElementById('rtnSearchBillNo').value.trim();
    const fromDate = document.getElementById('rtnFromDate').value;
    const toDate = document.getElementById('rtnToDate').value;

    if (!pName && !mrn && !billNo) return alert("Please enter Patient Name, MRN or Bill No to search.");

    const btn = document.querySelector('#rtn-patient .btn-dispatch');
    const originalText = btn.innerText;
    btn.innerText = "Searching...";
    btn.disabled = true;
    showToast("Fetching Patient History from Database...", "success");

    apiGet("getPatientSaleHistory", {
        unitName: loggedInUnit,
        patientName: pName,
        mrn: mrn,
        billNo: billNo,
        fromDate: fromDate,
        toDate: toDate
    })
        .then(data => {
            if (data.success && data.items && data.items.length > 0) {
                currentConsolidatedData = data;
                fetchedReturnRows = data.items;
                openReturnSelectionModal();
            } else {
                alert("No sale history found for this criteria.\nOr all sold items have already been returned.");
                document.getElementById('rtnPatientSection').style.display = 'none';
            }
        })
        .catch(() => alert("Error fetching patient data."))
        .finally(() => {
            btn.innerText = originalText;
            btn.disabled = false;
        });
}

function openReturnSelectionModal() {
    document.getElementById('returnSelectionModal').style.display = 'flex';
    const tbody = document.getElementById('popReturnItemsBody');
    tbody.innerHTML = '';

    fetchedReturnRows.forEach((item, idx) => {
        const tr = document.createElement('tr');
        tr.style.cursor = "pointer";
        tr.setAttribute('data-idx', idx);
        tr.setAttribute('data-code', item.code);
        tr.ondblclick = function () {
            const input = this.querySelector('.pop-rtn-qty');
            input.value = item.availableQty;
            input.style.backgroundColor = "#ffcdd2";
            setTimeout(() => { input.style.backgroundColor = "transparent"; }, 300);
        };

        tr.innerHTML = `
            <td style="color:#2c598f; font-weight:bold; font-size:12px;">${item.billNo}</td>
            <td style="font-size:12px; color:#7f8c8d;">${String(item.dateStr).split(" ")[0]}</td>
            <td><b>${item.name}</b><br><span style="font-size:11px; color:#7f8c8d;">Code: ${item.code}</span></td>
            <td style="text-align:center;">${item.batch}</td>
            <td style="text-align:center;">${Number(item.mrp || 0).toFixed(2)}</td>
            <td style="text-align:center; font-weight:bold; color:#e67e22;">${Number(item.netRate || 0).toFixed(2)}</td>
            <td style="text-align:center; font-weight:bold; color:#1b5e20; background:#e8f5e9;">${item.availableQty}</td>
            <td style="text-align:center;">
                <input type="number" class="pop-rtn-qty" min="0" max="${item.availableQty}" value="0"
                    oninput="if(Number(this.value) > ${item.availableQty}) { alert('Cannot return more than sold qty!'); this.value = ${item.availableQty}; }"
                    onfocus="this.select()"
                    style="width:80%; padding:6px; text-align:center; border:2px solid #ffcdd2; border-radius:4px; outline:none; font-weight:bold; color:#c62828;">
            </td>
        `;
        tbody.appendChild(tr);
    });

    const scanner = document.getElementById('modalReturnScanner');
    if (scanner) {
        scanner.value = '';
        setTimeout(() => scanner.focus(), 100);
    }
}

function loadSelectedReturnItems() {
    const selectedItems = [];
    document.querySelectorAll('#popReturnItemsBody tr').forEach(tr => {
        const idx = tr.getAttribute('data-idx');
        const rtnQty = parseFloat(tr.querySelector('.pop-rtn-qty').value) || 0;
        if (rtnQty > 0) {
            const item = fetchedReturnRows[idx];
            item.returningQty = rtnQty;
            selectedItems.push(item);
        }
    });

    if (selectedItems.length === 0) return alert("Please enter Return Qty for at least one item.");
    document.getElementById('returnSelectionModal').style.display = 'none';
    renderMainReturnScreen(selectedItems);
}

function renderMainReturnScreen(items) {
    document.getElementById('rtnPatientSection').style.display = 'block';

    let isCredit = false;
    if (currentConsolidatedData && currentConsolidatedData.primaryType) {
        isCredit = currentConsolidatedData.primaryType.includes("Credit");
        document.getElementById('rtnConsMRN').innerText = currentConsolidatedData.mrn || "-";
        document.getElementById('rtnConsPatient').innerText = currentConsolidatedData.patient || "-";
        document.getElementById('rtnConsType').innerText = currentConsolidatedData.primaryType || "-";
    }

    const lblRefund = document.getElementById('lblRefundText');
    if (lblRefund) lblRefund.innerText = isCredit ? "TOTAL CREDIT ADJUSTMENT (NO CASH)" : "TOTAL CASH REFUND AMOUNT";

    const tbody = document.getElementById('rtnConsItemsBody');
    tbody.innerHTML = '';
    let totalRefund = 0;

    items.forEach((item, idx) => {
        const rowAmt = item.returningQty * Number(item.netRate || 0);
        totalRefund += rowAmt;

        const tr = document.createElement('tr');
        tr.setAttribute('data-billno', item.billNo);
        tr.setAttribute('data-code', item.code);
        tr.setAttribute('data-batch', item.batch);
        tr.setAttribute('data-rtnqty', item.returningQty);

        tr.innerHTML = `
            <td style="text-align:center; font-weight:bold;">${idx + 1}</td>
            <td><b>${item.name}</b><br><span style="font-size:11px; color:#e67e22;">Bill: ${item.billNo}</span></td>
            <td style="text-align:center;">${item.batch}</td>
            <td style="text-align:center; font-weight:bold; color:#1b5e20; background:#e8f5e9;">${item.availableQty}</td>
            <td style="text-align:right;">${Number(item.netRate || 0).toFixed(2)}</td>
            <td style="text-align:center; font-weight:bold; color:#c62828;">${item.returningQty}</td>
            <td style="text-align:right; font-weight:bold; color:#c62828;">${rowAmt.toFixed(2)}</td>
        `;
        tbody.appendChild(tr);
    });

    document.getElementById('rtnTotalRefund').innerText = Math.round(totalRefund).toFixed(2);
}

async function processConsolidatedReturn() {
    const totalRefund = parseFloat(document.getElementById('rtnTotalRefund').innerText) || 0;
    if (totalRefund <= 0) return alert("No valid return amount.");

    const remark = document.getElementById('rtnRemark').value.trim();
    if (remark.length < 10) {
        alert("MANDATORY: Please enter valid Mobile Number and Name of the person returning the medicine/receiving cash.");
        document.getElementById('rtnRemark').focus();
        return;
    }

    const itemsToReturn = [];
    document.querySelectorAll('#rtnConsItemsBody tr').forEach(tr => {
        itemsToReturn.push({
            billNo: tr.getAttribute('data-billno'),
            code: tr.getAttribute('data-code'),
            batch: tr.getAttribute('data-batch'),
            returningQty: parseFloat(tr.getAttribute('data-rtnqty')) || 0,
            name: tr.cells[1].innerText.split('\n')[0].trim(),
            netRate: parseFloat(tr.cells[4].innerText),
            amount: parseFloat(tr.cells[6].innerText)
        });
    });

    const isCredit = currentConsolidatedData.primaryType.includes("Credit");
    const refundMode = isCredit ? "IPD-Credit Adjustment" : "Cash Refund";
    const confMsg = isCredit
        ? "⚠️ IPD CREDIT PATIENT.\nAmount will be credited to patient's ledger.\n\nTotal Credit Adjustment: ₹" + totalRefund
        : "CASH REFUND. Handover cash to patient.\n\nRefund Amount: ₹" + totalRefund;

    if (!confirm(confMsg + "\n\nDo you want to process this return?")) return;
    if (!(await verifyUserPasskey("Sale Return Processing"))) return;

    const btn = document.querySelector('#rtnPatientSection .btn-dispatch:last-child');
    const originalText = btn.innerText;
    btn.innerText = "Processing...";
    btn.disabled = true;

    apiPost("processSaleReturn", {
        unitName: loggedInUnit,
        patientName: currentConsolidatedData.patient,
        mrn: currentConsolidatedData.mrn,
        refundMode: refundMode,
        remark: remark,
        totalRefund: totalRefund,
        items: itemsToReturn,
        operatorName: lastVerifiedUser || loggedInName
    })
        .then(data => {
            if (data.success) {
                showToast("Return Processed Successfully! RTN No: " + data.rtnNo, "success");
                document.getElementById('rtnPatientSection').style.display = "none";
                document.getElementById('rtnSearchPatName').value = "";
                document.getElementById('rtnSearchMRN').value = "";
                document.getElementById('rtnSearchBillNo').value = "";
                document.getElementById('rtnRemark').value = "";
                currentConsolidatedData = null;
                fetchedReturnRows = [];
                refreshPharmacyData();
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(err => {
            console.error(err);
            alert("System Error processing return.");
        })
        .finally(() => {
            btn.innerText = originalText;
            btn.disabled = false;
        });
}

// ---------------- VENDOR RETURN (DEBIT NOTE) ----------------
function addPRTNMedicine() {
    const m = prtnSelectedMed;
    const qty = parseFloat(document.getElementById('prtnQtyInput').value);
    const batchInput = document.getElementById('prtnBatchInput');
    const batchExp = batchInput.value;

    if (!m) return alert("Select medicine first!");
    if (!batchExp || batchExp.includes("--") || batchExp === "No Stock") return alert("Select valid batch!");
    if (isNaN(qty) || qty <= 0) return alert("Enter valid quantity!");

    const stock = parseFloat(batchInput.getAttribute('data-stock')) || 0;
    if (qty > stock) {
        alert(`Insufficient Stock! Available: ${stock}`);
        document.getElementById('prtnQtyInput').value = stock;
        return;
    }

    prtnItemsList.push({
        id: Date.now(),
        code: m.code,
        name: m.name.split("|")[0].trim(),
        batch: batchExp,
        qty: qty,
        purRate: parseFloat(batchInput.getAttribute('data-purrate')) || 0,
        gst: m.gst || 0,
        stock: stock
    });

    renderPRTNTable();
    prtnSelectedMed = null;
    document.getElementById('prtnMedSearch').value = "";
    document.getElementById('prtnBatchInput').value = "-- Select Batch --";
    document.getElementById('prtnQtyInput').value = "";
    document.getElementById('prtnMedSearch').focus();
}

function renderPRTNTable() {
    const tbody = document.getElementById('prtnTableBody');
    tbody.innerHTML = '';
    let totalVal = 0;

    if (prtnItemsList.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding: 40px; color:#94a3b8; font-size:15px;">Search and select medicine to add to Return List.</td></tr>';
        document.getElementById('prtnTotalValue').innerText = "0.00";
        return;
    }

    prtnItemsList.forEach((item, idx) => {
        const baseAmt = item.qty * item.purRate;
        const netAmt = baseAmt + (baseAmt * (item.gst / 100));
        totalVal += netAmt;

        tbody.innerHTML += `<tr>
            <td style="text-align:center; font-weight:bold;">${idx + 1}</td>
            <td><b>${item.name}</b><br><span style="font-size:11px; color:#7f8c8d;">${item.code}</span></td>
            <td class="center">${item.batch}</td>
            <td class="center">
                <input type="number" min="1" max="${item.stock}" value="${item.qty}" onchange="updatePRTNQty(${item.id}, this.value)" style="width: 80%; padding: 6px; text-align: center; border: 2px solid #ffcdd2; border-radius: 4px; outline: none; font-weight: bold; color: #c62828;">
            </td>
            <td class="center">
                <input type="number" min="0" step="0.01" value="${item.purRate}" onchange="updatePRTNRate(${item.id}, this.value)" title="Estimated Pur Rate (MRP-30%). Change if required." style="width: 80%; padding: 6px; text-align: center; border: 1px solid #ced4da; border-radius: 4px; outline: none; font-weight:bold;">
            </td>
            <td class="center" style="font-weight:bold;">${item.gst}%</td>
            <td class="center" style="font-weight:bold; color:#1b5e20; font-size:15px;">${netAmt.toFixed(2)}</td>
            <td class="center">
                <button class="action-icon danger" onclick="removePRTNItem(${item.id})"><span class="material-symbols-outlined">delete</span></button>
            </td>
        </tr>`;
    });

    document.getElementById('prtnTotalValue').innerText = totalVal.toFixed(2);
}

function updatePRTNQty(id, newQty) {
    const item = prtnItemsList.find(i => i.id === id);
    if (!item) return;
    let nq = parseFloat(newQty);
    if (nq > item.stock) { alert('Cannot exceed available stock!'); nq = item.stock; }
    if (nq <= 0) { alert('Qty must be at least 1'); nq = 1; }
    item.qty = nq;
    renderPRTNTable();
}

function updatePRTNRate(id, newRate) {
    const item = prtnItemsList.find(i => i.id === id);
    if (!item) return;
    let nr = parseFloat(newRate);
    if (isNaN(nr) || nr < 0) nr = 0;
    item.purRate = nr;
    renderPRTNTable();
}

function removePRTNItem(id) {
    prtnItemsList = prtnItemsList.filter(i => i.id !== id);
    renderPRTNTable();
}

async function submitPurchaseReturn() {
    const vendor = document.getElementById('prtnVendor').value.trim();
    const reason = document.getElementById('prtnReason').value;
    const totalVal = parseFloat(document.getElementById('prtnTotalValue').innerText) || 0;

    if (!vendor) return alert("Please select a Vendor Name.");
    if (prtnItemsList.length === 0) return alert("Please add at least one medicine to return.");
    if (!confirm(`Are you sure you want to generate a Debit Note for ₹${totalVal} against Vendor: ${vendor}?`)) return;
    if (!(await verifyUserPasskey("Generate Purchase Return (Debit Note)"))) return;

    const btn = document.querySelector('#rtn-vendor .btn-dispatch:last-child');
    const origText = btn.innerText;
    btn.innerText = "Processing...";
    btn.disabled = true;

    apiPost("savePurchaseReturn", {
        unitName: loggedInUnit,
        vendorName: vendor,
        reason: reason,
        totalValue: totalVal,
        items: prtnItemsList,
        returnedBy: loggedInName,
        approvedBy: lastVerifiedUser || loggedInName
    })
        .then(data => {
            if (data.success) {
                showToast("Debit Note Generated! PRN: " + data.prnNo, "success");
                alert(`✅ Debit Note Generated Successfully!\nPRN No: ${data.prnNo}\nTotal Value: ₹${totalVal}\n\nLive Stock has been deducted.`);
                prtnItemsList = [];
                renderPRTNTable();
                document.getElementById('prtnVendor').value = "";
                refreshPharmacyData();
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(() => alert("System error processing Purchase Return."))
        .finally(() => {
            btn.innerText = origText;
            btn.disabled = false;
        });
}

// =========================================================================
// 4. DOM EVENT BINDINGS (STN, AUDIT, VENDOR RETURN & RETURN SCANNER)
// =========================================================================

document.addEventListener('DOMContentLoaded', function () {
    // A. STN Medicine Search
    const stnMedInput = document.getElementById('stnMedSearch');
    const stnMedDropdown = document.getElementById('stnMedDropdown');
    let stn_currentFocus = -1;

    if (stnMedInput && stnMedDropdown) {
        stnMedInput.addEventListener('keydown', function (e) {
            const x = stnMedDropdown.getElementsByClassName("med-item");
            if (!x || x.length === 0) return;
            if (e.key === "ArrowDown") {
                stn_currentFocus++;
                highlightDropdownItem_(x, stn_currentFocus, idx => { stn_currentFocus = idx; });
                e.preventDefault();
            } else if (e.key === "ArrowUp") {
                stn_currentFocus--;
                highlightDropdownItem_(x, stn_currentFocus, idx => { stn_currentFocus = idx; });
                e.preventDefault();
            } else if (e.key === "Enter") {
                e.preventDefault();
                if (stn_currentFocus > -1) x[stn_currentFocus].click();
            }
        });

        stnMedInput.addEventListener('input', function () {
            stn_currentFocus = -1;
            const val = this.value.toUpperCase().replace(/-/g, ' ').trim();
            stnMedDropdown.innerHTML = '';
            if (!val) { stnMedDropdown.style.display = 'none'; return; }

            const tokens = val.split(" ");
            let count = 0;
            for (let i = 0; i < globalMedDetails.length; i++) {
                const m = globalMedDetails[i];
                const searchSpace = (m.code + " " + m.name).toUpperCase().replace(/-/g, ' ');
                if (tokens.every(token => searchSpace.includes(token))) {
                    const div = document.createElement('div');
                    div.className = "med-item";
                    div.innerHTML = `<div class="med-brand">${m.name.split("|")[0].trim()} <span style="font-size:11px; color:#4276b6;">[${m.code}]</span></div>`;
                    div.addEventListener('click', function () {
                        stnSelectedMed = m;
                        stnMedInput.value = m.name.split("|")[0].trim();
                        stnMedDropdown.style.display = 'none';

                        const bInput = document.getElementById('stnBatchInput');
                        const bDropdown = document.getElementById('stnBatchList');
                        bInput.value = "";
                        bDropdown.innerHTML = '';

                        const availableBatches = globalBatches.filter(b => codesMatch(b.code, m.code) && parseFloat(b.stock) > 0);
                        if (availableBatches.length === 0) {
                            bInput.value = "No Stock";
                            stnMedInput.focus();
                            return;
                        }

                        availableBatches.forEach(b => {
                            const bDiv = document.createElement('div');
                            bDiv.className = "med-item";
                            bDiv.innerHTML = `<div style="display:flex; justify-content:space-between; width:100%;">
                                <strong>${b.batchExp}</strong><span style="color:#27ae60; font-weight:bold;">Stock: ${b.stock}</span>
                            </div>`;
                            bDiv.addEventListener('click', function (ev) {
                                ev.stopPropagation();
                                bInput.value = b.batchExp;
                                bInput.setAttribute('data-mrp', b.mrp);
                                bInput.setAttribute('data-stock', b.stock);
                                bInput.setAttribute('data-purrate', (b.mrp * 0.70).toFixed(2));
                                bDropdown.style.display = 'none';
                                document.getElementById('stnQtyInput').focus();
                            });
                            bDropdown.appendChild(bDiv);
                        });

                        if (availableBatches.length === 1) {
                            bDropdown.children[0].click();
                        } else {
                            bInput.value = "-- Select Batch --";
                            bDropdown.style.display = 'block';
                            bInput.focus();
                            stnBatchFocus = 0;
                        }
                    });
                    stnMedDropdown.appendChild(div);
                    count++;
                }
                if (count > 25) break;
            }
            stnMedDropdown.style.display = count > 0 ? 'block' : 'none';
        });

        document.addEventListener('click', function (e) {
            if (e.target !== stnMedInput) stnMedDropdown.style.display = 'none';
            if (e.target !== document.getElementById('stnBatchInput')) {
                const stnBL = document.getElementById('stnBatchList');
                if (stnBL) stnBL.style.display = 'none';
            }
        });
    }

    // B. Stock Audit Medicine Search
    const auditMedInput = document.getElementById('auditMedSearch');
    const auditMedDropdown = document.getElementById('auditMedDropdown');

    if (auditMedInput && auditMedDropdown) {
        auditMedInput.addEventListener('keydown', function (e) {
            const x = auditMedDropdown.getElementsByClassName("med-item");
            if (!x || x.length === 0) return;
            if (e.key === "ArrowDown") {
                auditMedFocus++;
                highlightDropdownItem_(x, auditMedFocus, idx => { auditMedFocus = idx; });
                e.preventDefault();
            } else if (e.key === "ArrowUp") {
                auditMedFocus--;
                highlightDropdownItem_(x, auditMedFocus, idx => { auditMedFocus = idx; });
                e.preventDefault();
            } else if (e.key === "Enter") {
                e.preventDefault();
                if (auditMedFocus > -1) x[auditMedFocus].click();
            }
        });

        auditMedInput.addEventListener('input', function () {
            auditMedFocus = -1;
            const val = this.value.toUpperCase().replace(/-/g, ' ').trim();
            auditMedDropdown.innerHTML = '';
            if (!val) { auditMedDropdown.style.display = 'none'; return; }

            const tokens = val.split(" ");
            let count = 0;
            for (let i = 0; i < globalMedDetails.length; i++) {
                const m = globalMedDetails[i];
                const searchSpace = (m.code + " " + m.name).toUpperCase().replace(/-/g, ' ');
                if (tokens.every(token => searchSpace.includes(token))) {
                    const div = document.createElement('div');
                    div.className = "med-item";
                    div.innerHTML = `<div class="med-brand">${m.name.split("|")[0].trim()} <span style="font-size:11px; color:#4276b6;">[${m.code}]</span></div>`;
                    div.addEventListener('click', function () {
                        auditMedInput.value = "";
                        auditMedDropdown.style.display = 'none';
                        loadMedicineBatchesForAudit(m);
                    });
                    auditMedDropdown.appendChild(div);
                    count++;
                }
                if (count > 25) break;
            }
            auditMedDropdown.style.display = count > 0 ? 'block' : 'none';
        });

        document.addEventListener('click', function (e) {
            if (e.target !== auditMedInput) auditMedDropdown.style.display = 'none';
        });
    }

    // C. Vendor Return Medicine Search
    const prtnMedInput = document.getElementById('prtnMedSearch');
    const prtnMedDropdown = document.getElementById('prtnMedDropdown');

    if (prtnMedInput && prtnMedDropdown) {
        prtnMedInput.addEventListener('keydown', function (e) {
            const x = prtnMedDropdown.getElementsByClassName("med-item");
            if (!x || x.length === 0) return;
            if (e.key === "ArrowDown") {
                prtn_currentFocus++;
                highlightDropdownItem_(x, prtn_currentFocus, idx => { prtn_currentFocus = idx; });
                e.preventDefault();
            } else if (e.key === "ArrowUp") {
                prtn_currentFocus--;
                highlightDropdownItem_(x, prtn_currentFocus, idx => { prtn_currentFocus = idx; });
                e.preventDefault();
            } else if (e.key === "Enter") {
                e.preventDefault();
                if (prtn_currentFocus > -1) x[prtn_currentFocus].click();
            }
        });

        prtnMedInput.addEventListener('input', function () {
            prtn_currentFocus = -1;
            const val = this.value.toUpperCase().replace(/-/g, ' ').trim();
            prtnMedDropdown.innerHTML = '';
            if (!val) { prtnMedDropdown.style.display = 'none'; return; }

            const tokens = val.split(" ");
            let count = 0;
            for (let i = 0; i < globalMedDetails.length; i++) {
                const m = globalMedDetails[i];
                const searchSpace = (m.code + " " + m.name).toUpperCase().replace(/-/g, ' ');
                if (tokens.every(token => searchSpace.includes(token))) {
                    const div = document.createElement('div');
                    div.className = "med-item";
                    div.innerHTML = `<div class="med-brand">${m.name.split("|")[0].trim()} <span style="font-size:11px; color:#4276b6;">[${m.code}]</span></div>`;
                    div.addEventListener('click', function () {
                        prtnSelectedMed = m;
                        prtnMedInput.value = m.name.split("|")[0].trim();
                        prtnMedDropdown.style.display = 'none';

                        const bInput = document.getElementById('prtnBatchInput');
                        const bDropdown = document.getElementById('prtnBatchList');
                        bInput.value = "";
                        bDropdown.innerHTML = '';

                        const availableBatches = globalBatches.filter(b => codesMatch(b.code, m.code) && parseFloat(b.stock) > 0);
                        if (availableBatches.length === 0) {
                            bInput.value = "No Stock";
                            prtnMedInput.focus();
                            return;
                        }

                        availableBatches.forEach(b => {
                            const bDiv = document.createElement('div');
                            bDiv.className = "med-item";
                            bDiv.innerHTML = `<div style="display:flex; justify-content:space-between; width:100%;">
                                <strong>${b.batchExp}</strong><span style="color:#27ae60; font-weight:bold;">Stock: ${b.stock}</span>
                            </div>`;
                            bDiv.addEventListener('click', function (ev) {
                                ev.stopPropagation();
                                bInput.value = b.batchExp;
                                bInput.setAttribute('data-mrp', b.mrp);
                                bInput.setAttribute('data-stock', b.stock);
                                bInput.setAttribute('data-purrate', (b.mrp * 0.70).toFixed(2));
                                bDropdown.style.display = 'none';
                                document.getElementById('prtnQtyInput').focus();
                            });
                            bDropdown.appendChild(bDiv);
                        });

                        if (availableBatches.length === 1) {
                            bDropdown.children[0].click();
                        } else {
                            bInput.value = "-- Select Batch --";
                            bDropdown.style.display = 'block';
                            bInput.focus();
                            prtnBatchFocus = 0;
                        }
                    });
                    prtnMedDropdown.appendChild(div);
                    count++;
                }
                if (count > 25) break;
            }
            prtnMedDropdown.style.display = count > 0 ? 'block' : 'none';
        });

        document.addEventListener('click', function (e) {
            if (e.target !== prtnMedInput) prtnMedDropdown.style.display = 'none';
            if (e.target !== document.getElementById('prtnBatchInput')) {
                const prtnBL = document.getElementById('prtnBatchList');
                if (prtnBL) prtnBL.style.display = 'none';
            }
        });
    }

    // D. Return Selection Modal Scanner (BUG FIX: Target #popReturnItemsBody directly)
    const modalScan = document.getElementById('modalReturnScanner');
    if (modalScan) {
        modalScan.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const scannedVal = this.value.trim().toUpperCase();
            if (!scannedVal) return;

            const isQR = scannedVal.includes('|');
            const parts = isQR ? scannedVal.split('|') : [scannedVal];
            const rawScanCode = parts[0].trim();
            const scanBatch = parts.length > 1 ? parts[1].trim() : "";

            const exactMatch = globalMedDetails.find(m =>
                codesMatch(m.code, rawScanCode) ||
                (m.barcode && String(m.barcode).trim().toUpperCase() === rawScanCode)
            );
            const targetProductCode = exactMatch ? exactMatch.code : rawScanCode;

            const modalTableBody = document.getElementById('popReturnItemsBody');
            if (!modalTableBody) {
                this.value = "";
                return;
            }

            const rows = Array.from(modalTableBody.querySelectorAll('tr'));
            let qtyAdded = false;

            for (const r of rows) {
                const rowCode = r.getAttribute('data-code') || "";
                const batchCellText = r.cells[3] ? r.cells[3].innerText.toUpperCase() : "";

                const codeMatch = codesMatch(rowCode, targetProductCode);
                const batchMatch = scanBatch ? batchCellText.includes(scanBatch) : true;

                if (codeMatch && batchMatch) {
                    const qtyInput = r.querySelector('.pop-rtn-qty');
                    const maxQty = parseFloat(r.cells[6].innerText) || 0;
                    if (qtyInput) {
                        const currentQty = parseFloat(qtyInput.value) || 0;
                        if (currentQty < maxQty) {
                            qtyInput.value = currentQty + 1;
                            qtyInput.dispatchEvent(new Event('input'));
                            qtyInput.dispatchEvent(new Event('change'));
                            r.style.transition = "background 0.3s";
                            r.style.backgroundColor = "#dcfce7";
                            setTimeout(() => { r.style.backgroundColor = ""; }, 500);
                            qtyAdded = true;
                            break;
                        }
                    }
                }
            }

            if (!qtyAdded) {
                alert("⚠️ Item not found in this bill OR Maximum Return Quantity already reached!");
            }
            this.value = "";
        });
    }
});
