/**
 * =========================================================================
 * CareSync ERP - Pharmacy Shell, Pending Indents & POS Sale Billing
 * =========================================================================
 */

let isBillSavingInProgress = false;
let pharmacyRefreshInterval = null;

function initPharmacy() {
    fetchMasterData();
    fetchPendingIndents(true);

    const roleCheck = String(currentRole).toUpperCase().trim();
    if (roleCheck === "PURCHASE ASSISTANT" || roleCheck === "PURCHASE MANAGER") {
        const purBtn = document.querySelector('.pharmacy-nav button[data-view="purchase"]');
        switchPharmacyView('purchase', purBtn);
    } else {
        const saleBtn = document.querySelector('.pharmacy-nav button[data-view="sale"]');
        switchPharmacyView('sale', saleBtn);
        startWalkInSale();
    }

    if (pharmacyRefreshInterval) clearInterval(pharmacyRefreshInterval);
    pharmacyRefreshInterval = setInterval(() => fetchPendingIndents(false), 30000);
}

function togglePharmacySidebar() {
    document.getElementById('pharmacySidebar').classList.toggle('collapsed');
}

function switchPharmacyView(viewName, btn) {
    document.querySelectorAll('.pharmacy-view').forEach(el => el.classList.remove('active'));
    const view = document.getElementById('pharmacyView-' + viewName);
    if (view) view.classList.add('active');

    document.querySelectorAll('.pharmacy-nav button').forEach(el => {
        el.classList.toggle('active', el.dataset.view === viewName);
    });
    if (btn) btn.classList.add('active');

    if (viewName === 'sale' || viewName === 'dashboard') {
        fetchPendingIndents(false);
    } else if (viewName === 'indents') {
        if (globalIndentHistory.length === 0 && typeof fetchIndentHistory === "function") {
            fetchIndentHistory();
        }
    } else if (viewName === 'purchase') {
        if (typeof fetchPendingPRs === "function") fetchPendingPRs();
        if (typeof fetchPendingPOs === "function") fetchPendingPOs();

        const roleCheck = String(currentRole).toUpperCase().trim();
        const actionBtns = document.getElementById('purchaseActionButtons');
        const prSec = document.getElementById('prMasterSection');
        const poSec = document.getElementById('poMasterSection');

        if (roleCheck === "PURCHASE ASSISTANT") {
            if (actionBtns) actionBtns.style.display = 'none';
            if (prSec) prSec.style.display = 'block';
            if (poSec) poSec.style.display = 'block';
        } else if (roleCheck === "PURCHASE MANAGER") {
            if (actionBtns) actionBtns.style.display = 'none';
            if (prSec) prSec.style.display = 'none';
            if (poSec) poSec.style.display = 'block';
        } else {
            if (actionBtns) actionBtns.style.display = 'flex';
            if (prSec) prSec.style.display = 'block';
            if (poSec) poSec.style.display = 'block';
        }
    } else if (viewName === 'accounts') {
        if (typeof fetchDailyExpenses === "function") fetchDailyExpenses();
    }
}

function refreshPharmacyData() {
    const btn = document.getElementById('btnPharmaRefresh');
    if (btn) {
        btn.innerText = "Refreshing...";
        btn.disabled = true;
        btn.style.opacity = "0.7";
    }

    fetchMasterData();
    fetchPendingIndents(true);

    setTimeout(() => {
        if (btn) {
            btn.innerText = "Refresh";
            btn.disabled = false;
            btn.style.opacity = "1";
        }
        showToast("Pharmacy Data Refreshed!", "success");
    }, 1500);
}

// ---------------- PENDING INDENTS MODAL ----------------
function fetchPendingIndents(isManual = false) {
    const listEl = document.getElementById('modalIndentList');
    if (isManual && listEl) {
        listEl.innerHTML = '<p style="text-align:center; color: #7f8c8d;">Loading data...</p>';
    }

    apiGet("getPendingIndents")
        .then(data => {
            const grouped = {};
            (data || []).forEach(row => {
                if (!grouped[row.indentNo]) {
                    grouped[row.indentNo] = {
                        indentNo: row.indentNo,
                        date: row.date,
                        ward: row.ward,
                        patientName: row.patient,
                        doctor: row.doctor,
                        status: row.status || "Pending", // BUG FIX: Preserve status for Ready button state
                        submitUser: row.submitUser,
                        medicines: []
                    };
                }
                if (row.medicine) {
                    grouped[row.indentNo].medicines.push({ name: row.medicine, qty: row.qty });
                }
            });

            const rawIndents = Object.values(grouped);
            const filterText = loggedInUnit.toUpperCase().replace("-PHARMACY", "").trim();

            if (filterText && filterText !== "ADMIN") {
                allIndents = rawIndents.filter(ind => String(ind.ward).toUpperCase().includes(filterText));
            } else {
                allIndents = rawIndents;
            }

            const pCount = document.getElementById('pendingSaleCount');
            const kpiCount = document.getElementById('kpiPendingIndents');
            if (pCount) pCount.innerText = allIndents.length;
            if (kpiCount) kpiCount.innerText = allIndents.length;

            renderIndentList(allIndents);
        })
        .catch(e => console.error("Error fetching indents:", e));
}

