/**
 * =========================================================================
 * CareSync ERP - Front Desk & Reception (OPD, IPD, Emergency, Walk-in, Beds)
 * =========================================================================
 */

let opdChartInstance = null;
let ipdChartInstance = null;
let emgChartInstance = null;
let walkChartInstance = null;

// ---------------- INITIALIZATION (DATES & DOB/AGE CALC) ----------------
document.addEventListener('DOMContentLoaded', function () {
    const today = new Date().toISOString().split('T')[0];
    ['dashOpdFromDate', 'dashOpdToDate', 'dashIpdFromDate', 'dashIpdToDate', 'dashEmgFromDate', 'dashEmgToDate', 'dashWalkFromDate', 'dashWalkToDate'].forEach(id => {
        const el = document.getElementById(id);
        if (el && !el.value) el.value = today;
    });

    const dobInp = document.getElementById('regDOB');
    const ageY = document.getElementById('regAgeY');
    const ageM = document.getElementById('regAgeM');

    if (dobInp && ageY && ageM) {
        dobInp.addEventListener('change', function () {
            const dob = new Date(this.value);
            if (isNaN(dob.getTime())) return;
            const now = new Date();
            let y = now.getFullYear() - dob.getFullYear();
            let m = now.getMonth() - dob.getMonth();
            if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) {
                y--;
                m += 12;
            }
            ageY.value = Math.max(0, y);
            ageM.value = Math.max(0, m);
        });

        ageY.addEventListener('input', function () {
            const y = parseInt(this.value, 10) || 0;
            const dobYear = new Date().getFullYear() - y;
            dobInp.value = `${dobYear}-01-01`;
        });
    }
});

// ---------------- TOP MANAGEMENT TAB SWITCHER ----------------
window.switchMgmtTab = function (tabName, btnEl) {
    document.querySelectorAll('.mg-view').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.mg-tab-btn').forEach(el => el.classList.remove('active'));

    const targetView = document.getElementById('mgView-' + tabName);
    if (targetView) targetView.classList.add('active');
    if (btnEl) btnEl.classList.add('active');

    const titleEl = document.getElementById('activeDashboardTitle');
    if (titleEl && btnEl) titleEl.innerText = btnEl.innerText + " Management";

    if (tabName === 'opd') loadOPDManagementList();
    else if (tabName === 'ipd') loadIPDManagementList();
    else if (tabName === 'emg') loadEmergencyManagementList();
    else if (tabName === 'walk') loadWalkinManagementList();
};

// ---------------- SMART GLOBAL PATIENT SEARCH ----------------
function parsePatientListEntry_(rawEntry) {
    const pStr = String(rawEntry || "").trim();
    const parts = pStr.split('|').map(s => s.trim());

    // Backend format: "UHID-xxxx | Full Name - 9876543210"
    if (parts.length >= 2 && /^(UHID|MRN)/i.test(parts[0])) {
        const pUhid = parts[0];
        const nameMob = parts[1].split(' - ');
        const pName = nameMob[0] ? nameMob[0].trim() : parts[1];
        const pMob = nameMob[1] ? nameMob[1].trim() : (parts[2] || "-");
        const pAge = parts[3] || "-";
        const pAddress = parts[4] || "Amravati, Maharashtra";
        return { pName, pUhid, pMob, pAge, pAddress };
    }

    // Fallback format: "Name | UHID | Mobile | Age | Address"
    return {
        pName: parts[0] || pStr,
        pUhid: parts[1] || "MRN-XXXXX",
        pMob: parts[2] || "-",
        pAge: parts[3] || "-",
        pAddress: parts[4] || "Amravati, Maharashtra"
    };
}

