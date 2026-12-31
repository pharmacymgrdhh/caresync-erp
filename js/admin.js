/**
 * =========================================================================
 * CareSync ERP - Admin Control Panel (Analytics, Monitor, Users, CSV, Wards)
 * =========================================================================
 */

let adminPieChartInstance = null;
let adminLineChartInstance = null;
let parsedMasterData = [];
let masterSyncSummary = { added: 0, updated: 0, skipped: 0 };

function initAdmin() {
    fetchAdminData();
}

function toggleAdminSidebar() {
    const sb = document.getElementById('adminSidebar');
    if (sb) sb.classList.toggle('collapsed');
}

function switchAdminTab(tabId, btn) {
    document.querySelectorAll('.admin-tab-content').forEach(el => { el.style.display = 'none'; });
    document.querySelectorAll('.pro-nav-btn').forEach(el => el.classList.remove('active'));
    document.getElementById(tabId).style.display = 'block';
    if (btn) btn.classList.add('active');

    if (tabId === 'tab-analytics' && globalAdminIndents.length > 0) updateAdminAnalytics();
    if (tabId === 'tab-search' && globalAdminIndents.length > 0) executeAdminSearch();
}

function fetchAdminData() {
    showToast("Fetching Admin Data...", "success");

    apiGet("getAdminDashboardData")
        .then(data => {
            const rawIndents = data.indents || [];
            const grouped = {};
            rawIndents.forEach(row => {
                if (!grouped[row.indentNo]) {
                    grouped[row.indentNo] = {
                        indentNo: row.indentNo,
                        dateStr: row.dateStr || row.date,
                        ward: row.ward,
                        patient: row.patient || row.patientName,
                        doctor: row.doctor || row.doctorName,
                        status: row.status,
                        responseTime: row.responseTime,
                        dispatchTime: row.dispatchTime,
                        medicines: []
                    };
                }
                const mName = row.medicine || row.medicine_name || row.itemName || row.name;
                const mQty = row.qty || row.quantity;
                if (mName) grouped[row.indentNo].medicines.push({ name: mName, qty: mQty });
            });

            globalAdminIndents = Object.values(grouped);
            if (data.settings) {
                populateAdminDropdowns(data.settings.wards);
                renderAdminWards(data.settings.wards);
                if (data.settings.users) {
                    allUsersList = data.settings.users;
                    renderAdminUsers(data.settings.users);
                }
            }

            updateAdminAnalytics();
            executeAdminSearch();
            showToast("Admin Data Loaded", "success");
        })
        .catch(() => showToast("Error loading admin data", "error"));
}

// ---------------- ANALYTICS & INDENT MONITOR ----------------
function populateAdminDropdowns(activeWardsData) {
    const units = new Set();
    const activeWardsList = new Set();
    if (activeWardsData) {
        activeWardsData.forEach(w => {
            if (w.status && w.status.toLowerCase() === 'active') {
                units.add(String(w.unit).trim());
                activeWardsList.add(String(w.name).trim());
            }
        });
    }

    const gUnit = document.getElementById('g_unit');
    const sUnit = document.getElementById('s_unit');
    const gWard = document.getElementById('g_ward');
    const sWard = document.getElementById('s_ward');

    if (gUnit) gUnit.innerHTML = '<option value="">All Units</option>';
    if (sUnit) sUnit.innerHTML = '<option value="">All Units</option>';
    if (gWard) gWard.innerHTML = '<option value="">All Wards</option>';
    if (sWard) sWard.innerHTML = '<option value="">All Wards</option>';

    units.forEach(u => {
        if (gUnit) gUnit.innerHTML += `<option value="${u}">${u}</option>`;
        if (sUnit) sUnit.innerHTML += `<option value="${u}">${u}</option>`;
    });
    activeWardsList.forEach(w => {
        if (gWard) gWard.innerHTML += `<option value="${w}">${w}</option>`;
        if (sWard) sWard.innerHTML += `<option value="${w}">${w}</option>`;
    });
}

