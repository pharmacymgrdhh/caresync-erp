/**
 * =========================================================================
 * CareSync ERP - Procurement Workflow (PR, Auto-PR, PO Console, Manager PO, GRN)
 * =========================================================================
 */

let pr_currentFocus = -1;
let globalPendingPRs = [];
let currentApprovalPR = null;
let globalPendingPOs = [];
let currentManagerPO = null;
let currentPoRefForGRN = "";

// ---------------- GRN (GOODS RECEIPT NOTE) ----------------
function clearGRNForm() {
    document.getElementById('grnVendor').value = '';
    document.getElementById('grnInvoice').value = '';
    document.getElementById('grnDate').valueAsDate = new Date();
    document.getElementById('grnDiscount').value = '0';
    document.getElementById('grnPurchaseReturn').value = '0';
    document.getElementById('grnGross').value = '0.00';
    document.getElementById('grnTotalGst').value = '0.00';
    document.getElementById('grnNetValue').value = '0.00';
    document.getElementById('grnItemsBody').innerHTML = '';
    currentPoRefForGRN = "";
}

function openGRNModal() {
    clearGRNForm();
    document.getElementById('grnModal').style.display = 'flex';
    addGRNRow();
}

function closeGRNModal() {
    if (confirm("Close without saving?")) {
        document.getElementById('grnModal').style.display = 'none';
        clearGRNForm();
    }
}

function addGRNRow() {
    const tbody = document.getElementById('grnItemsBody');
    const tr = document.createElement('tr');
    const rowId = "grnRow_" + Date.now() + "_" + tbody.children.length;

    tr.innerHTML = `<td style="position: relative;">
        <input type="hidden" class="grn-code">
        <input type="text" class="grn-med-name" placeholder="Search product..." style="width: 100%; border: 1px solid #ced4da; padding: 6px; margin-bottom:4px;" autocomplete="off" oninput="showGRNSearch(this, '${rowId}')" onkeydown="handleGRNKeydown(event, this, '${rowId}')">
        <div id="${rowId}_dropdown" class="autocomplete-items" style="display:none; position: absolute; z-index: 10000; background: white; width: 100%; box-shadow: 0 4px 8px rgba(0,0,0,0.1); text-align: left;"></div>
        <input type="text" class="grn-barcode" placeholder="Scan Company Barcode (Optional)" style="width: 100%; border: 1px solid #d8b4e2; padding: 4px; font-size: 11px; background:#f9fbfc; color:#8e44ad; font-weight:bold;">
    </td>
    <td><input type="text" class="grn-batch" placeholder="Batch" style="width: 100%; border: 1px solid #ced4da; padding: 6px; text-transform: uppercase;"></td>
    <td><input type="text" class="grn-exp" placeholder="MM/YY" maxlength="5" style="width: 100%; border: 1px solid #ced4da; padding: 6px; text-align: center;"></td>
    <td><input type="number" class="grn-qty" placeholder="0" style="width: 100%; border: 1px solid #ced4da; padding: 6px; font-weight:bold; color:#2c598f;" min="1" oninput="calculateGRNTotal()"></td>
    <td><input type="number" class="grn-free-qty" placeholder="0" style="width: 100%; border: 1px solid #ced4da; padding: 6px; font-weight:bold; color:#27ae60;" min="0" value="0" oninput="calculateGRNTotal()"></td>
    <td><input type="number" class="grn-conv" placeholder="1" style="width: 100%; border: 1px solid #ced4da; padding: 6px;"></td>
    <td><input type="number" class="grn-rate" placeholder="0.00" style="width: 100%; border: 1px solid #ced4da; padding: 6px;" step="0.01" oninput="calculateGRNTotal()"></td>
    <td><input type="number" class="grn-mrp" placeholder="0.00" style="width: 100%; border: 1px solid #ced4da; padding: 6px;" step="0.01"></td>
    <td><input type="text" class="grn-hsn" placeholder="HSN" readonly style="width: 100%; border: 1px solid #ced4da; padding: 6px;"></td>
    <td><input type="number" class="grn-gst" placeholder="12" style="width: 100%; border: 1px solid #ced4da; padding: 6px;" oninput="calculateGRNTotal()"></td>
    <td><input type="text" class="grn-amt" placeholder="0.00" style="width: 100%; border: none; background: transparent; font-weight: bold; color: #2c598f;" readonly></td>
    <td style="text-align: center;"><button onclick="this.parentElement.parentElement.remove(); calculateGRNTotal();" style="background: #fff0f0; color: #e74c3c; border: 1px solid #fed7d7; border-radius: 4px; padding: 5px 10px; cursor: pointer; font-weight: bold;">X</button></td>`;
    tbody.appendChild(tr);
}

function handleGRNKeydown(e, inputEl, rowId) {
    const x = document.getElementById(rowId + "_dropdown").getElementsByClassName("med-item");
    if (!x || x.length === 0) return;
    if (e.key === "ArrowDown") {
        grn_currentFocus++;
        addActiveGRN(x);
        e.preventDefault();
    } else if (e.key === "ArrowUp") {
        grn_currentFocus--;
        addActiveGRN(x);
        e.preventDefault();
    } else if (e.key === "Enter") {
        e.preventDefault();
        if (grn_currentFocus > -1) x[grn_currentFocus].click();
    }
}

