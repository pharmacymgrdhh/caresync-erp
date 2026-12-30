/**
 * =========================================================================
 * CareSync ERP - Central API Client & Master Data Loader
 * =========================================================================
 */

function apiGet(action, params = {}) {
    const query = new URLSearchParams({ action: action, t: String(Date.now()) });
    Object.keys(params).forEach(key => {
        if (params[key] !== undefined && params[key] !== null) {
            query.append(key, String(params[key]));
        }
    });
    return fetch(`${SCRIPT_URL}?${query.toString()}`).then(res => res.json());
}

function apiPost(action, payload = {}) {
    const bodyData = Object.assign(
        { action: action, authUserId: loggedInUserId || "" },
        payload
    );
    return fetch(SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(bodyData)
    }).then(res => res.json());
}

function fetchMasterData() {
    return apiGet("getDropdownData", { unit: loggedInUnit })
        .then(data => {
            if (data.doctors) globalDoctors = data.doctors;
            if (data.patients) globalPatients = [...new Set(data.patients)];

            const ws = document.getElementById('n_wardName');
            if (data.wards && ws) {
                ws.innerHTML = '<option value="">-- Select --</option>';
                const uW = new Set();
                data.wards.forEach(w => {
                    const wUnit = typeof w === 'object' ? w.unit : loggedInUnit;
                    const wName = typeof w === 'object' ? w.name : w;
                    if (wUnit === loggedInUnit && !uW.has(String(wName).trim())) {
                        uW.add(String(wName).trim());
                        ws.innerHTML += `<option value="${wName}">${wName}</option>`;
                    }
                });
            }

            if (data.medDetails) globalMedDetails = data.medDetails;
            if (data.batches) globalBatches = data.batches;
            if (data.medicines) globalMedicines = data.medicines;
            if (data.vendors) globalVendors = data.vendors;
            if (data.vendorDetails) globalVendorDetails = data.vendorDetails;

            const rackSelect = document.getElementById('auditRackSelect');
            if (rackSelect && globalMedDetails) {
                const uniqueRacks = new Set();
                globalMedDetails.forEach(m => {
                    if (m.rack && String(m.rack).trim() !== "") {
                        uniqueRacks.add(String(m.rack).trim());
                    }
                });
                rackSelect.innerHTML = '<option value="">-- Select Rack --</option>';
                Array.from(uniqueRacks).sort().forEach(r => {
                    rackSelect.innerHTML += `<option value="${r}">${r}</option>`;
                });
            }

            document.querySelectorAll('.loading-text').forEach(el => {
                el.style.display = 'none';
            });
            return data;
        })
        .catch(err => {
            console.error("Master data fetch error:", err);
        });
}
