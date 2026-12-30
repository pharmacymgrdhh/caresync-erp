/**
 * =========================================================================
 * CareSync ERP - Nursing Indent Portal, Ward History & Safety/Incident Log
 * =========================================================================
 */

let indentList = [];
let nursingHistoryData = [];
let n_currentFocus = -1;

function initNursing() {
    fetchMasterData();
}

document.addEventListener('DOMContentLoaded', function () {
    const medInput = document.getElementById('n_medicineName');
    const medDropdown = document.getElementById('medDropdown');
    const wardSelect = document.getElementById('n_wardName');
    const histSearch = document.getElementById('h_patientSearch');

    if (medInput && medDropdown) {
        medInput.addEventListener('keydown', function (e) {
            const x = medDropdown.getElementsByClassName("med-item");
            if (!x || x.length === 0) return;
            if (e.key === "ArrowDown") {
                n_currentFocus++;
                addActiveN(x);
                e.preventDefault();
            } else if (e.key === "ArrowUp") {
                n_currentFocus--;
                addActiveN(x);
                e.preventDefault();
            } else if (e.key === "Enter") {
                e.preventDefault();
                if (n_currentFocus > -1) x[n_currentFocus].click();
            }
        });

        function addActiveN(x) {
            for (let i = 0; i < x.length; i++) x[i].classList.remove("autocomplete-active");
            if (n_currentFocus >= x.length) n_currentFocus = 0;
            if (n_currentFocus < 0) n_currentFocus = x.length - 1;
            x[n_currentFocus].classList.add("autocomplete-active");
            x[n_currentFocus].scrollIntoView({ block: "nearest", behavior: "smooth" });
        }

        medInput.addEventListener('input', function () {
            n_currentFocus = -1;
            let val = this.value;
            if (val.includes("[")) {
                this.value = val.split("[")[0].trim().replace(/-$/, "").trim();
                val = this.value;
            }
            if (!val.trim()) {
                medDropdown.style.display = 'none';
                return;
            }

            const searchStr = val.toUpperCase().replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
            const aliases = { "IV": "I V", "INJ": "INJECTION", "TAB": "TABLET" };
            const searchTokens = searchStr.split(" ").map(w => aliases[w] ? aliases[w] : w).join(" ").split(" ");

            const matchedItems = [];
            for (let i = 0; i < globalMedicines.length; i++) {
                const medString = globalMedicines[i].toUpperCase().replace(/-/g, ' ');
                if (searchTokens.every(token => medString.includes(token))) {
                    matchedItems.push(globalMedicines[i]);
                }
            }

            const sHist = JSON.parse(localStorage.getItem('careSync_medHistory')) || {};
            matchedItems.sort((a, b) => (sHist[b.split("|")[0].trim()] || 0) - (sHist[a.split("|")[0].trim()] || 0));

            medDropdown.innerHTML = '';
            const limit = Math.min(matchedItems.length, 40);
            for (let i = 0; i < limit; i++) {
                const parts = matchedItems[i].split("|");
                const medName = parts[0].trim();
                const div = document.createElement('div');
                div.className = "med-item";
                div.innerHTML = `<div class="med-brand">${medName}</div>` +
                    (parts[1] ? `<div class="med-comp" style="font-size:11px; color:#7f8c8d; margin-top:3px;">${parts[1].trim()}</div>` : "");
                div.addEventListener('click', function () {
                    medInput.value = medName;
                    medDropdown.style.display = 'none';
                    sHist[medName] = (sHist[medName] || 0) + 1;
                    localStorage.setItem('careSync_medHistory', JSON.stringify(sHist));
                    document.getElementById('n_quantity').focus();
                });
                medDropdown.appendChild(div);
            }
            medDropdown.style.display = limit > 0 ? 'block' : 'none';
        });

        document.addEventListener('click', function (e) {
            if (e.target !== medInput) medDropdown.style.display = 'none';
        });
    }

    if (wardSelect) {
        wardSelect.addEventListener('change', function () {
            const opdEl = document.getElementById('opdFields');
            if (opdEl) opdEl.style.display = this.value.toUpperCase().includes("OPD") ? 'flex' : 'none';
        });
    }

    if (histSearch) {
        histSearch.addEventListener('input', function (e) {
            const val = e.target.value.toLowerCase().trim();
            if (val === "") {
                renderHistoryList(nursingHistoryData);
            } else {
                renderHistoryList(nursingHistoryData.filter(ind => String(ind.patient).toLowerCase().includes(val)));
            }
        });
    }
});