function renderIndentList(indents) {
    const container = document.getElementById('modalIndentList');
    if (!container) return;

    if (!indents || indents.length === 0) {
        container.innerHTML = '<p style="text-align:center; color:#27ae60; font-weight: 500;">No pending indents!</p>';
        return;
    }

    let html = "", hasNewUrgent = false, hasNewNormal = false;
    indents.forEach(ind => {
        const isUrgent = String(ind.patientName).includes("[URGENT]");
        const cleanPatient = String(ind.patientName).replace("[URGENT] ", "").trim();
        const pillClass = ind.status === 'Ready for Collection' ? 'status-done' : 'status-pending';

        if (!notifiedIndents.has(ind.indentNo)) {
            notifiedIndents.add(ind.indentNo);
            if (isUrgent) hasNewUrgent = true;
            else hasNewNormal = true;

            if ("Notification" in window && Notification.permission === "granted") {
                new Notification(isUrgent ? "🚨 URGENT INDENT" : "💊 New Pharmacy Indent", {
                    body: `Ward: ${ind.ward}\nPatient: ${cleanPatient}`,
                    icon: "https://cdn-icons-png.flaticon.com/512/4320/4320337.png"
                });
            }
        }

        const safeJson = JSON.stringify(ind).replace(/'/g, "&#39;");
        html += `<div class="indent-card ${isUrgent ? 'urgent' : ''}" onclick='viewIndentInModal(${safeJson})'>
            <div class="indent-header">
                <span>${ind.indentNo}</span>
                <span class="status-pill ${pillClass}">${ind.status || 'Pending'}</span>
            </div>
            <div style="color: #333; font-size: 14px;"><strong>${cleanPatient}</strong> (${ind.ward})</div>
            <div style="color:#7f8c8d; font-size:12px; margin-top:6px;">${formatCDate(ind.date)}</div>
        </div>`;
    });

    container.innerHTML = html;
    if (hasNewUrgent || hasNewNormal) playBeep();
}

function openIndentModal() {
    document.getElementById('indentModal').style.display = 'flex';
    document.getElementById('modalIndentDetails').style.display = 'none';
    document.getElementById('modalIndentPlaceholder').style.display = 'flex';

    const searchBox = document.getElementById('p_indentSearch');
    if (searchBox) {
        searchBox.value = '';
        filterPendingIndents();
        setTimeout(() => searchBox.focus(), 100);
    }
}

function filterPendingIndents() {
    const val = document.getElementById('p_indentSearch').value.toUpperCase().trim();
    if (!val) {
        renderIndentList(allIndents);
        return;
    }

    const filtered = allIndents.filter(ind => {
        return String(ind.patientName).toUpperCase().includes(val) ||
            String(ind.ward).toUpperCase().includes(val) ||
            String(ind.indentNo).toUpperCase().includes(val);
    });
    renderIndentList(filtered);
}

function viewIndentInModal(ind) {
    currentModalIndentData = ind;
    document.getElementById('modalIndentPlaceholder').style.display = 'none';
    document.getElementById('modalIndentDetails').style.display = 'flex';

    const readyBtn = document.getElementById('p_readyBtn');
    if (readyBtn) {
        if (ind.status === 'Ready for Collection') {
            readyBtn.disabled = true;
            readyBtn.style.backgroundColor = '#95a5a6';
            readyBtn.style.cursor = 'not-allowed';
            readyBtn.innerText = "Ready ✓";
        } else {
            readyBtn.disabled = false;
            readyBtn.style.backgroundColor = '#f39c12';
            readyBtn.style.cursor = 'pointer';
            readyBtn.innerText = "Ready for Collection";
        }
    }

    const cleanPat = String(ind.patientName).replace("[URGENT] ", "").trim();
    document.getElementById('mdlPatName').innerText = cleanPat;
    document.getElementById('mdlWard').innerText = ind.ward;
    document.getElementById('mdlDoc').innerText = ind.doctor;
    document.getElementById('mdlTitle').innerText = "Indent: " + ind.indentNo;

    const tbody = document.getElementById('mdlMedList');
    tbody.innerHTML = '';
    (ind.medicines || []).forEach((m, idx) => {
        tbody.innerHTML += `<tr>
            <td>${idx + 1}</td>
            <td><b>${String(m.name).split("|")[0].trim()}</b></td>
            <td style="text-align:center;">${m.qty}</td>
        </tr>`;
    });
}

function convertModalToSale() {
    if (!currentModalIndentData) return;
    document.getElementById('indentModal').style.display = 'none';
    showPDetails(currentModalIndentData);
}

function cancelIndentFromModal() {
    if (!currentModalIndentData) return;
    const remark = prompt("Enter cancellation remark");
    if (remark === null) return;
    if (!remark.trim()) return alert("Cancellation remark is required.");

    apiPost("cancelIndent", { indentNo: currentModalIndentData.indentNo, remark: remark.trim() })
        .then(() => {
            showToast("Indent cancelled.", "success");
            document.getElementById('modalIndentDetails').style.display = 'none';
            document.getElementById('modalIndentPlaceholder').style.display = 'flex';
            currentModalIndentData = null;
            fetchPendingIndents(true);
        });
}

async function markAsReady() {
    if (!currentModalIndentData) return;
    if (!(await verifyUserPasskey("Ready for Collection"))) return;

    const actualPharmacist = lastVerifiedUser || loggedInName;
    const btn = document.getElementById('p_readyBtn');
    btn.innerHTML = "Updating...";
    btn.disabled = true;

    apiPost("markReadyForDispatch", {
        indentNo: currentModalIndentData.indentNo,
        pharmacyLogin: loggedInName,
        readyBy: actualPharmacist
    })
        .then(data => {
            if (data.success) {
                showToast("Marked as Ready!", "success");
                document.getElementById('indentModal').style.display = 'none';
                fetchPendingIndents(true);
            } else {
                showToast("Error updating status!", "error");
                btn.innerHTML = "Ready for Collection";
                btn.disabled = false;
            }
        })
        .catch(() => {
            showToast("Connection Error!", "error");
            btn.innerHTML = "Ready for Collection";
            btn.disabled = false;
        });
}

// ---------------- POS SEARCH, SCANNER & BILLING TABLE ----------------
document.addEventListener('DOMContentLoaded', function () {
    const billingTypeEl = document.getElementById('billingType');
    if (billingTypeEl) {
        billingTypeEl.addEventListener('change', function () {
            const isWalkIn = this.value === "Walk-in-Sale";
            document.getElementById('lblPatient').required = true;
            document.getElementById('lblDoctor').required = !isWalkIn;

            const patLabel = document.getElementById('lblPatient').parentElement.previousElementSibling;
            const docLabel = document.getElementById('lblDoctor').parentElement.previousElementSibling;
            if (patLabel) patLabel.innerHTML = isWalkIn ? 'Patient Name:' : 'Patient Name: <span style="color:red">*</span>';
            if (docLabel) docLabel.innerHTML = isWalkIn ? 'Prescribed By:' : 'Prescribed By: <span style="color:red">*</span>';
        });
    }

    const p_medInput = document.getElementById('p_medicineSearch');
    const p_medDropdown = document.getElementById('p_medDropdown');
    if (!p_medInput || !p_medDropdown) return;

    function addActiveP(x) {
        for (let i = 0; i < x.length; i++) x[i].classList.remove("autocomplete-active");
        if (p_currentFocus >= x.length) p_currentFocus = 0;
        if (p_currentFocus < 0) p_currentFocus = x.length - 1;
        x[p_currentFocus].classList.add("autocomplete-active");
        x[p_currentFocus].scrollIntoView({ block: "nearest", behavior: "smooth" });
    }

    p_medInput.addEventListener('keydown', function (e) {
        const x = p_medDropdown.getElementsByClassName("med-item");
        if (e.key === "ArrowDown") {
            if (x.length) { p_currentFocus++; addActiveP(x); }
            e.preventDefault();
            return;
        }
        if (e.key === "ArrowUp") {
            if (x.length) { p_currentFocus--; addActiveP(x); }
            e.preventDefault();
            return;
        }
        if (e.key === "Enter") {
            e.preventDefault();
            const scannedVal = p_medInput.value.trim().toUpperCase();
            if (!scannedVal) return;

            // 1. QR / Barcode Parsing (CODE|BATCH|EXPIRY)
            const isQR = scannedVal.includes('|');
            const parts = isQR ? scannedVal.split('|') : [scannedVal];
            const scannedCode = parts[0].trim();
            const scannedBatch = parts.length > 1 ? parts[1].trim() : "";

            // 2. Exact Match (Product Code OR Company Barcode)
            const exactMatch = globalMedDetails.find(m =>
                codesMatch(m.code, scannedCode) ||
                (m.barcode && String(m.barcode).trim().toUpperCase() === scannedCode)
            );

            if (exactMatch) {
                p_medInput.value = "";
                p_medDropdown.style.display = 'none';

                // 3. Indent Verification Mode (Already in bill table?)
                const tbody = document.getElementById('medicineTableBody');
                const existingRow = Array.from(tbody.children).find(row =>
                    codesMatch(row.getAttribute('data-code'), exactMatch.code)
                );

                if (existingRow) {
                    existingRow.style.transition = "background 0.3s";
                    existingRow.style.backgroundColor = "#dcfce7";
                    setTimeout(() => { existingRow.style.backgroundColor = ""; }, 1500);

                    const batchSelect = existingRow.querySelector('.sale-batch');
                    const qtyInput = existingRow.querySelector('.sale-qty-input');

                    if (isQR && scannedBatch && batchSelect && batchSelect.tagName === 'SELECT') {
                        const matchedOpt = Array.from(batchSelect.options).find(opt =>
                            String(opt.value).toUpperCase().includes(scannedBatch)
                        );
                        if (matchedOpt) {
                            batchSelect.value = matchedOpt.value;
                            calcSaleRow(batchSelect);
                            showToast("Verified & Batch Updated: " + exactMatch.name.split('|')[0], "success");
                            qtyInput.focus();
                        } else {
                            alert("⚠️ Scanned Batch '" + scannedBatch + "' not found in Active Stock!");
                            batchSelect.focus();
                        }
                    } else {
                        showToast("Medicine Verified! Please select Batch.", "success");
                        if (batchSelect) batchSelect.focus();
                    }
                    return;
                }

                // 4. Direct Add Mode
                currentSelectedMed = exactMatch;
                const bSelect = document.getElementById('p_medBatch');
                bSelect.innerHTML = '<option value="">-- Select Batch (F4) --</option>';
                const availableBatches = globalBatches.filter(b => codesMatch(b.code, exactMatch.code));

                availableBatches.forEach(b => {
                    const opt = document.createElement('option');
                    opt.value = b.batchExp;
                    opt.innerText = `${b.batchExp} (S:${b.stock})`;
                    opt.setAttribute('data-mrp', b.mrp);
                    opt.setAttribute('data-stock', b.stock);
                    bSelect.appendChild(opt);
                });

                if (isQR && scannedBatch) {
                    const matchedOpt = Array.from(bSelect.options).find(opt =>
                        String(opt.value).toUpperCase().includes(scannedBatch)
                    );
                    if (matchedOpt) {
                        bSelect.value = matchedOpt.value;
                        document.getElementById('p_medQty').value = 1;
                        addWalkInMedicine();
                        showToast("Scanned & Added!", "success");
                        return;
                    }
                }

                p_medInput.value = exactMatch.name.split('|')[0].trim();
                if (availableBatches.length === 1) {
                    bSelect.selectedIndex = 1;
                    document.getElementById('p_medQty').focus();
                } else {
                    bSelect.focus();
                }
                return;
            }

            // 5. Manual Dropdown Selection
            if (p_currentFocus > -1 && x.length > 0) {
                x[p_currentFocus].click();
            }
        }
    });

    p_medInput.addEventListener('input', function () {
        p_currentFocus = -1;
        const val = this.value.toUpperCase().replace(/-/g, ' ').trim();
        p_medDropdown.innerHTML = '';
        if (!val) {
            p_medDropdown.style.display = 'none';
            return;
        }

        const aliases = { "IV": "I V", "INJ": "INJECTION", "TAB": "TABLET" };
        const tokens = val.split(" ").map(w => aliases[w] ? aliases[w] : w).join(" ").split(" ");

        const matchedItems = [];
        for (let i = 0; i < globalMedDetails.length; i++) {
            const m = globalMedDetails[i];
            const searchSpace = (m.code + " " + m.name + " " + m.generic).toUpperCase().replace(/-/g, ' ');
            if (tokens.every(token => searchSpace.includes(token))) {
                matchedItems.push(m);
            }
        }

        const pHist = JSON.parse(localStorage.getItem('careSync_pharmaHistory')) || {};
        matchedItems.sort((a, b) => (pHist[b.code] || 0) - (pHist[a.code] || 0));

        let count = 0;
        for (let i = 0; i < matchedItems.length; i++) {
            const m = matchedItems[i];
            const div = document.createElement('div');
            div.className = "med-item";

            let lasaTag = "";
            if (m.lasa === "Look-Alike") lasaTag = `<span style="background:#dcfce7; color:#15803d; font-size:10px; padding:2px 6px; border-radius:10px; margin-left:5px; border:1px solid #bbf7d0;">🟢 Look-Alike</span>`;
            else if (m.lasa === "Sound-Alike") lasaTag = `<span style="background:#fef08a; color:#b45309; font-size:10px; padding:2px 6px; border-radius:10px; margin-left:5px; border:1px solid #fde047;">🟡 Sound-Alike</span>`;
            else if (m.lasa === "Both") lasaTag = `<span style="background:#fee2e2; color:#b91c1c; font-size:10px; padding:2px 6px; border-radius:10px; margin-left:5px; border:1px solid #fecaca;">🔴 LASA Alert</span>`;

            const riskTag = (m.risk === "Yes")
                ? `<span style="background:#fee2e2; color:#b91c1c; font-size:10px; padding:2px 6px; border-radius:10px; margin-left:5px; font-weight:bold; border:1px solid #fecaca;">⚠️ High Risk</span>`
                : "";

            div.innerHTML = `<div class="med-brand">${m.name.split("|")[0].trim()} <span style="font-size:11px; color:#4276b6;">[${m.code}]</span> ${lasaTag} ${riskTag}</div>` +
                (m.generic ? `<div class="med-comp" style="font-size:11px; color:#7f8c8d; margin-top:3px;">${m.generic}</div>` : "");

            div.addEventListener('click', function () {
                currentSelectedMed = m;
                p_medInput.value = m.name.split("|")[0].trim();
                p_medDropdown.style.display = 'none';

                pHist[m.code] = (pHist[m.code] || 0) + 1;
                localStorage.setItem('careSync_pharmaHistory', JSON.stringify(pHist));

                const bSelect = document.getElementById('p_medBatch');
                bSelect.innerHTML = '<option value="">-- Select Batch (F4) --</option>';
                const availableBatches = globalBatches.filter(b => codesMatch(b.code, m.code));
                availableBatches.forEach(b => {
                    const opt = document.createElement('option');
                    opt.value = b.batchExp;
                    opt.innerText = `${b.batchExp} (S:${b.stock})`;
                    opt.setAttribute('data-mrp', b.mrp);
                    opt.setAttribute('data-stock', b.stock);
                    bSelect.appendChild(opt);
                });

                if (availableBatches.length === 1) {
                    bSelect.selectedIndex = 1;
                    document.getElementById('p_medQty').focus();
                } else {
                    bSelect.focus();
                }
            });

            p_medDropdown.appendChild(div);
            count++;
            if (count > 25) break;
        }
        p_medDropdown.style.display = count > 0 ? 'block' : 'none';
    });

    document.addEventListener('click', function (e) {
        if (e.target !== p_medInput) p_medDropdown.style.display = 'none';
    });
});

function handleTopBatchKey(e) {
    if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('p_medQty').focus();
    }
}