function parseAdminDate(dStr) {
    if (!dStr) return 0;
    const str = String(dStr);
    if (str.includes('/')) {
        const dp = str.split(" ")[0].split("/");
        if (dp.length === 3) return new Date(`${dp[2]}-${dp[1]}-${dp[0]}T00:00:00`).getTime();
    }
    return new Date(str).getTime();
}

function updateAdminAnalytics() {
    const pieCanvas = document.getElementById('adminPieChart');
    const lineCanvas = document.getElementById('adminLineChart');
    if (!pieCanvas || !lineCanvas) return;

    const sDate = document.getElementById('g_startDate').value;
    const eDate = document.getElementById('g_endDate').value;
    const unit = document.getElementById('g_unit').value.toUpperCase();
    const ward = document.getElementById('g_ward').value.toUpperCase();

    const sTime = sDate ? new Date(sDate + "T00:00:00").getTime() : 0;
    const eTime = eDate ? new Date(eDate + "T23:59:59").getTime() : Infinity;

    const filtered = globalAdminIndents.filter(ind => {
        const t = parseAdminDate(ind.dateStr);
        const uMatch = unit === "" || String(ind.ward).toUpperCase().includes(unit);
        const wMatch = ward === "" || String(ind.ward).toUpperCase().includes(ward);
        return t >= sTime && t <= eTime && uMatch && wMatch;
    });

    let pending = 0, dispatched = 0, partial = 0, cancelled = 0;
    const dailyPRT = {};

    filtered.forEach(ind => {
        if (ind.status === 'Dispatched') {
            dispatched++;
            if (!isNaN(ind.responseTime) && ind.responseTime !== null && ind.responseTime !== "") {
                const d = new Date(parseAdminDate(ind.dateStr));
                const dKey = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
                if (!dailyPRT[dKey]) dailyPRT[dKey] = { sum: 0, count: 0 };
                dailyPRT[dKey].sum += parseFloat(ind.responseTime);
                dailyPRT[dKey].count++;
            }
        } else if (ind.status === 'Partial') partial++;
        else if (ind.status === 'Cancelled') cancelled++;
        else pending++;
    });

    if (adminPieChartInstance) adminPieChartInstance.destroy();
    adminPieChartInstance = new Chart(pieCanvas.getContext('2d'), {
        type: 'doughnut',
        data: {
            labels: ['Dispatched', 'Partial', 'Cancelled', 'Pending'],
            datasets: [{ data: [dispatched, partial, cancelled, pending], backgroundColor: ['#27ae60', '#f39c12', '#991b1b', '#e74c3c'] }]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });

    const labels = Object.keys(dailyPRT).sort((a, b) => parseAdminDate(a) - parseAdminDate(b));
    const prtData = labels.map(l => (dailyPRT[l].sum / dailyPRT[l].count).toFixed(2));

    if (adminLineChartInstance) adminLineChartInstance.destroy();
    adminLineChartInstance = new Chart(lineCanvas.getContext('2d'), {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{ label: 'Daily Avg PRT (Mins)', data: prtData, borderColor: '#4276b6', backgroundColor: 'rgba(66, 118, 182, 0.1)', fill: true, tension: 0.2, pointBackgroundColor: '#ce936b' }]
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });
}