function addMedicine() {
    let baseName = document.getElementById('n_medicineName').value.trim().split("|")[0].trim();
    let qty = document.getElementById('n_quantity').value.trim();
    const ward = document.getElementById('n_wardName').value;
    const isOPD = ward.toUpperCase().includes("OPD");

    if (baseName === "") return alert("Please enter medicine name.");
    if (!isOPD && qty === "") return alert("Please enter quantity.");
    if (isOPD && qty === "") qty = "-";
    if (baseName.includes("[")) baseName = baseName.split("[")[0].trim().replace(/-$/, "").trim();

    indentList.push({ displayName: baseName, quantity: qty });
    updateNTable();
    document.getElementById('n_medicineName').value = '';
    document.getElementById('n_quantity').value = '';
    document.getElementById('n_medicineName').focus();
}

function updateNTable() {
    const tbody = document.getElementById('tableBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    indentList.forEach((item, i) => {
        tbody.innerHTML += `<tr>
            <td>${item.displayName}</td>
            <td>${item.quantity}</td>
            <td class="delete-btn" onclick="indentList.splice(${i}, 1); updateNTable()">Remove</td>
        </tr>`;
    });
}

async function submitIndent() {
    const ward = document.getElementById('n_wardName').value;
    let pName = document.getElementById('n_patientName').value.trim();
    const doc = document.getElementById('n_prescribedBy').value.trim();

    if (!ward || !pName || !doc || indentList.length === 0) {
        return alert("Please fill all details and add medicine.");
    }

    if (!(await verifyUserPasskey("Send Indent to Pharmacy"))) return;

    const actualSubmitter = lastVerifiedUser || loggedInName;
    if (document.getElementById('n_isUrgent').checked) pName = "[URGENT] " + pName;

    const btn = document.getElementById('n_submitBtn');
    btn.innerHTML = "Sending...";
    btn.disabled = true;

    const payload = {
        unitName: loggedInUnit,
        wardName: loggedInUnit + " - " + ward,
        patientName: pName,
        doctorName: doc,
        loginUser: loggedInName,
        submitUser: actualSubmitter,
        items: indentList.map(i => ({ name: i.displayName, qty: i.quantity }))
    };

    apiPost("submitIndent", payload)
        .then(() => {
            showToast("Indent Sent Successfully!", "success");
            indentList = [];
            updateNTable();
            document.getElementById('n_patientName').value = '';
            document.getElementById('n_isUrgent').checked = false;
        })
        .catch(() => alert("Error sending indent!"))
        .finally(() => {
            btn.innerHTML = "Send to Pharmacy";
            btn.disabled = false;
        });
}

// ---------------- NURSING WARD HISTORY ----------------
function openHistoryModal() {
    const ward = document.getElementById('n_wardName').value;
    if (!ward) return alert("❌ Please select a Ward first to view today's history.");

    const fullWardName = loggedInUnit + " - " + ward;
    document.getElementById('h_wardDisplay').innerText = fullWardName;
    document.getElementById('nursingHistoryOverlay').style.display = 'flex';
    document.getElementById('h_placeholder').style.display = 'block';
    document.getElementById('h_detailsContainer').style.display = 'none';
    document.getElementById('h_indentListContainer').innerHTML = '<p style="text-align:center; padding:20px; color:#7f8c8d;">Loading today\'s records...</p>';
    document.getElementById('h_patientSearch').value = '';

    apiGet("getNursingHistory", { ward: fullWardName })
        .then(data => {
            nursingHistoryData = Array.isArray(data) ? data : [];
            renderHistoryList(nursingHistoryData);
        })
        .catch(() => {
            document.getElementById('h_indentListContainer').innerHTML = '<p style="color:red; text-align:center;">Error fetching history.</p>';
        });
}