function handleTopQtyKey(e) {
    if (e.key === 'Enter') {
        e.preventDefault();
        addWalkInMedicine();
    } else if (e.key === 'Tab') {
        e.preventDefault();
        document.getElementById('posBillDiscPct').focus();
    }
}

function startWalkInSale() {
    currentSelectedIndent = "Direct-Sale";
    currentSelectedIndentData = null;
    document.getElementById('detailsContainer').style.display = 'block';
    document.getElementById('p_urgentTag').style.display = 'none';
    document.getElementById('lblIndentNo').innerText = "Walk-in (Direct Sale)";
    document.getElementById('lblDate').innerText = formatCDate(new Date());

    const baseUnit = loggedInUnit.toUpperCase().replace("-PHARMACY", "").trim();
    document.getElementById('lblWard').value = baseUnit + " - Pharmacy OPD";
    document.getElementById('lblPatient').value = "";
    document.getElementById('lblDoctor').value = "";

    const bt = document.getElementById('billingType');
    bt.value = "Walk-in-Sale";
    bt.dispatchEvent(new Event('change'));

    document.getElementById('walkInSearchSection').style.display = 'block';
    document.getElementById('medicineTableBody').innerHTML = '';
    document.getElementById('posBillDiscPct').value = 0;

    updateSaleBillSummary();
    document.getElementById('p_medicineSearch').focus();
}

