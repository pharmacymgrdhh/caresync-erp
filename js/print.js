/**
 * =========================================================================
 * CareSync ERP - Unified Printing Engine (Templates, Ledger, Expiry & QR)
 * =========================================================================
 */

const ALL_PRINT_CLASSES = [
    'print-indent-active',
    'print-bill-active',
    'print-reg-active',
    'print-opd-sheet-active',
    'print-ipd-bill-active',
    'print-ipd-summary-active',
    'print-prov-bill-active',
    'print-clearance-active',
    'canon-mode'
];

function clearAllPrintClasses() {
    ALL_PRINT_CLASSES.forEach(cls => document.body.classList.remove(cls));
}

window.addEventListener('afterprint', clearAllPrintClasses);

// ---------------- 1. INDENT SLIP PRINTING ----------------
function populatePrint(patient, ward, date, indentNo, doctor, items, submitUser, dispenseUser) {
    const el = id => document.getElementById(id);
    if (el('prtPatient')) el('prtPatient').innerText = patient || "-";
    if (el('prtWard')) el('prtWard').innerText = ward || "-";
    if (el('prtDate')) el('prtDate').innerText = date || "-";
    if (el('prtIndentNo')) el('prtIndentNo').innerText = indentNo || "-";
    if (el('prtDoctor')) el('prtDoctor').innerText = doctor || "-";
    if (el('prtCreatedBy')) el('prtCreatedBy').innerText = submitUser || "-";
    if (el('prtDispensedBy')) el('prtDispensedBy').innerText = dispenseUser || "-";
    if (el('prtDispatchTime')) {
        el('prtDispatchTime').innerText = "Pending";
        el('prtDispatchTime').style.color = "#e74c3c";
    }

    const tbody = el('prtMedicineList');
    if (!tbody) return;
    tbody.innerHTML = '';
    (items || []).forEach(med => {
        let n = med.name || med.displayName || "-";
        if (n.includes("|")) n = n.split("|")[0].trim();
        tbody.innerHTML += `<tr><td colspan="3" style="font-weight: 600;">${n}</td><td style="text-align:center; font-weight: bold;">${med.qty || med.quantity || "-"}</td></tr>`;
    });
}

function printIndent() {
    clearAllPrintClasses();
    document.body.classList.add('print-indent-active');
    window.print();
}

function printIndentFromModal() {
    if (!currentModalIndentData) return;
    const ind = currentModalIndentData;
    const cleanPatient = String(ind.patientName).replace("[URGENT] ", "").trim();
    populatePrint(cleanPatient, ind.ward, formatCDate(ind.date), ind.indentNo, ind.doctor, ind.medicines, ind.submitUser || ind.loginUser || "-", "-");

    clearAllPrintClasses();
    document.body.classList.add('print-indent-active');
    window.print();
}

function printHistoryIndent() {
    if (!currentHistoryIndent) return;
    const ind = currentHistoryIndent;
    const cleanPatient = String(ind.patient).replace("[URGENT] ", "").trim();
    const dispUser = (ind.status === 'Dispatched' || ind.status === 'Partial') ? (ind.dispenseUser || "-") : "-";

    populatePrint(cleanPatient, ind.ward, ind.time, ind.indentNo, ind.doctor, ind.medicines, ind.submitUser || ind.loginUser || "-", dispUser);
    const dispEl = document.getElementById('prtDispatchTime');
    if (dispEl) {
        dispEl.innerText = ind.dispatchTime || "Pending";
        dispEl.style.color = ind.status === 'Dispatched' ? '#27ae60' : '#e74c3c';
    }

    clearAllPrintClasses();
    if (loggedInUnit && loggedInUnit.toUpperCase() === "DHIMSR-PHARMACY") {
        document.body.classList.add("canon-mode");
    }
    document.body.classList.add('print-indent-active');
    window.print();
    setTimeout(clearAllPrintClasses, 1000);
}

function printAdminIndent(indentNo) {
    const matches = globalAdminIndents.filter(i => i.indentNo === indentNo);
    if (matches.length === 0) return;
    const ind = matches[0];

    populatePrint(
        String(ind.patient).replace("[URGENT] ", ""),
        ind.ward,
        ind.dateStr,
        ind.indentNo,
        ind.doctor || "-",
        ind.medicines || [],
        ind.submitUser || "-",
        ind.dispenseUser || "-"
    );

    const dispEl = document.getElementById('prtDispatchTime');
    if (dispEl) {
        dispEl.innerText = ind.dispatchTime || "-";
        dispEl.style.color = ind.status === 'Dispatched' ? '#27ae60' : '#e67e22';
    }
    if (!ind.medicines || ind.medicines.length === 0) {
        document.getElementById('prtMedicineList').innerHTML = '<tr><td colspan="4" style="text-align:center;">Medicine details are grouped in summary view.</td></tr>';
    }

    clearAllPrintClasses();
    document.body.classList.add('print-indent-active');
    window.print();
}