function addActiveGRN(x) {
    for (let i = 0; i < x.length; i++) x[i].classList.remove("autocomplete-active");
    if (grn_currentFocus >= x.length) grn_currentFocus = 0;
    if (grn_currentFocus < 0) grn_currentFocus = x.length - 1;
    x[grn_currentFocus].classList.add("autocomplete-active");
    x[grn_currentFocus].scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function showGRNSearch(inputEl, rowId) {
    grn_currentFocus = -1;
    const val = inputEl.value;
    const dropdown = document.getElementById(rowId + "_dropdown");
    dropdown.innerHTML = '';
    if (!val.trim()) { dropdown.style.display = 'none'; return; }

    const searchStr = val.toUpperCase().replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    const aliases = { "IV": "I V", "INJ": "INJECTION", "TAB": "TABLET" };
    const searchTokens = searchStr.split(" ").map(w => aliases[w] ? aliases[w] : w).join(" ").split(" ");

    let count = 0;
    for (let i = 0; i < globalMedDetails.length; i++) {
        const med = globalMedDetails[i];
        const medName = med.name.toUpperCase().replace(/-/g, ' ');
        if (searchTokens.every(token => medName.includes(token))) {
            const div = document.createElement('div');
            div.className = "med-item";
            div.innerHTML = `<strong>${med.name}</strong> <span style="font-size:10px; color:#e67e22;">(GST: ${med.gst}%)</span>`;
            div.addEventListener('click', function () {
                inputEl.value = med.name;
                const row = inputEl.closest('tr');
                const codeInput = row.querySelector('.grn-code');
                if (codeInput) codeInput.value = med.code;
                row.querySelector('.grn-gst').value = med.gst;
                row.querySelector('.grn-conv').value = med.conv || 1;
                row.querySelector('.grn-hsn').value = med.hsn || "";
                dropdown.style.display = 'none';
                row.querySelector('.grn-batch').focus();
                calculateGRNTotal();
            });
            dropdown.appendChild(div);
            count++;
        }
        if (count > 20) break;
    }
    dropdown.style.display = count > 0 ? 'block' : 'none';
}

function calculateGRNTotal() {
    const rows = document.querySelectorAll('#grnItemsBody tr');
    let grossTotal = 0, totalGst = 0;
    const cashDiscount = parseFloat(document.getElementById('grnDiscount').value) || 0;
    const purchaseReturn = parseFloat(document.getElementById('grnPurchaseReturn').value) || 0;

    rows.forEach(row => {
        const purQty = parseFloat(row.querySelector('.grn-qty').value) || 0;
        const rate = parseFloat(row.querySelector('.grn-rate').value) || 0;
        const amount = purQty * rate;
        row.querySelector('.grn-amt').value = amount.toFixed(2);
        grossTotal += amount;
    });

    rows.forEach(row => {
        const amount = parseFloat(row.querySelector('.grn-amt').value) || 0;
        const gstPct = parseFloat(row.querySelector('.grn-gst').value) || 0;
        const itemDiscount = grossTotal > 0 ? (amount / grossTotal) * cashDiscount : 0;
        totalGst += (amount - itemDiscount) * (gstPct / 100);
    });

    document.getElementById('grnGross').value = grossTotal.toFixed(2);
    document.getElementById('grnTotalGst').value = totalGst.toFixed(2);
    document.getElementById('grnNetValue').value = Math.round((grossTotal - cashDiscount) + totalGst - purchaseReturn).toFixed(2);
}

function saveGRNData() {
    const vendor = document.getElementById('grnVendor').value.trim();
    const invoice = document.getElementById('grnInvoice').value.trim();
    const date = document.getElementById('grnDate').value;
    if (!vendor || !invoice || !date) return alert("Please fill Vendor Name, Invoice Number and Date.");

    const items = [];
    const masterUpdates = [];
    let isValid = true, expiredItemFound = false, invalidFormatFound = false;

    document.querySelectorAll('#grnItemsBody tr').forEach(row => {
        const code = row.querySelector('.grn-code') ? row.querySelector('.grn-code').value : "";
        const name = row.querySelector('.grn-med-name').value.trim();
        const batch = row.querySelector('.grn-batch').value.trim();
        const exp = row.querySelector('.grn-exp').value.trim();

        let expValid = true;
        if (!batch || !exp || batch.toUpperCase() === "N/A" || exp.toUpperCase() === "N/A") {
            expValid = false;
        } else if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(exp)) {
            expValid = false;
            invalidFormatFound = true;
        } else {
            const parts = exp.split('/');
            const m = parseInt(parts[0], 10);
            const y = parseInt(parts[1], 10) + 2000;
            const today = new Date();
            if (y < today.getFullYear() || (y === today.getFullYear() && m < (today.getMonth() + 1))) {
                expValid = false;
                expiredItemFound = true;
            }
        }

        if (!expValid) {
            isValid = false;
            row.querySelector('.grn-batch').style.border = "2px solid red";
            row.querySelector('.grn-exp').style.border = "2px solid red";
        }

        const purQty = parseFloat(row.querySelector('.grn-qty').value) || 0;
        const freeQty = parseFloat(row.querySelector('.grn-free-qty').value) || 0;
        const totalQty = purQty + freeQty;
        const gst = parseFloat(row.querySelector('.grn-gst').value) || 0;
        const conv = parseFloat(row.querySelector('.grn-conv').value) || 1;
        const hsn = row.querySelector('.grn-hsn').value;
        const barcode = row.querySelector('.grn-barcode') ? row.querySelector('.grn-barcode').value.trim() : "";

        if (name && totalQty > 0) {
            items.push({
                code: code, name: name, batch: batch, expiry: exp,
                purQty: purQty, freeQty: freeQty, qty: totalQty, conv: conv,
                purRate: parseFloat(row.querySelector('.grn-rate').value) || 0,
                mrp: parseFloat(row.querySelector('.grn-mrp').value) || 0,
                gst: gst, amount: parseFloat(row.querySelector('.grn-amt').value) || 0,
                barcode: barcode
            });

            const masterRec = globalMedDetails.find(m => codesMatch(m.code, code));
            if (masterRec) {
                let needsUpdate = false;
                const updateObj = { code: code, name: name };
                if (parseFloat(masterRec.gst) != gst) { updateObj.gst = gst; needsUpdate = true; }
                if (parseFloat(masterRec.conv) != conv) { updateObj.conv = conv; needsUpdate = true; }
                if (String(masterRec.hsn).trim() != String(hsn).trim()) { updateObj.hsn = hsn; needsUpdate = true; }
                if (barcode !== "") { updateObj.barcode = barcode; needsUpdate = true; }
                if (needsUpdate) masterUpdates.push(updateObj);
            }
        }
    });

    if (!isValid) {
        if (expiredItemFound) return alert("⚠️ ERROR: Cannot accept ALREADY EXPIRED medicines in GRN!");
        if (invalidFormatFound) return alert("⚠️ ERROR: Expiry Date must be in 'MM/YY' format (e.g., 08/26) and Month cannot exceed 12.");
        return alert("⚠️ ERROR: Please enter a valid Batch No. and Expiry for all medicines.");
    }
    if (items.length === 0) return alert("Please add at least one valid item with quantity.");

    const summary = {
        gross: parseFloat(document.getElementById('grnGross').value),
        discount: parseFloat(document.getElementById('grnDiscount').value) || 0,
        totalGst: parseFloat(document.getElementById('grnTotalGst').value),
        purchaseReturn: parseFloat(document.getElementById('grnPurchaseReturn').value) || 0,
        netValue: parseFloat(document.getElementById('grnNetValue').value)
    };

    if (masterUpdates.length > 0) {
        let msg = "The following items have different GST, HSN, Barcode or Conversion Factor than the Master Sheet:\n";
        masterUpdates.forEach(u => msg += `- ${u.name}\n`);
        msg += "\nDo you want to update the MedicineMaster with these new values?";
        if (confirm(msg)) summary.masterUpdates = masterUpdates;
    }

    const btn = document.querySelector('#grnModal .btn-dispatch:last-child');
    btn.innerHTML = "Saving GRN...";
    btn.disabled = true;

    apiPost("saveGRN", {
        unitName: loggedInUnit,
        vendorName: vendor,
        invoiceNo: invoice,
        invoiceDate: date,
        poRef: currentPoRefForGRN || "",
        items: items,
        summary: summary,
        operatorName: loggedInName
    })
        .then(data => {
            if (data.success) {
                alert("GRN Saved Successfully!\nGRN No: " + data.grnNo + "\nNet Value: ₹" + summary.netValue);
                document.getElementById('grnModal').style.display = 'none';
                clearGRNForm();
                fetchMasterData();
                fetchPendingPOs();
            } else {
                alert("Failed to save GRN: " + (data.message || ""));
            }
        })
        .catch(() => alert("Error saving GRN!"))
        .finally(() => {
            btn.innerHTML = "Save GRN & Update Stock";
            btn.disabled = false;
        });
}