function showPDetails(ind) {
    currentSelectedIndent = ind.indentNo;
    currentSelectedIndentData = ind;
    switchPharmacyView('sale');
    document.getElementById('detailsContainer').style.display = 'block';

    const isParked = String(ind.patientName).includes("[PARKED]");
    const bt = document.getElementById('billingType');
    bt.value = isParked ? "Walk-in-Sale" : "IPD-Credit";
    bt.dispatchEvent(new Event('change'));

    const cleanPatient = String(ind.patientName).replace(/\[URGENT\]|\[PARKED\]|🚨/g, "").trim();
    document.getElementById('p_urgentTag').style.display = String(ind.patientName).includes("[URGENT]") ? 'block' : 'none';
    document.getElementById('lblIndentNo').innerText = ind.indentNo;
    document.getElementById('lblDate').innerText = formatCDate(ind.date);
    document.getElementById('lblWard').value = ind.ward;
    document.getElementById('lblPatient').value = cleanPatient;
    document.getElementById('lblDoctor').value = ind.doctor;
    document.getElementById('medicineTableBody').innerHTML = '';
    document.getElementById('posBillDiscPct').value = 0;

    (ind.medicines || []).forEach(med => {
        const baseName = String(med.name).split("[")[0].trim().toUpperCase();
        const match = globalMedDetails.find(m => m.name.toUpperCase() === baseName);
        const requestedQty = parseFloat(String(med.qty || "").replace(/[^0-9.]/g, "")) || 0;
        if (match) {
            addPosRowToTable(match, requestedQty, requestedQty);
        } else {
            addPosRowToTable({ code: '-', name: med.name, pack: '-', conv: 1, discount: 0, schedule: '' }, requestedQty, requestedQty);
        }
    });
    updateSaleBillSummary();
}