function executeAdminSearch() {
    const tbody = document.getElementById('adminSearchResults');
    if (!tbody) return;

    const sDate = document.getElementById('s_startDate').value;
    const eDate = document.getElementById('s_endDate').value;
    const unit = document.getElementById('s_unit').value.toUpperCase();
    const ward = document.getElementById('s_ward').value.toUpperCase();
    const patient = document.getElementById('s_patientName').value.toUpperCase();
    const indentNo = document.getElementById('s_indentNo').value.toUpperCase();

    const sTime = sDate ? new Date(sDate + "T00:00:00").getTime() : 0;
    const eTime = eDate ? new Date(eDate + "T23:59:59").getTime() : Infinity;

    const filtered = globalAdminIndents.filter(ind => {
        const t = parseAdminDate(ind.dateStr);
        return t >= sTime && t <= eTime &&
            (unit === "" || String(ind.ward).toUpperCase().includes(unit)) &&
            (ward === "" || String(ind.ward).toUpperCase().includes(ward)) &&
            (patient === "" || String(ind.patient).toUpperCase().includes(patient)) &&
            (indentNo === "" || String(ind.indentNo).toUpperCase().includes(indentNo));
    }).reverse();

    tbody.innerHTML = '';
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No records found.</td></tr>';
        return;
    }

    filtered.forEach(ind => {
        const statusColor = ind.status === 'Dispatched' ? '#27ae60' : (ind.status === 'Partial' ? '#f39c12' : (ind.status === 'Cancelled' ? '#991b1b' : '#e74c3c'));
        const timeText = ind.responseTime ? `<b>${ind.responseTime}</b>` : `<span style="color:#7f8c8d;">-</span>`;
        tbody.innerHTML += `<tr>
            <td>${ind.dateStr}</td>
            <td><b>${ind.indentNo}</b></td>
            <td style="color: #2c598f;">${ind.patient}</td>
            <td>${ind.ward}</td>
            <td style="color: ${statusColor}; font-weight: bold;">${ind.status}</td>
            <td style="text-align:center;">${timeText}</td>
            <td style="text-align:center;"><button style="background: transparent; color: #4276b6; border: 1px solid #4276b6; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-weight: 500;" onclick="printAdminIndent('${ind.indentNo}')">Print</button></td>
        </tr>`;
    });
}

// ---------------- WARD SETTINGS ----------------
function renderAdminWards(wards) {
    const tbody = document.getElementById('adminWardsList');
    if (!tbody || !wards) return;
    tbody.innerHTML = '';

    wards.forEach(w => {
        const isActive = String(w.status).toLowerCase() === 'active';
        const btnColor = isActive ? '#e74c3c' : '#27ae60';
        const btnText = isActive ? 'Disable' : 'Enable';
        tbody.innerHTML += `<tr>
            <td>${w.unit}</td>
            <td style="color: #2c598f; font-weight: 500;">${w.name}</td>
            <td><span style="color: ${isActive ? '#27ae60' : '#e74c3c'}; font-weight: bold;">${w.status}</span></td>
            <td><button style="background: transparent; color: ${btnColor}; border: 1px solid ${btnColor}; padding: 5px 10px; border-radius: 4px; cursor: pointer;" onclick="toggleWard('${w.unit}', '${w.name}', '${isActive ? 'Inactive' : 'Active'}')">${btnText}</button></td>
        </tr>`;
    });
}

function toggleWard(unit, ward, newStatus) {
    apiPost("toggleWardStatus", { unitName: unit, wardName: ward, newStatus: newStatus })
        .then(() => {
            fetchAdminData();
            showToast("Status Updated", "success");
        });
}

function addNewWard() {
    const unit = document.getElementById('newWardUnit').value;
    const ward = document.getElementById('newWardName').value.trim();
    if (!ward) return alert("Enter ward name!");

    apiPost("addNewWard", { unitName: unit, wardName: ward })
        .then(() => {
            document.getElementById('newWardName').value = '';
            fetchAdminData();
            showToast("New Ward Added", "success");
        });
}

// ---------------- USER & RIGHTS MANAGEMENT ----------------
function togglePassVisibility(id) {
    const el = document.getElementById(id);
    if (el) el.type = el.type === "password" ? "text" : "password";
}

