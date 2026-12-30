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
                btn.innerHTML = '<span class="material-symbols-outlined" style="font-size: 16px; vertical-align: middle;">