// ---------------- PR (PURCHASE REQUISITION) ----------------
function openPRModal() {
    document.getElementById('prModal').style.display = 'flex';
    document.getElementById('prDate').value = new Date().toISOString().split('T')[0];
    document.getElementById('prItemsBody').innerHTML = '';

    const creatorLabel = document.getElementById('prCreatorName');
    if (creatorLabel) creatorLabel.innerText = loggedInName + " (" + currentRole + ")";
    addPRRow();
}

function closePRModal() {
    document.getElementById('prModal').style.display = 'none';
}

function addPRRow() {
    const tbody = document.getElementById('prItemsBody');
    const tr = document.createElement('tr');
    const rowId = "prRow_" + Date.now() + "_" + tbody.children.length;

    tr.innerHTML = `
        <td style="position: relative;">
            <input type="hidden" class="pr-code">
            <input type="text" class="pr-med-name" placeholder="Search medicine..." style="width:100%; border:1px solid #ced4da; padding:6px; outline:none; border-radius:4px;" autocomplete="off" oninput="showPRSearch(this, '${rowId}')" onkeydown="handlePRKeydown(event, this, '${rowId}')">
            <div id="${rowId}_dropdown" class="autocomplete-items" style="display:none; position:absolute; z-index:10000; background:white; width:100%; box-shadow:0 4px 8px rgba(0,0,0,0.1); text-align:left; max-height:250px; overflow-y:auto;"></div>
        </td>
        <td style="text-align:center;"><input type="text" class="pr-pack" readonly style="width:100%; border:none; background:transparent; text-align:center; font-weight:bold;"></td>
        <td style="text-align:center;"><input type="text" class="pr-stock" readonly style="width:100%; border:none; background:transparent; text-align:center; font-weight:bold; color:#1b5e20;"></td>
        <td style="text-align:center;"><input type="text" class="pr-min" readonly style="width:100%; border:none; background:transparent; text-align:center; color:#e67e22; font-weight:bold;"></td>
        <td style="text-align:center;"><input type="text" class="pr-max" readonly style="width:100%; border:none; background:transparent; text-align:center; color:#2980b9; font-weight:bold;"></td>
        <td style="text-align:center;"><input type="text" class="pr-ro" readonly style="width:100%; border:none; background:transparent; text-align:center; color:#8e44ad; font-weight:bold;"></td>
        <td><input type="number" class="pr-qty" placeholder="0" style="width:100%; padding:6px; font-weight:bold; color:#c62828; text-align:center; outline:none; border:2px solid #ffcdd2; border-radius:4px;" min="1"></td>
        <td><input type="text" class="pr-remark" placeholder="Remark..." style="width:100%; padding:6px; border:1px solid #ced4da; border-radius:4px; outline:none;"></td>
        <td style="text-align:center;"><button onclick="this.parentElement.parentElement.remove()" style="background:#fff0f0; color:#e74c3c; border:1px solid #fed7d7; border-radius:4px; padding:4px 8px; cursor:pointer; font-weight:bold;">X</button></td>
    `;
    tbody.appendChild(tr);
}

function handlePRKeydown(e, inputEl, rowId) {
    const x = document.getElementById(rowId + "_dropdown").getElementsByClassName("med-item");
    if (!x || x.length === 0) return;
    if (e.key === "ArrowDown") {
        pr_currentFocus++;
        addActivePR(x);
        e.preventDefault();
    } else if (e.key === "ArrowUp") {
        pr_currentFocus--;
        addActivePR(x);
        e.preventDefault();
    } else if (e.key === "Enter") {
        e.preventDefault();
        if (pr_currentFocus > -1) x[pr_currentFocus].click();
    }
}

