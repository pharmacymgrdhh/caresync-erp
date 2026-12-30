/**
 * =========================================================================
 * CareSync ERP - Pharmacy Accounts (Shift Handover, Credit Ledger & Expenses)
 * =========================================================================
 */

let shiftExpectedCash = 0;
var currentLedgerBills = [];
var currentLedgerReceipts = [];

// ---------------- 1. DAY BOOK & SHIFT HANDOVER ----------------
function openShiftHandoverOverlay() {
    document.getElementById('shiftHandoverOverlay').style.display = 'flex';
    document.querySelectorAll('.denom-input').forEach(el => { el.value = ''; });
    document.querySelectorAll('[id^="den_"][id$="_tot"]').forEach(el => { el.innerText = '0'; });
    document.getElementById('acc_physicalCashSpan').innerText = '0.00';
    document.getElementById('acc_physicalCash').value = 0;
    document.getElementById('acc_diffAmt').innerText = '0.00';
    document.getElementById('acc_diffAmt').style.color = '#334155';
    document.getElementById('acc_diffAmt').style.backgroundColor = 'white';

    loadShiftSummary();
}

function closeShiftHandoverOverlay() {
    document.getElementById('shiftHandoverOverlay').style.display = 'none';
}

function calcDenom() {
    const n500 = parseInt(document.getElementById('den_500').value, 10) || 0;
    const n200 = parseInt(document.getElementById('den_200').value, 10) || 0;
    const n100 = parseInt(document.getElementById('den_100').value, 10) || 0;
    const n50 = parseInt(document.getElementById('den_50').value, 10) || 0;
    const n20 = parseInt(document.getElementById('den_20').value, 10) || 0;
    const n10 = parseInt(document.getElementById('den_10').value, 10) || 0;
    const coins = parseFloat(document.getElementById('den_coins').value) || 0;

    document.getElementById('den_500_tot').innerText = n500 * 500;
    document.getElementById('den_200_tot').innerText = n200 * 200;
    document.getElementById('den_100_tot').innerText = n100 * 100;
    document.getElementById('den_50_tot').innerText = n50 * 50;
    document.getElementById('den_20_tot').innerText = n20 * 20;
    document.getElementById('den_10_tot').innerText = n10 * 10;
    document.getElementById('den_coins_tot').innerText = coins;

    const total = (n500 * 500) + (n200 * 200) + (n100 * 100) + (n50 * 50) + (n20 * 20) + (n10 * 10) + coins;
    document.getElementById('acc_physicalCashSpan').innerText = total.toFixed(2);
    document.getElementById('acc_physicalCash').value = total;
    calculateCashDifference();
}

function calculateCashDifference() {
    const physical = parseFloat(document.getElementById('acc_physicalCash').value) || 0;
    const diff = physical - shiftExpectedCash;
    const diffAmt = document.getElementById('acc_diffAmt');

    if (Math.abs(diff) < 0.01) {
        diffAmt.innerText = "Match (0.00)";
        diffAmt.style.color = '#166534';
        diffAmt.style.backgroundColor = '#dcfce7';
    } else if (diff < 0) {
        diffAmt.innerText = diff.toFixed(2);
        diffAmt.style.color = '#991b1b';
        diffAmt.style.backgroundColor = '#fee2e2';
    } else {
        diffAmt.innerText = "+" + diff.toFixed(2);
        diffAmt.style.color = '#854d0e';
        diffAmt.style.backgroundColor = '#fef9c3';
    }
}