function closeHistoryOverlay() {
    document.getElementById('nursingHistoryOverlay').style.display = 'none';
}

function loadHistoryData() {
    const ward = document.getElementById('h_wardDisplay').innerText;
    if (!ward) return;
    apiGet("getNursingHistory", { ward: ward })
        .then(data => {
            nursingHistoryData = Array.isArray(data) ? data : [];
            renderHistoryList(nursingHistoryData);
        })
        .catch(err => console.error("History refresh failed:", err));
}

function renderHistoryList(data) {
    const container = document.getElementById('h_indentListContainer');
    if (!data || data.length === 0) {
        container.innerHTML = '<p style="text-align:center; color:#e74c3c; font-weight:500; padding:20px;">No indents found today for this ward.</p>';
        return;
    }

    let html = "";
    data.forEach(ind => {
        const isUrgent = String(ind.patient).includes("[URGENT]");
        const cleanPatient = String(ind.patient).replace("[URGENT] ", "").trim();
        const statusColor = ind.status === 'Dispatched' ? '#27ae60' : '#e74c3c';
        const timeParts = String(ind.time).split(" ");
        const displayTime = timeParts.length > 2 ? (timeParts[1] + " " + timeParts[2]) : ind.time;

        html += `<div class="indent-card ${isUrgent ? 'urgent' : ''}" onclick='showHistoryDetails("${ind.indentNo}")'>
            <div class="indent-header">
                <span>${ind.indentNo}</span>
                <span style="color:${statusColor}; font-size:12px;">${ind.status}</span>
            </div>
            <div style="color: #333; font-size: 14px;"><strong>${cleanPatient}</strong></div>
            <div style="color: #7f8c8d; font-size: 12px; margin-top: 4px;">Time: ${displayTime}</div>
        </div>`;
    });
    container.innerHTML = html;
}

function showHistoryDetails(indentNo) {
    const ind = nursingHistoryData.find(i => i.indentNo === indentNo);
    if (!ind) return;

    currentHistoryIndent = ind;
    document.getElementById('h_placeholder').style.display = 'none';
    document.getElementById('h_detailsContainer').style.display = 'block';

    const cleanPatient = String(ind.patient).replace("[URGENT] ", "").trim();
    const badgeHtml = ind.status === 'Dispatched'
        ? `<span style="background:#27ae60; color:white; padding:4px 10px; border-radius:20px; font-size:12px; font-weight:bold;">Dispatched at ${ind.dispatchTime}</span>`
        : `<span style="background:#e74c3c; color:white; padding:4px 10px; border-radius:20px; font-size:12px; font-weight:bold;">Pending in Pharmacy</span>`;

    document.getElementById('h_statusBadge').innerHTML = badgeHtml;
    document.getElementById('h_lblIndentNo').innerText = ind.indentNo;
    document.getElementById('h_lblDate').innerText = ind.time;
    document.getElementById('h_lblPatient').innerText = cleanPatient;
    document.getElementById('h_lblDoctor').innerText = ind.doctor;

    const btnVerify = document.getElementById('btnVerifyIndent');
    const btnReport = document.getElementById('btnReportLog');
    const isDispatched = ind.status === 'Dispatched';
    [btnVerify, btnReport].forEach(b => {
        if (!b) return;
        b.disabled = !isDispatched;
        b.style.opacity = isDispatched ? "1" : "0.4";
        b.style.cursor = isDispatched ? "pointer" : "not-allowed";
    });

    const tbody = document.getElementById('h_medicineTableBody');
    tbody.innerHTML = '';
    (ind.medicines || []).forEach((m, idx) => {
        let n = m.name || "";
        let opd = "";
        if (n.includes("[")) {
            const p = n.split("[");
            n = p[0].trim();
            opd = `<br><span style="color:#ce936b; font-size:12px;">[${p[1]}</span>`;
        }
        tbody.innerHTML += `<tr>
            <td style="border:1px solid #eee; padding:10px;">${idx + 1}</td>
            <td style="border:1px solid #eee; padding:10px;"><b>${n}</b> ${opd}</td>
            <td style="border:1px solid #eee; padding:10px; text-align:center;">${m.qty}</td>
        </tr>`;
    });

    populatePrint(cleanPatient, ind.ward, ind.time, ind.indentNo, ind.doctor, ind.medicines, ind.submitUser || "-", ind.dispenseUser || "-");
}