function addPosRowToTable(m, reqQty = 0, defaultSaleQty = "") {
    const tbody = document.getElementById('medicineTableBody');
    const sr = tbody.children.length + 1;
    const tr = document.createElement('tr');
    tr.setAttribute('data-sale-row', 'true');
    tr.setAttribute('data-med-name', m.name);
    tr.setAttribute('data-code', m.code || '-');
    tr.setAttribute('data-requested', reqQty);
    tr.setAttribute('data-conv', m.conv || 1);

    const rxHtml = ['H1', 'X'].includes(m.schedule) ? `<span class="rx-tag">Rx</span>` : '';

    tr.innerHTML = `
        <td style="text-align:center; font-weight:bold;">${sr}</td>
        <td style="color:#555;">${m.code || '-'}</td>
        <td style="position:relative;"><b>${String(m.name).split("|")[0].trim()}</b> ${rxHtml} ${reqQty > 0 ? `<br><span style="font-size:11px; color:#e67e22;">Req Qty: ${reqQty}</span>` : ''}</td>
        <td><input type="number" min="1" class="sale-qty-input" value="${defaultSaleQty}" oninput="calcSaleRow(this)" onkeydown="handleSaleQtyKey(event, this)" style="width:100%; padding:5px; text-align:center; border:1px solid #ced4da; border-radius:3px; outline:none;"></td>
        <td><select class="sale-batch" onchange="calcSaleRow(this)" onkeydown="if(event.key==='Enter'){ event.preventDefault(); this.closest('tr').querySelector('.sale-qty-input').focus(); }" style="width:100%; border:1px solid #ced4da; padding:5px; border-radius:3px; outline:none;"><option value="">Select Batch</option></select></td>
        <td style="text-align:center;">${m.pack || '-'}</td>
        <td><input type="text" class="sale-mrp" readonly style="width:100%; border:none; background:transparent; text-align:center; color:#555;"></td>
        <td><input type="number" class="sale-disc-input" value="${m.discount || 0}" min="0" oninput="calcSaleRow(this)" style="width:100%; padding:5px; text-align:center; border:1px solid #ced4da; border-radius:3px; outline:none;"></td>
        <td><input type="text" class="sale-rate" readonly style="width:100%; border:none; background:transparent; text-align:center; font-weight:bold; color:#2c598f;"></td>
        <td><input type="text" class="sale-amt" readonly style="width:100%; border:none; background:transparent; text-align:right; font-weight:bold; color:#1b5e20;"></td>
        <td style="text-align:center; color:#e74c3c; cursor:pointer; font-weight:bold; font-size:16px;" onclick="this.parentElement.remove(); updateSaleBillSummary();">X</td>
        <input type="hidden" class="hidden-mrp" value="0">
    `;
    tbody.appendChild(tr);

    if (m.code && m.code !== '-') {
        const bSelect = tr.querySelector('.sale-batch');
        const availableBatches = globalBatches.filter(b => codesMatch(b.code, m.code));
        availableBatches.forEach(b => {
            const opt = document.createElement('option');
            opt.value = b.batchExp;
            opt.innerText = `${b.batchExp} (S:${b.stock})`;
            opt.setAttribute('data-mrp', b.mrp);
            opt.setAttribute('data-stock', b.stock);
            bSelect.appendChild(opt);
        });
        if (availableBatches.length === 1) {
            bSelect.selectedIndex = 1;
            calcSaleRow(bSelect);
        }
    }
    updateSaleBillSummary();
}

function handleSaleQtyKey(e, el) {
    if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('p_medicineSearch').focus();
    } else if (e.key === 'Tab') {
        e.preventDefault();
        document.getElementById('posBillDiscPct').focus();
    }
}

