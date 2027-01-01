/**
 * =========================================================================
 * CareSync ERP - Authentication, Passkey Verification & Global Shortcuts
 * =========================================================================
 */

document.addEventListener('DOMContentLoaded', function () {
    const pwdInput = document.getElementById('passwordInput');
    if (pwdInput) {
        pwdInput.addEventListener("keypress", function (e) {
            if (e.key === "Enter") masterLogin();
        });
    }

    // Bind global smart searches once DOM is ready
    setupSmartSearch('lblDoctor', 'p_docDropdown', 'doctors');
    setupSmartSearch('lblPatient', 'p_patDropdown', 'patients');
    setupSmartSearch('n_prescribedBy', 'n_docDropdown', 'doctors');
    setupSmartSearch('n_patientName', 'n_patDropdown', 'patients');
    setupSmartSearch('grnVendor', 'v_vendorDropdown', 'vendors');
    setupSmartSearch('prtnVendor', 'prtn_vendorDropdown', 'vendors');
});

function masterLogin() {
    const uid = document.getElementById('userIdInput').value.trim();
    const pwd = document.getElementById('passwordInput').value.trim();
    const errorMsg = document.getElementById('loginError');
    const btn = document.getElementById('loginBtn');

    if (!uid || !pwd) return;

    btn.innerText = "Authenticating...";
    btn.disabled = true;
    errorMsg.style.display = 'none';

    apiGet("verifyLogin", { userId: uid, password: pwd })
        .then(data => {
            if (!data.success) throw new Error("Invalid Credentials");

            loggedInUnit = data.unit;
            currentRole = data.role;
            loggedInName = data.name;
            loggedInPasskey = data.passkey;
            loggedInUserId = uid;

            document.getElementById('loginOverlay').style.display = 'none';
            if (typeof requestNotifications === "function") requestNotifications();

            const roleCheck = String(currentRole).toUpperCase().trim();
            const displayStr = `👤 ${loggedInName} <span style="opacity:0.8; font-size:12px; margin-left:5px;">| ${currentRole}</span>`;

            ['n_userDisplay', 'p_userDisplay', 'a_userDisplay', 'r_userDisplay'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.innerHTML = displayStr;
            });

            if (document.getElementById('sidebarAdminName')) {
                document.getElementById('sidebarAdminName').innerText = loggedInName;
            }
            if (document.getElementById('sidebarAdminRole')) {
                document.getElementById('sidebarAdminRole').innerText = currentRole;
            }

            if (roleCheck === "ADMIN") {
                document.getElementById('adminSection').style.display = 'block';
                if (typeof initAdmin === "function") initAdmin();
            } else if (["RECEPTION", "FRONT DESK", "BILLING"].includes(roleCheck)) {
                document.getElementById('receptionSection').style.display = 'block';
                // BUG FIX: Auto-load master patient list & today's OPD records on Reception login
                fetchMasterData();
                if (typeof loadOPDManagementList === "function") loadOPDManagementList();
            } else if (["NURSING", "RESIDENT", "RMO"].includes(roleCheck)) {
                document.getElementById('nursingSection').style.display = 'block';
                document.getElementById('n_unitName').innerHTML = `<option value="${loggedInUnit}">${loggedInUnit}</option>`;
                if (typeof initNursing === "function") initNursing();
            } else {
                // PHARMACY, INCHARGE, PURCHASE ASSISTANT, PURCHASE MANAGER
                document.getElementById('pharmacySection').style.display = 'block';
                document.getElementById('p_displayUnitName').innerText = loggedInUnit;
                if (typeof initPharmacy === "function") initPharmacy();
            }

            showToast(`Welcome ${loggedInName}!`, "success");
        })
        .catch(() => {
            errorMsg.style.display = 'block';
            document.getElementById('passwordInput').value = '';
            btn.innerText = "SECURE LOGIN";
            btn.disabled = false;
        });
}

function verifyUserPasskey(actionName) {
    return new Promise((resolve) => {
        const modal = document.getElementById('passkeyModal');
        const input = document.getElementById('customPasskeyInput');
        const errorText = document.getElementById('passkeyErrorText');
        const btnConfirm = document.getElementById('btnConfirmPasskey');

        document.getElementById('passkeyActionText').innerText = actionName;
        input.value = '';
        errorText.style.display = 'none';
        btnConfirm.innerText = 'Confirm';
        btnConfirm.disabled = false;

        document.body.appendChild(modal);
        modal.style.backdropFilter = "none";
        modal.style.display = 'flex';
        setTimeout(() => input.focus(), 10);

        const processPasskey = () => {
            const enteredKey = input.value.trim();
            if (enteredKey.length === 0) return;
            btnConfirm.innerText = 'Checking...';
            btnConfirm.disabled = true;

            apiPost("verifyActionPasskey", { passkey: enteredKey })
                .then(data => {
                    if (data.success) {
                        modal.style.display = 'none';
                        lastVerifiedUser = data.userName;
                        resolve(true);
                    } else {
                        errorText.innerText = "❌ Incorrect Passkey!";
                        errorText.style.display = 'block';
                        input.value = '';
                        input.focus();
                        btnConfirm.innerText = 'Confirm';
                        btnConfirm.disabled = false;
                    }
                })
                .catch(err => {
                    console.error("Passkey Error:", err);
                    errorText.innerText = "❌ Connection Error!";
                    errorText.style.display = 'block';
                    btnConfirm.innerText = 'Confirm';
                    btnConfirm.disabled = false;
                });
        };

        btnConfirm.onclick = processPasskey;
        document.getElementById('btnCancelPasskey').onclick = function () {
            modal.style.display = 'none';
            resolve(false);
        };
        input.onkeydown = function (e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                processPasskey();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                modal.style.display = 'none';
                resolve(false);
            }
        };
    });
}

