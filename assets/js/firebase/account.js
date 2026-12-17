/**
 * ADASSA STORE
 * Firebase Account Management
 *
 * Authentication:
 * - Email/password registration
 * - Email verification
 * - Sign-in and sign-out
 * - Password reset
 */

import { auth } from "./firebase.js";

import {
    createUserWithEmailAndPassword,
    updateProfile,
    sendEmailVerification,
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    signOut,
    onAuthStateChanged,
    reload
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";


const elements = {
    status: document.getElementById("accountStatus"),

    signedOutView: document.getElementById("signedOutView"),
    signedInView: document.getElementById("signedInView"),

    signInPanel: document.getElementById("signInPanel"),
    registerPanel: document.getElementById("registerPanel"),
    resetPanel: document.getElementById("resetPanel"),

    signInForm: document.getElementById("signInForm"),
    registerForm: document.getElementById("registerForm"),
    resetForm: document.getElementById("resetForm"),

    signInEmail: document.getElementById("signInEmail"),
    signInPassword: document.getElementById("signInPassword"),

    registerName: document.getElementById("registerName"),
    registerEmail: document.getElementById("registerEmail"),
    registerPassword: document.getElementById("registerPassword"),
    confirmPassword: document.getElementById("confirmPassword"),

    resetEmail: document.getElementById("resetEmail"),

    accountName: document.getElementById("accountName"),
    accountEmail: document.getElementById("accountEmail"),

    verificationPanel: document.getElementById("verificationPanel"),
    verifiedPanel: document.getElementById("verifiedPanel"),

    showRegister: document.getElementById("showRegister"),
    showSignIn: document.getElementById("showSignIn"),
    showReset: document.getElementById("showReset"),
    backToSignIn: document.getElementById("backToSignIn"),

    signInButton: document.getElementById("signInButton"),
    registerButton: document.getElementById("registerButton"),
    resetButton: document.getElementById("resetButton"),

    resendVerification: document.getElementById("resendVerification"),
    refreshVerification: document.getElementById("refreshVerification"),
    signOutButton: document.getElementById("signOutButton")
};


let currentUser = null;


/**
 * Display a message to the user.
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
 * Prevent duplicate form submissions.
 */
function setBusy(button, busy, busyText, normalText) {
    button.disabled = busy;
    button.textContent = busy ? busyText : normalText;
}


/**
 * Switch between signed-out account panels.
 */
function showPanel(panel) {
    elements.signInPanel.hidden = panel !== "signin";
    elements.registerPanel.hidden = panel !== "register";
    elements.resetPanel.hidden = panel !== "reset";

    clearStatus();
}


function displayAccount(user) {
    currentUser = user;

    elements.signedOutView.hidden = true;
    elements.signedInView.hidden = false;

    elements.accountName.textContent =
        user.displayName || "ADASSA Store Customer";

    elements.accountEmail.textContent = user.email || "";

    elements.verificationPanel.hidden = user.emailVerified;
    elements.verifiedPanel.hidden = !user.emailVerified;

    if (user.emailVerified) {
        showStatus(
            "Your account is ready. Your email address is verified.",
            "success"
        );
    } else {
        showStatus(
            "Your account has been created, but your email address " +
            "must be verified before account-dependent features are available.",
            "info"
        );
    }
}


function displaySignedOut() {
    currentUser = null;

    elements.signedInView.hidden = true;
    elements.signedOutView.hidden = false;

    showPanel("signin");
}


/**
 * Convert Firebase errors into user-friendly messages.
 */
function getFriendlyError(error) {
    switch (error.code) {
        case "auth/invalid-email":
            return "Please enter a valid email address.";

        case "auth/weak-password":
            return "Your password does not meet the required security level.";

        case "auth/email-already-in-use":
            return "An account may already exist with this email address. " +
                   "Try signing in or resetting your password.";

        case "auth/invalid-credential":
        case "auth/wrong-password":
        case "auth/user-not-found":
            return "The email address or password is incorrect.";

        case "auth/too-many-requests":
            return "Too many attempts. Please wait before trying again.";

        case "auth/network-request-failed":
            return "A network error occurred. Please check your connection.";

        case "auth/operation-not-allowed":
            return "This sign-in method is not enabled in Firebase.";

        case "auth/unauthorized-domain":
            return "This website domain is not authorized for Firebase Authentication.";

        case "auth/user-disabled":
            return "This account has been disabled. Please contact support.";

        default:
            return "The request could not be completed. Please try again.";
    }
}


/**
 * Register a new account.
 */
elements.registerForm.addEventListener("submit", async event => {
    event.preventDefault();
    clearStatus();

    const name = elements.registerName.value.trim();
    const email = elements.registerEmail.value.trim();
    const password = elements.registerPassword.value;
    const confirmation = elements.confirmPassword.value;

    if (!name) {
        showStatus("Please enter your full name.", "error");
        return;
    }

    if (password !== confirmation) {
        showStatus("The passwords do not match.", "error");
        elements.confirmPassword.focus();
        return;
    }

    setBusy(
        elements.registerButton,
        true,
        "Creating account...",
        "Create Account"
    );

    try {
        const credential = await createUserWithEmailAndPassword(
            auth,
            email,
            password
        );

        await updateProfile(credential.user, {
            displayName: name
        });

        currentUser = credential.user;

        try {
            await sendEmailVerification(credential.user);

            displayAccount(credential.user);

            showStatus(
                "Your account was created successfully. " +
                "Please check your email for the verification link.",
                "success"
            );

        } catch (verificationError) {
            console.error(
                "Email verification delivery failed:",
                verificationError
            );

            displayAccount(credential.user);

            showStatus(
                "Your account was created, but the verification email " +
                "could not be sent. Please use Resend Verification Email.",
                "error"
            );
        }

        elements.registerForm.reset();

    } catch (error) {
        console.error("Account registration failed:", error);
        showStatus(getFriendlyError(error), "error");

    } finally {
        setBusy(
            elements.registerButton,
            false,
            "Creating account...",
            "Create Account"
        );
    }
});


/**
 * Sign in an existing user.
 */
elements.signInForm.addEventListener("submit", async event => {
    event.preventDefault();
    clearStatus();

    setBusy(
        elements.signInButton,
        true,
        "Signing in...",
        "Sign In"
    );

    try {
        const credential = await signInWithEmailAndPassword(
            auth,
            elements.signInEmail.value.trim(),
            elements.signInPassword.value
        );

        await reload(credential.user);

        displayAccount(credential.user);

        elements.signInForm.reset();

    } catch (error) {
        console.error("Sign-in failed:", error);
        showStatus(getFriendlyError(error), "error");

    } finally {
        setBusy(
            elements.signInButton,
            false,
            "Signing in...",
            "Sign In"
        );
    }
});


/**
 * Request a password-reset email.
 */
elements.resetForm.addEventListener("submit", async event => {
    event.preventDefault();
    clearStatus();

    setBusy(
        elements.resetButton,
        true,
        "Sending...",
        "Send Reset Link"
    );

    try {
        await sendPasswordResetEmail(
            auth,
            elements.resetEmail.value.trim()
        );

        showStatus(
            "If an account is associated with that address, " +
            "a password-reset email will be sent.",
            "success"
        );

        elements.resetForm.reset();

    } catch (error) {
        console.error("Password reset request failed:", error);
        showStatus(getFriendlyError(error), "error");

    } finally {
        setBusy(
            elements.resetButton,
            false,
            "Sending...",
            "Send Reset Link"
        );
    }
});


/**
 * Resend email verification.
 */
elements.resendVerification.addEventListener("click", async () => {
    if (!currentUser || currentUser.emailVerified) {
        return;
    }

    elements.resendVerification.disabled = true;

    try {
        await sendEmailVerification(currentUser);

        showStatus(
            "A new verification email has been requested. " +
            "Please check your inbox.",
            "success"
        );

    } catch (error) {
        console.error("Verification email request failed:", error);
        showStatus(getFriendlyError(error), "error");

    } finally {
        elements.resendVerification.disabled = false;
    }
});


/**
 * Refresh the user's verification status.
 */
elements.refreshVerification.addEventListener("click", async () => {
    if (!currentUser) {
        return;
    }

    elements.refreshVerification.disabled = true;

    try {
        await reload(currentUser);

        displayAccount(currentUser);

        if (!currentUser.emailVerified) {
            showStatus(
                "Firebase has not yet confirmed email verification. " +
                "Please open the verification link in your email, " +
                "then try again.",
                "info"
            );
        }

    } catch (error) {
        console.error("Verification status refresh failed:", error);
        showStatus(getFriendlyError(error), "error");

    } finally {
        elements.refreshVerification.disabled = false;
    }
});


/**
 * Sign out.
 */
elements.signOutButton.addEventListener("click", async () => {
    elements.signOutButton.disabled = true;

    try {
        await signOut(auth);
        showStatus("You have signed out successfully.", "success");

    } catch (error) {
        console.error("Sign-out failed:", error);
        showStatus(getFriendlyError(error), "error");

    } finally {
        elements.signOutButton.disabled = false;
    }
});


/**
 * Account navigation.
 */
elements.showRegister.addEventListener("click", () => {
    showPanel("register");
});

elements.showSignIn.addEventListener("click", () => {
    showPanel("signin");
});

elements.showReset.addEventListener("click", () => {
    elements.resetEmail.value = elements.signInEmail.value;
    showPanel("reset");
});

elements.backToSignIn.addEventListener("click", () => {
    showPanel("signin");
});


/**
 * Track Firebase authentication state.
 */
onAuthStateChanged(auth, async user => {
    if (!user) {
        displaySignedOut();
        return;
    }

    try {
        await reload(user);
        displayAccount(user);

    } catch (error) {
        console.error("Unable to refresh account state:", error);
        displayAccount(user);
        showStatus(
            "Your account status could not be refreshed. " +
            "Please check your connection.",
            "error"
        );
    }
});
