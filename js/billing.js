/**
 * =========================================================================
 * CareSync ERP - Medisys Hospital Billing, IPD Services, Receipts & Discharge
 * =========================================================================
 */

var currentBillSourceMode = "IPD";

// ---------------- 1. FULL-SCREEN MEDISYS BILLING VIEW ----------------
window.openMedisysBillView = function (ipdNo, pName, pMrn, sourceMode) {
    const modal = document.getElementById('medisysBillModal');
    if (!modal) return;

    currentBillSourceMode = sourceMode || "IPD";
    modal.style.display = 'flex';
    modal.style.zIndex = '999999';

    document.getElementById('mb_patName').innerText = pName || "Loading...";
    document.getElementById('mb_mrn').innerText = pMrn || (currentBillSourceMode === 'EMERGENCY' ? ipdNo : "...");
    document.getElementById('mb_ipdNo').innerText = ipdNo;
    document.getElementById('mb_billNo').innerText = "BILL/" + ipdNo;
    document.getElementById('mb_todayDate').innerText = new Date().toLocaleDateString('en-GB').replace(/\//g, '-');

    if (currentBillSourceMode === 'EMERGENCY') {
        document.getElementById('mb_dept').innerText = "EMERGENCY";
        document.getElementById('mb_ward').innerText = "ER / Casualty";
    }

    // Dynamic Action Menu (Casualty vs IPD)
    const menu = document.getElementById('dynamicDischargeMenu');
    if (menu) {
        menu.style.top = "100%";
        menu.style.bottom = "auto";

        if (currentBillSourceMode === 'EMERGENCY') {
            menu.innerHTML = `
                <div class="print-group-title">Casualty Actions</div>
                <a onclick="handleDischargeAction('Treated & Discharged')" style="cursor:pointer;"><span class="material-symbols-outlined" style="color:#16a34a;">check_circle</span> Treated & Discharged</a>
                <a onclick="handleDischargeAction('Transfer to IPD')" style="cursor:pointer; background:#f0f8fa; color:#0ea5e9; font-weight:bold;"><span class="material-symbols-outlined">hotel</span> Transfer to IPD (Admit)</a>
                <a onclick="handleDischargeAction('DAMA')" style="cursor:pointer;"><span class="material-symbols-outlined" style="color:#f59e0b;">warning</span> DAMA</a>
                <a onclick="handleDischargeAction('LAMA')" style="cursor:pointer;"><span class="material-symbols-outlined" style="color:#f97316;">directions_run</span> LAMA</a>
                <a onclick="handleDischargeAction('Death / Expiry')" style="cursor:pointer;"><span class="material-symbols-outlined" style="color:#7f1d1d;">sentiment_very_dissatisfied</span> Death / Expiry</a>
            `;
        } else {
            menu.innerHTML = `
                <div class="print-group-title">IPD Discharge Options</div>
                <a onclick="handleDischargeAction('Normal Discharge')" style="cursor:pointer;"><span class="material-symbols-outlined" style="color:#16a34a;">check_circle</span> Normal Discharge</a>
                <a onclick="handleDischargeAction('DAMA')" style="cursor:pointer;"><span class="material-symbols-outlined" style="color:#f59e0b;">warning</span> DAMA</a>
                <a onclick="handleDischargeAction('LAMA')" style="cursor:pointer;"><span class="material-symbols-outlined" style="color:#f97316;">directions_run</span> LAMA</a>
                <a onclick="handleDischargeAction('Absconded')" style="cursor:pointer;"><span class="material-symbols-outlined" style="color:#ef4444;">person_off</span> Absconded</a>
                <a onclick="handleDischargeAction('Death / Expiry')" style="cursor:pointer;"><span class="material-symbols-outlined" style="color:#7f1d1d;">sentiment_very_dissatisfied</span> Death / Expiry</a>
            `;
        }
    }

    const tbody = document.getElementById('medisysServicesBody');
    tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 50px;"><span class="material-symbols-outlined" style="font-size: 30px; animation: pulse 1.5s infinite;">sync</span><br>Fetching live details...</td></tr>`;

    // BUG FIX: Call correct endpoint based on EMERGENCY vs IPD
    const fetchPromise = currentBillSourceMode === 'EMERGENCY'
        ? apiGet("getEmergencyDetailedBill", { mrn: ipdNo })
        : apiGet("getIpdDetailedBill", { ipdNo: ipdNo });

    fetchPromise
        .then(data => {
            if (!data.success) {
                tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 40px; color: #f59e0b; font-weight:bold;">Patient billing record not found yet. Add a service to begin.</td></tr>`;
                return;
            }

            const p = data.patient || {};
            document.getElementById('mb_patName').innerText = p.patientName || pName || "Unknown Patient";
            if (!pMrn && p.uhid) document.getElementById('mb_mrn').innerText = String(p.uhid).replace('UHID-', 'MRN-');
            document.getElementById('mb_contact').innerText = p.mobile || "-";
            document.getElementById('mb_doctor').innerText = p.doctor || (currentBillSourceMode === 'EMERGENCY' ? "Casualty CMO" : "-");
            document.getElementById('mb_dept').innerText = currentBillSourceMode === 'EMERGENCY' ? "EMERGENCY" : (p.department || "-");
            document.getElementById('mb_ward').innerText = p.wardBed || (currentBillSourceMode === 'EMERGENCY' ? "ER / Casualty" : "-");

            let admTimeStr = "-";
            if (p.admDate) {
                const ad = new Date(p.admDate);
                admTimeStr = !isNaN(ad.getTime())
                    ? `${String(ad.getDate()).padStart(2, '0')}-${String(ad.getMonth() + 1).padStart(2, '0')}-${ad.getFullYear()} ${ad.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : String(p.admDate);
            }
            document.getElementById('mb_admDate').innerText = admTimeStr;

            // Total receipts paid (supports both advance field and receipts array)
            let advance = parseFloat(p.advance) || 0;
            if (advance === 0 && Array.isArray(data.receipts) && data.receipts.length > 0) {
                data.receipts.forEach(r => { advance += parseFloat(r.amount) || 0; });
            }

            const pharmaDue = parseFloat(data.pharmaDue) || 0;
            let grossServices = 0;
            const groupedServices = {};

            (data.services || []).forEach(s => {
                const cat = (s.category || "OTHER CHARGES").toUpperCase();
                if (!groupedServices[cat]) groupedServices[cat] = { total: 0, items: [] };
                const amt = parseFloat(s.amount) || 0;
                groupedServices[cat].total += amt;
                grossServices += amt;
                groupedServices[cat].items.push(s);
            });

            tbody.innerHTML = '';
            if (!data.services || data.services.length === 0) {
                tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 30px; color: #16a34a; font-weight: bold;">No services or charges added yet. Click 'Add Service' to begin.</td></tr>`;
            } else {
                for (const cat in groupedServices) {
                    const catData = groupedServices[cat];
                    tbody.innerHTML += `
                        <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0;">
                            <td style="padding: 8px 10px; font-weight: 800; color: #1e293b;"><span class="material-symbols-outlined" style="font-size: 14px; vertical-align: middle; color:#94a3b8;">unfold_more</span> ${cat}</td>
                            <td colspan="2"></td>
                            <td style="padding: 8px 10px; text-align: right; font-weight: 900; color: #0f172a;">Rs. ${catData.total.toFixed(2)}</td>
                            <td colspan="4"></td>
                        </tr>
                    `;
                    catData.items.forEach(item => {
                        let dateStr = "-";
                        if (item.date) {
                            const d = new Date(item.date);
                            dateStr = !isNaN(d.getTime())
                                ? `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`
                                : String(item.date).split(' ')[0];
                        }
                        const addedBy = item.addedBy ? String(item.addedBy).split(' ')[0] : 'System';
                        tbody.innerHTML += `
                            <tr style="border-bottom: 1px solid #f1f5f9;">
                                <td style="padding: 8px 10px; padding-left: 30px; color: #334155;">${item.serviceName}</td>
                                <td style="padding: 8px 10px; text-align: right;">${Number(item.rate || 0).toFixed(2)}</td>
                                <td style="padding: 8px 10px; text-align: center;">${item.qty || 1}</td>
                                <td style="padding: 8px 10px; text-align: right; font-weight: 600;">${Number(item.amount || 0).toFixed(2)}</td>
                                <td style="padding: 8px 10px; text-align: center;">-</td>
                                <td style="padding: 8px 10px; color: #475569;">Dr. / ${addedBy}</td>
                                <td style="padding: 8px 10px; text-align: center;">${dateStr}</td>
                                <td style="padding: 8px 10px; color: #64748b; font-size: 11px;">SYSTEM</td>
                            </tr>
                        `;
                    });
                }
            }

            const totalPayable = grossServices + pharmaDue;
            const balance = totalPayable - advance;

            document.getElementById('mb_billedAmt').innerText = grossServices.toFixed(2) + "/-";
            document.getElementById('mb_netAmt').innerText = totalPayable.toFixed(2) + "/-";
            document.getElementById('mb_advance').innerText = advance.toFixed(2) + "/-";
            document.getElementById('mb_pharmaDue').innerText = pharmaDue.toFixed(2);
            document.getElementById('mb_balance').innerText = balance.toFixed(2);

            // BUG FIX: Dynamically update status badge
            const statusEl = document.getElementById('mb_statusText');
            if (statusEl) {
                if (balance > 0) {
                    statusEl.innerText = "PENDING DUE";
                    statusEl.style.background = "#fee2e2";
                    statusEl.style.color = "#dc2626";
                    statusEl.style.borderColor = "#fecaca";
                } else if (balance < 0) {
                    statusEl.innerText = "REFUNDABLE";
                    statusEl.style.background = "#e0f2fe";
                    statusEl.style.color = "#0369a1";
                    statusEl.style.borderColor = "#bae6fd";
                } else {
                    statusEl.innerText = "NO BALANCE";
                    statusEl.style.background = "#dcfce7";
                    statusEl.style.color = "#16a34a";
                    statusEl.style.borderColor = "#bbf7d0";
                }
            }
        })
        .catch(() => {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 40px; color: #e74c3c;">Connection error!</td></tr>`;
        });
};

// Quick OPD Billing Preview
window.openPatientProfile = function (patientName, mrn, regNo, dept, doctor, type) {
    document.getElementById('medisysBillModal').style.display = 'flex';
    document.getElementById('mb_patName').innerText = patientName || "UNKNOWN PATIENT";
    document.getElementById('mb_mrn').innerText = mrn || "N/A";
    document.getElementById('mb_ipdNo').innerText = regNo || "N/A";
    document.getElementById('mb_doctor').innerText = doctor || "Duty Doctor";
    document.getElementById('mb_dept').innerText = dept || "General";
    document.getElementById('mb_ward').innerText = type === 'IPD' ? "General Ward" : (type === 'EMG' ? "Casualty / ER" : "OPD Chamber");

    const today = new Date().toLocaleDateString('en-GB');
    document.getElementById('mb_admDate').innerText = today;
    document.getElementById('mb_todayDate').innerText = today;
    document.getElementById('mb_billNo').innerText = "BILL-" + (regNo || Math.floor(Math.random() * 100000));

    document.getElementById('medisysServicesBody').innerHTML = `
        <tr style="border-bottom: 1px solid #e2e8f0; background: #fff;">
            <td style="padding: 10px; font-weight: bold; color: #1e293b;">${type} Consultation Fee</td>
            <td style="padding: 10px; text-align: right;">500.00</td>
            <td style="padding: 10px; text-align: center;">1</td>
            <td style="padding: 10px; text-align: right; font-weight: bold;">500.00</td>
            <td style="padding: 10px; text-align: center;">0.00</td>
            <td style="padding: 10px;">${doctor || "System"}</td>
            <td style="padding: 10px; text-align: center;">${today}</td>
            <td style="padding: 10px;">${loggedInName || "Front Desk"}</td>
        </tr>
    `;

    document.getElementById('mb_billedAmt').innerText = "500.00/-";
    document.getElementById('mb_advance').innerText = "0.00/-";
    document.getElementById('mb_netAmt').innerText = "500.00/-";
    document.getElementById('mb_balance').innerText = "500.00";
    document.getElementById('mb_pharmaDue').innerText = "0.00";
};

// ---------------- 2. DISCHARGE & CASUALTY TRANSFER ACTION ----------------
window.handleDischargeAction = function (actionType) {
    const dept = document.getElementById('mb_dept').innerText.trim().toUpperCase();
    const patId = document.getElementById('mb_ipdNo').innerText.trim();
    const netDue = parseFloat(document.getElementById('mb_balance').innerText.replace(/[^\d.-]/g, '')) || 0;

    if (dept === "CASUALTY" || dept === "EMERGENCY") {
        if (actionType === "Transfer to IPD") {
            document.getElementById('medisysBillModal').style.display = 'none';
            openDynamicRegModal('IPD');

            apiGet("getPatientDetails", { query: patId }).then(data => {
                if (data.success) {
                    const nameParts = String(data.name || "").trim().split(" ");
                    const prefixEl = document.getElementById('regPrefix');
                    if (prefixEl && ["Mr.", "Mrs.", "Ms.", "Mast.", "Baby"].includes(nameParts[0])) {
                        prefixEl.value = nameParts.shift();
                    }
                    if (document.getElementById('regName')) document.getElementById('regName').value = nameParts.join(" ");
                    if (document.getElementById('regGender')) document.getElementById('regGender').value = data.gender || "Male";
                    if (document.getElementById('regMobile')) document.getElementById('regMobile').value = data.mobile || "";
                    if (document.getElementById('regAgeY')) document.getElementById('regAgeY').value = String(data.age || "").replace(/\D/g, '');
                    currentTransferUhid = data.uhid;
                    showToast("Patient details auto-filled!", "success");
                }
            });
            return;
        }

        if (!confirm("Process '" + actionType + "' for this casualty patient?")) return;
        if (netDue > 0 && actionType === "Treated & Discharged") {
            return alert("Please settle pending dues of ₹ " + netDue.toFixed(2) + " before discharging!");
        }

        const btn = document.getElementById('btnMedisysDischargeMain');
        const originalText = btn.innerHTML;
        btn.innerHTML = `Processing...`;

        apiPost("dischargeEmergencyPatient", {
            mrn: patId,
            status: actionType,
            operatorName: loggedInName || "Front Desk"
        })
            .then(data => {
                if (data.success) {
                    showToast("Processed: " + actionType, "success");
                    document.getElementById('medisysBillModal').style.display = 'none';
                    loadEmergencyManagementList();
                } else {
                    alert("Error: " + data.message);
                }
            })
            .catch(() => alert("Connection error!"))
            .finally(() => { btn.innerHTML = originalText; });
    } else {
        if (!confirm("Process '" + actionType + "' for this IPD patient?")) return;
        if (netDue > 0 && actionType === "Normal Discharge") {
            return alert("Please settle pending dues of ₹ " + netDue.toFixed(2) + " before discharging!");
        }

        const btn = document.getElementById('btnMedisysDischargeMain');
        const originalText = btn.innerHTML;
        btn.innerHTML = `Processing...`;

        apiPost("dischargePatient", {
            ipdNo: patId,
            status: actionType,
            dischargedBy: loggedInName || "Front Desk",
            operatorName: loggedInName || "Front Desk"
        })
            .then(data => {
                if (data.success) {
                    showToast("Discharged: " + actionType, "success");
                    document.getElementById('medisysBillModal').style.display = 'none';
                    loadIPDManagementList();
                } else {
                    alert("Error: " + data.message);
                }
            })
            .catch(() => alert("Connection error!"))
            .finally(() => { btn.innerHTML = originalText; });
    }
};

// ---------------- 3. IPD SERVICE ENTRY MODAL ----------------
window.openAddServiceModal = function () {
    const serviceModal = document.getElementById('ipdServiceModal');
    serviceModal.style.display = 'flex';
    serviceModal.style.zIndex = '9999999';

    document.getElementById('srv_IpdNo').innerText = document.getElementById('mb_ipdNo').innerText;
    document.getElementById('srv_PatientName').innerText = document.getElementById('mb_patName').innerText;
    document.getElementById('srv_Ward').innerText = document.getElementById('mb_ward').innerText;
    document.getElementById('srv_Date').value = new Date().toISOString().split('T')[0];
    document.getElementById('srv_TableBody').innerHTML = '';
    updateSrvTotal();
};

window.populateServices = function () {
    const cat = document.getElementById('srv_Category').value;
    const srvDropdown = document.getElementById('srv_Name');
    srvDropdown.innerHTML = '<option value="">-- Select Service --</option>';
    document.getElementById('srv_Rate').value = '';

    if (cat && dummyServiceMaster[cat]) {
        dummyServiceMaster[cat].forEach(srv => {
            const opt = document.createElement('option');
            opt.value = srv.name;
            opt.innerText = srv.name;
            opt.setAttribute('data-rate', srv.rate);
            srvDropdown.appendChild(opt);
        });
    }
};

window.autoFillRate = function () {
    const srvDropdown = document.getElementById('srv_Name');
    if (srvDropdown.selectedIndex > 0) {
        document.getElementById('srv_Rate').value = srvDropdown.options[srvDropdown.selectedIndex].getAttribute('data-rate');
    } else {
        document.getElementById('srv_Rate').value = '';
    }
};

window.addServiceToTable = function () {
    const cat = document.getElementById('srv_Category').value;
    const srvDropdown = document.getElementById('srv_Name');
    const name = srvDropdown.selectedIndex > 0 ? srvDropdown.options[srvDropdown.selectedIndex].text : "";
    const rate = parseFloat(document.getElementById('srv_Rate').value) || 0;

    if (!name || rate <= 0) return alert("Please select a Service and enter a valid Rate.");

    const tbody = document.getElementById('srv_TableBody');
    const tr = document.createElement('tr');
    tr.innerHTML = `
        <td>${cat}</td>
        <td>${name}</td>
        <td style="text-align:right; font-weight:bold; color:#16a34a;" class="srv-row-amt">${rate.toFixed(2)}</td>
        <td style="text-align:center; color:#e74c3c; cursor:pointer; font-weight:bold; font-size: 16px;" onclick="this.parentElement.remove(); updateSrvTotal();">X</td>
    `;
    tbody.appendChild(tr);

    document.getElementById('srv_Name').selectedIndex = 0;
    document.getElementById('srv_Rate').value = '';
    updateSrvTotal();
};

window.updateSrvTotal = function () {
    let total = 0;
    document.querySelectorAll('.srv-row-amt').forEach(el => {
        total += parseFloat(el.innerText) || 0;
    });
    document.getElementById('srv_TotalAmount').innerText = total.toFixed(2);
};

window.submitIpdServices = function () {
    const ipdNo = document.getElementById('srv_IpdNo').innerText.trim();
    const date = document.getElementById('srv_Date').value;
    if (!date) {
        alert("Please select a Date for these services!");
        document.getElementById('srv_Date').focus();
        return;
    }

    const rows = document.getElementById('srv_TableBody').children;
    if (rows.length === 0) return alert("Please add at least one service to the table.");

    const services = [];
    for (let i = 0; i < rows.length; i++) {
        const cells = rows[i].children;
        services.push({
            category: cells[0].innerText,
            name: cells[1].innerText,
            rate: cells[2].innerText,
            qty: 1,
            amount: cells[2].innerText
        });
    }

    const btn = document.getElementById('btnSaveServices');
    btn.innerText = "Saving...";
    btn.disabled = true;

    apiPost("saveIpdServices", {
        ipdNo: ipdNo,
        date: date,
        addedBy: loggedInName || "Reception",
        services: services
    })
        .then(data => {
            if (data.success) {
                showToast("Services Added Successfully!", "success");
                document.getElementById('ipdServiceModal').style.display = 'none';
                document.getElementById('srv_TableBody').innerHTML = '';
                updateSrvTotal();
                const patName = document.getElementById('mb_patName').innerText;
                const cleanMrn = document.getElementById('mb_mrn').innerText;
                openMedisysBillView(ipdNo, patName, cleanMrn, currentBillSourceMode);
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(err => {
            console.error(err);
            alert("Connection Error while saving services!");
        })
        .finally(() => {
            btn.innerText = "Save Services ✓";
            btn.disabled = false;
        });
};

// ---------------- 4. HOSPITAL RECEIPT MODAL (ADVANCE / SETTLEMENT / REFUND) ----------------
window.openHospitalReceipt = function () {
    const patName = document.getElementById('mb_patName').innerText;
    const ipdNo = document.getElementById('mb_ipdNo').innerText.trim();
    const balanceText = document.getElementById('mb_balance').innerText.replace(/[^\d.-]/g, '');
    const balance = parseFloat(balanceText) || 0;

    if (!ipdNo || ipdNo === "-" || ipdNo.includes("HHBM")) {
        return alert("Please open a valid patient bill first.");
    }

    document.getElementById('rcpt_PatName').innerText = patName;
    document.getElementById('rcpt_IpdNo').innerText = ipdNo;

    const typeSelect = document.getElementById('rcpt_Type');
    const amtInput = document.getElementById('rcpt_Amount');
    const netDueDisplay = document.getElementById('rcpt_NetDue');

    if (balance > 0) {
        typeSelect.value = "Settlement";
        amtInput.value = balance.toFixed(2);
        netDueDisplay.innerText = balance.toFixed(2);
        netDueDisplay.style.color = "#e74c3c";
    } else if (balance < 0) {
        typeSelect.value = "Refund";
        const refundAmt = Math.abs(balance);
        amtInput.value = refundAmt.toFixed(2);
        netDueDisplay.innerText = refundAmt.toFixed(2) + " (Refund)";
        netDueDisplay.style.color = "#16a34a";
    } else {
        typeSelect.value = "Advance";
        amtInput.value = "";
        netDueDisplay.innerText = "0.00";
        netDueDisplay.style.color = "#334155";
    }

    const receiptModal = document.getElementById('ipdReceiptModal');
    receiptModal.style.display = 'flex';
    receiptModal.style.zIndex = '9999999';
    setTimeout(() => amtInput.focus(), 100);
};

window.submitHospitalReceipt = async function () {
    const patName = document.getElementById('rcpt_PatName').innerText;
    const ipdNo = document.getElementById('rcpt_IpdNo').innerText.trim();
    const type = document.getElementById('rcpt_Type').value;
    const amt = document.getElementById('rcpt_Amount').value;
    const mode = document.getElementById('rcpt_Mode').value;
    const remark = document.getElementById('rcpt_Remark').value.trim();

    if (!amt || parseFloat(amt) <= 0) return alert("Please enter a valid amount.");

    let authorizedUser = "";
    if (type === "Refund") {
        const isVerified = await verifyUserPasskey("Authorize Refund");
        if (!isVerified) return;
        authorizedUser = lastVerifiedUser || loggedInName;
    }

    const btn = document.getElementById('btnSaveReceipt');
    const origText = btn.innerHTML;
    btn.innerHTML = "Saving...";
    btn.disabled = true;

    apiPost("saveHospitalReceipt", {
        ipdNo: ipdNo,
        patientName: patName,
        receiptType: type,
        amount: amt,
        payMode: mode,
        remark: remark,
        operator: loggedInName || "Front Desk",
        authorizedBy: authorizedUser
    })
        .then(data => {
            if (data.success) {
                showToast("Transaction Saved Successfully!", "success");
                document.getElementById('ipdReceiptModal').style.display = 'none';
                document.getElementById('rcpt_Amount').value = '';
                document.getElementById('rcpt_Remark').value = '';

                const cleanMrn = document.getElementById('mb_mrn').innerText;
                openMedisysBillView(ipdNo, patName, cleanMrn, currentBillSourceMode);
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(err => {
            console.error(err);
            alert("Connection Error while saving receipt!");
        })
        .finally(() => {
            btn.innerHTML = origText;
            btn.disabled = false;
        });
};