function logoutUser() {
    if (!confirm("Are you sure you want to log out?")) return;
    sessionStorage.clear();
    location.reload();
}

// ---------------- GLOBAL KEYBOARD SHORTCUTS ----------------
document.addEventListener('keydown', function (e) {
    // Block F5 / Ctrl+R browser reload and refresh active portal instead
    if (e.key === 'F5' || (e.ctrlKey && (e.key === 'r' || e.key === 'R'))) {
        e.preventDefault();
        const isVisible = id => {
            const el = document.getElementById(id);
            return el && el.style.display === 'block';
        };

        if (isVisible('pharmacySection')) {
            if (typeof refreshPharmacyData === "function") refreshPharmacyData();
        } else if (isVisible('adminSection')) {
            if (typeof fetchAdminData === "function") fetchAdminData();
        } else if (isVisible('nursingSection')) {
            fetchMasterData();
            showToast("Nursing Data Refreshed!", "success");
        } else if (isVisible('receptionSection')) {
            fetchMasterData();
            if (typeof loadOPDManagementList === "function") loadOPDManagementList();
            showToast("Front Desk Data Refreshed!", "success");
        }
        return;
    }

    // Alt+L: Load Return Items from Popup
    if (e.altKey && (e.key === 'l' || e.key === 'L')) {
        const rtnModal = document.getElementById('returnSelectionModal');
        if (rtnModal && rtnModal.style.display === 'flex') {
            e.preventDefault();
            if (typeof loadSelectedReturnItems === "function") loadSelectedReturnItems();
            return;
        }
    }

    // Save Bill Modal shortcuts (Enter / Escape)
    const saveModal = document.getElementById('saveBillModal');
    if (saveModal && saveModal.style.display === 'flex') {
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            if (typeof closeSaveBillModal === "function") closeSaveBillModal();
        } else if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            const btnSave = document.getElementById('modalBtnSave');
            if (btnSave && !btnSave.disabled && typeof confirmSaveBill === "function") {
                confirmSaveBill();
            }
        }
        return;
    }

    // Escape closes standard modals
    if (e.key === 'Escape') {
        ['indentModal', 'grnModal', 'vendorModal', 'returnSelectionModal'].forEach(id => {
            const mod = document.getElementById(id);
            if (mod && mod.style.display === 'flex') mod.style.display = 'none';
        });
        return;
    }

    // POS Sale Bill Function Keys (F1-F10)
    const saleView = document.getElementById('pharmacyView-sale');
    if (!saleView || !saleView.classList.contains('active')) return;

    if (!['F1', 'F2', 'F3', 'F4', 'F6', 'F7', 'F8', 'F10'].includes(e.key)) return;
    e.preventDefault();

    if (e.key === 'F2') {
        if (typeof switchPharmacyView === "function") switchPharmacyView('sale');
        if (typeof handleF2Parking === "function") handleF2Parking();
    } else if (e.key === 'F1') {
        const ms = document.getElementById('p_medicineSearch');
        if (ms) ms.focus();
    } else if (e.key === 'F3') {
        if (typeof openIndentModal === "function") openIndentModal();
    } else if (e.key === 'F4') {
        const bSelect = document.getElementById('p_medBatch');
        if (bSelect && !bSelect.disabled) bSelect.focus();
    } else if (e.key === 'F6') {
        const tbody = document.getElementById('medicineTableBody');
        if (tbody && tbody.lastElementChild) {
            tbody.lastElementChild.remove();
            if (typeof updateSaleBillSummary === "function") updateSaleBillSummary();
            const ms = document.getElementById('p_medicineSearch');
            if (ms) ms.focus();
        }
    } else if (e.key === 'F7') {
        const bt = document.getElementById('billingType');
        if (bt && bt.offsetParent !== null) bt.focus();
    } else if (e.key === 'F10') {
        if (typeof openSaveBillModal === "function") openSaveBillModal();
    }
});
