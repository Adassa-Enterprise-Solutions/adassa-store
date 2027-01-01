"use strict";

const MAX_CUSTOM_CLAIMS_BYTES = 1000;

function validateUid(uid) {
    if (typeof uid !== "string" || uid.trim() !== uid ||
        uid.length < 1 || uid.length > 128) {
        throw new Error("A valid Firebase Authentication UID is required.");
    }
}

async function setAdminClaim({auth, uid, action}) {
    if (!auth || typeof auth.getUser !== "function" ||
        typeof auth.setCustomUserClaims !== "function") {
        throw new Error("A valid Firebase Admin Auth instance is required.");
    }

    validateUid(uid);

    if (action !== "grant" && action !== "revoke") {
        throw new Error('Action must be "grant" or "revoke".');
    }

    // Fetch the target account by its immutable Firebase UID.
    const user = await auth.getUser(uid);
    const existingClaims = user.customClaims || {};

    if (typeof existingClaims !== "object" || Array.isArray(existingClaims)) {
        throw new Error("The target account has invalid custom claims.");
    }

    // Preserve every unrelated custom claim.
    const updatedClaims = {...existingClaims};
    const previouslyAdmin = updatedClaims.admin === true;

    if (action === "grant") {
        updatedClaims.admin = true;
    } else {
        delete updatedClaims.admin;
    }

    const isAdmin = updatedClaims.admin === true;
    const changed = previouslyAdmin !== isAdmin;

    const claimsSize = Buffer.byteLength(
        JSON.stringify(updatedClaims),
        "utf8"
    );

    if (claimsSize > MAX_CUSTOM_CLAIMS_BYTES) {
        throw new Error(
            `Custom claims would exceed the ${MAX_CUSTOM_CLAIMS_BYTES}-byte limit.`
        );
    }

    if (changed) {
        await auth.setCustomUserClaims(uid, updatedClaims);
    }

    return {
        uid,
        action,
        changed,
        previousAdmin: previouslyAdmin,
        admin: isAdmin
    };
}

module.exports = {
    MAX_CUSTOM_CLAIMS_BYTES,
    setAdminClaim,
    validateUid
};