async function verifyHistoryIndent() {
    if (!currentHistoryIndent) return alert("Please select an indent first.");
    const verified = await verifyUserPasskey("Received & Verified");
    if (!verified) return;

    apiPost("verifyIndent", {
        indentNo: currentHistoryIndent.indentNo,
        unit: loggedInUnit,
        ward: currentHistoryIndent.ward,
        patient: currentHistoryIndent.patient,
        userId: loggedInUserId,
        userName: lastVerifiedUser,
        remarks: ""
    })
        .then(res => {
            if (res.success) {
                alert("✅ Indent Verified Successfully\n\nVerified By: " + lastVerifiedUser);
                loadHistoryData();
                showHistoryDetails(currentHistoryIndent.indentNo);
            } else {
                alert(res.message || "Verification endpoint not enabled.");
            }
        })
        .catch(err => {
            console.error(err);
            alert("Verification failed.");
        });
}

// ---------------- PATIENT SAFETY / INCIDENT LOG ----------------
function openSafetyLog() {
    const modal = document.getElementById("incidentModal");
    if (!modal) return alert("❌ Safety Log form not found in the system. Please refresh the page.");
    if (modal.parentElement !== document.body) document.body.appendChild(modal);

    let refNo = "", dept = "", incidentTimeStr = "";
    const loc = loggedInUnit;

    if (currentHistoryIndent) {
        refNo = currentHistoryIndent.indentNo;
        dept = currentHistoryIndent.ward || "";
        incidentTimeStr = currentHistoryIndent.time;
    } else if (currentSelectedIndent) {
        refNo = currentSelectedIndent;
        dept = tempPharmaWard || "Pharmacy";
        if (globalIndentHistory && globalIndentHistory.length > 0) {
            const ind = globalIndentHistory.find(i => i.indentNo === refNo);
            if (ind) incidentTimeStr = ind.dateStr;
        }
    }

    if (!refNo) return alert("❌ Please select an indent first to report Safety log.");

    document.getElementById("incReference").value = refNo;
    document.getElementById("incWhere").value = loc;
    document.getElementById("incDepartment").value = dept;

    const incWhenEl = document.getElementById("incWhen");
    if (incWhenEl) {
        incWhenEl.value = "";
        if (incidentTimeStr) {
            try {
                const parts = incidentTimeStr.trim().split(" ");
                const dp = parts[0] ? parts[0].split("/") : [];
                const tp = parts[1] ? parts[1].split(":") : [];
                const ampmPart = parts[2] ? parts[2].toUpperCase() : "";

                if (dp.length === 3 && tp.length >= 2) {
                    let hrs = parseInt(tp[0], 10);
                    if (ampmPart === "PM" && hrs < 12) hrs += 12;
                    if (ampmPart === "AM" && hrs === 12) hrs = 0;
                    incWhenEl.value = `${dp[2]}-${dp[1]}-${dp[0]}T${String(hrs).padStart(2, '0')}:${tp[1]}`;
                }
            } catch (e) {
                console.error("Time parsing error:", e);
            }
        }
    }

    ['incStaff', 'incPatientId', 'incDescription', 'incImmediateAction'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = "";
    });

    const docInf = document.getElementById("incDoctorInformed");
    if (docInf) {
        docInf.value = "No";
        toggleInformedName();
    }

    modal.style.display = "flex";
}