window.smartGlobalPatientSearch = function (val) {
    const dropdown = document.getElementById('globalRecDropdown');
    if (!dropdown) return;

    const query = String(val || "").toLowerCase().trim();
    if (!query) {
        dropdown.style.display = 'none';
        return;
    }

    dropdown.style.width = "850px";
    dropdown.style.maxWidth = "95vw";
    dropdown.style.padding = "0";
    dropdown.style.background = "#f8fafc";
    dropdown.style.border = "1px solid #94a3b8";
    dropdown.style.boxShadow = "0 15px 35px rgba(0,0,0,0.2)";
    dropdown.style.borderRadius = "6px";
    dropdown.style.zIndex = "99999";

    let html = `
        <div style="display:flex; justify-content:space-between; align-items:center; background:#f1f5f9; padding:10px 15px; border-bottom:1px solid #cbd5e1; position:sticky; top:0; z-index:10; border-radius: 6px 6px 0 0;">
            <div style="font-size: 14px; font-weight: bold; color: #334155;">
                Search Results for <span style="color: #0ea5e9;">"${val}"</span>
            </div>
            <div style="display:flex; gap:10px; align-items: center;">
                <button style="background:#fff; color:#e74c3c; border:1px solid #fecaca; padding:6px 12px; border-radius:4px; font-weight:bold; cursor:pointer; font-size:12px;" onclick="document.getElementById('globalRecDropdown').style.display='none'">Close ✕</button>
            </div>
        </div>
        <div style="max-height:400px; overflow-y:auto; padding:10px; background:#fff;">
    `;

    let count = 0;
    for (let i = 0; i < globalPatients.length; i++) {
        const pStr = String(globalPatients[i]);
        if (pStr.toLowerCase().includes(query)) {
            const { pName, pUhid, pMob, pAge, pAddress } = parsePatientListEntry_(pStr);
            const lookupKey = (pUhid && pUhid !== "MRN-XXXXX") ? pUhid : pName;
            const safeKey = String(lookupKey).replace(/'/g, "\\'");

            html += `
                <div style="background:white; border:1px solid #e2e8f0; border-radius:6px; padding:12px 15px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center; box-shadow:0 1px 2px rgba(0,0,0,0.05); transition:0.2s; cursor:pointer;" onmouseover="this.style.borderColor='#0ea5e9'; this.style.backgroundColor='#f0f9ff'" onmouseout="this.style.borderColor='#e2e8f0'; this.style.backgroundColor='white'">
                    <div style="display:flex; gap:15px; align-items:center; flex:1;">
                        <div style="width:45px; height:45px; background:#e2e8f0; border-radius:4px; display:flex; align-items:center; justify-content:center; color:#94a3b8;">
                            <span class="material-symbols-outlined" style="font-size:32px;">person</span>
                        </div>
                        <div>
                            <div style="font-weight:900; color:#1e293b; font-size:15px; text-transform:uppercase;">${pName}</div>
                            <div style="font-size:12px; color:#64748b; margin-top:4px; display: flex; align-items: center; gap: 8px;">
                                <span style="color:#2c598f; font-weight:bold;">${pUhid}</span>
                                <span style="color:#cbd5e1;">|</span>
                                <span style="display: flex; align-items: center; gap: 2px;"><span class="material-symbols-outlined" style="font-size:14px;">call</span> ${pMob}</span>
                            </div>
                            <div style="font-size:11px; color:#94a3b8; margin-top:4px;">${pAddress}</div>
                        </div>
                    </div>
                    <div style="display:flex; align-items:center; gap:20px;">
                        <div style="font-size:13px; color:#475569; font-weight:bold; border-left:1px solid #e2e8f0; padding-left:20px; width: 60px; text-align: center;">${pAge}</div>
                        <div style="display:flex; gap:0; border: 1px solid #cbd5e1; border-radius: 4px; overflow: hidden;">
                            <button style="background:white; color:#1e293b; border:none; border-right: 1px solid #cbd5e1; padding:8px 16px; font-weight:bold; font-size:12px; cursor:pointer;" onclick="selectPatientForAction('${safeKey}', 'OPD')">SELECT</button>
                            <button style="background:white; color:#0ea5e9; border:none; padding:8px 16px; font-weight:bold; font-size:12px; cursor:pointer;" onclick="selectPatientForAction('${safeKey}', 'BILL')">BOOK</button>
                        </div>
                    </div>
                </div>
            `;
            count++;
        }
        if (count >= 15) break;
    }

    if (count === 0) {
        const activeTab = document.querySelector('.mg-tab-btn.active');
        const activeType = activeTab ? activeTab.innerText.split(' ')[0].toUpperCase() : 'OPD';
        html += `
            <div style="text-align:center; padding:30px 10px; color:#64748b;">
                <span class="material-symbols-outlined" style="font-size:48px; color:#cbd5e1; margin-bottom:10px;">search_off</span>
                <div style="font-size: 16px; font-weight: bold; color: #475569; margin-bottom: 5px;">No matching patients found.</div>
                <div style="font-size: 13px; margin-bottom: 20px;">The patient "${val}" is not in the system.</div>
                <button style="background:#2c598f; color:white; border:none; padding:10px 25px; border-radius:4px; font-weight:bold; cursor:pointer; font-size: 14px;" onclick="document.getElementById('globalRecDropdown').style.display='none'; openDynamicRegModal('${activeType}');">
                    + Create New Registration
                </button>
            </div>`;
    }

    html += `</div>`;
    dropdown.innerHTML = html;
    dropdown.style.display = 'block';
};

window.selectPatientForAction = function (uhidOrName) {
    document.getElementById('globalRecDropdown').style.display = 'none';
    document.getElementById('globalRecSearch').value = uhidOrName;
    executeGlobalSearch();
};

window.executeGlobalSearch = function () {
    const searchInp = document.getElementById('globalRecSearch');
    if (!searchInp) return;
    const query = searchInp.value.trim();
    if (!query) return alert("Please enter Patient Name, UHID or Mobile No.");

    const searchBtn = document.querySelector('button[onclick="executeGlobalSearch()"]');
    const oldText = searchBtn ? searchBtn.innerText : "Search";
    if (searchBtn) { searchBtn.innerText = "Searching..."; searchBtn.disabled = true; }

    apiGet("getPatientDetails", { query: query })
        .then(data => {
            if (data.success) {
                openExistingPatientModal(data);
                searchInp.value = '';
            } else {
                if (confirm("❌ Patient not found!\n\nDo you want to register a NEW patient?")) {
                    searchInp.value = '';
                    const activeTab = document.querySelector('.mg-tab-btn.active');
                    const type = activeTab ? activeTab.innerText.split(' ')[0].toUpperCase() : 'OPD';
                    openDynamicRegModal(type);
                }
            }
        })
        .catch(err => {
            alert("Connection Error. Please check your internet.");
            console.error(err);
        })
        .finally(() => {
            if (searchBtn) { searchBtn.innerText = oldText; searchBtn.disabled = false; }
        });
};

// ---------------- DYNAMIC REGISTRATION MODAL (NEW PATIENT) ----------------
window.openDynamicRegModal = function (type) {
    const normType = String(type || 'OPD').toUpperCase();
    document.getElementById('dynSec-OPD').style.display = 'none';
    document.getElementById('dynSec-EMG').style.display = 'none';
    document.getElementById('footer-OPD').style.display = 'none';
    document.getElementById('footer-IPD').style.display = 'none';
    document.getElementById('footer-EMG').style.display = 'none';
    document.getElementById('footer-WALKIN').style.display = 'none';

    const header = document.getElementById('dynHeader');
    const title = document.getElementById('dynRegTitle');
    const icon = document.getElementById('dynRegIcon');

    if (normType === 'OPD') {
        header.style.background = "#0ea5e9";
        title.innerText = "New OPD Registration & Billing";
        icon.innerText = "how_to_reg";
        document.getElementById('dynSec-OPD').style.display = 'block';
        document.getElementById('footer-OPD').style.display = 'flex';
    } else if (normType === 'IPD') {
        header.style.background = "#2c598f";
        title.innerText = "New IPD Registration & Admission";
        icon.innerText = "bed";
        document.getElementById('dynSec-OPD').style.display = 'block';
        document.getElementById('footer-IPD').style.display = 'flex';
        loadLiveBedStatus();
    } else if (normType === 'EMG' || normType === 'EMERGENCY') {
        header.style.background = "#dc2626";
        title.innerText = "Emergency / Casualty Registration";
        icon.innerText = "emergency";
        document.getElementById('dynSec-EMG').style.display = 'block';
        document.getElementById('footer-EMG').style.display = 'flex';
    } else {
        header.style.background = "#4f46e5";
        title.innerText = "Walk-in Patient (Pharmacy / Lab)";
        icon.innerText = "directions_walk";
        document.getElementById('footer-WALKIN').style.display = 'flex';
    }

    const footerTs = document.getElementById('dynFooterTimestamp');
    if (footerTs) footerTs.innerText = "User: " + (loggedInName || "Front Desk") + " | " + new Date().toLocaleString('en-GB');
    document.getElementById('dynamicRegModal').style.display = 'flex';
};

window.handleDynRoute = function () {
    const routeObj = document.querySelector('input[name="dRoute"]:checked');
    if (!routeObj) return;
    const route = routeObj.value;
    const catSelect = document.getElementById('opdCat');
    const feeInput = document.getElementById('opdFee');
    const payMode = document.getElementById('opdPayMode');

    if (route === 'Corporate' || route === 'TPA') {
        catSelect.innerHTML = `<option value="${route}">${route}</option>`;
        feeInput.value = 0;
        feeInput.disabled = false;
        if (!payMode.querySelector('option[value="CREDIT"]')) {
            payMode.innerHTML += `<option value="CREDIT">CREDIT (TPA/Corp)</option>`;
        }
        payMode.value = "CREDIT";
    } else if (route === 'Camp') {
        catSelect.innerHTML = `<option value="FREE">FREE</option>`;
        feeInput.value = 0;
        feeInput.disabled = true;
        payMode.value = "CASH";
    } else {
        catSelect.innerHTML = `<option value="PAYING">PAYING</option><option value="FREE">FREE</option>`;
        feeInput.value = 500;
        feeInput.disabled = false;
        payMode.value = "CASH";
        const creditOpt = payMode.querySelector('option[value="CREDIT"]');
        if (creditOpt) creditOpt.remove();
    }
    calcDynBill();
};

window.calcDynBill = function () {
    const fee = parseFloat(document.getElementById('opdFee').value) || 0;
    const disc = parseFloat(document.getElementById('opdDisc').value) || 0;
    document.getElementById('opdNet').value = (fee - (fee * (disc / 100))).toFixed(2);
};

function getDemographics_() {
    const full = document.getElementById('regName').value.trim();
    const parts = full.split(" ");
    return {
        fullName: full,
        fName: parts[0] || "",
        lName: parts.length > 1 ? parts.slice(1).join(" ") : "",
        prefix: document.getElementById('regPrefix').value,
        gender: document.getElementById('regGender').value,
        mobile: document.getElementById('regMobile').value.trim(),
        age: document.getElementById('regAgeY').value,
        state: document.getElementById('regState') ? document.getElementById('regState').value : "Maharashtra",
        district: document.getElementById('regDistrict') ? document.getElementById('regDistrict').value : "",
        taluka: document.getElementById('regTaluka') ? document.getElementById('regTaluka').value : "",
        city: document.getElementById('regCity') ? document.getElementById('regCity').value : ""
    };
}

// A. New Patient OPD Registration
window.submitOPDRegistration = function () {
    const demo = getDemographics_();
    const dept = document.getElementById('opdDept').value;
    const doctor = document.getElementById('opdDoctor').value.trim();
    const amount = document.getElementById('opdNet').value;
    const payMode = document.getElementById('opdPayMode').value;

    if (!demo.fullName || !demo.mobile || !dept || !doctor) {
        return alert("⚠️ Patient Name, Mobile No, Department, and Doctor are mandatory!");
    }

    const btn = document.querySelector('#footer-OPD .btn-dispatch');
    const origText = btn.innerText;
    btn.innerText = "⏳ Registering...";
    btn.disabled = true;

    apiPost("registerPatient", {
        prefix: demo.prefix,
        fName: demo.fName,
        lName: demo.lName,
        age: demo.age,
        gender: demo.gender,
        mobile: demo.mobile,
        state: demo.state,
        district: demo.district,
        city: demo.city,
        visitType: "OPD",
        department: dept,
        doctor: doctor,
        paymentMode: payMode,
        amountCollected: amount,
        registeredBy: loggedInName || "Receptionist"
    })
        .then(data => {
            if (!data.success) throw new Error(data.message || "Registration failed");
            const generatedUhid = data.uhid;

            return apiPost("bookOPDAppointment", {
                uhid: generatedUhid,
                patientName: demo.fullName,
                department: dept,
                doctor: doctor,
                category: document.getElementById('opdCat').value,
                paymentMode: payMode,
                amount: amount,
                bookedBy: loggedInName || "Receptionist"
            }).then(() => {
                printRegistrationReceipt({
                    uhid: generatedUhid,
                    patientName: demo.fullName,
                    contact: demo.mobile,
                    age: demo.age,
                    gender: demo.gender,
                    department: dept,
                    doctor: doctor,
                    visitType: "OPD Consultation",
                    amount: amount,
                    paymentMode: payMode,
                    particulars: "OPD Consultation & Registration Fee"
                });

                alert("✅ Registration & OPD Booking Successful!\n\nPatient UHID: " + generatedUhid);
                document.getElementById('regName').value = '';
                document.getElementById('regMobile').value = '';
                document.getElementById('dynamicRegModal').style.display = 'none';
                fetchMasterData();
                loadOPDManagementList();
            });
        })
        .catch(err => {
            alert("❌ Error: " + err.message);
            console.error(err);
        })
        .finally(() => {
            btn.innerText = origText;
            btn.disabled = false;
        });
};

// B. IPD Admission (Handles BOTH Existing Patient Modal & New Registration Modal)
window.submitIPDRegistration = async function () {
    const existingOpen = document.getElementById('existingOpdModal').style.display === 'flex';
    let uhid = "", patientName = "", payload = {};
    let btn = null;

    if (existingOpen) {
        uhid = document.getElementById('e_UHID').innerText.trim();
        patientName = document.getElementById('e_Name').innerText.trim();
        const routeEl = document.querySelector('input[name="eIpdRoute"]:checked');
        const doctor = document.getElementById('eIpd_Doctor').value.trim();
        const wardBed = document.getElementById('eIpd_Ward').value;
        const admTime = document.getElementById('eIpd_AdmTime').value;

        if (!doctor || !wardBed || !admTime) {
            return alert("⚠️ Doctor, Ward/Bed, and Admittance Time are mandatory!");
        }

        btn = document.getElementById('eModalSubmitBtn');
        payload = {
            uhid: uhid,
            patientName: patientName,
            route: routeEl ? routeEl.value : "Regular",
            wardCat: document.getElementById('eIpd_WardCat').value,
            department: document.getElementById('eIpd_Dept').value,
            doctor: doctor,
            wardBed: wardBed,
            purpose: document.getElementById('eIpd_Purpose').value,
            admTime: admTime,
            category: document.getElementById('eIpd_Cat').value,
            tariff: document.getElementById('eIpd_Tariff').value,
            referredBy: document.getElementById('eIpd_ReferredBy').value,
            isRTA: document.getElementById('eIpd_RTA').checked,
            isMLC: document.getElementById('eIpd_MLC').checked,
            injDate: document.getElementById('eIpd_InjDate').value,
            mlcNo: document.getElementById('eIpd_MlcNo').value,
            firNo: document.getElementById('eIpd_FirNo').value,
            mlcConsultant: document.getElementById('eIpd_MlcConsultant').value,
            advanceDeposit: document.getElementById('eIpd_Advance').value || 0,
            paymentMode: document.getElementById('eIpd_PayMode').value,
            registeredBy: loggedInName || "Receptionist"
        };
    } else {
        const demo = getDemographics_();
        const doctor = document.getElementById('opdDoctor').value.trim();
        const dept = document.getElementById('opdDept').value;
        if (!demo.fullName || !demo.mobile || !doctor) {
            return alert("⚠️ Patient Name, Mobile No and Doctor are mandatory for IPD Admission!");
        }

        btn = document.querySelector('#footer-IPD .btn-dispatch');
        if (btn) { btn.innerText = "⏳ Registering..."; btn.disabled = true; }

        try {
            if (currentTransferUhid) {
                uhid = currentTransferUhid;
                currentTransferUhid = "";
            } else {
                const regRes = await apiPost("registerPatient", {
                    prefix: demo.prefix, fName: demo.fName, lName: demo.lName,
                    age: demo.age, gender: demo.gender, mobile: demo.mobile,
                    state: demo.state, district: demo.district, city: demo.city,
                    visitType: "IPD", department: dept, doctor: doctor,
                    paymentMode: document.getElementById('opdPayMode').value,
                    amountCollected: document.getElementById('opdNet').value,
                    registeredBy: loggedInName || "Receptionist"
                });
                if (!regRes.success) throw new Error(regRes.message || "Patient registration failed");
                uhid = regRes.uhid;
            }
        } catch (err) {
            if (btn) { btn.innerText = "New IPD Admission ➔"; btn.disabled = false; }
            return alert("❌ Error: " + err.message);
        }

        patientName = demo.fullName;
        const routeEl = document.querySelector('input[name="dRoute"]:checked');
        const defaultBed = (globalAvailableBeds && globalAvailableBeds.length > 0) ? globalAvailableBeds[0] : "GENERAL WARD - Bed-01";
        payload = {
            uhid: uhid,
            patientName: patientName,
            route: routeEl ? routeEl.value : "Regular",
            wardCat: "Planned Hospitalization",
            department: dept,
            doctor: doctor,
            wardBed: defaultBed,
            purpose: "Supportive Care",
            admTime: new Date().toISOString().slice(0, 16),
            category: document.getElementById('opdCat').value,
            tariff: "HOSPITAL",
            advanceDeposit: document.getElementById('opdNet').value || 0,
            paymentMode: document.getElementById('opdPayMode').value,
            registeredBy: loggedInName || "Receptionist"
        };
    }

    const origText = btn ? btn.innerText : "Confirm";
    if (btn) { btn.innerText = "⏳ Admitting..."; btn.disabled = true; }

    apiPost("admitIPDPatient", payload)
        .then(data => {
            if (!data.success) return alert("❌ Admission Error: " + data.message);

            alert("✅ IPD Admission Successful!\n\nIPD Reg No: " + data.ipdNo);
            document.getElementById('existingOpdModal').style.display = 'none';
            document.getElementById('dynamicRegModal').style.display = 'none';

            if (parseFloat(payload.advanceDeposit) > 0) {
                printRegistrationReceipt({
                    uhid: uhid + " | " + data.ipdNo,
                    patientName: patientName,
                    department: payload.department + " (IPD)",
                    doctor: payload.doctor,
                    visitType: "IPD Admission",
                    particulars: "IPD Advance Deposit (" + payload.wardBed + ")",
                    amount: payload.advanceDeposit,
                    paymentMode: payload.paymentMode
                });
            }

            fetchMasterData();
            loadIPDManagementList();
        })
        .catch(err => {
            alert("❌ Connection Error! Please try again.");
            console.error(err);
        })
        .finally(() => {
            if (btn) { btn.innerText = origText; btn.disabled = false; }
        });
};

// C. New Patient Emergency Registration
window.submitEmergencyRegistration = function () {
    const demo = getDemographics_();
    if (!demo.fullName) return alert("Patient Name is mandatory!");

    const erCodeObj = document.querySelector('input[name="erCode"]:checked');
    const btn = document.querySelector('#footer-EMG .btn-dispatch');
    const origText = btn ? btn.innerText : "Save Casualty Record";
    if (btn) { btn.innerText = "Saving..."; btn.disabled = true; }

    apiPost("logEmergencyCasualty", {
        patientName: demo.fullName,
        prefix: demo.prefix,
        age: demo.age,
        gender: demo.gender,
        mobile: demo.mobile,
        state: demo.state,
        district: demo.district,
        taluka: demo.taluka,
        city: demo.city,
        arrivalMode: document.getElementById('emgArrival') ? document.getElementById('emgArrival').value : "",
        erCode: erCodeObj ? erCodeObj.value : "3",
        doctor: document.getElementById('emgDoctor') ? document.getElementById('emgDoctor').value : "",
        isMLC: document.getElementById('emgMLC') ? document.getElementById('emgMLC').checked : false,
        isRTA: document.getElementById('emgRTA') ? document.getElementById('emgRTA').checked : false,
        firNo: document.getElementById('emgFIR') ? document.getElementById('emgFIR').value : "",
        department: "CASUALTY",
        registeredBy: loggedInName || "Front Desk"
    })
        .then(data => {
            if (data.success) {
                alert(`🚨 Casualty Record Saved!\nUHID: ${data.uhid}`);
                document.getElementById('dynamicRegModal').style.display = 'none';
                fetchMasterData();
                loadEmergencyManagementList();
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(() => alert("Connection Error!"))
        .finally(() => {
            if (btn) { btn.innerText = origText; btn.disabled = false; }
        });
};

// D. New Patient Walk-in Registration (BUG FIX: Restored real API call)
window.submitWalkinRegistration = function () {
    const demo = getDemographics_();
    if (!demo.fullName || !demo.mobile) return alert("Patient Name and Mobile are mandatory!");

    const btn = document.querySelector('#footer-WALKIN .btn-dispatch');
    const origText = btn ? btn.innerText : "Register Walk In";
    if (btn) { btn.innerText = "Saving..."; btn.disabled = true; }

    apiPost("registerWalkin", {
        fName: demo.fullName,
        mobile: demo.mobile,
        gender: demo.gender,
        service: "Walk-in / OPD",
        department: "FRONT DESK",
        registeredBy: loggedInName || "Front Desk"
    })
        .then(data => {
            if (data.success) {
                alert(`✅ Walk-in Registered!\nUHID: ${data.uhid}`);
                document.getElementById('regName').value = '';
                document.getElementById('regMobile').value = '';
                document.getElementById('dynamicRegModal').style.display = 'none';
                fetchMasterData();
                loadWalkinManagementList();
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(() => alert("Connection Error while saving Walk-in!"))
        .finally(() => {
            if (btn) { btn.innerText = origText; btn.disabled = false; }
        });
};

// ---------------- EXISTING PATIENT MODAL & ROUTING ----------------
window.openExistingPatientModal = function (patientData) {
    if (!patientData) return;

    document.getElementById('e_UHID').innerText = patientData.uhid || "-";
    document.getElementById('e_Name').innerText = patientData.name || "-";
    document.getElementById('e_Age').innerText = (patientData.age || "0") + " Yrs";
    document.getElementById('e_Gender').innerText = patientData.gender || "-";
    document.getElementById('e_Mobile').innerText = patientData.mobile || "-";

    const activeTabBtn = document.querySelector('.mg-tab-btn.active');
    const activeTab = activeTabBtn ? activeTabBtn.innerText.split(' ')[0].toUpperCase() : 'OPD';

    ['eSec-OPD', 'eSec-IPD', 'eSec-EMG', 'eSec-WALKIN'].forEach(id => {
        document.getElementById(id).style.display = 'none';
    });

    const header = document.getElementById('eModalHeader');
    const title = document.getElementById('eModalTitle');
    const icon = document.getElementById('eModalIcon');
    const submitBtn = document.getElementById('eModalSubmitBtn');

    if (activeTab === 'IPD') {
        header.style.background = '#2c598f';
        title.innerText = "New IPD Admission (Existing Patient)";
        icon.innerText = "bed";
        document.getElementById('eSec-IPD').style.display = 'block';
        submitBtn.style.background = '#2c598f';
        submitBtn.innerText = "Confirm Admission & Deposit ➔";

        // BUG FIX: Auto-load live available beds & default admittance time
        loadLiveBedStatus();
        const admTimeEl = document.getElementById('eIpd_AdmTime');
        if (admTimeEl && !admTimeEl.value) {
            const now = new Date();
            now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
            admTimeEl.value = now.toISOString().slice(0, 16);
        }
    } else if (activeTab === 'EMERGENCY') {
        header.style.background = '#dc2626';
        title.innerText = "Register Emergency Casualty Visit";
        icon.innerText = "emergency";
        document.getElementById('eSec-EMG').style.display = 'block';
        submitBtn.style.background = '#dc2626';
        submitBtn.innerText = "Log Casualty Record 🚨";
    } else if (activeTab === 'WALKIN') {
        header.style.background = '#4f46e5';
        title.innerText = "Direct Walk-in Service Request";
        icon.innerText = "directions_walk";
        document.getElementById('eSec-WALKIN').style.display = 'block';
        submitBtn.style.background = '#4f46e5';
        submitBtn.innerText = "Create Walk-in Slip ➔";
    } else {
        header.style.background = '#0ea5e9';
        title.innerText = "Book OPD Appointment (Existing Patient)";
        icon.innerText = "stethoscope";
        document.getElementById('eSec-OPD').style.display = 'block';
        submitBtn.style.background = '#0ea5e9';
        submitBtn.innerText = "Book OPD & Print Receipt ➔";
    }

    document.getElementById('existingOpdModal').style.display = 'flex';
};

window.selectExistingPatient = function (patientData) {
    openExistingPatientModal(patientData);
};

window.submitExistingPatientVisit = function () {
    const activeTabBtn = document.querySelector('.mg-tab-btn.active');
    const activeTab = activeTabBtn ? activeTabBtn.innerText.split(' ')[0].toUpperCase() : 'OPD';
    const uhid = document.getElementById('e_UHID').innerText.trim();
    const name = document.getElementById('e_Name').innerText.trim();

    if (activeTab === 'OPD') submitExistingOPD();
    else if (activeTab === 'IPD') submitIPDRegistration();
    else if (activeTab === 'EMERGENCY') submitExistingEmergency(uhid, name);
    else submitExistingWalkin(uhid, name);
};

window.submitExistingOPD = function () {
    const uhid = document.getElementById('e_UHID').innerText;
    const patName = document.getElementById('e_Name').innerText;
    const dept = document.getElementById('e_Dept').value;
    const doctor = document.getElementById('e_Doctor').value.trim();
    const amount = document.getElementById('e_Fee').value;
    const payMode = document.getElementById('e_PayMode').value;

    if (!doctor) return alert("Please enter Consulting Doctor name.");

    const btn = document.getElementById('eModalSubmitBtn');
    const origText = btn.innerText;
    btn.innerText = "Booking...";
    btn.disabled = true;

    apiPost("bookOPDAppointment", {
        uhid: uhid,
        patientName: patName,
        department: dept,
        doctor: doctor,
        amount: amount,
        payMode: payMode,
        bookedBy: loggedInName || "Receptionist"
    })
        .then(data => {
            if (data.success) {
                printRegistrationReceipt({
                    uhid: uhid,
                    patientName: patName,
                    contact: document.getElementById('e_Mobile').innerText,
                    age: document.getElementById('e_Age').innerText,
                    gender: document.getElementById('e_Gender').innerText,
                    department: dept,
                    doctor: doctor,
                    visitType: "OPD Follow-up / Visit",
                    amount: amount,
                    paymentMode: payMode,
                    particulars: "OPD Consultation Fee"
                });
                alert(`✅ OPD Appointment Booked!`);
                document.getElementById('existingOpdModal').style.display = 'none';
                loadOPDManagementList();
            } else {
                alert("Error from server: " + data.message);
            }
        })
        .catch(() => alert("System Error."))
        .finally(() => {
            btn.innerText = origText;
            btn.disabled = false;
        });
};

// BUG FIX: Corrected HTML element IDs (eErCode, eEmg_Arrival, eEmg_Doctor, eEmg_MLC, eEmg_RTA)
window.submitExistingEmergency = function (uhid, patientName) {
    const erCodeObj = document.querySelector('input[name="eErCode"]:checked');
    const doctor = document.getElementById('eEmg_Doctor') ? document.getElementById('eEmg_Doctor').value.trim() : "";
    if (!doctor) return alert("Please enter CMO / Attending Doctor name.");

    const btn = document.getElementById('eModalSubmitBtn');
    const origText = btn.innerText;
    btn.innerText = "Logging...";
    btn.disabled = true;

    apiPost("logEmergencyCasualty", {
        patientName: patientName,
        uhid: uhid,
        arrivalMode: document.getElementById('eEmg_Arrival') ? document.getElementById('eEmg_Arrival').value : "",
        erCode: erCodeObj ? erCodeObj.value : "3",
        doctor: doctor,
        isMLC: document.getElementById('eEmg_MLC') ? document.getElementById('eEmg_MLC').checked : false,
        isRTA: document.getElementById('eEmg_RTA') ? document.getElementById('eEmg_RTA').checked : false,
        department: "CASUALTY",
        registeredBy: loggedInName || "Front Desk"
    })
        .then(data => {
            if (data.success) {
                alert(`🚨 Emergency Case Logged!\nUHID: ${uhid}`);
                document.getElementById('existingOpdModal').style.display = 'none';
                loadEmergencyManagementList();
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(() => alert("Connection Error!"))
        .finally(() => {
            btn.innerText = origText;
            btn.disabled = false;
        });
};

window.submitExistingWalkin = function (uhid, patientName) {
    const service = document.getElementById('eWalk_Service') ? document.getElementById('eWalk_Service').value : "Walk-in";
    const refDoc = document.getElementById('eWalk_Doctor') ? document.getElementById('eWalk_Doctor').value.trim() : "";
    const btn = document.getElementById('eModalSubmitBtn');
    const origText = btn.innerText;
    btn.innerText = "Saving...";
    btn.disabled = true;

    apiPost("registerWalkin", {
        uhid: uhid,
        fName: patientName,
        mobile: document.getElementById('e_Mobile').innerText,
        gender: document.getElementById('e_Gender').innerText,
        service: service,
        doctor: refDoc,
        department: service,
        registeredBy: loggedInName || "Front Desk"
    })
        .then(data => {
            if (data.success) {
                alert(`✅ Walk-in recorded for ${patientName}`);
                document.getElementById('existingOpdModal').style.display = 'none';
                loadWalkinManagementList();
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(() => alert("Connection Error!"))
        .finally(() => {
            btn.innerText = origText;
            btn.disabled = false;
        });
};

// ---------------- DASHBOARD LOADERS (OPD, IPD, EMERGENCY, WALKIN) ----------------
function updateKpiDisplays(total, newReg, wait, tpa) {
    if (document.getElementById('kpi_opdTotal')) document.getElementById('kpi_opdTotal').innerText = total;
    if (document.getElementById('kpi_opdNew')) document.getElementById('kpi_opdNew').innerText = newReg;
    if (document.getElementById('kpi_opdWait')) document.getElementById('kpi_opdWait').innerText = wait;
    if (document.getElementById('kpi_opdTpa')) document.getElementById('kpi_opdTpa').innerText = tpa;
}

// BUG FIX: Added previously missing updateIpdKpiDisplays function
function updateIpdKpiDisplays(totalAdmitted, newAdmissions, discharges, totalDues) {
    if (document.getElementById('kpi_ipdTotal')) document.getElementById('kpi_ipdTotal').innerText = totalAdmitted;
    if (document.getElementById('kpi_ipdNew')) document.getElementById('kpi_ipdNew').innerText = newAdmissions;
    if (document.getElementById('kpi_ipdDischarge')) document.getElementById('kpi_ipdDischarge').innerText = discharges;
    if (document.getElementById('kpi_ipdDues')) document.getElementById('kpi_ipdDues').innerText = "₹ " + Number(totalDues || 0).toFixed(0);
}

window.loadOPDManagementList = function () {
    const tbody = document.getElementById('opdMgrTableBody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 40px; color:#7f8c8d; font-size:14px;">Loading records...</td></tr>`;

    apiGet("getOPDAppointments")
        .then(data => {
            if (!data.success || !data.records || data.records.length === 0) {
                tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 60px; color:#10b981; font-weight:bold; font-size:15px;">No OPD appointments booked yet today.</td></tr>`;
                updateKpiDisplays(0, 0, 0, 0);
                return;
            }

            const todayStr = new Date().toLocaleDateString('en-GB').replace(/\//g, '-');
            const fromDateVal = document.getElementById('dashOpdFromDate').value;
            const toDateVal = document.getElementById('dashOpdToDate').value;
            let filteredRecords = data.records;

            if (fromDateVal || toDateVal) {
                const sTime = fromDateVal ? new Date(fromDateVal + "T00:00:00").getTime() : 0;
                const eTime = toDateVal ? new Date(toDateVal + "T23:59:59").getTime() : Infinity;
                filteredRecords = data.records.filter(r => {
                    const rTime = parseSheetDate(r.date);
                    return rTime >= sTime && rTime <= eTime;
                });
            }

            if (filteredRecords.length === 0) {
                tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 60px; color:#10b981; font-weight:bold; font-size:15px;">No OPD appointments found for selected date.</td></tr>`;
                updateKpiDisplays(0, 0, 0, 0);
                return;
            }

            let totalOpdCount = 0, newRegCount = 0, waitingCount = 0, tpaCorpCount = 0;
            tbody.innerHTML = '';

            filteredRecords.forEach((r, index) => {
                const cleanMrn = r.uhid ? String(r.uhid).replace('UHID-', '') : '00000';
                const cat = r.category || 'PAYING';
                const safePat = String(r.patientName || "").replace(/'/g, "\\'");
                const safeDoc = String(r.doctor || "-").replace(/'/g, "\\'");
                const safeDept = String(r.department || "OPD").replace(/'/g, "\\'");

                let displayDate = todayStr;
                const rTime = parseSheetDate(r.date);
                if (rTime > 0) {
                    const d = new Date(rTime);
                    displayDate = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
                }

                totalOpdCount++;
                if (cat.toUpperCase() === 'TPA' || cat.toUpperCase() === 'CORPORATE') tpaCorpCount++;
                if (cat.toUpperCase() === 'PAYING' || cat.toUpperCase() === 'CASH') newRegCount++;
                waitingCount++;

                const receiptJson = JSON.stringify({
                    uhid: "MRN-" + cleanMrn,
                    patientName: r.patientName,
                    amount: r.amount || '0',
                    paymentMode: r.paymentMode || '-',
                    doctor: r.doctor || '-',
                    department: r.department || 'OPD',
                    date: displayDate,
                    visitType: "OPD Consultation",
                    particulars: "OPD Consultation Fee"
                }).replace(/'/g, "&#39;");

                const sheetJson = JSON.stringify({
                    uhid: "MRN-" + cleanMrn,
                    patientName: r.patientName,
                    age: r.age || '-',
                    gender: r.gender || '-',
                    doctor: r.doctor || '-',
                    department: r.department || 'OPD',
                    date: displayDate
                }).replace(/'/g, "&#39;");

                tbody.innerHTML += `
                    <tr style="transition: 0.2s;" onmouseover="this.style.background='#f0f8fa'" onmouseout="this.style.background='transparent'">
                        <td style="cursor: pointer;" onclick="openFrontDeskPatientView('${safePat}', 'MRN-${cleanMrn}', '${r.regNo || '-'}', '${safeDept}', '${safeDoc}', '${cat}')">
                            <div style="font-weight:900; color:#0ea5e9; font-size:13px; text-transform:uppercase; text-decoration: underline;">${r.patientName}</div>
                            <div style="color:#94a3b8; font-size:11px; margin-top:4px;">MRN-${cleanMrn}</div>
                        </td>
                        <td style="color:#64748b; font-weight:500; font-size:12px;">
                            <div style="display: flex; align-items: center; gap: 5px;">
                                <span class="material-symbols-outlined" style="font-size:15px; color:#cbd5e1;">person</span> ${displayDate}
                            </div>
                        </td>
                        <td style="color:#64748b; font-weight:500; font-size:12px; letter-spacing: 0.5px;">
                            <span style="background:#16a34a; color:white; padding:1px 5px; border-radius:3px; font-size:10px; font-weight:bold; margin-right:6px;">N</span>${r.regNo || 'OPD-' + cleanMrn}
                        </td>
                        <td style="color:#64748b; font-weight:500; font-size:11px; text-transform:uppercase;">${cat}</td>
                        <td style="text-align:center; color:#e74c3c; font-weight:bold; font-size:13px; cursor: pointer; text-decoration: underline;"
                            onclick="openPatientProfile('${safePat}', 'MRN-${cleanMrn}', '${r.regNo || '-'}', '${safeDept}', '${safeDoc}', 'OPD')">
                            ₹ ${r.amount || '0'} <span class="material-symbols-outlined" style="font-size:15px; vertical-align:text-bottom; color:#e74c3c;">receipt_long</span>
                        </td>
                        <td style="color:#64748b; font-weight:500; font-size:12px; text-transform:uppercase;">${r.doctor || '-'}</td>
                        <td style="color:#64748b; font-weight:500; font-size:11px; text-align:center;">T-${10 + index}</td>
                        <td style="text-align:center; display:flex; gap:12px; justify-content:center; align-items:center;">
                            <span class="material-symbols-outlined" style="font-size:20px; color:#94a3b8; cursor:pointer;" title="Print Bill" onclick='printRegistrationReceipt(${receiptJson})'>print</span>
                            <span class="material-symbols-outlined" style="font-size:20px; color:#94a3b8; cursor:pointer;" title="Print OPD Sheet" onclick='printOpdCaseSheet(${sheetJson})'>description</span>
                            <span class="material-symbols-outlined" style="font-size:20px; color:#94a3b8; cursor:pointer;" title="Clinical EMR" onclick="openClinicalProfile('${safePat}', 'MRN-${cleanMrn}', '${r.age || '-'} Y / ${r.gender || '-'}')">medical_information</span>
                        </td>
                    </tr>
                `;
            });

            updateKpiDisplays(totalOpdCount, newRegCount, waitingCount, tpaCorpCount);
        })
        .catch(() => {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 60px; color:#ef4444; font-size:15px;">Error loading records.</td></tr>`;
        });
};

window.loadIPDManagementList = function () {
    const tbody = document.getElementById('dashIpdBody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding: 40px; color:#7f8c8d; font-size:14px;"><span class="material-symbols-outlined" style="animation: pulse 1.5s infinite;">sync</span> Loading admitted patients...</td></tr>`;

    apiGet("getIPDAdmissions")
        .then(data => {
            if (!data.success || !data.records || data.records.length === 0) {
                tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding: 60px; color:#10b981; font-weight:bold; font-size:15px;">No IPD records found.</td></tr>`;
                updateIpdKpiDisplays(0, 0, 0, 0);
                return;
            }

            const dateTypeEl = document.querySelector('input[name="ipdDateType"]:checked');
            const dateType = dateTypeEl ? dateTypeEl.value : 'admit';
            let fromDateVal = document.getElementById('dashIpdFromDate') ? document.getElementById('dashIpdFromDate').value : '';
            let toDateVal = document.getElementById('dashIpdToDate') ? document.getElementById('dashIpdToDate').value : '';

            const chkEl = document.getElementById('chkCurrentlyAdmitted');
            let onlyCurrentlyAdmitted = chkEl ? chkEl.checked : false;
            if (dateType === 'discharge') {
                onlyCurrentlyAdmitted = false;
                if (chkEl) chkEl.checked = false;
            }

            let filteredRecords = data.records;
            if (onlyCurrentlyAdmitted) {
                filteredRecords = filteredRecords.filter(r => String(r.status || "Admitted").trim().toLowerCase() !== 'discharged');
                fromDateVal = '';
                toDateVal = '';
            }

            if (fromDateVal || toDateVal) {
                const sTime = fromDateVal ? new Date(fromDateVal + "T00:00:00").getTime() : 0;
                const eTime = toDateVal ? new Date(toDateVal + "T23:59:59").getTime() : Infinity;
                filteredRecords = filteredRecords.filter(r => {
                    const targetDateStr = (dateType === 'discharge') ? r.dischargeTime : (r.admTime || r.date);
                    if (dateType === 'discharge' && !targetDateStr) return false;
                    const rTime = parseSheetDate(targetDateStr);
                    return rTime >= sTime && rTime <= eTime;
                });
            }

            if (filteredRecords.length === 0) {
                tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding: 60px; color:#10b981; font-weight:bold; font-size:15px;">No IPD patients found for selected filters.</td></tr>`;
                updateIpdKpiDisplays(0, 0, 0, 0);
                return;
            }

            const todayStr = new Date().toLocaleDateString('en-GB').replace(/\//g, '-');
            let totalAdmitted = 0, newAdmissions = 0, discharges = 0, totalDues = 0;
            tbody.innerHTML = '';

            filteredRecords.forEach(r => {
                const cleanMrn = r.uhid ? String(r.uhid).replace('UHID-', '') : '00000';
                const cat = r.category || 'PAYING';
                const advance = parseFloat(r.advance) || 0;
                const billed = parseFloat(r.billedAmt) || 0;
                const due = Math.max(0, billed - advance);
                const st = String(r.status || "Admitted").trim();

                if (st !== 'Discharged') totalAdmitted++;
                else discharges++;
                totalDues += due;

                let displayDate = "-";
                const rTime = parseSheetDate(r.admTime || r.date);
                if (rTime > 0) {
                    const d = new Date(rTime);
                    displayDate = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
                    if (displayDate === todayStr && st !== 'Discharged') newAdmissions++;
                }

                const safePat = String(r.patientName || "").replace(/'/g, "\\'");
                const safeDoc = String(r.doctor || "").replace(/'/g, "\\'");
                const safeDept = String(r.department || "").replace(/'/g, "\\'");
                const safeWard = String(r.wardBed || "").replace(/'/g, "\\'");

                tbody.innerHTML += `
                    <tr style="transition: 0.2s;" onmouseover="this.style.background='#f0f8fa'" onmouseout="this.style.background='transparent'">
                        <td style="cursor: pointer;" onclick="openFrontDeskIpdPatientView('${safePat}', 'MRN-${cleanMrn}', '${r.ipdNo}', '${safeDept}', '${safeDoc}', '${safeWard}', '${cat}')">
                            <div style="font-weight:900; color:#4f46e5; font-size:13px; text-transform:uppercase; text-decoration: underline;">${r.patientName}</div>
                            <div style="color:#94a3b8; font-size:11px; margin-top:4px;">MRN-${cleanMrn}</div>
                        </td>
                        <td style="color:#64748b; font-weight:500; font-size:12px;"><div style="display: flex; align-items: center; gap: 5px;"><span class="material-symbols-outlined" style="font-size:15px; color:#cbd5e1;">calendar_month</span> ${displayDate}</div></td>
                        <td style="color:#64748b; font-weight:500; font-size:12px;">MRN-${cleanMrn}</td>
                        <td style="color:#64748b; font-weight:500; font-size:12px; letter-spacing: 0.5px;"><span style="background:#2c598f; color:white; padding:1px 5px; border-radius:3px; font-size:10px; font-weight:bold; margin-right:6px;">IPD</span>${r.ipdNo}</td>
                        <td style="color:#64748b; font-weight:500; font-size:11px; text-transform:uppercase;">${cat}</td>
                        <td style="color:#64748b; font-weight:500; font-size:12px; text-transform:uppercase;">${r.doctor || '-'}</td>
                        <td style="color:#64748b; font-weight:500; font-size:11px;">${r.department || '-'}</td>
                        <td style="font-weight:bold; font-size:12px; color:#c62828;">${r.wardBed || '-'}</td>
                        <td style="text-align:right; font-weight:bold; color:#0ea5e9; cursor:pointer; text-decoration:underline;"
                            onclick="openMedisysBillView('${r.ipdNo}', '${safePat}', 'MRN-${cleanMrn}', 'IPD')" title="Click to view detailed Medisys Bill">
                            ₹${billed.toFixed(2)} <span class="material-symbols-outlined" style="font-size:15px; vertical-align:text-bottom;">receipt_long</span>
                        </td>
                        <td style="text-align:right; font-weight:bold; color:#16a34a;">₹${advance.toFixed(2)}</td>
                        <td style="text-align:right; font-weight:bold; color:#ef4444;">₹${due.toFixed(2)}</td>
                    </tr>
                `;
            });

            updateIpdKpiDisplays(totalAdmitted, newAdmissions, discharges, totalDues);
        })
        .catch(err => {
            tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding: 60px; color:#ef4444; font-size:15px;">Error loading IPD records.</td></tr>`;
            console.error(err);
        });
};

window.loadEmergencyManagementList = function () {
    const tbody = document.getElementById('dashEmgBody');
    if (!tbody) return;

    const fromDate = document.getElementById('dashEmgFromDate') ? document.getElementById('dashEmgFromDate').value : "";
    const toDate = document.getElementById('dashEmgToDate') ? document.getElementById('dashEmgToDate').value : "";
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 40px; color: #ef4444;"><span class="material-symbols-outlined" style="font-size: 30px; animation: pulse 1.5s infinite;">emergency</span><br>Loading Casualty Records...</td></tr>`;

    apiGet("getEmergencyList", { fromDate: fromDate, toDate: toDate })
        .then(data => {
            if (!data.success) {
                tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color: red;">Error: ${data.message}</td></tr>`;
                return;
            }
            tbody.innerHTML = '';
            let total = 0, mlcCount = 0, admitted = 0, discharged = 0;

            if (data.records && data.records.length > 0) {
                data.records.forEach(r => {
                    total++;
                    const isMlcRta = String(r.isMlc).toUpperCase() === "YES" || String(r.isRta).toUpperCase() === "YES";
                    if (isMlcRta) mlcCount++;
                    const stUpper = String(r.status).toUpperCase();
                    if (stUpper === "ADMITTED TO IPD" || stUpper === "ADMITTED TO ER") admitted++;
                    else if (stUpper.includes("DISCHARGED")) discharged++;

                    const triageColors = { "1": "#3b82f6", "2": "#ef4444", "3": "#f97316", "4": "#eab308", "5": "#22c55e" };
                    const triageColor = triageColors[String(r.erCode)] || "#94a3b8";
                    const mlcBadge = isMlcRta ? `<span style="background: #fee2e2; color: #b91c1c; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: bold; border: 1px solid #fca5a5;">🚨 MLC/RTA</span>` : `-`;
                    const dueColor = Number(r.due) > 0 ? "color: #ef4444; font-weight: bold;" : "color: #16a34a; font-weight: bold;";
                    const safePat = String(r.patientName || "").replace(/'/g, "\\'");

                    tbody.innerHTML += `
                        <tr style="border-left: 4px solid ${triageColor}; background: white; border-bottom: 1px solid #fecaca;">
                            <td style="font-weight: bold; color: #1e293b; padding: 12px 10px;">${r.patientName}</td>
                            <td style="color: #64748b; padding: 12px 10px;">${r.mrn}</td>
                            <td style="color: #475569; padding: 12px 10px;">${r.doctor}</td>
                            <td style="font-weight: bold; color: ${triageColor}; padding: 12px 10px;">Level ${r.erCode}</td>
                            <td style="padding: 12px 10px;">${mlcBadge}</td>
                            <td style="text-align: right; font-weight:bold; color:#0ea5e9; cursor:pointer; text-decoration:underline; padding: 12px 10px;" onclick="openMedisysBillView('${r.mrn}', '${safePat}', '${r.mrn}', 'EMERGENCY')" title="Click to view details">₹${parseFloat(r.billed || 0).toFixed(2)}</td>
                            <td style="text-align: right; color: #16a34a; padding: 12px 10px; font-weight:bold;">₹${parseFloat(r.paid || 0).toFixed(2)}</td>
                            <td style="text-align: right; ${dueColor} padding: 12px 10px;">₹${parseFloat(r.due || 0).toFixed(2)}</td>
                        </tr>
                    `;
                });
            } else {
                tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 40px; color: #f87171;">No Emergency patients found.</td></tr>`;
            }

            const kpiEls = document.querySelectorAll('#emg-graphical-view .kpi-val-box');
            if (kpiEls.length >= 4) {
                kpiEls[0].innerText = total;
                kpiEls[1].innerText = mlcCount;
                kpiEls[2].innerText = admitted;
                kpiEls[3].innerText = discharged;
            }
        })
        .catch(() => {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color: red;">Connection Error!</td></tr>`;
        });
};

window.loadWalkinManagementList = function () {
    const tbody = document.getElementById('dashWalkBody');
    if (!tbody) return;

    const fromDate = document.getElementById('dashWalkFromDate') ? document.getElementById('dashWalkFromDate').value : "";
    const toDate = document.getElementById('dashWalkToDate') ? document.getElementById('dashWalkToDate').value : "";
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 40px; color: #6366f1;"><span class="material-symbols-outlined" style="font-size: 30px; animation: pulse 1.5s infinite;">directions_walk</span><br>Loading Walk-in Records...</td></tr>`;

    apiGet("getWalkinList", { fromDate: fromDate, toDate: toDate })
        .then(data => {
            if (!data.success) {
                tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color: red;">Error: ${data.message}</td></tr>`;
                return;
            }
            tbody.innerHTML = '';
            let total = 0, pharmaTotal = 0, labTotal = 0, totalRev = 0;

            if (data.records && data.records.length > 0) {
                data.records.forEach(r => {
                    total++;
                    totalRev += parseFloat(r.paid) || 0;
                    const srvUpper = String(r.service || "").toUpperCase();
                    if (srvUpper.includes("PHARMA")) pharmaTotal++;
                    if (srvUpper.includes("LAB") || srvUpper.includes("PATH")) labTotal++;

                    const dueColor = Number(r.due) > 0 ? "color: #ef4444; font-weight: bold;" : "color: #16a34a; font-weight: bold;";
                    tbody.innerHTML += `
                        <tr style="background: white; border-bottom: 1px solid #c7d2fe;">
                            <td style="font-weight: bold; color: #1e293b; padding: 12px 10px;">${r.patientName}</td>
                            <td style="color: #64748b; padding: 12px 10px;">${r.contact}</td>
                            <td style="font-weight: bold; color: #4f46e5; padding: 12px 10px;">${r.service}</td>
                            <td style="color: #475569; padding: 12px 10px;">${r.department}</td>
                            <td style="text-align: right; color: #475569; padding: 12px 10px; font-weight:bold;">₹${parseFloat(r.billed || 0).toFixed(2)}</td>
                            <td style="text-align: right; color: #16a34a; padding: 12px 10px; font-weight:bold;">₹${parseFloat(r.paid || 0).toFixed(2)}</td>
                            <td style="text-align: right; ${dueColor} padding: 12px 10px;">₹${parseFloat(r.due || 0).toFixed(2)}</td>
                        </tr>
                    `;
                });
            } else {
                tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 40px; color: #818cf8;">No Walk-in patients found.</td></tr>`;
            }

            const kpiEls = document.querySelectorAll('#walk-graphical-view .kpi-val-box');
            if (kpiEls.length >= 4) {
                kpiEls[0].innerText = total;
                kpiEls[1].innerText = pharmaTotal;
                kpiEls[2].innerText = labTotal;
                kpiEls[3].innerText = "₹ " + totalRev.toFixed(2);
            }
        })
        .catch(() => {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color: red;">Connection Error!</td></tr>`;
        });
};

// ---------------- TABLE FILTERS (OPD + IPD FIXED) ----------------
window.filterTable = function (type) {
    if (type === 'opd') {
        const tbody = document.getElementById('opdMgrTableBody');
        if (!tbody) return;
        const fNameMrn = (document.getElementById('fltOpdName')?.value || "").toLowerCase();
        const fReg = (document.getElementById('fltOpdReg')?.value || "").toLowerCase();
        const fCat = (document.getElementById('fltOpdCat')?.value || "").toLowerCase();
        const fDoc = (document.getElementById('fltOpdDoc')?.value || "").toLowerCase();

        Array.from(tbody.rows).forEach(row => {
            if (row.cells.length < 8) return;
            const match = row.cells[0].innerText.toLowerCase().includes(fNameMrn) &&
                row.cells[2].innerText.toLowerCase().includes(fReg) &&
                row.cells[3].innerText.toLowerCase().includes(fCat) &&
                row.cells[5].innerText.toLowerCase().includes(fDoc);
            row.style.display = match ? "" : "none";
        });
    } else if (type === 'ipd') {
        // BUG FIX: Implemented previously missing IPD column filter
        const tbody = document.getElementById('dashIpdBody');
        if (!tbody) return;
        const fName = (document.getElementById('fltIpdName')?.value || "").toLowerCase();
        const fMrn = (document.getElementById('fltIpdMrn')?.value || "").toLowerCase();
        const fReg = (document.getElementById('fltIpdReg')?.value || "").toLowerCase();
        const fCat = (document.getElementById('fltIpdCat')?.value || "").toLowerCase();
        const fDoc = (document.getElementById('fltIpdDoc')?.value || "").toLowerCase();
        const fDept = (document.getElementById('fltIpdDept')?.value || "").toLowerCase();
        const fWard = (document.getElementById('fltIpdWard')?.value || "").toLowerCase();

        Array.from(tbody.rows).forEach(row => {
            if (row.cells.length < 11) return;
            const match = row.cells[0].innerText.toLowerCase().includes(fName) &&
                row.cells[2].innerText.toLowerCase().includes(fMrn) &&
                row.cells[3].innerText.toLowerCase().includes(fReg) &&
                row.cells[4].innerText.toLowerCase().includes(fCat) &&
                row.cells[5].innerText.toLowerCase().includes(fDoc) &&
                row.cells[6].innerText.toLowerCase().includes(fDept) &&
                row.cells[7].innerText.toLowerCase().includes(fWard);
            row.style.display = match ? "" : "none";
        });
    }
};

window.resetDashboardFilters = function (type) {
    if (type === 'opd') {
        ['fltOpdName', 'fltOpdReg', 'fltOpdCat', 'fltOpdDoc'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        filterTable('opd');
    } else if (type === 'ipd') {
        ['fltIpdName', 'fltIpdMrn', 'fltIpdReg', 'fltIpdCat', 'fltIpdDoc', 'fltIpdDept', 'fltIpdWard'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        filterTable('ipd');
    }
};

// ---------------- DUAL VIEW TOGGLES & CHARTS ----------------
window.switchOpdView = function (view) {
    const views = { data: 'opd-data-view', kpi: 'opd-graphical-view', queue: 'opd-queue-view' };
    const btns = { data: 'btnOpdDataView', kpi: 'btnOpdKpiView', queue: 'btnOpdQueueView' };

    Object.keys(views).forEach(k => {
        const vEl = document.getElementById(views[k]);
        const bEl = document.getElementById(btns[k]);
        const active = (k === view);
        if (vEl) vEl.style.display = active ? 'flex' : 'none';
        if (bEl) {
            bEl.style.background = active ? 'white' : 'transparent';
            bEl.style.color = active ? '#0ea5e9' : '#64748b';
            bEl.style.borderColor = active ? '#bae6fd' : 'transparent';
            bEl.style.boxShadow = active ? '0 2px 4px rgba(0,0,0,0.05)' : 'none';
        }
    });

    if (view === 'kpi') renderOpdGraphicalChart();
};

window.switchIpdView = function (viewType) {
    const dataBtn = document.getElementById('btnIpdDataView');
    const kpiBtn = document.getElementById('btnIpdKpiView');
    const dataView = document.getElementById('ipd-data-view');
    const kpiView = document.getElementById('ipd-graphical-view');
    const isData = viewType === 'data';

    if (dataView) dataView.style.display = isData ? 'flex' : 'none';
    if (kpiView) kpiView.style.display = isData ? 'none' : 'flex';

    if (dataBtn) {
        dataBtn.style.background = isData ? 'white' : 'transparent';
        dataBtn.style.color = isData ? '#0ea5e9' : '#64748b';
        dataBtn.style.borderColor = isData ? '#bae6fd' : 'transparent';
    }
    if (kpiBtn) {
        kpiBtn.style.background = !isData ? 'white' : 'transparent';
        kpiBtn.style.color = !isData ? '#0ea5e9' : '#64748b';
        kpiBtn.style.borderColor = !isData ? '#bae6fd' : 'transparent';
    }

    if (!isData) renderIpdGraphicalChart();
};

window.switchEmgView = function (viewType) {
    const isData = viewType === 'data';
    const dataBtn = document.getElementById('btnEmgDataView');
    const kpiBtn = document.getElementById('btnEmgKpiView');
    if (document.getElementById('emg-data-view')) document.getElementById('emg-data-view').style.display = isData ? 'flex' : 'none';
    if (document.getElementById('emg-graphical-view')) document.getElementById('emg-graphical-view').style.display = isData ? 'none' : 'flex';
    if (dataBtn) { dataBtn.style.background = isData ? 'white' : 'transparent'; dataBtn.style.color = isData ? '#ef4444' : '#991b1b'; }
    if (kpiBtn) { kpiBtn.style.background = !isData ? 'white' : 'transparent'; kpiBtn.style.color = !isData ? '#ef4444' : '#991b1b'; }
    if (!isData) renderEmgGraphicalChart();
};

window.switchWalkView = function (viewType) {
    const isData = viewType === 'data';
    const dataBtn = document.getElementById('btnWalkDataView');
    const kpiBtn = document.getElementById('btnWalkKpiView');
    if (document.getElementById('walk-data-view')) document.getElementById('walk-data-view').style.display = isData ? 'flex' : 'none';
    if (document.getElementById('walk-graphical-view')) document.getElementById('walk-graphical-view').style.display = isData ? 'none' : 'flex';
    if (dataBtn) { dataBtn.style.background = isData ? 'white' : 'transparent'; dataBtn.style.color = isData ? '#4f46e5' : '#3730a3'; }
    if (kpiBtn) { kpiBtn.style.background = !isData ? 'white' : 'transparent'; kpiBtn.style.color = !isData ? '#4f46e5' : '#3730a3'; }
    if (!isData) renderWalkGraphicalChart();
};

window.renderOpdGraphicalChart = function () {
    const ctx = document.getElementById('opdGraphicalChart');
    if (!ctx) return;
    if (opdChartInstance) opdChartInstance.destroy();
    opdChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Medicine', 'Surgery', 'Ortho', 'Gynae', 'Pediatrics'],
            datasets: [{ label: 'Patient Footfall', data: [45, 25, 30, 15, 20], backgroundColor: '#0ea5e9', borderRadius: 6 }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, grid: { display: false } }, x: { grid: { display: false } } },
            plugins: { legend: { display: false } }
        }
    });
};

window.renderIpdGraphicalChart = function () {
    const ctx = document.getElementById('ipdGraphicalChart');
    if (!ctx) return;
    if (ipdChartInstance) ipdChartInstance.destroy();
    ipdChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['General Ward', 'ICU', 'Private', 'Semi-Private'],
            datasets: [{ data: [45, 15, 12, 28], backgroundColor: ['#ef4444', '#10b981', '#f59e0b', '#3b82f6'], borderWidth: 2, borderColor: '#ffffff' }]
        },
        options: {
            responsive: true, maintainAspectRatio: false, cutout: '70%',
            plugins: { legend: { position: 'right', labels: { usePointStyle: true, padding: 15, font: { size: 12, weight: 'bold' } } } }
        }
    });
};

window.renderEmgGraphicalChart = function () {
    const ctx = document.getElementById('emgGraphicalChart');
    if (!ctx) return;
    if (emgChartInstance) emgChartInstance.destroy();
    emgChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Red (Immediate)', 'Yellow (Urgent)', 'Green (Delayed)', 'Black (Deceased)'],
            datasets: [{ label: 'Triage Count', data: [5, 12, 25, 0], backgroundColor: ['#ef4444', '#f59e0b', '#10b981', '#1e293b'], borderRadius: 4 }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, grid: { display: false } }, x: { grid: { display: false } } },
            plugins: { legend: { display: false } }
        }
    });
};

window.renderWalkGraphicalChart = function () {
    const ctx = document.getElementById('walkGraphicalChart');
    if (!ctx) return;
    if (walkChartInstance) walkChartInstance.destroy();
    walkChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Pharmacy Only', 'Lab Diagnostics', 'Direct Consult'],
            datasets: [{ data: [55, 30, 15], backgroundColor: ['#10b981', '#f59e0b', '#6366f1'], borderWidth: 2, borderColor: '#ffffff' }]
        },
        options: {
            responsive: true, maintainAspectRatio: false, cutout: '70%',
            plugins: { legend: { position: 'right', labels: { usePointStyle: true, padding: 15, font: { size: 12, weight: 'bold' } } } }
        }
    });
};

window.loadLiveQueue = function () {
    const grid = document.getElementById('queueGrid');
    if (!grid) return;

    const liveData = [
        { doctor: "Dr. Sharma", dept: "General Medicine", currentToken: "T-12", currentPatient: "Ramesh Patil", waiting: ["T-13", "T-14", "T-15", "T-16"] },
        { doctor: "Dr. Verma", dept: "Orthopedics", currentToken: "T-05", currentPatient: "Suresh Joshi", waiting: ["T-06", "T-07"] },
        { doctor: "Dr. Kulkarni", dept: "Pediatrics", currentToken: "T-22", currentPatient: "Aarav Desai", waiting: ["T-23", "T-24", "T-25"] }
    ];

    grid.innerHTML = '';
    liveData.forEach(doc => {
        const waitHtml = doc.waiting.length
            ? doc.waiting.map(t => `<span style="background: #f1f5f9; color: #475569; padding: 4px 8px; border-radius: 4px; border: 1px solid #cbd5e1; font-weight: bold; font-size: 12px;">${t}</span>`).join('')
            : `<span style="color: #10b981; font-size: 12px; font-weight: bold;">No pending patients</span>`;

        grid.innerHTML += `
            <div style="background: white; border-radius: 10px; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px rgba(0,0,0,0.02); overflow: hidden; display: flex; flex-direction: column;">
                <div style="background: #0f172a; padding: 12px 15px; color: white; display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <div style="font-weight: bold; font-size: 15px; text-transform: uppercase;">${doc.doctor}</div>
                        <div style="font-size: 11px; color: #94a3b8;">${doc.dept}</div>
                    </div>
                    <span class="material-symbols-outlined" style="color: #3b82f6;">stethoscope</span>
                </div>
                <div style="padding: 15px; text-align: center; border-bottom: 1px dashed #e2e8f0; background: #f0fdf4;">
                    <div style="font-size: 12px; color: #166534; font-weight: 800; text-transform: uppercase; margin-bottom: 5px;">Currently Serving</div>
                    <div style="font-size: 32px; font-weight: 900; color: #15803d; letter-spacing: 1px;">${doc.currentToken}</div>
                    <div style="font-size: 14px; font-weight: bold; color: #16a34a; margin-top: 5px;">${doc.currentPatient}</div>
                </div>
                <div style="padding: 15px; background: #fafaf9; flex: 1;">
                    <div style="font-size: 12px; font-weight: bold; color: #64748b; margin-bottom: 10px;">Next in Line (Waiting: ${doc.waiting.length})</div>
                    <div style="display: flex; gap: 8px; flex-wrap: wrap;">${waitHtml}</div>
                </div>
                <div style="padding: 10px; background: white; text-align: center; border-top: 1px solid #e2e8f0;">
                    <button style="background: white; color: #0ea5e9; border: 1px solid #0ea5e9; padding: 6px 15px; border-radius: 4px; font-weight: bold; cursor: pointer; font-size: 12px;" onclick="showToast('Called next patient for ${doc.doctor}', 'success')">Call Next Patient ➔</button>
                </div>
            </div>
        `;
    });
};

// ---------------- PATIENT PROFILE, EMR & LIVE BED TRANSFER ----------------
window.openClinicalProfile = function (patientName, uhid, ageSex) {
    document.getElementById('emr_patName').innerHTML = `${patientName} <span style="background:#ef4444; font-size:11px; padding:3px 8px; border-radius:4px; font-weight:bold;"><span class="material-symbols-outlined" style="font-size: 11px;">warning</span> ALLERGY: N/A</span>`;
    document.getElementById('emr_uhid').innerText = uhid || "MRN-XXXX";
    document.getElementById('emr_ageSex').innerText = ageSex || "30 Y / M";
    document.getElementById('clinicalProfileModal').style.display = 'flex';
};

window.openFrontDeskPatientView = function (patientName, mrn, regNo, dept, doctor, category) {
    const patNameEl = document.getElementById('fd_patName');
    if (patNameEl) {
        patNameEl.innerHTML = `${patientName || "UNKNOWN PATIENT"} <span style="color:#e0f2fe; font-size:14px; margin-left:10px; font-weight:500;" id="fd_mrn">[ ${mrn} ]</span>`;
    }
    if (document.getElementById('fd_dept')) document.getElementById('fd_dept').value = dept || "";
    if (document.getElementById('fd_doctor')) document.getElementById('fd_doctor').value = doctor || "";
    if (document.getElementById('fd_category')) document.getElementById('fd_category').value = category || "PAYING";
    if (document.getElementById('frontDeskPatientModal')) document.getElementById('frontDeskPatientModal').style.display = 'flex';
};

window.openFrontDeskIpdPatientView = function (patientName, mrn, ipdNo, dept, doctor, ward, category) {
    const patNameEl = document.getElementById('fdIpd_patName');
    if (patNameEl) {
        patNameEl.innerHTML = `${patientName || "UNKNOWN PATIENT"} <span style="color:#e0e7ff; font-size:14px; margin-left:10px; font-weight:500;" id="fdIpd_mrn">[ ${mrn} ]</span>`;
    }
    if (document.getElementById('fdIpd_ipdNo')) document.getElementById('fdIpd_ipdNo').innerText = ipdNo || "-";
    if (document.getElementById('fdIpd_dept')) document.getElementById('fdIpd_dept').value = dept || "";
    if (document.getElementById('fdIpd_doctor')) document.getElementById('fdIpd_doctor').value = doctor || "";
    if (document.getElementById('fdIpd_ward')) document.getElementById('fdIpd_ward').innerHTML = `<option>${ward || ""}</option>`;
    if (document.getElementById('fdIpd_category')) document.getElementById('fdIpd_category').value = category || "PAYING";
    if (document.getElementById('frontDeskIpdPatientModal')) document.getElementById('frontDeskIpdPatientModal').style.display = 'flex';
};

window.loadLiveBedStatus = function () {
    const bedSelects = [document.getElementById('eIpd_Ward'), document.getElementById('fdIpd_ward')];
    const transferWardSelect = document.getElementById('bt_newWardCat');
    const transferBedSelect = document.getElementById('bt_newBed');

    bedSelects.forEach(s => { if (s) { s.innerHTML = '<option value="">⏳ Loading...</option>'; s.disabled = true; } });
    if (transferWardSelect) { transferWardSelect.innerHTML = '<option value="">⏳ Loading...</option>'; transferWardSelect.disabled = true; }
    if (transferBedSelect) { transferBedSelect.innerHTML = '<option value="">⏳ Loading...</option>'; transferBedSelect.disabled = true; }

    apiGet("getAvailableBeds", { unit: loggedInUnit })
        .then(data => {
            if (data.success && data.beds && data.beds.length > 0) {
                globalAvailableBeds = data.beds;

                let optionsHtml = '<option value="">-- Select Available Bed --</option>';
                let currentWard = "";
                data.beds.forEach(bed => {
                    const wardName = bed.split(' - ')[0].trim();
                    if (wardName !== currentWard) {
                        optionsHtml += `<optgroup label="🏥 ${wardName}"></optgroup>`;
                        currentWard = wardName;
                    }
                    optionsHtml += `<option value="${bed}">${bed}</option>`;
                });

                bedSelects.forEach(s => {
                    if (s) {
                        s.innerHTML = optionsHtml;
                        s.disabled = false;
                        s.style.borderColor = "#16a34a";
                        s.style.background = "#f0fdf4";
                    }
                });

                if (transferWardSelect) {
                    const uniqueWards = [...new Set(data.beds.map(b => b.split(' - ')[0].trim()))];
                    transferWardSelect.innerHTML = '<option value="">-- Select Ward --</option>' +
                        uniqueWards.map(w => `<option value="${w}">${w}</option>`).join('');
                    transferWardSelect.disabled = false;
                }
                if (transferBedSelect) {
                    transferBedSelect.innerHTML = '<option value="">-- Select Ward First --</option>';
                    transferBedSelect.disabled = false;
                }
            } else {
                const noBedsHtml = '<option value="">❌ Housefull: No Beds Available</option>';
                bedSelects.forEach(s => {
                    if (s) { s.innerHTML = noBedsHtml; s.style.borderColor = "#e74c3c"; s.style.background = "#fef2f2"; }
                });
                if (transferWardSelect) transferWardSelect.innerHTML = '<option value="">❌ No Wards Available</option>';
                if (transferBedSelect) transferBedSelect.innerHTML = noBedsHtml;
            }
        })
        .catch(e => console.error("Bed load error:", e));
};

window.filterTransferBeds = function (selectedWard) {
    const transferBedSelect = document.getElementById('bt_newBed');
    if (!transferBedSelect) return;
    if (!selectedWard) {
        transferBedSelect.innerHTML = '<option value="">-- Select Ward First --</option>';
        return;
    }

    const filteredBeds = globalAvailableBeds.filter(b => b.startsWith(selectedWard + " -"));
    transferBedSelect.innerHTML = '<option value="">-- Select Available Bed --</option>' +
        filteredBeds.map(bed => `<option value="${bed}">${bed}</option>`).join('');
};

window.openBedTransferModal = function () {
    const patName = document.getElementById('fdIpd_patName').innerText.split('[')[0].trim();
    const ipdNo = document.getElementById('fdIpd_ipdNo').innerText.trim();
    const mrn = document.getElementById('fdIpd_mrn').innerText.replace('[', '').replace(']', '').trim();
    const wardSelect = document.getElementById('fdIpd_ward');
    const currentBed = (wardSelect && wardSelect.options.length > 0) ? wardSelect.options[0].text : "Not Assigned";

    document.getElementById('bt_patName').innerText = patName;
    document.getElementById('bt_ipdNo').innerText = ipdNo;
    document.getElementById('bt_mrn').innerText = mrn;
    document.getElementById('bt_currentBed').value = currentBed;

    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    document.getElementById('bt_transferTime').value = now.toISOString().slice(0, 16);

    loadLiveBedStatus();
    document.getElementById('frontDeskIpdPatientModal').style.display = 'none';
    document.getElementById('bedTransferModal').style.display = 'flex';
};

window.submitBedTransfer = function () {
    const patName = document.getElementById('bt_patName').innerText;
    const ipdNo = document.getElementById('bt_ipdNo').innerText.trim();
    const uhid = document.getElementById('bt_mrn').innerText.trim();
    const oldBed = document.getElementById('bt_currentBed').value;
    const newBed = document.getElementById('bt_newBed').value;
    const reason = document.getElementById('bt_reason').value;

    if (!newBed) return alert("Please select a new available bed!");

    const btn = document.querySelector("#bedTransferModal .btn-dispatch");
    btn.innerText = "Transferring...";
    btn.disabled = true;

    // BUG FIX: Include ipdNo for exact backend matching
    apiPost("transferPatientBed", {
        ipdNo: ipdNo,
        patientName: patName,
        uhid: uhid,
        oldBed: oldBed,
        newBed: newBed,
        reason: reason,
        operatorName: loggedInName || "Front Desk"
    })
        .then(data => {
            if (data.success) {
                showToast("Patient Shifted Successfully!", "success");
                document.getElementById('bedTransferModal').style.display = 'none';
                loadIPDManagementList();
            } else {
                alert("Error: " + data.message);
            }
        })
        .catch(() => alert("System Error!"))
        .finally(() => {
            btn.innerText = "Confirm Transfer ➔";
            btn.disabled = false;
        });
};