// ---------------- 2. PHARMACY SALE BILL PRINTING ----------------
function printSaleBill(passedBillNo) {
    const finalBillNo = (passedBillNo && typeof passedBillNo === 'string') ? passedBillNo : "Draft / Unsaved";

    document.getElementById('b_prtBillNo').innerText = finalBillNo;
    document.getElementById('b_prtPatient').innerText = document.getElementById('lblPatient').value.trim() || "Walk-in Patient";
    document.getElementById('b_prtDoctor').innerText = document.getElementById('lblDoctor').value.trim() || "Self";
    document.getElementById('b_prtWard').innerText = document.getElementById('lblWard').value || "Pharmacy OPD";
    document.getElementById('b_prtDate').innerText = document.getElementById('lblDate').innerText || formatCDate(new Date());

    const bType = document.getElementById('billingType').value || "Walk-in";
    const pMode = document.getElementById('modalPaymentMode') ? document.getElementById('modalPaymentMode').value : "Cash";
    document.getElementById('b_prtPayment').innerText = bType.includes("Credit") ? "Credit" : (pMode || "Cash");

    const tbody = document.getElementById('b_prtItems');
    tbody.innerHTML = '';

    const rows = document.querySelectorAll('#medicineTableBody tr[data-sale-row="true"]');
    if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No medicines added.</td></tr>';
    } else {
        rows.forEach((row, idx) => {
            const cleanName = (row.getAttribute('data-med-name') || "-").split("|")[0].trim();
            const batch = row.querySelector('.sale-batch').value || "-";
            const qty = row.querySelector('.sale-qty-input').value || "0";
            const rate = row.querySelector('.sale-rate').value || "0.00";
            const amt = row.querySelector('.sale-amt').value || "0.00";
            tbody.innerHTML += `<tr>
                <td style="border: 1px solid #333; padding: 6px; text-align: center;">${idx + 1}</td>
                <td style="border: 1px solid #333; padding: 6px;"><b>${cleanName}</b></td>
                <td style="border: 1px solid #333; padding: 6px; text-align: center;">${batch}</td>
                <td style="border: 1px solid #333; padding: 6px; text-align: center;">${qty}</td>
                <td style="border: 1px solid #333; padding: 6px; text-align: right;">${rate}</td>
                <td style="border: 1px solid #333; padding: 6px; text-align: right;">${amt}</td>
            </tr>`;
        });
    }

    document.getElementById('b_prtGross').innerText = document.getElementById('posGrossValue').innerText || "0.00";
    document.getElementById('b_prtDisc').innerText = document.getElementById('posDiscAmt').innerText || "0.00";
    document.getElementById('b_prtNet').innerText = document.getElementById('saleTotalAmount').innerText || "0.00";

    clearAllPrintClasses();
    document.body.classList.add('print-bill-active');
    window.print();
}