function loadShiftSummary() {
    document.getElementById('shiftSummaryContent').style.display = 'none';
    document.getElementById('shiftSummaryLoader').style.display = 'block';

    apiGet("getShiftSummary", { unitName: loggedInUnit, operatorName: loggedInName })
        .then(data => {
            document.getElementById('shiftSummaryLoader').style.display = 'none';
            document.getElementById('shiftSummaryContent').style.display = 'block';

            if (!data.success) return alert("Error fetching shift data.");

            const cSale = parseFloat(data.cashSale) || 0;
            const cCol = parseFloat(data.creditCollection) || 0;
            const cRet = parseFloat(data.cashReturn) || 0;
            const upi = parseFloat(data.upiSale) || 0;

            document.getElementById('acc_cashSales').innerText = cSale.toFixed(2);
            document.getElementById('acc_creditCollection').innerText = cCol.toFixed(2);
            document.getElementById('acc_cashReturns').innerText = cRet.toFixed(2);
            document.getElementById('acc_onlineSales').innerText = upi.toFixed(2);
            document.getElementById('acc_onlineSalesTotal').innerText = upi.toFixed(2);

            shiftExpectedCash = cSale + cCol - cRet;
            document.getElementById('acc_expectedCash').innerText = shiftExpectedCash.toFixed(2);
            document.getElementById('acc_remarks').value = '';
            calculateCashDifference();

            const handoverDropdown = document.getElementById('acc_handoverTo');
            if (handoverDropdown && Array.isArray(data.users)) {
                handoverDropdown.innerHTML = `
                    <option value="">-- Select Staff --</option>
                    <option value="Admin / Accounts">Admin / Accounts Dept</option>
                `;
                data.users.forEach(uName => {
                    if (uName !== loggedInName) {
                        handoverDropdown.innerHTML += `<option value="${uName}">${uName}</option>`;
                    }
                });
            }
        })
        .catch(() => {
            document.getElementById('shiftSummaryLoader').style.display = 'none';
            alert("Connection error fetching shift data.");
        });
}

