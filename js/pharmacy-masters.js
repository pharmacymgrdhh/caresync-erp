/**
 * =========================================================================
 * CareSync ERP - Pharmacy Masters (Vendor Master, 24-Col Product Master & QR)
 * =========================================================================
 */

var currentQrMed = null;
let qr_currentFocus = -1;

// ---------------- 1. VENDOR MASTER ----------------
function openVendorMaster() {
    document.getElementById("vendorModal").style.display = "flex";
    renderVendorTable();
}

function closeVendorMaster() {
    document.getElementById("vendorModal").style.display = "none";
}

function renderVendorTable() {
    const tbody = document.getElementById("vendorTableBody");
    if (!tbody) return;
    tbody.innerHTML = "";

    if (!globalVendorDetails || globalVendorDetails.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">No vendors found.</td></tr>';
        return;
    }

    globalVendorDetails.forEach(v => {
        const statusColor = String(v.status).toUpperCase() === "ACTIVE" ? "#27ae60" : "#e74c3c";
        tbody.innerHTML += `<tr>
            <td><b>${v.code}</b></td>
            <td style="color:#2c598f; font-weight:500;">${v.name}</td>
            <td>${v.gst || '-'}</td>
            <td>${v.contact || '-'}</td>
            <td style="text-align:center; font-weight:bold; color:${statusColor};">${v.status}</td>
        </tr>`;
    });
}

function clearVendorForm() {
    ['vCode', 'vName', 'vGST', 'vContact', 'vEmail', 'vLicence', 'vCredit', 'vAddress'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = "";
    });
    document.getElementById("vStatus").value = "ACTIVE";
}

