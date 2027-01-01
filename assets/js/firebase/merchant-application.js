/**
 * ADASSA STORE
 * Merchant Application Frontend
 *
 * Authentication: Firebase Authentication
 * Application history: Firestore (applicant-owned records only)
 * Application submission: Trusted Cloud Function
 */

import { auth, db, app } from "./firebase.js";

import {
    onAuthStateChanged,
    reload
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
    collection,
    getDocs,
    orderBy,
    query,
    where
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

import {
    getFunctions,
    connectFunctionsEmulator,
    httpsCallable
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-functions.js";


const elements = {
    status: document.getElementById("merchantStatus"),
    loading: document.getElementById("merchantLoading"),
    signedOut: document.getElementById("merchantSignedOut"),
    unverified: document.getElementById("merchantUnverified"),
    accountEmail: document.getElementById("merchantAccountEmail"),
    refreshVerification: document.getElementById(
        "merchantRefreshVerification"
    ),
    applicationArea: document.getElementById("merchantApplicationArea"),
    history: document.getElementById("merchantApplicationHistory"),
    applicationList: document.getElementById("merchantApplicationList"),
    approved: document.getElementById("merchantApproved"),
    formPanel: document.getElementById("merchantApplicationFormPanel"),
    form: document.getElementById("merchantApplicationForm"),
    submitButton: document.getElementById("merchantSubmitButton")
};


const IS_LOCAL_DEVELOPMENT = [
    "localhost",
    "127.0.0.1"
].includes(window.location.hostname);


const functions = getFunctions(app, "us-east1");

if (IS_LOCAL_DEVELOPMENT) {
    connectFunctionsEmulator(
        functions,
        "127.0.0.1",
        5001
    );

    console.info("Merchant application: Functions emulator enabled.");
}


const submitMerchantApplication = httpsCallable(
    functions,
    "submitMerchantApplication"
);


let currentUser = null;
let isSubmitting = false;
let isRefreshingVerification = false;


/**
 * Display a page status message.
 */
function showStatus(message, state = "info") {
    elements.status.textContent = message;
    elements.status.dataset.state = state;
    elements.status.hidden = false;
}


function clearStatus() {
    elements.status.textContent = "";
    elements.status.hidden = true;
}


/**
 * Hide all account-dependent page sections.
 */
function hideAccountSections() {
    elements.loading.hidden = true;
    elements.signedOut.hidden = true;
    elements.unverified.hidden = true;
    elements.applicationArea.hidden = true;
}


/**
 * Show a signed-out page.
 */
function displaySignedOut() {
    currentUser = null;

    hideAccountSections();
    elements.signedOut.hidden = false;

    clearStatus();
}


/**
 * Show an email-verification requirement.
 */
function displayUnverified(user) {
    hideAccountSections();

    elements.accountEmail.textContent = user.email || "";
    elements.unverified.hidden = false;

    showStatus(
        "Please verify your email address before applying.",
        "info"
    );
}


/**
 * Create an HTML element using safe text content.
 */
function createTextElement(tag, className, value) {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    element.textContent = value ?? "";

    return element;
}


/**
 * Format a Firestore timestamp returned as seconds/nanoseconds.
 */
function formatTimestamp(timestamp) {
    if (
        !timestamp ||
        !Number.isInteger(timestamp.seconds) ||
        !Number.isInteger(timestamp.nanoseconds)
    ) {
        return "Date unavailable";
    }

    const date = new Date(
        timestamp.seconds * 1000 +
        Math.floor(timestamp.nanoseconds / 1000000)
    );

    if (Number.isNaN(date.getTime())) {
        return "Date unavailable";
    }

    return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(date);
}


/**
 * Render one application history record.
 *
 * All user-controlled values are inserted through textContent.
 */
function renderApplication(application) {
    const item = document.createElement("article");
    item.className = "merchant-application-item";

    const heading = createTextElement(
        "h3",
        "merchant-application-title",
        application.businessName || "Merchant application"
    );

    const status = createTextElement(
        "p",
        `merchant-application-status status-${application.status}`,
        `Status: ${application.status || "unknown"}`
    );

    const submitted = createTextElement(
        "p",
        "merchant-application-date",
        `Submitted: ${formatTimestamp(application.submittedAt)}`
    );

    item.append(heading, status, submitted);

    if (application.reviewedAt) {
        item.append(
            createTextElement(
                "p",
                "merchant-application-date",
                `Reviewed: ${formatTimestamp(application.reviewedAt)}`
            )
        );
    }

    if (
        application.status === "rejected" &&
        application.rejectionReason
    ) {
        const reason = document.createElement("p");
        reason.className = "merchant-application-reason";

        reason.append(
            createTextElement(
                "strong",
                "",
                "Reason provided: "
            ),
            document.createTextNode(application.rejectionReason)
        );

        item.append(reason);
    }

    return item;
}


/**
 * Retrieve only the current applicant's application history.
 *
 * The applicantUid constraint is mandatory under Firestore rules.
 */
async function loadApplicationHistory(user) {
    const applicationsQuery = query(
        collection(db, "merchantApplications"),
        where("applicantUid", "==", user.uid),
        orderBy("submittedAt", "desc")
    );

    const snapshot = await getDocs(applicationsQuery);

    const applications = snapshot.docs.map(document => ({
        applicationId: document.id,
        ...document.data()
    }));

    elements.applicationList.replaceChildren();

    for (const application of applications) {
        elements.applicationList.append(
            renderApplication(application)
        );
    }

    elements.history.hidden = applications.length === 0;

    const hasPending = applications.some(
        application => application.status === "pending"
    );

    const hasApproved = applications.some(
        application => application.status === "approved"
    );

    elements.approved.hidden = !hasApproved;

    // Never offer a second application while one is pending,
    // or after the applicant has been approved.
    elements.formPanel.hidden = hasPending || hasApproved;

    if (hasPending) {
        showStatus(
            "Your application has been received and is awaiting review.",
            "info"
        );
    } else if (hasApproved) {
        showStatus(
            "Your merchant application has been approved.",
            "success"
        );
    } else if (
        applications.some(application => application.status === "rejected")
    ) {
        showStatus(
            "Your previous application was not approved. " +
            "You may submit a new application.",
            "info"
        );
    } else {
        clearStatus();
    }
}


/**
 * Friendly messages for common Firebase errors.
 */
function getFriendlyError(error) {
    switch (error?.code) {
        case "functions/unauthenticated":
        case "unauthenticated":
            return "Your session has expired. Please sign in again.";

        case "functions/permission-denied":
        case "permission-denied":
            return "You are not authorized to perform this operation.";

        case "functions/invalid-argument":
        case "invalid-argument":
            return "Please check the application information and try again.";

        case "functions/already-exists":
        case "already-exists":
            return "You already have an application awaiting review.";

        case "functions/failed-precondition":
        case "failed-precondition":
            return "Your application could not be processed because " +
                   "the existing application records require attention. " +
                   "Please contact support.";

        case "functions/unavailable":
        case "functions/deadline-exceeded":
            return "The service is temporarily unavailable. Please try again.";

        default:
            return "The request could not be completed. Please try again.";
    }
}


/**
 * Load the signed-in applicant's page.
 */
async function displayVerifiedApplicant(user) {
    currentUser = user;

    hideAccountSections();
    clearStatus();

    elements.applicationArea.hidden = false;

    // Supply sensible defaults without overwriting user-entered values.
    if (!elements.form.elements.contactEmail.value && user.email) {
        elements.form.elements.contactEmail.value = user.email;
    }

    if (
        !elements.form.elements.contactName.value &&
        user.displayName
    ) {
        elements.form.elements.contactName.value = user.displayName;
    }

    try {
        await loadApplicationHistory(user);

    } catch (error) {
        console.error(
            "Merchant application history could not be loaded:",
            error
        );

        elements.history.hidden = true;
        elements.formPanel.hidden = true;
        elements.approved.hidden = true;

        showStatus(
            "Your application history could not be retrieved. " +
            "Please refresh the page or contact support. " +
            "The application form is temporarily unavailable.",
            "error"
        );
    }
}


/**
 * Refresh the user's email-verification status.
 */
elements.refreshVerification.addEventListener("click", async () => {
    if (!currentUser || isRefreshingVerification) {
        return;
    }

    isRefreshingVerification = true;
    elements.refreshVerification.disabled = true;

    try {
        await reload(currentUser);

        if (!currentUser.emailVerified) {
            showStatus(
                "Firebase has not yet confirmed email verification. " +
                "Please open the verification link and try again.",
                "info"
            );

            return;
        }

        await displayVerifiedApplicant(currentUser);

    } catch (error) {
        console.error(
            "Merchant email verification refresh failed:",
            error
        );

        showStatus(getFriendlyError(error), "error");

    } finally {
        isRefreshingVerification = false;
        elements.refreshVerification.disabled = false;
    }
});


/**
 * Submit a merchant application through the trusted Cloud Function.
 */
elements.form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!currentUser || !currentUser.emailVerified || isSubmitting) {
        return;
    }

    if (!elements.form.reportValidity()) {
        return;
    }

    const formData = new FormData(elements.form);
    const applicationData = {};

    const allowedFields = [
        "businessName",
        "tradingName",
        "businessType",
        "contactName",
        "contactEmail",
        "contactPhone",
        "country",
        "parish",
        "businessAddress",
        "businessDescription"
    ];

    for (const field of allowedFields) {
        applicationData[field] = String(
            formData.get(field) ?? ""
        ).trim();
    }

    isSubmitting = true;
    elements.submitButton.disabled = true;
    elements.submitButton.textContent = "Submitting...";

    clearStatus();

    try {
        const result = await submitMerchantApplication(applicationData);

        if (
            result.data?.status !== "pending" ||
            typeof result.data?.applicationId !== "string"
        ) {
            throw new Error("Unexpected application submission response.");
        }

        elements.form.reset();

        // Restore the country default and applicant contact details.
        elements.form.elements.country.value = "Jamaica";

        if (currentUser.email) {
            elements.form.elements.contactEmail.value = currentUser.email;
        }

        if (currentUser.displayName) {
            elements.form.elements.contactName.value =
                currentUser.displayName;
        }

        showStatus(
            "Your merchant application was submitted successfully. " +
            "It is now awaiting review.",
            "success"
        );

        await loadApplicationHistory(currentUser);

    } catch (error) {
        console.error("Merchant application submission failed:", error);

        showStatus(getFriendlyError(error), "error");

    } finally {
        isSubmitting = false;
        elements.submitButton.disabled = false;
        elements.submitButton.textContent = "Submit Application";
    }
});


/**
 * Monitor Firebase Authentication.
 */
onAuthStateChanged(auth, async user => {
    if (!user) {
        displaySignedOut();
        return;
    }

    currentUser = user;

    hideAccountSections();
    elements.loading.hidden = false;
    clearStatus();

    try {
        await reload(user);

        if (!user.emailVerified) {
            displayUnverified(user);
            return;
        }

        await displayVerifiedApplicant(user);

    } catch (error) {
        console.error(
            "Merchant applicant account initialization failed:",
            error
        );

        hideAccountSections();

        showStatus(
            "Your account could not be verified with Firebase. " +
            "Please check your connection and refresh the page.",
            "error"
        );
    }
});