function toggleInformedName() {
    const selectVal = document.getElementById("incDoctorInformed").value;
    const divName = document.getElementById("divInformedName");
    if (selectVal === "Yes") {
        divName.style.display = "block";
    } else {
        divName.style.display = "none";
        document.getElementById("incInformedName").value = "";
    }
}

async function submitIncident() {
    const rawWhen = document.getElementById("incWhen").value;
    if (!rawWhen) return alert("❌ Please enter when the incident happened.");
    const desc = document.getElementById("incDescription").value.trim();
    if (!desc) return alert("❌ Please enter Incident Description.");

    const dtParts = rawWhen.split("T");
    const dateParts = dtParts[0].split("-");
    const timeParts = dtParts[1] ? dtParts[1].split(":") : ["00", "00"];
    let hrs = parseInt(timeParts[0], 10);
    const ampm = hrs >= 12 ? "PM" : "AM";
    hrs = hrs % 12;
    hrs = hrs ? hrs : 12;
    const formattedWhen = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]} ${String(hrs).padStart(2, '0')}:${timeParts[1]} ${ampm}`;

    const informedStatus = document.getElementById("incDoctorInformed").value;
    const informedName = document.getElementById("incInformedName") ? document.getElementById("incInformedName").value.trim() : "";
    if (informedStatus === "Yes" && !informedName) {
        return alert("❌ Please enter the name of Informed Staff.");
    }

    const INDIVIDUAL_MAX_SIZE_MB = 2;
    const MAX_PHOTOS = 3;
    const fileInput = document.getElementById("incPhoto");
    const files = fileInput ? fileInput.files : [];
    if (files.length > MAX_PHOTOS) return alert(`❌ Maximum ${MAX_PHOTOS} photos allowed.`);

    const photos = [];
    for (let i = 0; i < files.length; i++) {
        if (files[i].size > INDIVIDUAL_MAX_SIZE_MB * 1024 * 1024) {
            return alert("❌ " + files[i].name + " is too large (max 2MB).");
        }
        const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(",")[1]);
            reader.onerror = reject;
            reader.readAsDataURL(files[i]);
        });
        photos.push({ fileName: files[i].name, mimeType: files[i].type, fileData: base64 });
    }

    const btn = document.querySelector('.btn-submit-inc');
    const origText = btn ? btn.innerText : "Submit";
    if (btn) { btn.innerText = "Submitting..."; btn.disabled = true; }

    apiPost("saveIncident", {
        referenceNo: document.getElementById("incReference").value,
        when: formattedWhen,
        where: document.getElementById("incWhere").value,
        department: document.getElementById("incDepartment").value,
        involvedStaff: document.getElementById("incStaff").value,
        patientId: document.getElementById("incPatientId").value,
        description: desc,
        immediateAction: document.getElementById("incImmediateAction").value,
        informed: informedStatus,
        informedStaffDetails: informedStatus === "Yes" ? informedName : "N/A",
        reportedBy: loggedInUserId,
        reporterName: loggedInName,
        designation: currentRole,
        photos: photos
    })
        .then(res => {
            if (res.success) {
                showToast("Safety Logged Successfully!", "success");
                document.getElementById("incidentModal").style.display = "none";
            } else {
                alert("❌ Failed: " + res.message);
            }
        })
        .catch(err => {
            console.error("Incident Submit Error:", err);
            alert("❌ Connection error while submitting report.");
        })
        .finally(() => {
            if (btn) { btn.innerText = origText; btn.disabled = false; }
        });
}