function addWalkInMedicine() {
    const m = currentSelectedMed;
    const qtyStr = document.getElementById('p_medQty').value.trim();
    let qty = parseFloat(qtyStr);
    const batchSelect = document.getElementById('p_medBatch');
    const batchVal = batchSelect.value;

    if (!m) return alert("Please search and select a medicine first.");
    if (!batchVal) return alert("Please select a batch.");
    if (!qtyStr || isNaN(qty) || qty <= 0) return alert("Please enter a valid quantity.");

    let mrp = 0, stock = 0;
    if (batchSelect.selectedIndex > 0) {
        const opt = batchSelect.options[batchSelect.selectedIndex];
        mrp = parseFloat(opt.getAttribute('data-mrp')) || 0;
        stock = parseFloat(opt.getAttribute('data-stock')) || 0;
    }

    if (qty > stock) {
        alert(`Insufficient Stock! Only ${stock} quantity is available in this batch.`);
        qty = stock;
        document.getElementById('p_medQty').value = stock;
        if (qty <= 0) return;
    }

    const conv = m.conv || 1;
    const discPct = m.discount || 0;
    const baseRate = conv > 0 ? (mrp / conv) : mrp;
    const salablePrice = baseRate - (baseRate * (discPct / 100));
    const amount = qty * salablePrice;

    const tbody = document.getElementById('medicineTableBody');
    const idx = tbody.children.length + 1;
    const tr = document.createElement('tr');
    tr.setAttribute('data-sale-row', 'true');
    tr.setAttribute('data-med-name', m.name);
    tr.setAttribute('data-code', m.code);
    tr.setAttribute('data-requested', '0');
    tr.setAttribute('data-conv', conv);
    tr.setAttribute('data-stock', stock);

    const rxHtml = ['H1', 'X'].includes(m.schedule) ? `<span class="rx-tag">Rx</span>` : '';

    tr.innerHTML = `
        <td style="text-align:center; font-weight:bold;">${idx}</td>
        <td style="color:#555;">${m.code}</td>
        <td style="position:relative;"><b>${m.name.split("|")[0].trim()}</b> ${rxHtml} <br><span style="color:#27ae60; font-size: 11px;">[Direct Add]</span></td>
        <td><input type="number" class="sale-qty-input" value="${qty}" readonly style="width:100%; border:none; background:transparent; text-align:center; font-weight:bold;"></td>
        <td><input type="text" class="sale-batch" value="${batchVal}" readonly style="width:100%; border:none; background:transparent; text-align:center; font-size:12px;"></td>
        <td style="text-align:center;">${m.pack}</td>
        <td><input type="text" class="sale-mrp" value="${mrp.toFixed(2)}" readonly style="width:100%; border:none; background:transparent; text-align:center; color:#555;"></td>
        <td><input type="number" class="sale-disc-input" value="${discPct}" min="0" oninput="calcSaleRow(this)" style="width:100%; padding:5px; text-align:center; border:1px solid #ced4da; border-radius:3px; outline:none;"></td>
        <td><input type="text" class="sale-rate" value="${salablePrice.toFixed(2)}" readonly style="width:100%; border:none; background:transparent; text-align:center; font-weight:bold; color:#2c598f;"></td>
        <td><input type="text" class="sale-amt" value="${amount.toFixed(2)}" readonly style="width:100%; border:none; background:transparent; text-align:right; font-weight:bold; color:#1b5e20;"></td>
        <td style="text-align:center; color:#e74c3c; cursor:pointer; font-weight:bold; font-size:16px;" onclick="this.parentElement.remove(); updateSaleBillSummary();">X</td>
        <input type="hidden" class="hidden-mrp" value="${mrp}">
    `;
    tbody.appendChild(tr);

    currentSelectedMed = null;
    document.getElementById('p_medicineSearch').value = '';
    document.getElementById('p_medBatch').innerHTML = '<option value="">-- Select Batch (F4) --</option>';
    document.getElementById('p_medQty').value = '';
    document.getElementById('p_medicineSearch').focus();
    updateSaleBillSummary();
}

function calcSaleRow(element) {
    const tr = element.closest('tr');
    const selectEl = tr.querySelector('.sale-batch');
    const qtyInput = tr.querySelector('.sale-qty-input');

    const batchVal = selectEl.tagName === 'INPUT'
        ? selectEl.value
        : (selectEl.options[selectEl.selectedIndex] ? selectEl.options[selectEl.selectedIndex].value : "");
    let qty = parseFloat(qtyInput.value) || 0;
    const mrpInput = tr.querySelector('.sale-mrp');
    const rateInput = tr.querySelector('.sale-rate');
    const amtInput = tr.querySelector('.sale-amt');

    if (!batchVal) {
        mrpInput.value = "";
        rateInput.value = "";
        amtInput.value = "";
        updateSaleBillSummary();
        return;
    }

    let mrp = 0, stock = 0;
    if (selectEl.tagName === 'INPUT') {
        mrp = parseFloat(tr.querySelector('.hidden-mrp').value) || 0;
        stock = parseFloat(tr.getAttribute('data-stock')) || 0;
    } else {
        const opt = selectEl.options[selectEl.selectedIndex];
        if (opt) {
            mrp = parseFloat(opt.getAttribute('data-mrp')) || 0;
            stock = parseFloat(opt.getAttribute('data-stock')) || 0;
        }
    }

    if (qty > stock) {
        alert(`Insufficient Stock! Available stock for this batch is ${stock}.`);
        qtyInput.value = stock;
        qty = stock;
    }

    const conv = parseFloat(tr.getAttribute('data-conv')) || 1;
    const lineDiscPct = parseFloat(tr.querySelector('.sale-disc-input').value) || 0;
    const baseRate = conv > 0 ? (mrp / conv) : mrp;
    const salablePrice = baseRate - (baseRate * (lineDiscPct / 100));

    mrpInput.value = mrp.toFixed(2);
    rateInput.value = salablePrice.toFixed(2);
    amtInput.value = (qty * salablePrice).toFixed(2);
    updateSaleBillSummary();
}

function collectSaleBillItems() {
    return Array.from(document.querySelectorAll('#medicineTableBody tr[data-sale-row="true"]')).map(row => {
        const batchEl = row.querySelector('.sale-batch');
        const isWalkInAdded = batchEl.tagName === 'INPUT';
        return {
            code: row.getAttribute('data-code') || "-",
            name: row.getAttribute('data-med-name'),
            requestedQty: row.getAttribute('data-requested'),
            batch: isWalkInAdded ? batchEl.value : (batchEl.options[batchEl.selectedIndex]?.value || "-"),
            saleQty: parseFloat(row.querySelector('.sale-qty-input').value) || 0,
            mrp: parseFloat(row.querySelector('.sale-mrp').value) || 0,
            lineDiscPct: parseFloat(row.querySelector('.sale-disc-input').value) || 0,
            rate: parseFloat(row.querySelector('.sale-rate').value) || 0,
            amount: parseFloat(row.querySelector('.sale-amt').value) || 0,
            remark: ""
        };
    });
}

function updateSaleBillSummary() {
    const items = collectSaleBillItems();
    let partial = false, grossTotal = 0, eligibleForBillDisc = 0;

    items.forEach(item => {
        const requested = parseFloat(item.requestedQty || "0");
        const saleQty = parseFloat(item.saleQty || "0");
        const amt = parseFloat(item.amount || "0");
        const lDisc = parseFloat(item.lineDiscPct || "0");
        if (requested > 0 && saleQty < requested) partial = true;
        grossTotal += amt;
        if (lDisc === 0) eligibleForBillDisc += amt;
    });

    document.getElementById('posGrossValue').innerText = grossTotal.toFixed(2);
    const billDiscPct = parseFloat(document.getElementById('posBillDiscPct').value) || 0;
    const billDiscAmt = eligibleForBillDisc * (billDiscPct / 100);
    document.getElementById('posDiscAmt').innerText = billDiscAmt.toFixed(2);

    const netPayable = Math.round(grossTotal - billDiscAmt);
    document.getElementById('saleTotalAmount').innerText = netPayable.toFixed(2);

    const text = document.getElementById('saleBillStatusText');
    const pill = document.getElementById('saleBillStatusPill');
    if (text && pill) {
        pill.className = 'status-pill ' + (partial ? 'status-partial' : 'status-done');
        pill.innerText = partial ? 'Partial' : 'Full';
        text.innerText = partial ? 'Partial bill.' : 'All requested medicines are ready for billing.';
    }
}