function addActivePR(x) {
    for (let i = 0; i < x.length; i++) x[i].classList.remove("autocomplete-active");
    if (pr_currentFocus >= x.length) pr_currentFocus = 0;
    if (pr_currentFocus < 0) pr_currentFocus = x.length - 1;
    x[pr_currentFocus].classList.add("autocomplete-active");
    x[pr_currentFocus].scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function showPRSearch(inputEl, rowId) {
    pr_currentFocus = -1;
    const val = inputEl.value;
    const dropdown = document.getElementById(rowId + "_dropdown");
    dropdown.innerHTML = '';
    if (!val.trim()) { dropdown.style.display = 'none'; return; }

    const searchTokens = val.toUpperCase().replace(/-/g, ' ').replace(/\s+/g, ' ').trim().split(" ");
    let count = 0;

    for (let i = 0; i < globalMedDetails.length; i++) {
        const m = globalMedDetails[i];
        const searchSpace = (m.code + " " + m.name + " " + m.generic).toUpperCase().replace(/-/g, ' ');
        if (searchTokens.every(token => searchSpace.includes(token))) {
            let looseStock = 0;
            globalBatches.forEach(b => { if (codesMatch(b.code, m.code)) looseStock += Number(b.stock || 0); });
            const packStock = m.conv > 0 ? Math.floor(looseStock / m.conv) : looseStock;

            const div = document.createElement('div');
            div.className = "med-item";
            div.innerHTML = `<strong>${m.name.split("|")[0].trim()}</strong> <span style="font-size:11px; color:#7f8c8d;">[${m.code}]</span><br><span style="font-size:10px; color:#e67e22;">Stock: ${packStock} Packs</span>`;
            div.addEventListener('click', function () {
                inputEl.value = m.name.split("|")[0].trim();
                const row = inputEl.closest('tr');
                row.querySelector('.pr-code').value = m.code;
                row.querySelector('.pr-pack').value = m.pack;
                row.querySelector('.pr-min').value = m.minLevel;
                row.querySelector('.pr-max').value = m.maxLevel;
                row.querySelector('.pr-ro').value = m.roLevel;
                row.querySelector('.pr-stock').value = packStock;

                let suggestQty = 0;
                if (packStock <= m.roLevel) {
                    suggestQty = m.maxLevel > packStock ? (m.maxLevel - packStock) : 1;
                }
                if (suggestQty > 0) row.querySelector('.pr-qty').value = suggestQty;

                dropdown.style.display = 'none';
                row.querySelector('.pr-qty').focus();
            });
            dropdown.appendChild(div);
            count++;
        }
        if (count > 25) break;
    }
    dropdown.style.display = count > 0 ? 'block' : 'none';
}

async function savePRData() {
    const prDate = document.getElementById('prDate').value;
    const prPriority = document.getElementById('prPriority').value;
    const items = [];

    document.querySelectorAll('#prItemsBody tr').forEach(row => {
        const code = row.querySelector('.pr-code').value;
        const name = row.querySelector('.pr-med-name').value.trim();
        const qty = parseFloat(row.querySelector('.pr-qty').value) || 0;
        const remark = row.querySelector('.pr-remark').value.trim();
        if (name && qty > 0) items.push({ code: code, name: name, qty: qty, remark: remark });
    });

    if (items.length === 0) return alert("Please add at least one valid item with quantity to create a PR.");
    if (!(await verifyUserPasskey("Create Purchase Requisition"))) return;

    const btn = document.getElementById('btnSavePR');
    const originalText = btn.innerText;
    btn.innerText = "Sending PR...";
    btn.disabled = true;

    apiPost("savePRData", {
        unitName: loggedInUnit,
        prDate: prDate,
        priority: prPriority,
        creatorName: (lastVerifiedUser || loggedInName) + " (Verified)",
        items: items
    })
        .then(data => {
            if (data.success) {
                showToast("PR Generated Successfully! PR No: " + data.prNo, "success");
                closePRModal();
                fetchPendingPRs();
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(err => {
            alert("System Error saving PR.");
            console.error(err);
        })
        .finally(() => {
            btn.innerText = originalText;
            btn.disabled = false;
        });
}

// ---------------- AUTO PR GENERATOR ----------------
function toggleSaleDays() {
    const basis = document.getElementById('prAutoBasis').value;
    document.getElementById('prSaleOptions').style.display = basis === 'SALE' ? 'flex' : 'none';
}

function executeAutoPR() {
    const basis = document.getElementById('prAutoBasis').value;
    if (!basis) return alert("Please select the basis for PR generation.");

    let days = 0, includeZero = false;
    if (basis === "SALE") {
        days = parseInt(document.getElementById('prSaleDays').value, 10) || 0;
        if (days <= 0) return alert("Please enter a valid number of days for Sales analysis.");
        includeZero = document.getElementById('prZeroStock').checked;
    }

    const btn = document.querySelector('#prAutoBasis').nextElementSibling.nextElementSibling;
    const origText = btn.innerHTML;
    btn.innerHTML = "Analyzing... ⏳";
    btn.disabled = true;

    apiPost("generateAutoPR", { unitName: loggedInUnit, basis: basis, days: days, includeZero: includeZero })
        .then(data => {
            if (data.success) {
                populateAutoPRTable(data.items);
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(err => {
            alert("System Error during Auto Generation.");
            console.error(err);
        })
        .finally(() => {
            btn.innerHTML = origText;
            btn.disabled = false;
        });
}

function populateAutoPRTable(items) {
    const tbody = document.getElementById('prItemsBody');
    tbody.innerHTML = '';

    if (!items || items.length === 0) {
        alert("No medicines matched the selected criteria for ordering.");
        addPRRow();
        return;
    }

    items.forEach(item => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="position: relative;">
                <input type="hidden" class="pr-code" value="${item.code}">
                <input type="text" class="pr-med-name" value="${item.name}" readonly style="width:100%; border:1px solid #ced4da; padding:6px; outline:none; border-radius:4px; font-weight:bold; color:#2c598f; background:#f0f8fa;">
            </td>
            <td style="text-align:center;"><input type="text" class="pr-pack" value="${item.pack || '-'}" readonly style="width:100%; border:none; background:transparent; text-align:center; font-weight:bold;"></td>
            <td style="text-align:center;"><input type="text" class="pr-stock" value="${item.stock}" readonly style="width:100%; border:none; background:transparent; text-align:center; font-weight:bold; color:#1b5e20;"></td>
            <td style="text-align:center;"><input type="text" class="pr-min" value="${item.minLvl}" readonly style="width:100%; border:none; background:transparent; text-align:center; color:#e67e22; font-weight:bold;"></td>
            <td style="text-align:center;"><input type="text" class="pr-max" value="${item.maxLvl}" readonly style="width:100%; border:none; background:transparent; text-align:center; color:#2980b9; font-weight:bold;"></td>
            <td style="text-align:center;"><input type="text" class="pr-ro" value="${item.roLvl}" readonly style="width:100%; border:none; background:transparent; text-align:center; color:#8e44ad; font-weight:bold;"></td>
            <td><input type="number" class="pr-qty" value="${item.reqQty}" style="width:100%; padding:6px; font-weight:bold; color:#c62828; text-align:center; outline:none; border:2px solid #ffcdd2; border-radius:4px;" min="1"></td>
            <td><input type="text" class="pr-remark" placeholder="Remark..." value="${item.remark || 'Auto Generated'}" style="width:100%; padding:6px; border:1px solid #ced4da; border-radius:4px; outline:none;"></td>
            <td style="text-align:center;"><button onclick="this.parentElement.parentElement.remove()" style="background:#fff0f0; color:#e74c3c; border:1px solid #fed7d7; border-radius:4px; padding:4px 8px; cursor:pointer; font-weight:bold;">X</button></td>
        `;
        tbody.appendChild(tr);
    });
    showToast(`Auto Generated ${items.length} items successfully!`, "success");
}

// ---------------- PENDING PR LIST & INCHARGE APPROVAL ----------------
function fetchPendingPRs() {
    const container = document.getElementById('prListContainer');
    if (container) container.innerHTML = '<p style="color:#7f8c8d; padding:20px;">Fetching PRs...</p>';

    apiGet("getPendingPRs")
        .then(data => {
            globalPendingPRs = Array.isArray(data) ? data : [];
            renderPRList();
        })
        .catch(err => {
            console.error("Error fetching PRs:", err);
            if (container) container.innerHTML = '<p style="color:#e74c3c; padding:20px;">Failed to load PRs.</p>';
        });
}

function renderPRList() {
    const container = document.getElementById('prListContainer');
    if (!container) return;
    container.innerHTML = '';

    const approvedPRCount = globalPendingPRs.filter(pr => pr.status === "Approved").length;
    const roleCheck = String(currentRole).toUpperCase().trim();

    if (approvedPRCount > 0 && (roleCheck === "PURCHASE ASSISTANT" || roleCheck === "ADMIN")) {
        container.innerHTML = `<div style="grid-column: 1 / -1; margin-bottom:15px; background:#f3e5f5; border:1px solid #e1bee7; padding:15px; border-radius:8px; display:flex; justify-content:space-between; align-items:center;">
            <div style="color:#8e44ad;">
                <h3 style="margin:0;">🛒 Purchase Assistant Console Ready</h3>
                <span style="font-size:13px;">You have <b>${approvedPRCount}</b> Approved PRs waiting to be converted into Vendor-wise POs.</span>
            </div>
            <button onclick="openPurchaseAssistantConsole()" style="background:#8e44ad; color:white; border:none; padding:10px 20px; border-radius:4px; font-weight:bold; cursor:pointer; font-size:15px; box-shadow:0 4px 6px rgba(142, 68, 173, 0.3);">Open Assistant Console ➔</button>
        </div>`;
    }

    if (globalPendingPRs.length === 0) {
        container.innerHTML += '<p style="color:#27ae60; font-weight:bold; padding:20px;">No pending Purchase Requisitions!</p>';
        return;
    }

    globalPendingPRs.forEach((pr, index) => {
        const isUrgent = pr.priority === "Urgent";
        let borderColor = isUrgent ? "#e74c3c" : "#3498db";
        let bgColor = "#ffffff";
        let actionBtn = "";

        if (pr.status === "Pending Approval") {
            borderColor = "#f39c12";
            bgColor = "#fffdf7";
            if (roleCheck === "INCHARGE" || roleCheck === "ADMIN") {
                actionBtn = `<button onclick="openPRApprovalModal(${index})" style="background:#f39c12; color:white; border:none; padding:8px 12px; border-radius:4px; font-weight:bold; cursor:pointer; font-size:13px; width:100%;">Incharge: Review & Approve PR ➔</button>`;
            } else {
                actionBtn = `<span style="color:#f39c12; font-weight:bold; font-size:12px;">Waiting for Incharge</span>`;
            }
        } else if (pr.status === "Approved") {
            borderColor = "#27ae60";
            bgColor = "#f9fcf9";
            actionBtn = `<span style="color:#27ae60; font-weight:bold; font-size:12px;">✓ Ready for Assistant</span>`;
        }

        container.innerHTML += `<div style="background:${bgColor}; border:1px solid #d1e3e8; border-left:5px solid ${borderColor}; border-radius:8px; padding:15px; box-shadow:0 2px 5px rgba(0,0,0,0.05);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <h4 style="margin:0; color:#2c598f;">${pr.prNo}</h4>
                <span style="background:${pr.status === 'Approved' ? '#e8f5e9' : '#fcf3cf'}; color:${borderColor}; font-size:11px; padding:3px 8px; border-radius:12px; font-weight:bold;">${pr.status}</span>
            </div>
            <p style="margin:5px 0; font-size:12px; color:#7f8c8d;">Date: <b>${pr.date}</b> | Priority: <b style="color:${isUrgent ? 'red' : '#333'};">${pr.priority}</b></p>
            <p style="margin:5px 0; font-size:12px; color:#7f8c8d;">Items: <b>${pr.items.length}</b></p>
            <div style="margin-top:15px;">${actionBtn}</div>
        </div>`;
    });
}

function openPRApprovalModal(index) {
    currentApprovalPR = globalPendingPRs[index];
    if (!currentApprovalPR) return;

    document.getElementById('prApprovalModal').style.display = 'flex';
    document.getElementById('aprPrNo').innerText = currentApprovalPR.prNo;
    document.getElementById('aprPrDate').innerText = currentApprovalPR.date;
    document.getElementById('aprPrPriority').innerText = currentApprovalPR.priority;

    const tbody = document.getElementById('aprPrItemsBody');
    tbody.innerHTML = '';
    currentApprovalPR.items.forEach((item, i) => {
        const tr = document.createElement('tr');
        tr.setAttribute('data-code', item.code);
        tr.setAttribute('data-name', item.name);
        tr.innerHTML = `
            <td style="text-align:center;">${i + 1}</td>
            <td>${item.code}</td>
            <td><b>${item.name}</b></td>
            <td><input type="text" class="apr-remark" value="${item.remark || ''}" style="width:100%; padding:5px; border:1px solid #ccc; border-radius:3px; outline:none;"></td>
            <td style="text-align:center; color:#e74c3c; font-weight:bold; font-size:14px;">${item.reqQty}</td>
            <td style="text-align:center;"><input type="number" class="apr-qty" value="${item.reqQty}" min="0" style="width:80%; padding:6px; text-align:center; border:2px solid #27ae60; border-radius:4px; font-weight:bold; outline:none; color:#27ae60;"></td>
            <td style="text-align:center;"><button onclick="this.parentElement.parentElement.remove()" style="color:#e74c3c; border:none; background:#fff0f0; border:1px solid #fed7d7; padding:4px 8px; border-radius:4px; font-weight:bold; cursor:pointer;">X</button></td>
        `;
        tbody.appendChild(tr);
    });
}

async function submitModifiedPR() {
    if (!currentApprovalPR) return;
    const inchargeName = prompt("Enter Incharge Name for Final Approval:", loggedInName || "Pharmacy Incharge");
    if (!inchargeName) return;

    if (!(await verifyUserPasskey("PR Modification & Approval"))) return;

    const modifiedItems = [];
    document.querySelectorAll('#aprPrItemsBody tr').forEach(tr => {
        const qty = parseFloat(tr.querySelector('.apr-qty').value) || 0;
        if (qty > 0) {
            modifiedItems.push({
                code: tr.getAttribute('data-code'),
                name: tr.getAttribute('data-name'),
                reqQty: qty,
                remark: tr.querySelector('.apr-remark').value.trim()
            });
        }
    });

    if (modifiedItems.length === 0) {
        return alert("All items are zero or removed. You cannot approve an empty PR.");
    }

    const btn = document.getElementById('btnSubmitApprovePR');
    const origText = btn.innerText;
    btn.innerText = "Approving...";
    btn.disabled = true;

    apiPost("approveAndModifyPR", {
        prNo: currentApprovalPR.prNo,
        approvedBy: inchargeName,
        items: modifiedItems
    })
        .then(data => {
            if (data.success) {
                showToast("PR Approved & Updated Successfully!", "success");
                document.getElementById('prApprovalModal').style.display = 'none';
                fetchPendingPRs();
            } else {
                alert("Error Approving PR: " + (data.message || ""));
            }
        })
        .catch(() => alert("System error during PR approval."))
        .finally(() => {
            btn.innerText = origText;
            btn.disabled = false;
        });
}

// ---------------- PURCHASE ASSISTANT MULTI-VENDOR PO CONSOLE ----------------
function openPurchaseAssistantConsole() {
    const approvedPRs = globalPendingPRs.filter(pr => pr.status === "Approved");
    if (approvedPRs.length === 0) return alert("No Approved PRs available!");

    document.getElementById('poAsstConsoleModal').style.display = 'flex';
    const tbody = document.getElementById('poAsstItemsBody');
    tbody.innerHTML = '';
    let srNo = 1;

    let vendorOptions = '<option value="">-- Select Vendor --</option>';
    globalVendors.forEach(v => { vendorOptions += `<option value="${v}">${v}</option>`; });

    approvedPRs.forEach(pr => {
        pr.items.forEach(item => {
            const m = globalMedDetails.find(med => codesMatch(med.code, item.code));
            const gst = m ? m.gst : 12;
            const minLvl = m ? m.minLevel : 0;
            const maxLvl = m ? m.maxLevel : 0;
            const roLvl = m ? m.roLevel : 0;

            let looseStock = 0;
            globalBatches.forEach(b => { if (codesMatch(b.code, item.code)) looseStock += Number(b.stock || 0); });
            const packStock = m && m.conv > 0 ? Math.floor(looseStock / m.conv) : looseStock;

            const tr = document.createElement('tr');
            tr.setAttribute('data-prref', pr.prNo);
            tr.setAttribute('data-code', item.code);
            tr.setAttribute('data-name', item.name);
            tr.innerHTML = `
                <td style="text-align:center; font-weight:bold;">${srNo++}</td>
                <td style="font-weight:bold; color:#2c598f;">${pr.prNo}</td>
                <td style="white-space:normal;"><b>${item.name}</b> <br><span style="font-size:10px; color:#7f8c8d;">[${item.code}]</span></td>
                <td style="text-align:center; font-weight:bold; color:#1b5e20; background:#e8f5e9;">${packStock}</td>
                <td style="text-align:center; font-weight:bold; color:#e67e22;">${minLvl}</td>
                <td style="text-align:center; font-weight:bold; color:#2980b9;">${maxLvl}</td>
                <td style="text-align:center; font-weight:bold; color:#8e44ad;">${roLvl}</td>
                <td style="text-align:center; font-weight:bold; color:#c62828; background:#fff5f5;">${item.reqQty}</td>
                <td><input type="number" class="po-qty" value="${item.reqQty}" min="1" style="width:100%; padding:6px; text-align:center; border:2px solid #27ae60; border-radius:4px; font-weight:bold; outline:none; color:#27ae60;"></td>
                <td><input type="number" class="po-rate" value="0" min="0" step="0.01" style="width:100%; padding:6px; text-align:right; border:1px solid #ced4da; border-radius:4px; outline:none;"></td>
                <td><input type="number" class="po-gst" value="${gst}" min="0" style="width:100%; padding:6px; text-align:center; border:1px solid #ced4da; border-radius:4px; outline:none;"></td>
                <td style="position:relative;">
                    <select class="po-vendor-name" style="width:100%; padding:6px; border:1px solid #ced4da; border-radius:4px; outline:none; font-weight:bold; color:#2c598f; background-color:#f9fbfc; cursor:pointer;">
                        ${vendorOptions}
                    </select>
                </td>
                <td style="text-align:center;"><input type="checkbox" class="po-include" checked style="width:16px; height:16px; accent-color:#8e44ad; cursor:pointer;"></td>
            `;
            tbody.appendChild(tr);
        });
    });
}

function generateVendorWisePOs() {
    const rows = document.querySelectorAll('#poAsstItemsBody tr');
    const groupedPOs = {};
    const prRefsToUpdate = new Set();
    let hasError = false;

    rows.forEach(tr => {
        if (!tr.querySelector('.po-include').checked) return;

        const code = tr.getAttribute('data-code');
        const name = tr.getAttribute('data-name');
        const prRef = tr.getAttribute('data-prref');
        const orderQty = parseFloat(tr.querySelector('.po-qty').value) || 0;
        const rate = parseFloat(tr.querySelector('.po-rate').value) || 0;
        const gst = parseFloat(tr.querySelector('.po-gst').value) || 0;
        const vendor = tr.querySelector('.po-vendor-name').value.trim();

        if (orderQty > 0) {
            if (!vendor) { alert("Error: Vendor is missing for " + name); hasError = true; return; }
            if (rate <= 0) { alert("Error: Purchase Rate cannot be 0 for " + name); hasError = true; return; }

            if (!groupedPOs[vendor]) {
                groupedPOs[vendor] = { vendorName: vendor, prRefs: new Set(), totalAmount: 0, items: [] };
            }
            const amount = orderQty * rate;
            groupedPOs[vendor].totalAmount += amount;
            groupedPOs[vendor].prRefs.add(prRef);
            prRefsToUpdate.add(prRef);
            groupedPOs[vendor].items.push({ code: code, name: name, orderQty: orderQty, rate: rate, gst: gst, amount: amount });
        }
    });

    if (hasError) return;

    const poGroupsArray = Object.values(groupedPOs).map(g => ({
        vendorName: g.vendorName,
        prRefs: Array.from(g.prRefs),
        totalAmount: g.totalAmount,
        items: g.items
    }));
    if (poGroupsArray.length === 0) return alert("No valid items selected to generate PO.");

    const btn = document.getElementById('btnGenerateMultiPO');
    const origText = btn.innerText;
    btn.innerText = "Generating POs...";
    btn.disabled = true;

    apiPost("saveMultiVendorPOs", {
        unitName: loggedInUnit,
        poDate: new Date().toISOString().split('T')[0],
        creatorName: loggedInName || "Purchase Assistant",
        poGroups: poGroupsArray,
        prRefsToUpdate: Array.from(prRefsToUpdate)
    })
        .then(data => {
            if (data.success) {
                showToast(data.count + " PO(s) Generated Successfully for Manager Approval!", "success");
                document.getElementById('poAsstConsoleModal').style.display = 'none';
                fetchPendingPRs();
                fetchPendingPOs();
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(() => alert("System error generating POs."))
        .finally(() => {
            btn.innerText = origText;
            btn.disabled = false;
        });
}

// ---------------- PENDING PO LIST, MANAGER APPROVAL & PO-BASED GRN ----------------
function fetchPendingPOs() {
    const container = document.getElementById('poListContainer');
    if (container) container.innerHTML = '<p style="color:#7f8c8d; padding:20px;">Fetching POs...</p>';

    apiGet("getPendingPOs")
        .then(data => {
            globalPendingPOs = Array.isArray(data) ? data : [];
            renderPOList();
        })
        .catch(() => {
            if (container) container.innerHTML = '<p style="color:#e74c3c; padding:20px;">Failed to load POs.</p>';
        });
}

function renderPOList() {
    const container = document.getElementById('poListContainer');
    if (!container) return;
    container.innerHTML = '';

    if (globalPendingPOs.length === 0) {
        container.innerHTML = '<p style="color:#27ae60; font-weight:bold; padding:20px;">No pending Purchase Orders!</p>';
        return;
    }

    const roleCheck = String(currentRole).toUpperCase().trim();

    globalPendingPOs.forEach((po, index) => {
        const isManager = String(po.status).trim() === "Pending Manager Approval";
        const color = isManager ? "#f39c12" : "#8e44ad";
        const badgeText = isManager ? 'Waiting for Manager' : 'Ready for GRN';
        let btnStr = "";

        if (isManager) {
            if (roleCheck === "PURCHASE MANAGER" || roleCheck === "ADMIN") {
                btnStr = `<button onclick="openManagerPOModal(${index})" style="background:#f39c12; color:white; border:none; padding:8px 15px; border-radius:4px; font-weight:bold; cursor:pointer; font-size:13px;">👨‍💼 Review & Approve</button>`;
            } else {
                btnStr = `<span style="color:#f39c12; font-weight:bold; font-size:12px;">Waiting for Manager</span>`;
            }
        } else {
            if (roleCheck === "PHARMACY" || roleCheck === "INCHARGE" || roleCheck === "ADMIN") {
                btnStr = `<button onclick="openPOBasedGRN(${index})" style="background:#27ae60; color:white; border:none; padding:8px 15px; border-radius:4px; font-weight:bold; cursor:pointer; font-size:13px;">Receive Goods 📦</button>`;
            } else {
                btnStr = `<span style="color:#27ae60; font-weight:bold; font-size:12px;">PO Approved</span>`;
            }
        }

        container.innerHTML += `<div style="background:white; border:1px solid #d1e3e8; border-left:5px solid ${color}; border-radius:8px; padding:15px; box-shadow:0 2px 5px rgba(0,0,0,0.05);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <h4 style="margin:0; color:${color};">${po.poNo}</h4>
                <span style="background:${isManager ? '#fcf3cf' : '#f3e5f5'}; color:${color}; font-size:12px; padding:3px 8px; border-radius:12px; font-weight:bold;">${badgeText}</span>
            </div>
            <p style="margin:5px 0; font-size:13px; color:#333;">Vendor: <b>${po.vendor}</b></p>
            <p style="margin:5px 0; font-size:15px; font-weight:bold; color:#333;">Total: ₹${parseFloat(po.totalAmount || 0).toFixed(2)}</p>
            <div style="margin-top:15px; display:flex; justify-content:space-between; align-items:center;">
                <span style="color:#7f8c8d; font-size:12px; font-weight:bold;">${po.items.length} Items</span>
                ${btnStr}
            </div>
        </div>`;
    });
}

function openManagerPOModal(index) {
    currentManagerPO = globalPendingPOs[index];
    if (!currentManagerPO) return;

    document.getElementById('poManagerModal').style.display = 'flex';
    document.getElementById('mgrPoNo').innerText = currentManagerPO.poNo;
    document.getElementById('mgrPoVendor').innerText = currentManagerPO.vendor;
    document.getElementById('mgrPoDate').innerText = currentManagerPO.date;
    document.getElementById('mgrPoTotal').innerText = parseFloat(currentManagerPO.totalAmount || 0).toFixed(2);

    const tbody = document.getElementById('mgrPoItemsBody');
    tbody.innerHTML = '';
    currentManagerPO.items.forEach((item, i) => {
        tbody.innerHTML += `<tr>
            <td>${i + 1}</td>
            <td><b>${item.name}</b></td>
            <td style="text-align:center;"><b>${item.orderQty}</b></td>
            <td style="text-align:center;">${item.rate}</td>
            <td style="text-align:center;">${item.gst}%</td>
            <td style="text-align:right; font-weight:bold; color:#1b5e20;">${parseFloat(item.amount || 0).toFixed(2)}</td>
        </tr>`;
    });
}

async function approvePOByManager() {
    if (!currentManagerPO) return;
    const mgrName = prompt("Enter Manager Name for PO Approval:", loggedInName || "Purchase Manager");
    if (!mgrName) return;

    if (!(await verifyUserPasskey("Purchase Order Approval"))) return;

    const btn = document.getElementById('btnApproveMgrPO');
    const origText = btn.innerText;
    btn.innerText = "Approving...";
    btn.disabled = true;

    apiPost("approvePO", { poNo: currentManagerPO.poNo, managerName: mgrName })
        .then(data => {
            if (data.success) {
                showToast("PO Approved Successfully!", "success");
                if (document.getElementById('mgrEmailCheck').checked) showToast("Email Sent to Vendor!", "success");
                document.getElementById('poManagerModal').style.display = 'none';
                window.print();
                fetchPendingPOs();
            } else {
                alert("Error: " + (data.message || "Approval failed."));
            }
        })
        .finally(() => {
            btn.innerText = origText;
            btn.disabled = false;
        });
}

function openPOBasedGRN(poIndex) {
    const po = globalPendingPOs[poIndex];
    if (!po) return;

    clearGRNForm();
    currentPoRefForGRN = po.poNo;
    document.getElementById('grnModal').style.display = 'flex';
    document.getElementById('grnDate').valueAsDate = new Date();
    document.getElementById('grnVendor').value = po.vendor;

    const tbody = document.getElementById('grnItemsBody');
    tbody.innerHTML = '';

    po.items.forEach((item, idx) => {
        const rowId = "grnRow_" + Date.now() + "_" + idx;
        const m = globalMedDetails.find(med => codesMatch(med.code, item.code));
        const hsn = m ? m.hsn : "";
        const conv = m ? m.conv : 1;

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="position: relative;">
                <input type="hidden" class="grn-code" value="${item.code}">
                <input type="text" class="grn-med-name" value="${item.name}" placeholder="Search product..." style="width: 100%; border: 1px solid #ced4da; padding: 6px; margin-bottom:4px; background:#f0f8fa;" autocomplete="off" oninput="showGRNSearch(this, '${rowId}')" onkeydown="handleGRNKeydown(event, this, '${rowId}')">
                <div id="${rowId}_dropdown" class="autocomplete-items" style="display:none; position: absolute; z-index: 10000; background: white; width: 100%; box-shadow: 0 4px 8px rgba(0,0,0,0.1); text-align: left;"></div>
                <input type="text" class="grn-barcode" placeholder="Scan Company Barcode (Optional)" style="width: 100%; border: 1px solid #d8b4e2; padding: 4px; font-size: 11px; background:#f9fbfc; color:#8e44ad; font-weight:bold;">
            </td>
            <td><input type="text" class="grn-batch" placeholder="Batch" style="width: 100%; border: 1px solid #ced4da; padding: 6px; text-transform: uppercase;"></td>
            <td><input type="text" class="grn-exp" placeholder="MM/YY" maxlength="5" style="width: 100%; border: 1px solid #ced4da; padding: 6px; text-align: center;"></td>
            <td><input type="number" class="grn-qty" value="${item.orderQty}" style="width: 100%; border: 2px solid #27ae60; padding: 6px; font-weight:bold; color:#2c598f;" min="0" oninput="calculateGRNTotal()"></td>
            <td><input type="number" class="grn-free-qty" placeholder="0" style="width: 100%; border: 1px solid #ced4da; padding: 6px; font-weight:bold; color:#27ae60;" min="0" value="0" oninput="calculateGRNTotal()"></td>
            <td><input type="number" class="grn-conv" value="${conv}" style="width: 100%; border: 1px solid #ced4da; padding: 6px;"></td>
            <td><input type="number" class="grn-rate" value="${item.rate}" style="width: 100%; border: 1px solid #ced4da; padding: 6px;" step="0.01" oninput="calculateGRNTotal()"></td>
            <td><input type="number" class="grn-mrp" placeholder="0.00" style="width: 100%; border: 1px solid #ced4da; padding: 6px;" step="0.01"></td>
            <td><input type="text" class="grn-hsn" value="${hsn}" readonly style="width: 100%; border: 1px solid #ced4da; padding: 6px; background:#f4f7f9;"></td>
            <td><input type="number" class="grn-gst" value="${item.gst}" style="width: 100%; border: 1px solid #ced4da; padding: 6px;" oninput="calculateGRNTotal()"></td>
            <td><input type="text" class="grn-amt" placeholder="0.00" style="width: 100%; border: none; background: transparent; font-weight: bold; color: #2c598f;" readonly></td>
            <td style="text-align: center;"><button onclick="this.parentElement.parentElement.remove(); calculateGRNTotal();" style="background: #fff0f0; color: #e74c3c; border: 1px solid #fed7d7; border-radius: 4px; padding: 5px 10px; cursor: pointer; font-weight: bold;">X</button></td>
        `;
        tbody.appendChild(tr);
    });

    calculateGRNTotal();
    setTimeout(() => document.getElementById('grnInvoice').focus(), 100);
}
