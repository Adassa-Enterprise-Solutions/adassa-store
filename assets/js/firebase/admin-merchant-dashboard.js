/**
 * ADASSA STORE
 * Administrator Merchant Dashboard
 *
 * All administrative reads and writes use callable Cloud Functions.
 * No direct browser access to merchant, application, or audit collections.
 */

import { app, auth } from "./firebase.js";

import {
    onAuthStateChanged,
    signOut,
    getIdTokenResult
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
    getFunctions,
    connectFunctionsEmulator,
    httpsCallable
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-functions.js";


const functions = getFunctions(app, "us-east1");

if (["localhost", "127.0.0.1"].includes(window.location.hostname)) {
    connectFunctionsEmulator(functions, "127.0.0.1", 5001);
}

const call = {
    listApplications: httpsCallable(functions, "listMerchantApplications"),
    reviewApplication: httpsCallable(functions, "reviewMerchantApplication"),
    listMerchants: httpsCallable(functions, "listMerchants"),
    updateMerchant: httpsCallable(functions, "updateMerchantStatus"),
    listAudit: httpsCallable(functions, "listAdminAuditLogs")
};


const $ = id => document.getElementById(id);

const elements = {
    status: $("adminStatus"),
    loading: $("adminLoading"),
    signedOut: $("adminSignedOut"),
    accessDenied: $("adminAccessDenied"),
    dashboard: $("adminDashboard"),
    accountEmail: $("adminAccountEmail"),

    signOut: $("adminSignOut"),
    deniedSignOut: $("adminAccessDeniedSignOut"),

    tabs: [...document.querySelectorAll("[data-admin-tab]")],

    applications: {
        section: $("adminApplications"),
        filter: $("applicationStatusFilter"),
        list: $("applicationList"),
        previous: $("applicationPrevious"),
        next: $("applicationNext"),
        pageInfo: $("applicationPageInfo"),
        detail: $("applicationDetail"),
        detailContent: $("applicationDetailContent"),
        closeDetail: $("closeApplicationDetail"),
        reviewActions: $("applicationReviewActions"),
        rejectionReason: $("applicationRejectionReason"),
        approve: $("approveApplication"),
        reject: $("rejectApplication")
    },

    merchants: {
        section: $("adminMerchants"),
        filter: $("merchantStatusFilter"),
        list: $("merchantList"),
        previous: $("merchantPrevious"),
        next: $("merchantNext"),
        pageInfo: $("merchantPageInfo"),
        detail: $("merchantDetail"),
        detailContent: $("merchantDetailContent"),
        closeDetail: $("closeMerchantDetail"),
        statusActions: $("merchantStatusActions"),
        reason: $("merchantStatusReason"),
        suspend: $("suspendMerchant"),
        reactivate: $("reactivateMerchant")
    },

    audit: {
        section: $("adminAudit"),
        action: $("auditActionFilter"),
        targetType: $("auditTargetTypeFilter"),
        targetId: $("auditTargetIdFilter"),
        apply: $("applyAuditFilters"),
        clear: $("clearAuditFilters"),
        list: $("auditList"),
        previous: $("auditPrevious"),
        next: $("auditNext"),
        pageInfo: $("auditPageInfo")
    }
};


const state = {
    user: null,
    activeTab: "applications",
    busy: false,

    applications: {
        status: "pending",
        pages: [],
        pageIndex: 0,
        records: new Map(),
        selected: null
    },

    merchants: {
        status: "active",
        pages: [],
        pageIndex: 0,
        records: new Map(),
        selected: null
    },

    audit: {
        filters: {},
        pages: [],
        pageIndex: 0
    }
};


function showStatus(message, type = "info") {
    elements.status.textContent = message;
    elements.status.dataset.state = type;
    elements.status.hidden = false;
}


function clearStatus() {
    elements.status.textContent = "";
    elements.status.hidden = true;
}


const disabledStatesBeforeBusy = new Map();


function setBusy(busy) {
    if (busy) {
        if (state.busy) {
            return;
        }

        state.busy = true;
        disabledStatesBeforeBusy.clear();

        document.querySelectorAll(
            "#adminDashboard button, #adminDashboard select, " +
            "#adminDashboard input, #adminDashboard textarea"
        ).forEach(control => {
            disabledStatesBeforeBusy.set(control, control.disabled);
            control.disabled = true;
        });
    } else {
        state.busy = false;

        for (const [control, wasDisabled] of disabledStatesBeforeBusy) {
            control.disabled = wasDisabled;
        }

        disabledStatesBeforeBusy.clear();
    }

    updatePaginationControls();
}


function updatePaginationControls() {
    const sections = [
        [state.applications, elements.applications],
        [state.merchants, elements.merchants],
        [state.audit, elements.audit]
    ];

    for (const [sectionState, controls] of sections) {
        controls.previous.disabled =
            state.busy || sectionState.pageIndex === 0;

        controls.next.disabled =
            state.busy ||
            !sectionState.pages[sectionState.pageIndex]?.hasMore;
    }
}


function makeElement(tag, className, value) {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (value !== undefined && value !== null) {
        element.textContent = String(value);
    }

    return element;
}


function addField(container, label, value) {
    const wrapper = makeElement("div", "admin-detail-field");
    wrapper.appendChild(makeElement("strong", "", label));
    wrapper.appendChild(makeElement("span", "", value || "—"));
    container.appendChild(wrapper);
}


function formatTimestamp(timestamp) {
    if (!timestamp || typeof timestamp.seconds !== "number") {
        return "—";
    }

    const date = new Date(
        timestamp.seconds * 1000 +
        (timestamp.nanoseconds || 0) / 1000000
    );

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(date);
}


function formatStatus(value) {
    return String(value || "")
        .replaceAll("_", " ")
        .replace(/\b\w/g, character => character.toUpperCase());
}


function setListMessage(container, message) {
    container.replaceChildren(
        makeElement("p", "admin-empty-message", message)
    );
}


function makeRecordButton(title, subtitle, status, onClick) {
    const button = makeElement("button", "admin-record-item");
    button.type = "button";

    const content = makeElement("span", "admin-record-main");
    content.appendChild(makeElement("strong", "admin-record-title", title));
    content.appendChild(makeElement("span", "admin-record-subtitle", subtitle));

    const badge = makeElement(
        "span",
        `admin-record-status status-${String(status || "").toLowerCase()}`,
        formatStatus(status)
    );

    button.append(content, badge);
    button.addEventListener("click", onClick);

    return button;
}


function getErrorMessage(error) {
    const code = error?.code || "";

    switch (code) {
        case "functions/unauthenticated":
            return "Your session has expired. Please sign in again.";

        case "functions/permission-denied":
            return "Your account is not authorized to perform this operation.";

        case "functions/invalid-argument":
            return error.message || "Some of the supplied information is invalid.";

        case "functions/not-found":
            return "The requested record could not be found.";

        case "functions/failed-precondition":
            return error.message || "The record cannot be changed in its current state.";

        case "functions/resource-exhausted":
            return "The service is temporarily busy. Please try again shortly.";

        case "functions/unavailable":
            return "The service is temporarily unavailable. Please try again.";

        default:
            return error?.message || "The operation could not be completed.";
    }
}


async function runOperation(operation, successMessage) {
    if (state.busy) {
        return null;
    }

    clearStatus();
    setBusy(true);

    try {
        const result = await operation();

        if (successMessage) {
            showStatus(successMessage, "success");
        }

        return result?.data ?? result;
    } catch (error) {
        console.error("Administrator operation failed:", error);
        showStatus(getErrorMessage(error), "error");
        return null;
    } finally {
        setBusy(false);
    }
}


/* ------------------------------------------------------------------
   Authentication and authorization
   ------------------------------------------------------------------ */

function showAuthenticationView(view) {
    elements.loading.hidden = view !== "loading";
    elements.signedOut.hidden = view !== "signedOut";
    elements.accessDenied.hidden = view !== "denied";
    elements.dashboard.hidden = view !== "dashboard";
}


async function verifyAdministrator(user) {
    state.user = user;

    if (!user) {
        showAuthenticationView("signedOut");
        return;
    }

    showAuthenticationView("loading");

    try {
        const tokenResult = await getIdTokenResult(user, true);

        if (auth.currentUser?.uid !== user.uid) {
            return;
        }

        if (tokenResult.claims.admin !== true) {
            showAuthenticationView("denied");
            return;
        }

        elements.accountEmail.textContent = user.email || user.uid;
        showAuthenticationView("dashboard");

        await loadApplications(true);
    } catch (error) {
        console.error("Administrator authentication check failed:", error);
        showAuthenticationView("denied");
        showStatus(
            "Administrator access could not be verified. Please sign in again.",
            "error"
        );
    }
}


async function handleSignOut() {
    try {
        await signOut(auth);
        window.location.href = "/account/";
    } catch (error) {
        showStatus(getErrorMessage(error), "error");
    }
}


onAuthStateChanged(auth, user => {
    verifyAdministrator(user);
});

elements.signOut.addEventListener("click", handleSignOut);
elements.deniedSignOut.addEventListener("click", handleSignOut);


/* ------------------------------------------------------------------
   Dashboard navigation
   ------------------------------------------------------------------ */

function activateTab(tabName) {
    state.activeTab = tabName;

    for (const button of elements.tabs) {
        const active = button.dataset.adminTab === tabName;
        button.classList.toggle("active", active);
        button.setAttribute("aria-selected", String(active));
    }

    elements.applications.section.hidden = tabName !== "applications";
    elements.merchants.section.hidden = tabName !== "merchants";
    elements.audit.section.hidden = tabName !== "audit";

    if (tabName === "merchants" && !state.merchants.pages.length) {
        loadMerchants(true);
    }

    if (tabName === "audit" && !state.audit.pages.length) {
        loadAudit(true);
    }
}


elements.tabs.forEach(button => {
    button.addEventListener("click", () => {
        activateTab(button.dataset.adminTab);
    });
});


/* ------------------------------------------------------------------
   Shared cursor pagination
   ------------------------------------------------------------------ */

function resetPages(sectionState) {
    sectionState.pages = [];
    sectionState.pageIndex = 0;
}


function currentPage(sectionState) {
    return sectionState.pages[sectionState.pageIndex] || null;
}


function updatePageInfo(sectionState, controls) {
    controls.pageInfo.textContent = `Page ${sectionState.pageIndex + 1}`;
    updatePaginationControls();
}


async function changePage(sectionState, controls, loader, direction) {
    if (state.busy) {
        return;
    }

    const previousIndex = sectionState.pageIndex;
    const targetIndex = previousIndex + direction;

    if (targetIndex < 0) {
        return;
    }

    if (targetIndex < sectionState.pages.length) {
        sectionState.pageIndex = targetIndex;

        const loaded = await loader(false);

        if (!loaded) {
            sectionState.pageIndex = previousIndex;
            updatePaginationControls();
        }

        return;
    }

    const page = currentPage(sectionState);

    if (!page?.hasMore || !page.nextPageToken) {
        return;
    }

    sectionState.pageIndex = targetIndex;
    sectionState.pages.push({
        token: page.nextPageToken,
        nextPageToken: null,
        hasMore: false
    });

    const loaded = await loader(false);

    if (!loaded) {
        sectionState.pages.splice(targetIndex);
        sectionState.pageIndex = previousIndex;
        updatePaginationControls();
    }
}


/* ------------------------------------------------------------------
   Application management
   ------------------------------------------------------------------ */

function renderApplications(applications) {
    const controls = elements.applications;
    controls.list.replaceChildren();
    state.applications.records.clear();

    if (!applications.length) {
        setListMessage(controls.list, "No applications found for this status.");
        return;
    }

    for (const application of applications) {
        state.applications.records.set(
            application.applicationId,
            application
        );

        const button = makeRecordButton(
            application.businessName,
            `${application.contactName || "—"} · ${application.contactEmail || "—"}`,
            application.status,
            () => showApplicationDetail(application.applicationId)
        );

        controls.list.appendChild(button);
    }
}


async function loadApplications(reset = false) {
    const sectionState = state.applications;
    const controls = elements.applications;

    if (reset) {
        resetPages(sectionState);
    }

    const page = currentPage(sectionState);
    const pageIndex = sectionState.pageIndex;

    setListMessage(controls.list, "Loading applications...");

    const result = await runOperation(
        () => call.listApplications({
            status: sectionState.status,
            pageSize: 20,
            ...(page?.token ? {pageToken: page.token} : {})
        })
    );

    if (!result) {
        setListMessage(controls.list, "Applications could not be loaded.");
        return false;
    }

    sectionState.pages[pageIndex] = {
        token: page?.token || null,
        nextPageToken: result.nextPageToken || null,
        hasMore: result.hasMore === true
    };

    renderApplications(result.applications || []);
    updatePageInfo(sectionState, controls);
    return true;
}


function showApplicationDetail(applicationId) {
    const application = state.applications.records.get(applicationId);

    if (!application) {
        return;
    }

    state.applications.selected = applicationId;

    const controls = elements.applications;
    const content = controls.detailContent;
    content.replaceChildren();

    addField(content, "Application ID", application.applicationId);
    addField(content, "Applicant UID", application.applicantUid);
    addField(content, "Business name", application.businessName);
    addField(content, "Trading name", application.tradingName);
    addField(content, "Business type", application.businessType);
    addField(content, "Contact name", application.contactName);
    addField(content, "Contact email", application.contactEmail);
    addField(content, "Contact phone", application.contactPhone);
    addField(content, "Country", application.country);
    addField(content, "Parish / State / Province", application.parish);
    addField(content, "Business address", application.businessAddress);
    addField(content, "Status", application.status);
    addField(content, "Submitted", formatTimestamp(application.submittedAt));
    addField(content, "Reviewed", formatTimestamp(application.reviewedAt));
    addField(content, "Reviewed by", application.reviewedBy);
    addField(content, "Rejection reason", application.rejectionReason);

    const description = makeElement("div", "admin-detail-description");
    description.appendChild(makeElement("strong", "", "Business description"));
    description.appendChild(makeElement("p", "", application.businessDescription || "—"));
    content.appendChild(description);

    const pending = application.status === "pending";
    controls.reviewActions.hidden = !pending;
    controls.rejectionReason.value = "";

    controls.detail.hidden = false;
    controls.detail.scrollIntoView({ behavior: "smooth", block: "start" });
}


elements.applications.closeDetail.addEventListener("click", () => {
    elements.applications.detail.hidden = true;
    state.applications.selected = null;
});


async function reviewSelectedApplication(decision) {
    const applicationId = state.applications.selected;

    if (!applicationId) {
        return;
    }

    const rejectionReason = elements.applications.rejectionReason.value.trim();

    if (decision === "reject" && !rejectionReason) {
        showStatus("A rejection reason is required.", "error");
        elements.applications.rejectionReason.focus();
        return;
    }

    if (!window.confirm(
        decision === "approve"
            ? "Approve this merchant application?"
            : "Reject this merchant application?"
    )) {
        return;
    }

    const payload = { applicationId, decision };

    if (decision === "reject") {
        payload.rejectionReason = rejectionReason;
    }

    const result = await runOperation(
        () => call.reviewApplication(payload),
        decision === "approve"
            ? "The merchant application was approved."
            : "The merchant application was rejected."
    );

    if (!result) {
        return;
    }

    elements.applications.detail.hidden = true;
    state.applications.selected = null;

    await loadApplications(true);
}


elements.applications.approve.addEventListener("click", () => {
    reviewSelectedApplication("approve");
});

elements.applications.reject.addEventListener("click", () => {
    reviewSelectedApplication("reject");
});


elements.applications.filter.addEventListener("change", async event => {
    state.applications.status = event.target.value;
    elements.applications.detail.hidden = true;
    state.applications.selected = null;
    await loadApplications(true);
});


elements.applications.previous.addEventListener("click", () => {
    changePage(
        state.applications,
        elements.applications,
        loadApplications,
        -1
    );
});

elements.applications.next.addEventListener("click", () => {
    changePage(
        state.applications,
        elements.applications,
        loadApplications,
        1
    );
});


/* ------------------------------------------------------------------
   Merchant account management
   ------------------------------------------------------------------ */

function renderMerchants(merchants) {
    const controls = elements.merchants;
    controls.list.replaceChildren();
    state.merchants.records.clear();

    if (!merchants.length) {
        setListMessage(controls.list, "No merchant accounts found for this status.");
        return;
    }

    for (const merchant of merchants) {
        state.merchants.records.set(merchant.merchantId, merchant);

        const button = makeRecordButton(
            merchant.businessName,
            `${merchant.contactName || "—"} · ${merchant.contactEmail || "—"}`,
            merchant.status,
            () => showMerchantDetail(merchant.merchantId)
        );

        controls.list.appendChild(button);
    }
}


async function loadMerchants(reset = false) {
    const sectionState = state.merchants;
    const controls = elements.merchants;

    if (reset) {
        resetPages(sectionState);
    }

    const page = currentPage(sectionState);
    const pageIndex = sectionState.pageIndex;

    setListMessage(controls.list, "Loading merchant accounts...");

    const result = await runOperation(
        () => call.listMerchants({
            status: sectionState.status,
            pageSize: 20,
            ...(page?.token ? {pageToken: page.token} : {})
        })
    );

    if (!result) {
        setListMessage(controls.list, "Merchant accounts could not be loaded.");
        return false;
    }

    sectionState.pages[pageIndex] = {
        token: page?.token || null,
        nextPageToken: result.nextPageToken || null,
        hasMore: result.hasMore === true
    };

    renderMerchants(result.merchants || []);
    updatePageInfo(sectionState, controls);
    return true;
}


function showMerchantDetail(merchantId) {
    const merchant = state.merchants.records.get(merchantId);

    if (!merchant) {
        return;
    }

    state.merchants.selected = merchantId;

    const controls = elements.merchants;
    const content = controls.detailContent;
    content.replaceChildren();

    addField(content, "Merchant ID", merchant.merchantId);
    addField(content, "Owner UID", merchant.ownerUid);
    addField(content, "Business name", merchant.businessName);
    addField(content, "Trading name", merchant.tradingName);
    addField(content, "Business type", merchant.businessType);
    addField(content, "Contact name", merchant.contactName);
    addField(content, "Contact email", merchant.contactEmail);
    addField(content, "Contact phone", merchant.contactPhone);
    addField(content, "Country", merchant.country);
    addField(content, "Parish / State / Province", merchant.parish);
    addField(content, "Business address", merchant.businessAddress);
    addField(content, "Status", merchant.status);
    addField(content, "Approved by", merchant.approvedBy);
    addField(content, "Approved", formatTimestamp(merchant.approvedAt));
    addField(content, "Created", formatTimestamp(merchant.createdAt));
    addField(content, "Updated", formatTimestamp(merchant.updatedAt));

    const description = makeElement("div", "admin-detail-description");
    description.appendChild(makeElement("strong", "", "Business description"));
    description.appendChild(makeElement("p", "", merchant.businessDescription || "—"));
    content.appendChild(description);

    const active = merchant.status === "active";
    controls.suspend.hidden = !active;
    controls.reactivate.hidden = active;
    controls.reason.value = "";

    controls.statusActions.hidden = false;
    controls.detail.hidden = false;
    controls.detail.scrollIntoView({ behavior: "smooth", block: "start" });
}


elements.merchants.closeDetail.addEventListener("click", () => {
    elements.merchants.detail.hidden = true;
    state.merchants.selected = null;
});


async function changeMerchantStatus(status) {
    const merchantId = state.merchants.selected;
    const reason = elements.merchants.reason.value.trim();

    if (!merchantId) {
        return;
    }

    if (!reason) {
        showStatus("A reason is required for this status change.", "error");
        elements.merchants.reason.focus();
        return;
    }

    const action = status === "suspended" ? "suspend" : "reactivate";

    if (!window.confirm(`Are you sure you want to ${action} this merchant?`)) {
        return;
    }

    const result = await runOperation(
        () => call.updateMerchant({ merchantId, status, reason }),
        status === "suspended"
            ? "The merchant account was suspended."
            : "The merchant account was reactivated."
    );

    if (!result) {
        return;
    }

    elements.merchants.detail.hidden = true;
    state.merchants.selected = null;

    await loadMerchants(true);
}


elements.merchants.suspend.addEventListener("click", () => {
    changeMerchantStatus("suspended");
});

elements.merchants.reactivate.addEventListener("click", () => {
    changeMerchantStatus("active");
});


elements.merchants.filter.addEventListener("change", async event => {
    state.merchants.status = event.target.value;
    elements.merchants.detail.hidden = true;
    state.merchants.selected = null;
    await loadMerchants(true);
});


elements.merchants.previous.addEventListener("click", () => {
    changePage(
        state.merchants,
        elements.merchants,
        loadMerchants,
        -1
    );
});

elements.merchants.next.addEventListener("click", () => {
    changePage(
        state.merchants,
        elements.merchants,
        loadMerchants,
        1
    );
});


/* ------------------------------------------------------------------
   Administrative audit history
   ------------------------------------------------------------------ */

function renderAuditLogs(logs) {
    const controls = elements.audit;
    controls.list.replaceChildren();

    if (!logs.length) {
        setListMessage(controls.list, "No audit records found.");
        return;
    }

    for (const log of logs) {
        const article = makeElement("article", "admin-audit-record");

        const heading = makeElement("div", "admin-audit-heading");
        heading.appendChild(
            makeElement("strong", "", formatStatus(log.action))
        );
        heading.appendChild(
            makeElement("span", "admin-audit-date", formatTimestamp(log.createdAt))
        );

        article.appendChild(heading);

        const details = makeElement("div", "admin-audit-details");
        addField(details, "Target type", log.targetType);
        addField(details, "Target ID", log.targetId);
        addField(details, "Actor UID", log.actorUid);
        addField(details, "Previous status", log.previousStatus);
        addField(details, "New status", log.newStatus);
        addField(details, "Reason", log.reason);

        article.appendChild(details);
        controls.list.appendChild(article);
    }
}


function collectAuditFilters() {
    const values = [
        ["action", elements.audit.action.value],
        ["targetType", elements.audit.targetType.value],
        ["targetId", elements.audit.targetId.value.trim()]
    ].filter(([, value]) => value);

    if (values.length > 1) {
        showStatus(
            "Please use only one audit filter at a time. Clear the other filters before applying.",
            "error"
        );
        return null;
    }

    return Object.fromEntries(values);
}


async function loadAudit(reset = false) {
    const sectionState = state.audit;
    const controls = elements.audit;

    if (reset) {
        resetPages(sectionState);
    }

    const page = currentPage(sectionState);
    const pageIndex = sectionState.pageIndex;

    setListMessage(controls.list, "Loading audit history...");

    const result = await runOperation(
        () => call.listAudit({
            ...sectionState.filters,
            pageSize: 20,
            ...(page?.token ? {pageToken: page.token} : {})
        })
    );

    if (!result) {
        setListMessage(controls.list, "Audit history could not be loaded.");
        return false;
    }

    sectionState.pages[pageIndex] = {
        token: page?.token || null,
        nextPageToken: result.nextPageToken || null,
        hasMore: result.hasMore === true
    };

    renderAuditLogs(result.auditLogs || []);
    updatePageInfo(sectionState, controls);
    return true;
}


elements.audit.apply.addEventListener("click", async () => {
    const filters = collectAuditFilters();

    if (!filters) {
        return;
    }

    state.audit.filters = filters;
    await loadAudit(true);
});


elements.audit.clear.addEventListener("click", async () => {
    elements.audit.action.value = "";
    elements.audit.targetType.value = "";
    elements.audit.targetId.value = "";

    state.audit.filters = {};
    await loadAudit(true);
});


elements.audit.previous.addEventListener("click", () => {
    changePage(
        state.audit,
        elements.audit,
        loadAudit,
        -1
    );
});

elements.audit.next.addEventListener("click", () => {
    changePage(
        state.audit,
        elements.audit,
        loadAudit,
        1
    );
});


/* ------------------------------------------------------------------
   Initial interface state
   ------------------------------------------------------------------ */

showAuthenticationView("loading");
updatePaginationControls();