function renderAdminUsers(users) {
    const tbody = document.getElementById('adminUsersList');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (!users || users.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:15px;">No Users Found</td></tr>';
        return;
    }

    users.forEach(u => {
        const roleBadge = `<span style="background: #eef4f8; color: #2c598f; padding: 4px 10px; border-radius: 12px; font-weight: bold; font-size: 11px; border: 1px solid #cbd5e1;">${u.role || u.rights}</span>`;
        tbody.innerHTML += `<tr ondblclick="editUser('${u.userId}', '${String(u.name).replace(/'/g, "\\'")}', '${u.password}', '${u.passkey}', '${u.unit}', '${u.role}')" style="cursor: pointer;" title="Double click to edit user">
            <td style="font-weight: bold; color: #333;">${u.userId}</td>
            <td style="color: #2c598f; font-weight: 500;">${u.name}</td>
            <td>${u.unit}</td>
            <td>${roleBadge}</td>
            <td style="text-align:center;">
                <div style="display:flex; justify-content:center; gap:5px; align-items:center;">
                    <input type="password" id="pass_${u.userId}" value="${u.password}" style="width: 80px; padding: 4px; border: 1px solid #e0e0e0; border-radius: 4px; outline: none; text-align:center;" readonly>
                    <span class="material-symbols-outlined" onclick="event.stopPropagation(); togglePassVisibility('pass_${u.userId}')" style="cursor:pointer; font-size:18px; color:#7f8c8d;">visibility</span>
                </div>
            </td>
            <td style="font-weight: bold; color: #e74c3c; text-align:center;">****</td>
            <td style="text-align:center;">
                <button style="background: #fee2e2; color: #dc2626; border: 1px solid #fecaca; padding: 4px 10px; border-radius: 4px; cursor: pointer; font-weight:bold;" onclick="event.stopPropagation(); deleteUser('${u.userId}')">X</button>
            </td>
        </tr>`;
    });
}

function clearUserForm() {
    const idBox = document.getElementById('nu_id');
    if (!idBox) return;
    idBox.value = '';
    idBox.readOnly = false;
    idBox.style.backgroundColor = 'white';
    document.getElementById('nu_name').value = '';
    document.getElementById('nu_pass').value = '';
    document.getElementById('nu_passkey').value = '';

    const btnSave = document.getElementById('btnSaveUser');
    if (btnSave) { btnSave.innerText = "+ Save User"; btnSave.style.backgroundColor = "#4f46e5"; }
    const btnCancel = document.getElementById('btnCancelEditUser');
    if (btnCancel) btnCancel.style.display = "none";
}

function editUser(id, name, pass, passkey, unit, role) {
    const idBox = document.getElementById('nu_id');
    idBox.value = id;
    idBox.readOnly = true;
    idBox.style.backgroundColor = '#f1f5f9';

    document.getElementById('nu_name').value = name;
    document.getElementById('nu_pass').value = pass;
    document.getElementById('nu_passkey').value = passkey;
    document.getElementById('nu_unit').value = unit;
    document.getElementById('nu_role').value = role;

    const btnSave = document.getElementById('btnSaveUser');
    if (btnSave) { btnSave.innerText = "✓ Update User"; btnSave.style.backgroundColor = "#10b981"; }
    const btnCancel = document.getElementById('btnCancelEditUser');
    if (btnCancel) btnCancel.style.display = "block";
    document.getElementById('tab-users').scrollIntoView({ behavior: 'smooth' });
}

async function createNewUser() {
    const id = document.getElementById('nu_id').value.trim().toUpperCase();
    const name = document.getElementById('nu_name').value.trim();
    const pass = document.getElementById('nu_pass').value.trim();
    const passkey = document.getElementById('nu_passkey').value.trim();
    const unit = document.getElementById('nu_unit').value;
    const role = document.getElementById('nu_role').value;

    if (!id || !name || !pass || !passkey) return alert("Please fill all mandatory fields (*)");
    if (isNaN(passkey)) return alert("Passkey must be a number.");

    if (allUsersList && allUsersList.some(u => String(u.passkey).trim() === passkey && String(u.userId).toUpperCase() !== id)) {
        return alert("❌ This Passkey is already used by another user! Please enter a UNIQUE Passkey.");
    }

    if (!(await verifyUserPasskey("User Configuration"))) return;

    const btn = document.getElementById('btnSaveUser');
    const origText = btn.innerText;
    btn.innerText = "Saving...";
    btn.disabled = true;

    apiPost("saveUserMaster", { userId: id, name: name, password: pass, passkey: passkey, unit: unit, role: role })
        .then(data => {
            if (data.success) {
                fetchAdminData();
                showToast("User Configured Successfully!", "success");
                clearUserForm();
            } else {
                alert("Error saving user: " + (data.message || ""));
            }
        })
        .catch(err => {
            alert("System Error saving user data.");
            console.error(err);
        })
        .finally(() => {
            btn.innerText = origText;
            btn.disabled = false;
        });
}