function fetchAndPrintSaleBill(billNo, btnElement) {
    if (!billNo) return;
    const origHTML = btnElement ? btnElement.innerHTML : "";
    if (btnElement) {
        btnElement.innerHTML = '⏳';
        btnElement.disabled = true;
        btnElement.style.opacity = '0.5';
    }

    apiGet("getSaleBillDetails", { billNo: billNo })
        .then(data => {
            if (data.success) {
                printHistoricalSaleBill(data);
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(() => alert("Error fetching bill details from server."))
        .finally(() => {
            if (btnElement) {
                btnElement.innerHTML = origHTML;
                btnElement.disabled = false;
                btnElement.style.opacity = '1';
            }
        });
}

function printHistoricalSaleBill(data) {
    document.getElementById('b_prtBillNo').innerText = data.billNo;
    document.getElementById('b_prtPatient').innerText = data.patient;
    document.getElementById('b_prtDoctor').innerText = data.doctor || "-";
    document.getElementById('b_prtWard').innerText = data.ward || "Pharmacy OPD";
    document.getElementById('b_prtDate').innerText = data.date;
    document.getElementById('b_prtPayment').innerText = data.paymentMode || "Credit";

    const tbody = document.getElementById('b_prtItems');
    tbody.innerHTML = '';

    if (!data.items || data.items.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No medicines found.</td></tr>';
    } else {
        data.items.forEach((item, idx) => {
            const cleanName = String(item.name).split("|")[0].trim();
            tbody.innerHTML += `<tr>
                <td style="border: 1px solid #333; padding: 6px; text-align: center;">${idx + 1}</td>
                <td style="border: 1px solid #333; padding: 6px;"><b>${cleanName}</b></td>
                <td style="border: 1px solid #333; padding: 6px; text-align: center;">${item.batch}</td>
                <td style="border: 1px solid #333; padding: 6px; text-align: center;">${item.qty}</td>
                <td style="border: 1px solid #333; padding: 6px; text-align: right;">${item.rate}</td>
                <td style="border: 1px solid #333; padding: 6px; text-align: right;">${item.amount}</td>
            </tr>`;
        });
    }

    document.getElementById('b_prtGross').innerText = Number(data.gross || 0).toFixed(2);
    document.getElementById('b_prtDisc').innerText = Number(data.discount || 0).toFixed(2);
    document.getElementById('b_prtNet').innerText = Number(data.net || 0).toFixed(2);

    clearAllPrintClasses();
    document.body.classList.add('print-bill-active');
    window.print();
}

// ---------------- 3. FRONT DESK & OPD PRINTING ----------------
function printRegistrationReceipt(regData) {
    document.getElementById('r_prtUhid').innerText = regData.uhid || "Pending";
    document.getElementById('r_prtDate').innerText = regData.date || new Date().toLocaleString("en-IN");
    document.getElementById('r_prtPatient').innerText = regData.patientName || "-";
    document.getElementById('r_prtAgeGen').innerText = (regData.age || "-") + " / " + (regData.gender || "-");
    document.getElementById('r_prtDept').innerText = regData.department || "-";
    document.getElementById('r_prtDoctor').innerText = regData.doctor || "-";
    document.getElementById('r_prtType').innerText = regData.visitType || "-";
    document.getElementById('r_prtContact').innerText = regData.contact || "-";
    document.getElementById('r_prtParticulars').innerText = regData.particulars || "Registration & Consultation";
    document.getElementById('r_prtAmount').innerText = parseFloat(regData.amount || 0).toFixed(2);
    document.getElementById('r_prtPayMode').innerText = regData.paymentMode || "-";
    document.getElementById('r_prtUser').innerText = loggedInName || "System";

    clearAllPrintClasses();
    document.body.classList.add('print-reg-active');
    window.print();
    setTimeout(clearAllPrintClasses, 500);
}

window.printOpdCaseSheet = function (data) {
    document.getElementById('o_prtUhid').innerText = data.uhid || "-";
    document.getElementById('o_prtDate').innerText = data.date || new Date().toLocaleString("en-IN");
    document.getElementById('o_prtPatient').innerText = data.patientName || "-";
    document.getElementById('o_prtAgeGen').innerText = (data.age || "-") + " / " + (data.gender || "-");
    document.getElementById('o_prtDoctor').innerText = data.doctor || "-";
    document.getElementById('o_prtDept').innerText = data.department || "-";

    clearAllPrintClasses();
    document.body.classList.add('print-opd-sheet-active');
    window.print();
    setTimeout(clearAllPrintClasses, 500);
};

// ---------------- 4. IPD BILLING PRINTS (FINAL, SUMMARY, PROVISIONAL, PASS) ----------------
function formatAdmDateShort_(rawDate) {
    if (!rawDate) return "-";
    const ad = new Date(rawDate);
    if (!isNaN(ad.getTime())) {
        return `${String(ad.getDate()).padStart(2, '0')}/${String(ad.getMonth() + 1).padStart(2, '0')}/${ad.getFullYear()}`;
    }
    return String(rawDate).split(' ')[0];
}

window.printIpdFinalBill = function (triggerEl) {
    const ipdNo = document.getElementById('mb_ipdNo').innerText;
    if (!ipdNo || ipdNo === "-" || ipdNo.includes("HHBM")) return alert("Please open a valid patient bill first.");

    const btn = triggerEl || (typeof event !== 'undefined' && event ? event.currentTarget : null);
    const origText = btn ? btn.innerHTML : "";
    if (btn) {
        btn.innerHTML = `<span class="material-symbols-outlined" style="animation: pulse 1s infinite;">sync</span> Loading...`;
        btn.disabled = true;
    }

    apiGet("getIpdDetailedBill", { ipdNo: ipdNo })
        .then(data => {
            if (!data.success) return alert("Error: " + data.message);
            const p = data.patient;
            document.getElementById('fb_prtPatient').innerText = p.patientName;
            document.getElementById('fb_prtIpdNo').innerText = p.ipdNo;
            document.getElementById('fb_prtUhid').innerText = String(p.uhid).replace('UHID-', 'MRN-');
            document.getElementById('fb_prtDoctor').innerText = p.doctor;
            document.getElementById('fb_prtWard').innerText = p.wardBed;
            document.getElementById('fb_prtAdmDate').innerText = formatAdmDateShort_(p.admDate);

            const tbody = document.getElementById('fb_prtLedgerBody');
            tbody.innerHTML = '';
            let grossSrv = 0;
            const grouped = {};

            (data.services || []).forEach(s => {
                const cat = (s.category || "OTHER CHARGES").toUpperCase();
                if (!grouped[cat]) grouped[cat] = { total: 0, items: [] };
                const amt = parseFloat(s.amount) || 0;
                grouped[cat].items.push(s);
                grouped[cat].total += amt;
                grossSrv += amt;
            });

            for (const cat in grouped) {
                tbody.innerHTML += `<tr style="background:#f1f5f9 !important; font-weight:bold;"><td colspan="4" style="border:1px solid #333; padding:6px;">${cat}</td><td style="border:1px solid #333; padding:6px; text-align:right;">₹ ${grouped[cat].total.toFixed(2)}</td></tr>`;
                grouped[cat].items.forEach(item => {
                    const dateStr = item.date ? String(item.date).split(' ')[0] : "-";
                    tbody.innerHTML += `<tr>
                        <td style="border:1px solid #333; padding:4px 6px;">${dateStr}</td>
                        <td style="border:1px solid #333; padding:4px 6px;">-</td>
                        <td style="border:1px solid #333; padding:4px 6px;">${item.serviceName}</td>
                        <td style="border:1px solid #333; padding:4px 6px; text-align:center;">${item.qty}</td>
                        <td style="border:1px solid #333; padding:4px 6px; text-align:right;">${(parseFloat(item.amount) || 0).toFixed(2)}</td>
                    </tr>`;
                });
            }

            if (data.pharmaDue > 0) {
                tbody.innerHTML += `<tr style="background:#fef08a !important; font-weight:bold;"><td colspan="4" style="border:1px solid #333; padding:6px;">PHARMACY DUES (UNSETTLED)</td><td style="border:1px solid #333; padding:6px; text-align:right;">₹ ${data.pharmaDue.toFixed(2)}</td></tr>`;
                (data.pharmacyBills || []).forEach(b => {
                    const dateStr = b.date ? String(b.date).split(' ')[0] : "-";
                    tbody.innerHTML += `<tr>
                        <td style="border:1px solid #333; padding:4px 6px;">${dateStr}</td>
                        <td style="border:1px solid #333; padding:4px 6px;">${b.billNo}</td>
                        <td style="border:1px solid #333; padding:4px 6px;">Pharmacy Credit Bill</td>
                        <td style="border:1px solid #333; padding:4px 6px; text-align:center;">-</td>
                        <td style="border:1px solid #333; padding:4px 6px; text-align:right;">${(parseFloat(b.amount) || 0).toFixed(2)}</td>
                    </tr>`;
                });
            }

            let totalPaid = 0;
            if (data.receipts && data.receipts.length > 0) {
                tbody.innerHTML += `<tr style="background:#dcfce7 !important; font-weight:bold;"><td colspan="4" style="border:1px solid #333; padding:6px;">RECEIPTS & PAYMENTS (ADVANCE/SETTLEMENT)</td><td style="border:1px solid #333; padding:6px; text-align:right;"></td></tr>`;
                data.receipts.forEach(r => {
                    const dateStr = r.date ? String(r.date).split(' ')[0] : "-";
                    const amt = parseFloat(r.amount) || 0;
                    totalPaid += amt;
                    tbody.innerHTML += `<tr>
                        <td style="border:1px solid #333; padding:4px 6px;">${dateStr}</td>
                        <td style="border:1px solid #333; padding:4px 6px;">${r.receiptNo}</td>
                        <td style="border:1px solid #333; padding:4px 6px;">${r.remark} (${r.mode})</td>
                        <td style="border:1px solid #333; padding:4px 6px; text-align:center;">-</td>
                        <td style="border:1px solid #333; padding:4px 6px; text-align:right; color:#16a34a; font-weight:bold;">- ${amt.toFixed(2)}</td>
                    </tr>`;
                });
            }

            const finalTotal = grossSrv + (data.pharmaDue || 0);
            const netDue = finalTotal - totalPaid;

            document.getElementById('fb_prtGrossSrv').innerText = grossSrv.toFixed(2);
            document.getElementById('fb_prtPharma').innerText = (data.pharmaDue || 0).toFixed(2);
            document.getElementById('fb_prtTotalA').innerText = finalTotal.toFixed(2);
            document.getElementById('fb_prtPaidB').innerText = totalPaid.toFixed(2);
            document.getElementById('fb_prtNetDue').innerText = netDue.toFixed(2);

            clearAllPrintClasses();
            document.body.classList.add('print-ipd-bill-active');
            window.print();
            setTimeout(clearAllPrintClasses, 500);
        })
        .catch(e => alert("Error preparing ledger: " + e.toString()))
        .finally(() => {
            if (btn) {
                btn.innerHTML = origText;
                btn.disabled = false;
            }
        });
};

window.printIpdSummaryBill = function (triggerEl) {
    const ipdNo = document.getElementById('mb_ipdNo').innerText;
    if (!ipdNo || ipdNo === "-" || ipdNo.includes("HHBM")) return alert("Please open a valid patient bill first.");

    const btn = triggerEl || (typeof event !== 'undefined' && event ? event.currentTarget : null);
    const origText = btn ? btn.innerHTML : "";
    if (btn) {
        btn.innerHTML = `<span class="material-symbols-outlined" style="animation: pulse 1s infinite;">sync</span> Loading...`;
        btn.disabled = true;
    }

    apiGet("getIpdDetailedBill", { ipdNo: ipdNo })
        .then(data => {
            if (!data.success) return alert("Error: " + data.message);
            const p = data.patient;
            document.getElementById('sum_prtPatient').innerText = p.patientName;
            document.getElementById('sum_prtIpdNo').innerText = p.ipdNo;
            document.getElementById('sum_prtUhid').innerText = String(p.uhid).replace('UHID-', 'MRN-');
            document.getElementById('sum_prtDoctor').innerText = p.doctor;
            document.getElementById('sum_prtWard').innerText = p.wardBed;
            document.getElementById('sum_prtAdmDate').innerText = formatAdmDateShort_(p.admDate);

            const grouped = {};
            let grossSrv = 0;
            (data.services || []).forEach(s => {
                const cat = (s.category || "OTHER CHARGES").toUpperCase();
                const amt = parseFloat(s.amount) || 0;
                grouped[cat] = (grouped[cat] || 0) + amt;
                grossSrv += amt;
            });

            const tbody = document.getElementById('sum_prtBody');
            tbody.innerHTML = '';
            let sr = 1;
            for (const cat in grouped) {
                tbody.innerHTML += `<tr>
                    <td style="border: 1px solid #333; padding: 8px; text-align: center;">${sr++}</td>
                    <td style="border: 1px solid #333; padding: 8px; font-weight: bold;">${cat}</td>
                    <td style="border: 1px solid #333; padding: 8px; text-align: right;">${grouped[cat].toFixed(2)}</td>
                </tr>`;
            }

            if (data.pharmaDue > 0) {
                tbody.innerHTML += `<tr style="background:#fef08a !important; -webkit-print-color-adjust: exact;">
                    <td style="border: 1px solid #333; padding: 8px; text-align: center;">${sr++}</td>
                    <td style="border: 1px solid #333; padding: 8px; font-weight: bold;">PHARMACY DUES (MEDICINES)</td>
                    <td style="border: 1px solid #333; padding: 8px; text-align: right; font-weight: bold;">${data.pharmaDue.toFixed(2)}</td>
                </tr>`;
            }

            if (grossSrv === 0 && (data.pharmaDue || 0) === 0) {
                tbody.innerHTML = `<tr><td colspan="3" style="border: 1px solid #333; padding: 15px; text-align: center; color: #555;">No Charges Found.</td></tr>`;
            }

            let totalPaid = 0;
            (data.receipts || []).forEach(r => { totalPaid += (parseFloat(r.amount) || 0); });

            const finalTotal = grossSrv + (data.pharmaDue || 0);
            document.getElementById('sum_prtGross').innerText = finalTotal.toFixed(2);
            document.getElementById('sum_prtAdvance').innerText = totalPaid.toFixed(2);
            document.getElementById('sum_prtNet').innerText = (finalTotal - totalPaid).toFixed(2);

            clearAllPrintClasses();
            document.body.classList.add('print-ipd-summary-active');
            window.print();
            setTimeout(clearAllPrintClasses, 500);
        })
        .catch(e => alert("Error preparing summary bill: " + e.toString()))
        .finally(() => {
            if (btn) {
                btn.innerHTML = origText;
                btn.disabled = false;
            }
        });
};

window.printProvisionalBill = function (triggerEl) {
    const ipdNo = document.getElementById('mb_ipdNo').innerText;
    if (!ipdNo || ipdNo === "-" || ipdNo.includes("HHBM")) return alert("Please open a valid patient bill first.");

    const btn = triggerEl || (typeof event !== 'undefined' && event ? event.currentTarget : null);
    const origText = btn ? btn.innerHTML : "";
    if (btn) {
        btn.innerHTML = `<span class="material-symbols-outlined" style="animation: pulse 1s infinite;">sync</span> Loading...`;
        btn.disabled = true;
    }

    apiGet("getIpdDetailedBill", { ipdNo: ipdNo })
        .then(data => {
            if (!data.success) return alert("Error: " + data.message);
            const p = data.patient;
            document.getElementById('prov_prtPatient').innerText = p.patientName;
            document.getElementById('prov_prtIpdNo').innerText = p.ipdNo;
            document.getElementById('prov_prtUhid').innerText = String(p.uhid).replace('UHID-', 'MRN-');
            document.getElementById('prov_prtDoctor').innerText = p.doctor;
            document.getElementById('prov_prtWard').innerText = p.wardBed;
            document.getElementById('prov_prtAdmDate').innerText = formatAdmDateShort_(p.admDate);

            const tbody = document.getElementById('prov_prtLedgerBody');
            tbody.innerHTML = '';
            let grossSrv = 0;
            const grouped = {};

            (data.services || []).forEach(s => {
                const cat = (s.category || "OTHER CHARGES").toUpperCase();
                if (!grouped[cat]) grouped[cat] = { total: 0, items: [] };
                const amt = parseFloat(s.amount) || 0;
                grouped[cat].items.push(s);
                grouped[cat].total += amt;
                grossSrv += amt;
            });

            for (const cat in grouped) {
                tbody.innerHTML += `<tr style="background:#f1f5f9 !important; font-weight:bold; -webkit-print-color-adjust: exact;"><td colspan="3" style="border:1px solid #333; padding:6px;">${cat}</td><td style="border:1px solid #333; padding:6px; text-align:right;">₹ ${grouped[cat].total.toFixed(2)}</td></tr>`;
                grouped[cat].items.forEach(item => {
                    const dateStr = item.date ? String(item.date).split(' ')[0] : "-";
                    tbody.innerHTML += `<tr>
                        <td style="border:1px solid #333; padding:4px 6px;">${dateStr}</td>
                        <td style="border:1px solid #333; padding:4px 6px;">${item.serviceName}</td>
                        <td style="border:1px solid #333; padding:4px 6px; text-align:center;">${item.qty}</td>
                        <td style="border:1px solid #333; padding:4px 6px; text-align:right;">${(parseFloat(item.amount) || 0).toFixed(2)}</td>
                    </tr>`;
                });
            }

            if (data.pharmaDue > 0) {
                tbody.innerHTML += `<tr style="background:#fef08a !important; font-weight:bold; -webkit-print-color-adjust: exact;"><td colspan="3" style="border:1px solid #333; padding:6px;">PHARMACY DUES (MEDICINES)</td><td style="border:1px solid #333; padding:6px; text-align:right;">₹ ${data.pharmaDue.toFixed(2)}</td></tr>`;
            }

            if (grossSrv === 0 && (data.pharmaDue || 0) === 0) {
                tbody.innerHTML = `<tr><td colspan="4" style="border: 1px solid #333; padding: 15px; text-align: center; color: #555;">No Charges Found.</td></tr>`;
            }

            let totalPaid = 0;
            (data.receipts || []).forEach(r => { totalPaid += (parseFloat(r.amount) || 0); });

            const finalTotal = grossSrv + (data.pharmaDue || 0);
            document.getElementById('prov_prtGrossSrv').innerText = grossSrv.toFixed(2);
            document.getElementById('prov_prtPharma').innerText = (data.pharmaDue || 0).toFixed(2);
            document.getElementById('prov_prtTotalA').innerText = finalTotal.toFixed(2);
            document.getElementById('prov_prtPaidB').innerText = totalPaid.toFixed(2);
            document.getElementById('prov_prtNetDue').innerText = (finalTotal - totalPaid).toFixed(2);

            clearAllPrintClasses();
            document.body.classList.add('print-prov-bill-active');
            window.print();
            setTimeout(clearAllPrintClasses, 500);
        })
        .catch(e => alert("Error preparing provisional bill: " + e.toString()))
        .finally(() => {
            if (btn) {
                btn.innerHTML = origText;
                btn.disabled = false;
            }
        });
};

window.printClearancePass = function () {
    const ipdNo = document.getElementById('mb_ipdNo').innerText;
    if (!ipdNo || ipdNo === "-" || ipdNo.includes("HHBM")) return alert("Please open a valid patient bill first.");

    const netDue = parseFloat(document.getElementById('mb_balance').innerText.replace(/[^\d.-]/g, '')) || 0;
    if (netDue > 0) {
        if (!confirm("⚠️ Warning: Patient has pending dues of ₹ " + netDue.toFixed(2) + ".\n\nAre you sure you want to generate a Clearance Pass without full payment?")) {
            return;
        }
    }

    document.getElementById('cp_prtPatient').innerText = document.getElementById('mb_patName').innerText;
    document.getElementById('cp_prtIpdNo').innerText = ipdNo;
    document.getElementById('cp_prtDoctor').innerText = document.getElementById('mb_doctor').innerText;
    document.getElementById('cp_prtWard').innerText = document.getElementById('mb_ward').innerText;
    document.getElementById('cp_prtAdmDate').innerText = document.getElementById('mb_admDate').innerText;

    const today = new Date();
    document.getElementById('cp_prtClearDate').innerText =
        today.toLocaleDateString('en-GB') + " " + today.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    clearAllPrintClasses();
    document.body.classList.add('print-clearance-active');
    window.print();
    setTimeout(clearAllPrintClasses, 500);
};

// ---------------- 5. POPUP WINDOW PRINTS (EXPIRY, LEDGER, QR LABELS) ----------------
function printExpiryReport() {
    const tableEl = document.getElementById('expiryPrintTable');
    if (!tableEl) return;
    const unitNameStr = (document.getElementById('p_displayUnitName') && document.getElementById('p_displayUnitName').innerText) || loggedInUnit;
    const todayStr = new Date().toLocaleDateString('en-IN');

    const html = `<!DOCTYPE html><html><head><title>Expiry Report</title>
        <style>
            body { font-family: Arial, sans-serif; padding: 20px; font-size: 12px; }
            h2 { text-align: center; margin: 0; color: #333; }
            p { text-align: center; color: #555; font-size: 14px; margin-bottom: 20px; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th, td { border: 1px solid #000; padding: 8px; text-align: left; }
            th { background-color: #f0f0f0 !important; -webkit-print-color-adjust: exact; }
        </style></head><body>
        <h2>Near Expiry & Expired Stock Report</h2>
        <p><b>Unit:</b> ${unitNameStr} | <b>Date:</b> ${todayStr}</p>
        ${tableEl.outerHTML}
        <div style="margin-top: 30px; display:flex; justify-content:space-between;">
            <b>Report Generated By: ${loggedInName}</b>
            <b>Pharmacy Incharge Sign</b>
        </div></body></html>`;

    const printWindow = window.open('', '', 'width=900,height=600');
    if (!printWindow) return alert("⚠️ Popup Blocked! Please allow popups to print the report.");
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
}

function printPatientLedger() {
    if (!currentLedgerBills.length && !currentLedgerReceipts.length) {
        return alert("No ledger data found to print!");
    }

    const pName = (currentLedgerBills[0]?.patientName || currentLedgerReceipts[0]?.patientName || "Unknown Patient").toUpperCase();
    const printDate = new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const totalBilled = document.getElementById('cs_lblBilled').innerText;
    const totalPaid = document.getElementById('cs_lblPaid').innerText;
    const netDue = document.getElementById('cs_totalDue').innerText;

    let tableRows = "";
    currentLedgerBills.forEach(b => {
        tableRows += `<tr><td>${formatCDate(b.date)}</td><td><b>${b.refNo}</b> (Pharmacy Bill)</td><td style="text-align:right;">${Number(b.amount).toFixed(2)}</td><td style="text-align:right;">-</td></tr>`;
    });
    currentLedgerReceipts.forEach(r => {
        tableRows += `<tr><td>${formatCDate(r.date)}</td><td><b>${r.refNo}</b> (Payment Received)</td><td style="text-align:right;">-</td><td style="text-align:right;">${Number(r.amount).toFixed(2)}</td></tr>`;
    });

    const printHTML = `<!DOCTYPE html><html><head><title>Patient Ledger - ${pName}</title>
        <style>
            body { font-family: "Segoe UI", Arial, sans-serif; padding: 20px; color: #1e293b; max-width: 800px; margin: auto; }
            .header { text-align: center; border-bottom: 2px solid #1e293b; padding-bottom: 15px; margin-bottom: 20px; }
            .header h2 { margin: 0; font-size: 26px; font-weight: bold; text-transform: uppercase; }
            .header p { margin: 5px 0 0 0; font-size: 14px; color: #475569; letter-spacing: 1px; }
            .info-section { display: flex; justify-content: space-between; margin-bottom: 20px; font-size: 14px; background: #f8fafc; padding: 15px; border-radius: 6px; border: 1px solid #e2e8f0; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 13px; }
            th, td { border: 1px solid #cbd5e1; padding: 10px 12px; text-align: left; }
            th { background-color: #f1f5f9; font-weight: bold; color: #334155; }
            .totals-box { width: 300px; float: right; border: 1px solid #cbd5e1; border-radius: 6px; padding: 15px; background: #f8fafc; }
            .totals-row { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 14px; }
            .net-due { font-size: 18px; font-weight: bold; color: #000; margin-top: 10px; border-top: 2px solid #cbd5e1; padding-top: 10px; }
            .footer { clear: both; margin-top: 50px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px dashed #cbd5e1; padding-top: 15px; }
            @media print { body { padding: 0; -webkit-print-color-adjust: exact; } .totals-box, th, td { border: 1px solid #000; } }
        </style></head><body>
        <div class="header"><h2>${loggedInUnit}</h2><p>PATIENT LEDGER STATEMENT</p></div>
        <div class="info-section"><div><strong>Patient Name:</strong> ${pName}</div><div><strong>Statement Date:</strong> ${printDate}</div></div>
        <table><thead><tr><th>Date</th><th>Particulars (Ref No)</th><th style="text-align:right;">Billed (Dr.) ₹</th><th style="text-align:right;">Paid (Cr.) ₹</th></tr></thead><tbody>${tableRows}</tbody></table>
        <div class="totals-box">
            <div class="totals-row"><span>Total Billed:</span> <span>₹ ${totalBilled}</span></div>
            <div class="totals-row"><span>Total Paid:</span> <span>₹ ${totalPaid}</span></div>
            <div class="totals-row net-due"><span>Net Due Balance:</span> <span>₹ ${netDue}</span></div>
        </div>
        <div class="footer"><p>Generated by CareSync Pharmacy Management System • Authorized by ${loggedInName}</p><p style="margin-top:5px; font-style:italic;">This is a computer-generated statement and does not require a physical signature.</p></div>
        </body></html>`;

    const printWindow = window.open('', '_blank', 'height=600,width=800');
    if (!printWindow) return alert("Please allow pop-ups in your browser to print the ledger.");
    printWindow.document.open();
    printWindow.document.write(printHTML);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
}

function printQRSticker(code) {
    const m = lastSearchedMedicines.find(x => codesMatch(x.code, code));
    if (!m) return alert("Product not found!");

    const qrUrl = "https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=" + encodeURIComponent(m.code);
    const printWindow = window.open('', '_blank', 'width=400,height=300');
    if (!printWindow) return alert("⚠️ Popup Blocked! Please allow popups for this site.");

    printWindow.document.write(`<!DOCTYPE html><html><head><title>Print QR Label</title>
        <style>
            @page { size: 50mm 25mm; margin: 0; }
            body { font-family: Arial, sans-serif; margin: 0; padding: 2mm; display: flex; align-items: center; justify-content: space-between; width: 46mm; height: 21mm; background: white; color: black; overflow: hidden; }
            .info { flex: 1; text-align: left; padding-right: 3px; overflow: hidden; }
            .brand { font-size: 10px; font-weight: bold; margin: 0 0 2px 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .text { font-size: 8px; margin: 1px 0; color: #333; }
            .code { font-size: 10px; font-weight: bold; margin-top: 2px; }
            .qr { width: 18mm; height: 18mm; }
        </style></head><body>
        <div class="info">
            <div class="brand">${m.brand}</div>
            <div class="text">Pack: ${m.pack}</div>
            <div class="code">[ ${m.code} ]</div>
            <div class="text" style="font-size:7px; margin-top:3px; border-top: 1px dashed #ccc; padding-top:2px;">CareSync ERP</div>
        </div>
        <img src="${qrUrl}" class="qr" onload="window.print(); window.close();" />
        </body></html>`);
    printWindow.document.close();
}

function printSelectedQR() {
    if (typeof currentQrMed === 'undefined' || !currentQrMed) {
        return alert("Please search and select a medicine first.");
    }

    const batchSel = document.getElementById('qrBatchSelect');
    const batchFull = batchSel.value;
    if (!batchFull) {
        if (!confirm("No active batch selected. Do you want to print a Generic QR (Without Batch)?")) return;
    }

    const batchNo = batchFull ? batchFull.split('|')[0].trim() : "";
    const expiry = document.getElementById('qrExpiry').value.trim();
    const printQty = parseInt(document.getElementById('qrPrintQty').value, 10) || 1;

    let qrData = currentQrMed.code;
    if (batchNo) qrData += "|" + batchNo.toUpperCase();
    if (expiry) qrData += "|" + expiry.toUpperCase();

    const qrUrl = "https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=" + encodeURIComponent(qrData);
    let pagesHtml = "";
    for (let i = 0; i < printQty; i++) {
        pagesHtml += `<div class="page">
            <div class="info">
                <div class="pharmacy">KESHAV MEDICAL STORE</div>
                <div class="brand">${currentQrMed.brand || String(currentQrMed.name).split('|')[0]}</div>
                <div class="text">B: ${batchNo || '-'} &nbsp; E: ${expiry || '-'}</div>
                <div class="code">[ ${currentQrMed.code} ]</div>
            </div>
            <img src="${qrUrl}" class="qr" />
        </div>`;
    }

    const printWindow = window.open('', '_blank', 'width=400,height=300');
    if (!printWindow) return alert("⚠️ Popup Blocked! Please allow popups for this site to print QR labels.");

    printWindow.document.write(`<!DOCTYPE html><html><head><title>Print QR Labels</title>
        <style>
            @page { size: 50mm 25mm; margin: 0; }
            body { font-family: Arial, sans-serif; margin: 0; padding: 0; background: white; color: black; }
            .page { display: flex; align-items: center; justify-content: space-between; width: 46mm; height: 21mm; padding: 2mm; overflow: hidden; page-break-after: always; }
            .info { flex: 1; text-align: left; padding-right: 3px; overflow: hidden; }
            .pharmacy { font-size: 8px; font-weight: bold; margin-bottom: 2px; border-bottom: 1px solid #000; padding-bottom: 1px; color: #333; }
            .brand { font-size: 10px; font-weight: bold; margin: 0 0 2px 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .text { font-size: 8px; margin: 1px 0; color: #333; font-weight: bold; }
            .code { font-size: 9px; margin-top: 2px; }
            .qr { width: 18mm; height: 18mm; }
        </style></head><body>${pagesHtml}</body></html>`);

    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 800);
}