// ---------------- SAVE BILL & SPLIT PAYMENT MODAL ----------------
function handleDiscountKey(e) {
    if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (document.getElementById('saveBillModal').style.display === 'flex') return;
        openSaveBillModal();
    }
}

function openSaveBillModal() {
    const billType = document.getElementById('billingType').value;
    if (!billType) return alert("Please select Billing Type first.");

    const patient = document.getElementById('lblPatient').value.trim();
    const doctor = document.getElementById('lblDoctor').value.trim();
    if (!patient) {
        alert("Patient Name is MANDATORY!");
        document.getElementById('lblPatient').focus();
        return;
    }
    if (billType !== "Walk-in-Sale" && !doctor) {
        alert("Doctor Name is MANDATORY for this Billing Type!");
        document.getElementById('lblDoctor').focus();
        return;
    }

    const items = collectSaleBillItems();
    if (!items.some(item => parseFloat(item.saleQty || "0") > 0)) {
        return alert("No bill quantity entered.");
    }

    if (items.some(i => parseFloat(i.saleQty) > 0 && i.code === "-")) {
        return alert("⚠️ ERROR: Unmapped Medicine Found!\n\nतुम्ही ज्या औषधाचा Product Code '-' आहे ते सेल करू शकत नाही.\nकृपया 'X' वर क्लिक करून ती रो डिलीट करा आणि 'F1' दाबून योग्य औषध सर्च करून ऍड करा.");
    }
    if (items.some(i => parseFloat(i.saleQty) > 0 && (!i.batch || i.batch === "-" || String(i.batch).toLowerCase().includes("select")))) {
        return alert("⚠️ ERROR: Please select a valid Batch for all medicines being sold.");
    }
    if (items.some(i => parseFloat(i.saleQty) > 0 && parseFloat(i.rate) <= 0)) {
        return alert("⚠️ ERROR: Selling Rate cannot be 0.00. Please check Stock/MRP.");
    }

    const isCredit = billType.includes("Credit");
    const pSection = document.getElementById('popupPaymentSection');
    const pMode = document.getElementById('modalPaymentMode');
    const txnDiv = document.getElementById('txnIdDiv');
    const txnId = document.getElementById('modalTxnId');

    document.getElementById('modalNetPayable').innerText = document.getElementById('saleTotalAmount').innerText;
    pMode.value = "";
    txnId.value = "";
    txnDiv.style.display = 'none';
    document.getElementById('splitPaymentDiv').style.display = 'none';
    pSection.style.display = isCredit ? 'none' : 'block';
    document.getElementById('modalBtnSave').innerText = "Yes (Enter)";
    document.getElementById('saveBillModal').style.display = 'flex';

    validateSaveModal();
    if (!isCredit) setTimeout(() => pMode.focus(), 100);
}

function closeSaveBillModal() {
    document.getElementById('saveBillModal').style.display = 'none';
    document.getElementById('posBillDiscPct').focus();
}

function autoCalcSplit(changedField) {
    const total = parseFloat(document.getElementById('modalNetPayable').innerText) || 0;
    const cashInp = document.getElementById('splitCashAmt');
    const onlineInp = document.getElementById('splitOnlineAmt');

    if (changedField === 'cash') {
        const cashVal = parseFloat(cashInp.value) || 0;
        onlineInp.value = cashVal <= total ? (total - cashVal).toFixed(2) : 0;
    } else if (changedField === 'online') {
        const onlineVal = parseFloat(onlineInp.value) || 0;
        cashInp.value = onlineVal <= total ? (total - onlineVal).toFixed(2) : 0;
    }
    validateSaveModal();
}

function validateSaveModal() {
    const billType = document.getElementById('billingType').value;
    const isCredit = billType.includes("Credit");
    const pMode = document.getElementById('modalPaymentMode').value;
    const txnId = document.getElementById('modalTxnId').value.trim();
    const btnSave = document.getElementById('modalBtnSave');

    document.getElementById('txnIdDiv').style.display = (pMode === 'Online' || pMode === 'Split') ? 'block' : 'none';
    document.getElementById('splitPaymentDiv').style.display = (pMode === 'Split') ? 'block' : 'none';

    let isValid = false;
    if (isCredit) {
        isValid = true;
    } else if (pMode === 'Cash') {
        isValid = true;
    } else if (pMode === 'Online' && txnId !== '') {
        isValid = true;
    } else if (pMode === 'Split') {
        const total = parseFloat(document.getElementById('modalNetPayable').innerText) || 0;
        const cash = parseFloat(document.getElementById('splitCashAmt').value) || 0;
        const online = parseFloat(document.getElementById('splitOnlineAmt').value) || 0;
        if (Math.abs(total - (cash + online)) < 0.01 && txnId !== '' && cash > 0 && online > 0) {
            isValid = true;
            document.getElementById('splitError').style.display = 'none';
        } else {
            document.getElementById('splitError').style.display = 'block';
        }
    }

    btnSave.disabled = !isValid;
    btnSave.style.opacity = isValid ? '1' : '0.5';
    btnSave.style.cursor = isValid ? 'pointer' : 'not-allowed';
}

function confirmSaveBill() {
    if (isBillSavingInProgress) return;
    const btnSave = document.getElementById('modalBtnSave');
    if (btnSave.disabled) return;

    isBillSavingInProgress = true;
    btnSave.disabled = true;
    btnSave.innerText = "Saving...";
    document.getElementById('saveBillModal').style.display = 'none';
    submitSaleBill();
}