async function submitShiftHandover() {
    const physical = parseFloat(document.getElementById('acc_physicalCash').value) || 0;
    const handoverTo = document.getElementById('acc_handoverTo').value;
    const remarks = document.getElementById('acc_remarks').value.trim();

    if (physical === 0 && !confirm("Warning: Physical Cash is 0. Are you sure you want to submit?")) return;
    if (handoverTo === "") return alert("Please select to whom you are handing over the shift.");

    const diff = physical - shiftExpectedCash;
    if (Math.abs(diff) >= 0.01 && remarks === "") {
        return alert("There is a Cash Shortage/Excess. Please enter a remark explaining the difference.");
    }

    if (!confirm(`FINAL RECONCILIATION:\n\nExpected Cash: ₹${shiftExpectedCash.toFixed(2)}\nPhysical Cash: ₹${physical.toFixed(2)}\nDifference: ₹${diff.toFixed(2)}\n\nAre you sure you want to end your shift?`)) return;
    if (!(await verifyUserPasskey("Shift Handover Validation"))) return;

    const btn = document.getElementById('btnSubmitHandover');
    const origText = btn.innerText;
    btn.innerText = "Submitting...";
    btn.disabled = true;

    apiPost("saveShiftHandover", {
        unitName: loggedInUnit,
        operatorName: loggedInName,
        verifiedBy: lastVerifiedUser || loggedInName,
        cashSales: document.getElementById('acc_cashSales').innerText,
        cashReturns: document.getElementById('acc_cashReturns').innerText,
        expectedCash: shiftExpectedCash,
        physicalCash: physical,
        difference: diff,
        handoverTo: handoverTo,
        remarks: remarks
    })
        .then(data => {
            if (data.success) {
                showToast("Shift Handover Completed Successfully!", "success");
                alert("✅ Shift Handover Saved. Please LOGOUT now.");
                closeShiftHandoverOverlay();
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(() => alert("Error saving shift handover."))
        .finally(() => {
            btn.innerText = origText;
            btn.disabled = false;
        });
}

// ---------------- 2. CREDIT BILL SETTLEMENT ----------------
function openCreditSettlementModal() {
    document.getElementById('creditSettlementModal').style.display = 'flex';
    document.getElementById('cs_searchPatient').value = '';
    document.getElementById('cs_billsTableBody').innerHTML = '<tr><td colspan="5" style="text-align:center; color:#7f8c8d; padding:20px;">Search patient to view pending bills</td></tr>';
    document.getElementById('cs_paymentSection').style.display = 'none';
    document.getElementById('cs_payingAmount').value = '';
    currentLedgerBills = [];
    currentLedgerReceipts = [];
}

function closeCreditSettlementModal() {
    document.getElementById('creditSettlementModal').style.display = 'none';
}

function searchCreditBills() {
    const query = document.getElementById('cs_searchPatient').value.trim();
    if (!query) return alert("Please enter Patient Name or MRN to search.");

    const btn = document.querySelector('#creditSettlementModal .btn-dispatch');
    const origTxt = btn.innerText;
    btn.innerText = "Searching...";
    btn.disabled = true;

    apiGet("getPendingCreditBills", { unitName: loggedInUnit, query: query })
        .then(data => {
            const tbody = document.getElementById('cs_billsTableBody');
            if (data.success && data.bills && data.bills.length > 0) {
                currentLedgerBills = data.bills;
                currentLedgerReceipts = data.receipts || [];
                renderCreditBillsTable();
            } else {
                tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#e74c3c; font-weight:bold; padding:20px;">No pending credit bills found for this patient.</td></tr>';
                document.getElementById('cs_paymentSection').style.display = 'none';
            }
        })
        .catch(() => alert("System Error fetching pending bills."))
        .finally(() => {
            btn.innerText = origTxt;
            btn.disabled = false;
        });
}

function renderCreditBillsTable() {
    const tbody = document.getElementById('cs_billsTableBody');
    tbody.innerHTML = '';
    let totalBilled = 0, totalPaid = 0;

    currentLedgerBills.forEach(b => {
        const amt = Number(b.amount || 0);
        totalBilled += amt;
        tbody.innerHTML += `<tr>
            <td style="color:#64748b; font-size:13px;">${formatCDate(b.date)}</td>
            <td style="font-weight:bold; color:#e74c3c;">${b.refNo}</td>
            <td>${b.patientName}</td>
            <td style="text-align:right; font-weight:bold; color:#e74c3c;">${amt.toFixed(2)}</td>
            <td style="text-align:right; color:#94a3b8;">-</td>
        </tr>`;
    });

    currentLedgerReceipts.forEach(r => {
        const amt = Number(r.amount || 0);
        totalPaid += amt;
        tbody.innerHTML += `<tr style="background-color: #f0fdf4;">
            <td style="color:#64748b; font-size:13px;">${formatCDate(r.date)}</td>
            <td style="font-weight:bold; color:#27ae60;">${r.refNo} <span style="font-size:10px; color:#64748b;">(Receipt)</span></td>
            <td>${r.patientName}</td>
            <td style="text-align:right; color:#94a3b8;">-</td>
            <td style="text-align:right; font-weight:bold; color:#27ae60;">${amt.toFixed(2)}</td>
        </tr>`;
    });

    const netDue = Math.max(0, totalBilled - totalPaid);
    document.getElementById('cs_paymentSection').style.display = 'block';
    document.getElementById('cs_lblBilled').innerText = totalBilled.toFixed(2);
    document.getElementById('cs_lblPaid').innerText = totalPaid.toFixed(2);
    document.getElementById('cs_totalDue').innerText = netDue.toFixed(2);

    const payingInp = document.getElementById('cs_payingAmount');
    if (netDue <= 0) {
        payingInp.value = 0;
        payingInp.disabled = true;
        document.getElementById('cs_paymentMode').disabled = true;
        document.getElementById('cs_btnSubmit').disabled = true;
    } else {
        payingInp.value = netDue.toFixed(2);
        payingInp.disabled = false;
        document.getElementById('cs_paymentMode').disabled = false;
    }

    document.getElementById('cs_paymentMode').value = "Cash";
    handleCsPaymentMode();
}

function handleCsPaymentMode() {
    const pMode = document.getElementById('cs_paymentMode').value;
    const splitDiv = document.getElementById('cs_splitDiv');
    if (pMode === 'Split') {
        splitDiv.style.display = 'grid';
        document.getElementById('cs_splitCash').value = parseFloat(document.getElementById('cs_payingAmount').value) || 0;
        document.getElementById('cs_splitOnline').value = 0;
    } else {
        splitDiv.style.display = 'none';
    }
    validateCsPayment();
}

function autoCalcCsSplit(source) {
    const total = parseFloat(document.getElementById('cs_payingAmount').value) || 0;
    const cashInp = document.getElementById('cs_splitCash');
    const onlineInp = document.getElementById('cs_splitOnline');

    if (source === 'cash') {
        const cashVal = parseFloat(cashInp.value) || 0;
        onlineInp.value = cashVal <= total ? (total - cashVal).toFixed(2) : 0;
    } else {
        const onlineVal = parseFloat(onlineInp.value) || 0;
        cashInp.value = onlineVal <= total ? (total - onlineVal).toFixed(2) : 0;
    }
    validateCsPayment();
}

function validateCsPayment() {
    const totalDue = parseFloat(document.getElementById('cs_totalDue').innerText) || 0;
    const payingNow = parseFloat(document.getElementById('cs_payingAmount').value) || 0;
    const pMode = document.getElementById('cs_paymentMode').value;
    const btn = document.getElementById('cs_btnSubmit');

    let isValid = false;
    if (payingNow > 0 && payingNow <= totalDue + 0.01) {
        if (pMode === 'Cash' || pMode === 'Online') {
            isValid = true;
        } else if (pMode === 'Split') {
            const cash = parseFloat(document.getElementById('cs_splitCash').value) || 0;
            const online = parseFloat(document.getElementById('cs_splitOnline').value) || 0;
            if (Math.abs(payingNow - (cash + online)) < 0.01 && cash > 0 && online > 0) isValid = true;
        }
    }

    btn.disabled = !isValid;
    btn.style.opacity = isValid ? '1' : '0.5';
}

async function submitCreditSettlement() {
    if (!(await verifyUserPasskey("Credit Bill Settlement"))) return;

    const payingNow = parseFloat(document.getElementById('cs_payingAmount').value);
    const pMode = document.getElementById('cs_paymentMode').value;
    const txnId = document.getElementById('cs_txnId').value.trim();

    let finalMode = pMode;
    if (pMode === 'Online') finalMode = `Online (Txn: ${txnId})`;
    else if (pMode === 'Split') {
        const c = document.getElementById('cs_splitCash').value;
        const o = document.getElementById('cs_splitOnline').value;
        finalMode = `Split [Cash: ₹${c}, Online: ₹${o} (Txn: ${txnId})]`;
    }

    const btn = document.getElementById('cs_btnSubmit');
    const origTxt = btn.innerText;
    btn.innerText = "Processing...";
    btn.disabled = true;

    apiPost("processCreditSettlement", {
        unitName: loggedInUnit,
        patientName: currentLedgerBills[0]?.patientName || "Unknown",
        paidAmount: payingNow,
        paymentMode: finalMode,
        bills: currentLedgerBills.map(b => b.refNo),
        operatorName: lastVerifiedUser || loggedInName
    })
        .then(res => {
            if (res.success) {
                showToast("Payment Received! Receipt No: " + res.receiptNo, "success");
                closeCreditSettlementModal();
                alert(`✅ Payment Processed Successfully!\n\nReceipt No: ${res.receiptNo}\nAmount Paid: ₹${payingNow}\n\n(This will automatically reflect in your Shift Handover)`);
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

// ---------------- 3. DAILY PETTY CASH EXPENSES ----------------
function updateSubCategories() {
    const cat = document.getElementById('expCategory').value;
    const subCat = document.getElementById('expSubCategory');
    subCat.innerHTML = '<option value="">-- Select Sub-Category --</option>';
    if (cat && expenseCategories[cat]) {
        expenseCategories[cat].forEach(sub => {
            subCat.innerHTML += `<option value="${sub}">${sub}</option>`;
        });
    }
}

function openExpenseModal() {
    document.getElementById('expenseModal').style.display = 'flex';
    document.getElementById('expCategory').value = '';
    document.getElementById('expSubCategory').innerHTML = '<option value="">-- Select Sub-Category --</option>';
    document.getElementById('expAmount').value = '';
    document.getElementById('expRemark').value = '';
}

function closeExpenseModal() {
    document.getElementById('expenseModal').style.display = 'none';
}

async function submitDailyExpense() {
    const cat = document.getElementById('expCategory').value;
    const subCat = document.getElementById('expSubCategory').value;
    const amt = parseFloat(document.getElementById('expAmount').value);
    const rem = document.getElementById('expRemark').value.trim();

    if (!cat || !subCat || isNaN(amt) || !rem) return alert("Please fill all mandatory fields (*)");
    if (amt <= 0) return alert("Amount must be greater than 0");
    if (!(await verifyUserPasskey("Record Daily Expense"))) return;

    const btn = document.getElementById('btnSaveExpense');
    const origTxt = btn.innerText;
    btn.innerText = "Saving...";
    btn.disabled = true;

    apiPost("saveDailyExpense", {
        unitName: loggedInUnit,
        category: cat,
        subCategory: subCat,
        amount: amt,
        remark: rem,
        operatorName: lastVerifiedUser || loggedInName
    })
        .then(res => {
            if (res.success) {
                showToast("Expense Saved Successfully!", "success");
                closeExpenseModal();
                fetchDailyExpenses();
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

function fetchDailyExpenses() {
    const tbody = document.getElementById('pettyCashTableBody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px; color:#7f8c8d;">Loading vouchers...</td></tr>';

    apiGet("getDailyExpenses", { unitName: loggedInUnit })
        .then(data => {
            tbody.innerHTML = '';
            if (!data.success || !data.data || data.data.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px; color:#27ae60; font-weight:bold;">No pending or approved vouchers found.</td></tr>';
                return;
            }

            const roleCheck = String(currentRole).toUpperCase().trim();
            data.data.forEach(exp => {
                const status = exp.status || "Pending Verification";
                let statusHtml = "", actionHtml = "";

                if (status === "Pending Verification") {
                    statusHtml = `<span style="background: #fffbeb; color: #d97706; padding: 4px 8px; border-radius: 12px; font-size: 11px; font-weight: bold; border: 1px solid #fde68a;">${status}</span>`;
                    if (roleCheck === "ADMIN" || roleCheck === "INCHARGE") {
                        actionHtml = `<button onclick="updateExpenseStatus('${exp.id}', 'Verified')" style="background: #3b82f6; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 11px; width: 100%;">Verify (Checker)</button>`;
                    } else {
                        actionHtml = `<span style="color:#94a3b8; font-size:11px;">Waiting for Accountant</span>`;
                    }
                } else if (status === "Verified") {
                    statusHtml = `<span style="background: #eff6ff; color: #2563eb; padding: 4px 8px; border-radius: 12px; font-size: 11px; font-weight: bold; border: 1px solid #bfdbfe;">Verified by Accountant</span>`;
                    if (roleCheck === "PURCHASE MANAGER" || roleCheck === "ADMIN") {
                        actionHtml = `<button onclick="updateExpenseStatus('${exp.id}', 'Approved')" style="background: #10b981; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 11px; width: 100%;">Approve (Manager)</button>`;
                    } else {
                        actionHtml = `<span style="color:#94a3b8; font-size:11px;">Waiting for Manager</span>`;
                    }
                } else if (status === "Approved") {
                    statusHtml = `<span style="background: #f0fdf4; color: #16a34a; padding: 4px 8px; border-radius: 12px; font-size: 11px; font-weight: bold; border: 1px solid #bbf7d0;">✓ Approved</span>`;
                    actionHtml = `<span style="color:#16a34a; font-weight:bold; font-size:12px;">Completed</span>`;
                }

                tbody.innerHTML += `<tr>
                    <td style="color: #64748b; font-size: 12px;">${formatCDate(exp.date)}</td>
                    <td><b>${exp.subCategory}</b><br><span style="font-size: 11px; color: #64748b;">${exp.remark}</span></td>
                    <td style="text-align: right; font-weight: bold; color: #b45309;">${parseFloat(exp.amount || 0).toFixed(2)}</td>
                    <td style="text-align: center; color: #475569; font-size: 12px;">${exp.maker}</td>
                    <td style="text-align: center;">${statusHtml}</td>
                    <td style="text-align: center;">${actionHtml}</td>
                </tr>`;
            });
        })
        .catch(() => {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px; color:#e74c3c;">Connection error while loading vouchers.</td></tr>';
        });
}

async function updateExpenseStatus(rowId, newStatus) {
    if (!confirm(`Are you sure you want to mark this voucher as ${newStatus}?`)) return;
    if (!(await verifyUserPasskey(newStatus + " Voucher"))) return;

    apiPost("updateExpenseStatus", {
        rowId: rowId,
        newStatus: newStatus,
        updatedBy: lastVerifiedUser || loggedInName
    })
        .then(res => {
            if (res.success) {
                showToast(`Voucher ${newStatus} Successfully!`, "success");
                fetchDailyExpenses();
            } else {
                alert("Failed to update status: " + (res.message || ""));
            }
        });
}