async function deleteUser(userId) {
    if (!confirm(`Are you sure you want to permanently delete User ID: ${userId}?`)) return;
    if (!(await verifyUserPasskey("User Deletion"))) return;

    apiPost("deleteUser", { userId: userId })
        .then(() => {
            fetchAdminData();
            showToast("User Deleted!", "success");
        });
}

// ---------------- CSV MEDICINE MASTER IMPORT ----------------
function parseCSVData(text) {
    const ret = [];
    let val = "", inQuotes = false, row = [];
    for (let i = 0; i < text.length; i++) {
        const c = text[i], next_c = text[i + 1];
        if (c === '"' && inQuotes && next_c === '"') { val += '"'; i++; }
        else if (c === '"') { inQuotes = !inQuotes; }
        else if (c === ',' && !inQuotes) { row.push(val.trim()); val = ""; }
        else if ((c === '\n' || c === '\r') && !inQuotes) {
            if (c === '\r') continue;
            row.push(val.trim());
            val = "";
            if (row.length > 1 || row[0] !== "") ret.push(row);
            row = [];
        } else {
            val += c;
        }
    }
    if (val || row.length > 0) { row.push(val.trim()); ret.push(row); }
    return ret;
}

function processAndUploadCSV() {
    const fileInput = document.getElementById('csvFileInput');
    if (!fileInput.files.length) return alert("Select CSV File.");

    const btn = document.getElementById('btnUploadCsv');
    btn.innerText = "Reading File...";
    btn.disabled = true;

    const reader = new FileReader();
    reader.onload = function (e) {
        parsedMasterData = parseCSVData(e.target.result);
        if (parsedMasterData.length < 2) {
            alert("Empty CSV!");
            btn.innerText = "Upload & Sync to Sheet";
            btn.disabled = false;
            return;
        }
        masterSyncSummary = { added: 0, updated: 0, skipped: 0 };
        uploadCSVChunks(1);
    };
    reader.readAsText(fileInput.files[0]);
}

function uploadCSVChunks(startIndex) {
    const chunkSize = 200;
    const chunk = parsedMasterData.slice(startIndex, startIndex + chunkSize);
    const btn = document.getElementById('btnUploadCsv');

    if (chunk.length === 0) {
        showToast(`Sync Complete. Added: ${masterSyncSummary.added}, Updated: ${masterSyncSummary.updated}, Skipped: ${masterSyncSummary.skipped}`, "success");
        btn.innerText = "Upload & Sync to Sheet";
        btn.disabled = false;
        document.getElementById('csvFileInput').value = "";
        fetchMasterData();
        return;
    }

    btn.innerText = `Syncing... ${Math.min(100, Math.round((startIndex / parsedMasterData.length) * 100))}%`;
    const normalizedChunk = chunk.map(row => {
        const newRow = [...row];
        while (newRow.length < 21) newRow.push("");
        newRow[2] = ""; // Preserve Column C
        return newRow.slice(0, 21);
    });

    apiPost("syncProductMaster", { items: normalizedChunk })
        .then(data => {
            if (data.success) {
                masterSyncSummary.added += Number(data.added || 0);
                masterSyncSummary.updated += Number(data.updated || 0);
                masterSyncSummary.skipped += Number(data.skipped || 0);
                uploadCSVChunks(startIndex + chunkSize);
            } else {
                showToast("Error: " + data.message, "error");
                btn.innerText = "Upload & Sync to Sheet";
                btn.disabled = false;
            }
        })
        .catch(() => uploadCSVChunks(startIndex + chunkSize));
}
