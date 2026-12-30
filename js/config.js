/**
 * =========================================================================
 * CareSync ERP - Global Configuration, Shared State & Static Masters
 * =========================================================================
 */

const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzm5uU7min4U-Dpc4wktY8Fkkl9OJoPA18N5jmjYNY11VvWiXvwX5AVpsZEYdxexKji/exec';

// Session & User State (var ensures both direct & window.* access work cleanly)
var loggedInUnit = "";
var currentRole = "";
var loggedInName = "";
var loggedInPasskey = "";
var loggedInUserId = "";
var lastVerifiedUser = "";

// Shared Master & Runtime Data
var globalMedicines = [];
var globalMedDetails = [];
var globalBatches = [];
var globalDoctors = [];
var globalPatients = [];
var globalVendors = [];
var globalVendorDetails = [];
var globalAvailableBeds = [];

var allIndents = [];
var allUsersList = [];
var globalAdminIndents = [];
var globalIndentHistory = [];
var lastSearchedMedicines = [];

var currentSelectedIndent = null;
var currentSelectedIndentData = null;
var currentModalIndentData = null;
var currentHistoryIndent = null;
var currentSelectedMed = null;
var currentTransferUhid = "";
var tempPharmaWard = "";

var p_currentFocus = -1;
var grn_currentFocus = -1;
var notifiedIndents = new Set();

// Petty Cash Expense Categories Master
const expenseCategories = {
    "Staff Welfare": ["Tea & Coffee", "Snacks / Meals", "Staff Advance", "Staff Medical / First Aid", "Other Welfare"],
    "Office Operations": ["Stationery & Pens", "Printing & Xerox", "Courier & Postage", "Internet / Phone Bill", "Pooja & Festival Expenses"],
    "Facility & Maintenance": ["Cleaning Supplies", "Plumbing / Electrical Repairs", "Hardware / Tools", "Pest Control", "Garbage Disposal"],
    "Logistics & Travel": ["Auto / Cab Fare", "Fuel / Petrol", "Freight / Hamali (Loading)", "Parking Toll"],
    "Miscellaneous": ["General Petty Cash", "Bank Charges / Commission", "Other"]
};

// IPD Service Rate Master
const dummyServiceMaster = {
    "ICU SERVICES": [
        { name: "IPD REGISTRATION CHARGES", rate: 500 },
        { name: "Room Rent", rate: 2750 },
        { name: "NURSING CHARGES", rate: 300 },
        { name: "RMO CHARGES", rate: 400 },
        { name: "INTENSIVIST CHARGE", rate: 1000 },
        { name: "CONSULTANT CHARGES", rate: 800 }
    ],
    "GENERAL WARD CHARGES": [
        { name: "Room Rent", rate: 1000 },
        { name: "NURSING CHARGES", rate: 200 },
        { name: "RMO CHARGES", rate: 300 },
        { name: "CONSULTANT CHARGES", rate: 500 }
    ],
    "PATHOLOGY CHARGES": [
        { name: "CBC (COMPLETE BLOOD COUNT)", rate: 180 },
        { name: "KIDNEY FUNCTION TEST", rate: 450 },
        { name: "ELECTROLYTES", rate: 200 }
    ],
    "ECG CHARGES": [
        { name: "ECG CHARGES", rate: 150 }
    ],
    "MINOR PROCEDURE CHARGES": [
        { name: "GLUCOMETER SUGAR CHECK", rate: 10 },
        { name: "DRESSING CHARGES", rate: 150 }
    ],
    "OTHER CHARGES": [
        { name: "DIET CHARGES", rate: 200 },
        { name: "BIOMEDICAL WASTE", rate: 50 }
    ]
};