async function submitSaleBill() {
    if (!(await verifyUserPasskey("Sale Bill Generation"))) {
        isBillSavingInProgress = false;
        return;
    }
    if (!currentSelectedIndent) {
        isBillSavingInProgress = false;
        return;
    }

    const billType = document.getElementById('billingType').value;
    let pMode = "Credit";
    if (billType.includes("Cash") || billType.includes("Walk-in")) {
        const modalMode = document.getElementById('modalPaymentMode').value;
        const txnId = document.getElementById('modalTxnId').value.trim();
        if (modalMode === 'Online') {
            pMode = `Online (Txn: ${txnId})`;
        } else if (modalMode === 'Split') {
            const cashAmt = parseFloat(document.getElementById('splitCashAmt').value).toFixed(2);
            const onlineAmt = parseFloat(document.getElementById('splitOnlineAmt').value).toFixed(2);
            pMode = `Split [Cash: ₹${cashAmt}, Online: ₹${onlineAmt} (Txn: ${txnId})]`;
        } else {
            pMode = modalMode;
        }
    }

    const patient = document.getElementById('lblPatient').value.trim();
    const doctor = document.getElementById('lblDoctor').value.trim();
    const ward = document.getElementById('lblWard').value.trim();
    const totalVal = parseFloat(document.getElementById('saleTotalAmount').innerText) || 0;
    const billDiscPct = parseFloat(document.getElementById('posBillDiscPct').value) || 0;
    const items = collectSaleBillItems();

    if (items.some(i => parseFloat(i.saleQty) > 0 && i.code === "-")) {
        isBillSavingInProgress = false;
        return alert("Error: Cannot save unmapped medicine.");
    }
    if (items.some(i => parseFloat(i.saleQty) > 0 && (!i.batch || i.batch === "-" || String(i.batch).toLowerCase().includes("select")))) {
        isBillSavingInProgress = false;
        return alert("Error: Missing Batch.");
    }
    if (items.some(i => parseFloat(i.saleQty) > 0 && parseFloat(i.rate) <= 0)) {
        isBillSavingInProgress = false;
        return alert("Error: Zero Rate found.");
    }

    const finalItems = items.map(item => {
        let finalRate = item.rate;
        let finalDisc = item.lineDiscPct;
        if (item.lineDiscPct === 0 && billDiscPct > 0) {
            finalRate = item.rate - (item.rate * (billDiscPct / 100));
            finalDisc = billDiscPct;
        }
        return { ...item, lineDiscPct: finalDisc, rate: finalRate, amount: item.saleQty * finalRate };
    });

    apiPost("completeIndentSale", {
        unitName: loggedInUnit,
        indentNo: currentSelectedIndent,
        billType: billType,
        paymentMode: pMode,
        patientName: patient,
        doctorName: doctor,
        wardName: ward,
        totalBillValue: totalVal,
        items: finalItems,
        operatorName: loggedInName,
        passkeyUser: lastVerifiedUser
    })
        .then(data => {
            isBillSavingInProgress = false;
            setTimeout(() => {
                const generatedBillNo = data.billNo || "Draft";
                if (confirm("Bill Saved Successfully!\nBill No: " + generatedBillNo + "\nNet Amount: ₹" + totalVal + "\n\nDo you want to Print the bill?\n\nPress OK (Enter) for YES\nPress Cancel (Esc) for NO")) {
                    printSaleBill(generatedBillNo);
                }
                currentSelectedIndent = null;
                fetchPendingIndents(true);
                fetchMasterData();
                startWalkInSale();
            }, 100);
        })
        .catch(err => {
            isBillSavingInProgress = false;
            console.error("Save Error:", err);
            alert("Error saving sale bill. Please try again.");
        });
}

function cancelSelectedIndent() {
    if (!currentSelectedIndent || currentSelectedIndent === "Direct-Sale") return;
    const remark = prompt("Enter cancellation remark");
    if (!remark || !remark.trim()) return;

    apiPost("cancelIndent", { indentNo: currentSelectedIndent, remark: remark.trim() })
        .then(() => {
            showToast("Indent cancelled.", "success");
            fetchPendingIndents(true);
            startWalkInSale();
        });
}

// ---------------- F2 BILL PARKING (HOLD) ----------------
function handleF2Parking() {
    const rows = document.querySelectorAll('#medicineTableBody tr[data-sale-row="true"]');
    if (rows.length > 0) {
        if (confirm("बिल 'Park' (Hold) करायचे आहे का?\n\nYes (Enter) = हे बिल 'Pending Indents' (F3) मध्ये सेव्ह होईल.\nCancel (Esc) = जुना डेटा डिलीट करून नवीन फ्रेश बिल सुरु होईल.")) {
            parkCurrentBill();
        } else {
            startWalkInSale();
        }
    } else {
        startWalkInSale();
    }
}

function parkCurrentBill() {
    const patient = document.getElementById('lblPatient').value.trim() || "Walk-in Patient";
    const doctor = document.getElementById('lblDoctor').value.trim() || "Self";
    const items = collectSaleBillItems();
    const indentItems = items.map(i => ({
        name: i.name,
        qty: parseFloat(i.saleQty) > 0 ? i.saleQty : (parseFloat(i.requestedQty) > 0 ? i.requestedQty : 1)
    }));

    const baseUnit = loggedInUnit.toUpperCase().replace("-PHARMACY", "").trim();
    showToast("Parking Bill...", "success");

    apiPost("submitIndent", {
        unitName: loggedInUnit,
        wardName: baseUnit + " - Pharmacy OPD",
        patientName: "[PARKED] " + patient,
        doctorName: doctor,
        loginUser: loggedInName,
        submitUser: loggedInName,
        items: indentItems
    }).then(() => {
        showToast("Bill Parked! Check F3.", "success");
        fetchPendingIndents(true);
    });

    startWalkInSale();
}