function saveVendor() {
    const payload = {
        code: document.getElementById("vCode").value.trim(),
        name: document.getElementById("vName").value.trim(),
        gst: document.getElementById("vGST").value.trim().toUpperCase(),
        contact: document.getElementById("vContact").value.trim(),
        email: document.getElementById("vEmail").value.trim(),
        licence: document.getElementById("vLicence").value.trim(),
        credit: document.getElementById("vCredit").value.trim(),
        address: document.getElementById("vAddress").value.trim(),
        status: document.getElementById("vStatus").value
    };

    if (!payload.name) { alert("Vendor Name Required"); document.getElementById("vName").focus(); return; }
    if (!payload.contact) { alert("Contact Number Required"); document.getElementById("vContact").focus(); return; }
    if (!/^[0-9]{10}$/.test(payload.contact)) { alert("Enter Valid 10 Digit Contact Number"); document.getElementById("vContact").focus(); return; }
    if (payload.gst !== "" && !/^[0-9A-Z]{15}$/.test(payload.gst)) { alert("Invalid GSTIN"); document.getElementById("vGST").focus(); return; }

    const btn = document.querySelector('#vendorModal .btn-dispatch');
    const originalText = btn.innerText;
    btn.innerText = "Saving...";
    btn.disabled = true;

    apiPost("saveVendor", payload)
        .then(data => {
            if (data.success) {
                clearVendorForm();
                document.getElementById("vCode").value = data.vendorCode || "";
                showToast("Vendor Saved Successfully! Code: " + data.vendorCode, "success");
                fetchMasterData().then(() => renderVendorTable());
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(err => {
            console.error("Vendor Save Error:", err);
            alert("Error Saving Vendor : " + err.message);
        })
        .finally(() => {
            btn.innerText = originalText;
            btn.disabled = false;
        });
}

// ---------------- 2. ADVANCED MEDICINE / PRODUCT MASTER (24 COLS) ----------------
function openMedicineMaster() {
    document.getElementById('medicineMasterModal').style.display = 'flex';
    clearMedicineForm();
    document.getElementById('pmSearchResultBody').innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px; color: #94a3b8;">Search to view products</td></tr>';
    document.getElementById('pmSearchInput').value = '';
}

function closeMedicineMaster() {
    document.getElementById('medicineMasterModal').style.display = 'none';
}

function clearMedicineForm() {
    ['pm_code', 'pm_brand', 'pm_generic', 'pm_medName', 'pm_strength', 'pm_class', 'pm_pack', 'pm_hsn', 'pm_mfg', 'pm_market', 'pm_rack', 'pm_barcode'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });

    document.getElementById('pm_dosage').value = 'TAB';
    document.getElementById('pm_conv').value = '1';
    document.getElementById('pm_gst').value = '12';
    document.getElementById('pm_disc').value = '0';
    document.getElementById('pm_schedule').value = 'Non-Scheduled';
    document.getElementById('pm_ro').value = '10';
    document.getElementById('pm_min').value = '5';
    document.getElementById('pm_max').value = '50';
    document.getElementById('pm_ved').value = 'Essential';
    document.getElementById('pm_risk').value = 'No';
    document.getElementById('pm_status').value = 'Active';
    document.getElementById('pm_lasa').value = 'None';
    document.getElementById('pm_code').readOnly = true;
    document.getElementById('btnSaveMaster').innerText = "Save New Product ✓";
}

function searchAdvancedMedicines() {
    const keyword = document.getElementById('pmSearchInput').value.trim();
    const tbody = document.getElementById('pmSearchResultBody');
    if (!keyword) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color: #e74c3c;">Enter a keyword to search.</td></tr>';
        return;
    }

    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">Searching Database... ⏳</td></tr>';

    apiGet("searchMedicinesAdvanced", { keyword: keyword })
        .then(res => {
            if (res.success && res.data && res.data.length > 0) {
                tbody.innerHTML = '';
                lastSearchedMedicines = res.data;
                res.data.forEach(m => {
                    const rxTag = ['H1', 'X'].includes(m.schedule) ? `<span class="rx-tag">Rx</span>` : '';
                    const statusColor = m.status === 'Active' ? '#27ae60' : '#e74c3c';
                    tbody.innerHTML += `<tr>
                        <td style="font-weight:bold; color:#1e293b;">${m.code}</td>
                        <td style="color:#2c598f; font-weight:500;">${m.brand} ${rxTag}</td>
                        <td>${m.generic || '-'}</td>
                        <td style="text-align:center;">${m.pack} (${m.conv})</td>
                        <td style="text-align:center; color:${statusColor}; font-weight:bold;">${m.status}</td>
                        <td style="text-align:center;">
                            <button onclick="editAdvancedMedicine('${m.code}')" style="background:#f59e0b; color:white; border:none; padding:4px 12px; border-radius:4px; cursor:pointer; font-size:11px; font-weight:bold;">Edit</button>
                            <button onclick="printQRSticker('${m.code}')" style="background:#3b82f6; color:white; border:none; padding:4px 12px; border-radius:4px; cursor:pointer; font-size:11px; font-weight:bold; margin-left:5px;">🖨️ QR</button>
                        </td>
                    </tr>`;
                });
            } else {
                tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color: #e74c3c;">No products found matching "' + keyword + '".</td></tr>';
            }
        })
        .catch(() => {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color: #e74c3c;">Connection Error.</td></tr>';
        });
}

function editAdvancedMedicine(code) {
    const m = lastSearchedMedicines.find(x => codesMatch(x.code, code));
    if (!m) return;

    document.getElementById('pm_code').value = m.code;
    document.getElementById('pm_code').readOnly = true;
    document.getElementById('pm_brand').value = m.brand || '';
    document.getElementById('pm_generic').value = m.generic || '';
    document.getElementById('pm_medName').value = m.medName || '';
    document.getElementById('pm_strength').value = m.strength || '';
    document.getElementById('pm_dosage').value = m.dosage || 'TAB';
    document.getElementById('pm_pack').value = m.pack || '';
    document.getElementById('pm_conv').value = m.conv || 1;
    document.getElementById('pm_rack').value = m.rack || '';
    document.getElementById('pm_schedule').value = m.schedule || 'Non-Scheduled';
    document.getElementById('pm_class').value = m.tClass || '';
    document.getElementById('pm_hsn').value = m.hsn || '';
    document.getElementById('pm_gst').value = m.gst || '12';
    document.getElementById('pm_disc').value = m.discount || 0;
    document.getElementById('pm_mfg').value = m.mfg || '';
    document.getElementById('pm_market').value = m.market || '';
    document.getElementById('pm_ro').value = m.ro || 0;
    document.getElementById('pm_min').value = m.min || 0;
    document.getElementById('pm_max').value = m.max || 0;
    document.getElementById('pm_ved').value = m.ved || 'Essential';
    document.getElementById('pm_status').value = m.status || 'Active';
    document.getElementById('pm_risk').value = m.risk || 'No';
    document.getElementById('pm_lasa').value = m.lasa || 'None';
    document.getElementById('pm_barcode').value = m.barcode || '';
    document.getElementById('btnSaveMaster').innerText = "Update Product ✓";
}

function saveAdvancedMedicine() {
    const payload = {
        brand: document.getElementById('pm_brand').value.trim().toUpperCase(),
        generic: document.getElementById('pm_generic').value.trim().toUpperCase(),
        medName: document.getElementById('pm_medName').value.trim().toUpperCase(),
        strength: document.getElementById('pm_strength').value.trim().toUpperCase(),
        dosage: document.getElementById('pm_dosage').value,
        code: document.getElementById('pm_code').value.trim().toUpperCase(),
        pack: document.getElementById('pm_pack').value.trim().toUpperCase(),
        conv: document.getElementById('pm_conv').value || 1,
        rack: document.getElementById('pm_rack').value.trim().toUpperCase(),
        schedule: document.getElementById('pm_schedule').value,
        tClass: document.getElementById('pm_class').value.trim().toUpperCase(),
        hsn: document.getElementById('pm_hsn').value.trim(),
        gst: document.getElementById('pm_gst').value,
        discount: document.getElementById('pm_disc').value || 0,
        mfg: document.getElementById('pm_mfg').value.trim().toUpperCase(),
        market: document.getElementById('pm_market').value.trim().toUpperCase(),
        ro: document.getElementById('pm_ro').value || 0,
        min: document.getElementById('pm_min').value || 0,
        max: document.getElementById('pm_max').value || 0,
        ved: document.getElementById('pm_ved').value,
        status: document.getElementById('pm_status').value,
        risk: document.getElementById('pm_risk').value,
        lasa: document.getElementById('pm_lasa').value,
        barcode: document.getElementById('pm_barcode').value.trim()
    };

    if (!payload.brand) return alert("Brand Name is mandatory!");
    if (!payload.pack) return alert("Pack size is mandatory!");

    const btn = document.getElementById('btnSaveMaster');
    const origTxt = btn.innerText;
    btn.innerText = "Saving Data...";
    btn.disabled = true;

    apiPost("saveMedicineAdvanced", payload)
        .then(res => {
            if (res.success) {
                showToast(res.message || "Product Master Updated Successfully!", "success");
                clearMedicineForm();
                if (document.getElementById('pmSearchInput').value.trim()) searchAdvancedMedicines();
                fetchMasterData();
            } else {
                alert("Failed: " + res.message);
            }
        })
        .catch(() => alert("Connection error."))
        .finally(() => {
            btn.innerText = origTxt;
            btn.disabled = false;
        });
}

// ---------------- 3. SMART QR LABEL GENERATOR ----------------
function openQrGenerator() {
    document.getElementById('qrGeneratorModal').style.display = 'flex';
    document.getElementById('qrMedSearch').value = '';
    document.getElementById('qrBatchSelect').innerHTML = '<option value="">-- Select Medicine First --</option>';
    document.getElementById('qrProdCode').value = '';
    document.getElementById('qrExpiry').value = '';
    document.getElementById('qrPrintQty').value = '1';
    currentQrMed = null;
    setTimeout(() => document.getElementById('qrMedSearch').focus(), 100);
}

function closeQrGenerator() {
    document.getElementById('qrGeneratorModal').style.display = 'none';
}

document.addEventListener('DOMContentLoaded', function () {
    const qrInput = document.getElementById('qrMedSearch');
    const qrDropdown = document.getElementById('qrMedDropdown');
    const batchSel = document.getElementById('qrBatchSelect');

    if (qrInput && qrDropdown) {
        qrInput.addEventListener('keydown', function (e) {
            const x = qrDropdown.getElementsByClassName("med-item");
            if (!x || x.length === 0) return;
            if (e.key === "ArrowDown") {
                qr_currentFocus++;
                highlightQr_(x);
                e.preventDefault();
            } else if (e.key === "ArrowUp") {
                qr_currentFocus--;
                highlightQr_(x);
                e.preventDefault();
            } else if (e.key === "Enter") {
                e.preventDefault();
                if (qr_currentFocus > -1) x[qr_currentFocus].click();
            }
        });

        function highlightQr_(x) {
            for (let i = 0; i < x.length; i++) x[i].classList.remove("autocomplete-active");
            if (qr_currentFocus >= x.length) qr_currentFocus = 0;
            if (qr_currentFocus < 0) qr_currentFocus = x.length - 1;
            x[qr_currentFocus].classList.add("autocomplete-active");
            x[qr_currentFocus].scrollIntoView({ block: "nearest", behavior: "smooth" });
        }

        qrInput.addEventListener('input', function () {
            qr_currentFocus = -1;
            const val = this.value.toUpperCase().replace(/-/g, ' ').trim();
            qrDropdown.innerHTML = '';
            if (!val) { qrDropdown.style.display = 'none'; return; }

            const aliases = { "IV": "I V", "INJ": "INJECTION", "TAB": "TABLET" };
            const tokens = val.split(" ").map(w => aliases[w] ? aliases[w] : w).join(" ").split(" ");

            const matchedItems = globalMedDetails.filter(m => {
                const searchSpace = (m.code + " " + m.name + " " + m.generic).toUpperCase().replace(/-/g, ' ');
                return tokens.every(token => searchSpace.includes(token));
            });

            const pHist = JSON.parse(localStorage.getItem('careSync_pharmaHistory')) || {};
            matchedItems.sort((a, b) => (pHist[b.code] || 0) - (pHist[a.code] || 0));

            const limit = Math.min(matchedItems.length, 15);
            for (let i = 0; i < limit; i++) {
                const m = matchedItems[i];
                const div = document.createElement('div');
                div.className = "med-item";
                div.innerHTML = `<strong>${m.brand || m.name.split("|")[0].trim()}</strong> <span style="font-size:11px; color:#4276b6;">[${m.code}]</span>`;

                div.addEventListener('click', function () {
                    currentQrMed = m;
                    qrInput.value = m.brand || m.name.split("|")[0].trim();
                    document.getElementById('qrProdCode').value = m.code;
                    qrDropdown.style.display = 'none';

                    batchSel.innerHTML = '<option value="">-- Select Batch --</option>';
                    const availableBatches = globalBatches.filter(b => codesMatch(b.code, m.code));

                    if (availableBatches.length === 0) {
                        batchSel.innerHTML = '<option value="">⚠️ No Active Stock found for this medicine!</option>';
                        document.getElementById('qrExpiry').value = '';
                    } else {
                        availableBatches.forEach(b => {
                            const opt = document.createElement('option');
                            opt.value = b.batchExp;
                            opt.innerText = `Batch: ${b.batchExp} (Stock: ${b.stock})`;
                            const expParts = String(b.batchExp).split('|');
                            opt.setAttribute('data-exp', expParts.length > 1 ? expParts[1].trim() : "");
                            batchSel.appendChild(opt);
                        });
                        batchSel.selectedIndex = 1;
                        batchSel.dispatchEvent(new Event('change'));
                    }
                });
                qrDropdown.appendChild(div);
            }
            qrDropdown.style.display = limit > 0 ? 'block' : 'none';
        });

        document.addEventListener('click', function (e) {
            if (e.target !== qrInput) qrDropdown.style.display = 'none';
        });
    }

    if (batchSel) {
        batchSel.addEventListener('change', function () {
            if (this.selectedIndex > 0 && this.options[this.selectedIndex].value !== "") {
                document.getElementById('qrExpiry').value = this.options[this.selectedIndex].getAttribute('data-exp') || '';
            } else {
                document.getElementById('qrExpiry').value = '';
            }
        });
    }
});
