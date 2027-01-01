import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
    after,
    before,
    beforeEach,
    test
} from "node:test";
import assert from "node:assert/strict";

import {
    initializeTestEnvironment,
    assertSucceeds,
    assertFails
} from "@firebase/rules-unit-testing";

import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    query,
    where,
    serverTimestamp,
    setDoc,
    updateDoc
} from "firebase/firestore";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectId = "adassa-store-dfdd1";
const rules = readFileSync(
    resolve(__dirname, "../firestore.rules"),
    "utf8"
);

let testEnv;

before(async () => {
    testEnv = await initializeTestEnvironment({
        projectId,
        firestore: {
            host: "127.0.0.1",
            port: 8081,
            rules
        }
    });
});

beforeEach(async () => {
    await testEnv.clearFirestore();
});

after(async () => {
    await testEnv.cleanup();
});

test("Search History security rules enforce owner and data restrictions", async () => {
    const owner = testEnv.authenticatedContext("owner", {
        email_verified: true
    }).firestore();

    const unverifiedUser = testEnv.authenticatedContext("unverified", {
        email_verified: false
    }).firestore();

    const otherUser = testEnv.authenticatedContext("other-user", {
        email_verified: true
    }).firestore();

    const anonymous = testEnv.unauthenticatedContext().firestore();

    const ownerRecord = doc(
        owner,
        "users/owner/searchHistory/search-1"
    );

    // Verified owner can create a valid search.
    await assertSucceeds(setDoc(ownerRecord, {
        query: "keyboard",
        createdAt: serverTimestamp()
    }));

    // Verified owner can read and list their own history.
    await assertSucceeds(getDoc(ownerRecord));
    await assertSucceeds(
        getDocs(collection(owner, "users/owner/searchHistory"))
    );

    // Other users cannot read or list the owner's history.
    await assertFails(getDoc(doc(
        otherUser,
        "users/owner/searchHistory/search-1"
    )));
    await assertFails(getDocs(collection(
        otherUser,
        "users/owner/searchHistory"
    )));

    // Unverified and anonymous users cannot create records.
    await assertFails(setDoc(doc(
        unverifiedUser,
        "users/unverified/searchHistory/search-1"
    ), {
        query: "mouse",
        createdAt: serverTimestamp()
    }));

    await assertFails(setDoc(doc(
        anonymous,
        "users/anonymous/searchHistory/search-1"
    ), {
        query: "mouse",
        createdAt: serverTimestamp()
    }));

    // A verified user cannot write into another user's path.
    await assertFails(setDoc(doc(
        otherUser,
        "users/owner/searchHistory/intrusion"
    ), {
        query: "unauthorized",
        createdAt: serverTimestamp()
    }));

    // Updates are prohibited, even for the owner.
    await assertFails(updateDoc(ownerRecord, {
        query: "updated"
    }));

    // Invalid records are rejected.
    await assertFails(setDoc(doc(
        owner,
        "users/owner/searchHistory/empty-query"
    ), {
        query: "",
        createdAt: serverTimestamp()
    }));

    await assertFails(setDoc(doc(
        owner,
        "users/owner/searchHistory/long-query"
    ), {
        query: "x".repeat(101),
        createdAt: serverTimestamp()
    }));

    await assertFails(setDoc(doc(
        owner,
        "users/owner/searchHistory/extra-field"
    ), {
        query: "mouse",
        createdAt: serverTimestamp(),
        extra: "not allowed"
    }));

    await assertFails(setDoc(doc(
        owner,
        "users/owner/searchHistory/client-timestamp"
    ), {
        query: "mouse",
        createdAt: new Date()
    }));

    // Owner can delete their own record.
    await assertSucceeds(deleteDoc(ownerRecord));

    // Default-deny rule prevents access outside Search History.
    await assertFails(getDoc(doc(owner, "private/example")));
});

// Phase 2 — Merchant security tests

test("Applicants can read only their own merchant applications", async () => {
    const applicant = testEnv.authenticatedContext("applicant-1", {
        email_verified: true
    }).firestore();

    const otherApplicant = testEnv.authenticatedContext("applicant-2", {
        email_verified: true
    }).firestore();

    const unverified = testEnv.authenticatedContext("unverified-applicant", {
        email_verified: false
    }).firestore();

    await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore();

        await setDoc(doc(db, "merchantApplications/app-1"), {
            applicantUid: "applicant-1",
            businessName: "Applicant One Ltd",
            status: "pending"
        });

        await setDoc(doc(db, "merchantApplications/app-2"), {
            applicantUid: "applicant-2",
            businessName: "Applicant Two Ltd",
            status: "pending"
        });
    });

    // Applicant can retrieve their own application.
    await assertSucceeds(getDoc(doc(
        applicant,
        "merchantApplications/app-1"
    )));

    // Applicant can query only applications belonging to their UID.
    await assertSucceeds(getDocs(query(
        collection(applicant, "merchantApplications"),
        where("applicantUid", "==", "applicant-1")
    )));

    // An unrestricted query must not be permitted.
    await assertFails(getDocs(collection(
        applicant,
        "merchantApplications"
    )));

    // Other applicants cannot read the record.
    await assertFails(getDoc(doc(
        otherApplicant,
        "merchantApplications/app-1"
    )));

    // Unverified users cannot read applications.
    await assertFails(getDoc(doc(
        unverified,
        "merchantApplications/app-1"
    )));
});

test("Clients cannot create, update or delete merchant applications", async () => {
    const applicant = testEnv.authenticatedContext("applicant-1", {
        email_verified: true
    }).firestore();

    const application = doc(
        applicant,
        "merchantApplications/app-1"
    );

    await assertFails(setDoc(application, {
        applicantUid: "applicant-1",
        businessName: "Self Registered Ltd",
        status: "approved"
    }));

    await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(
            doc(context.firestore(), "merchantApplications/app-existing"),
            {
                applicantUid: "applicant-1",
                businessName: "Existing Ltd",
                status: "pending"
            }
        );
    });

    await assertFails(updateDoc(
        doc(applicant, "merchantApplications/app-existing"),
        {status: "approved"}
    ));

    await assertFails(deleteDoc(
        doc(applicant, "merchantApplications/app-existing")
    ));
});

test("Merchants can read only their own merchant profile", async () => {
    const merchant = testEnv.authenticatedContext("merchant-1", {
        email_verified: true
    }).firestore();

    const otherMerchant = testEnv.authenticatedContext("merchant-2", {
        email_verified: true
    }).firestore();

    const unverified = testEnv.authenticatedContext("unverified-merchant", {
        email_verified: false
    }).firestore();

    await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore();

        await setDoc(doc(db, "merchants/merchant-1"), {
            ownerUid: "merchant-1",
            businessName: "Merchant One Ltd",
            status: "active"
        });

        await setDoc(doc(db, "merchants/merchant-2"), {
            ownerUid: "merchant-2",
            businessName: "Merchant Two Ltd",
            status: "active"
        });
    });

    await assertSucceeds(getDoc(doc(
        merchant,
        "merchants/merchant-1"
    )));

    await assertFails(getDoc(doc(
        otherMerchant,
        "merchants/merchant-1"
    )));

    await assertFails(getDoc(doc(
        unverified,
        "merchants/unverified-merchant"
    )));
});

test("Clients cannot create, update or delete merchant profiles", async () => {
    const merchant = testEnv.authenticatedContext("merchant-1", {
        email_verified: true
    }).firestore();

    await assertFails(setDoc(doc(
        merchant,
        "merchants/merchant-1"
    ), {
        ownerUid: "merchant-1",
        businessName: "Self Approved Ltd",
        status: "active"
    }));

    await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(
            doc(context.firestore(), "merchants/merchant-1"),
            {
                ownerUid: "merchant-1",
                businessName: "Existing Ltd",
                status: "active"
            }
        );
    });

    await assertFails(updateDoc(
        doc(merchant, "merchants/merchant-1"),
        {status: "active"}
    ));

    await assertFails(deleteDoc(
        doc(merchant, "merchants/merchant-1")
    ));
});

test("Administrative audit logs cannot be accessed by browser clients", async () => {
    const customer = testEnv.authenticatedContext("customer-1", {
        email_verified: true
    }).firestore();

    const admin = testEnv.authenticatedContext("admin-1", {
        email_verified: true,
        admin: true
    }).firestore();

    await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(
            doc(context.firestore(), "adminAuditLogs/log-1"),
            {
                actorUid: "admin-1",
                action: "merchant.approved"
            }
        );
    });

    // Even an administrator uses trusted backend operations,
    // not direct browser access to audit records.
    await assertFails(getDoc(doc(
        admin,
        "adminAuditLogs/log-1"
    )));

    await assertFails(getDocs(collection(
        admin,
        "adminAuditLogs"
    )));

    await assertFails(setDoc(doc(
        admin,
        "adminAuditLogs/forged-log"
    ), {
        actorUid: "admin-1",
        action: "merchant.approved"
    }));

    await assertFails(getDoc(doc(
        customer,
        "adminAuditLogs/log-1"
    )));
});

// Phase 2 — Additional security boundary tests

test("Suspended merchants can read their own profile and suspension status", async () => {
    const suspendedMerchant = testEnv.authenticatedContext(
        "suspended-merchant",
        {email_verified: true}
    ).firestore();

    await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(
            doc(context.firestore(), "merchants/suspended-merchant"),
            {
                ownerUid: "suspended-merchant",
                businessName: "Suspended Business Ltd",
                status: "suspended"
            }
        );
    });

    const snapshot = await assertSucceeds(getDoc(doc(
        suspendedMerchant,
        "merchants/suspended-merchant"
    )));

    assert.equal(snapshot.data().status, "suspended");
});

test("Merchant cannot read a profile with a mismatched owner UID", async () => {
    const merchant = testEnv.authenticatedContext(
        "merchant-1",
        {email_verified: true}
    ).firestore();

    await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(
            doc(context.firestore(), "merchants/merchant-1"),
            {
                ownerUid: "different-user",
                businessName: "Mismatched Business Ltd",
                status: "active"
            }
        );
    });

    await assertFails(getDoc(doc(
        merchant,
        "merchants/merchant-1"
    )));
});

test("Merchants cannot list the merchant collection", async () => {
    const merchant = testEnv.authenticatedContext(
        "merchant-1",
        {email_verified: true}
    ).firestore();

    await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(
            doc(context.firestore(), "merchants/merchant-1"),
            {
                ownerUid: "merchant-1",
                businessName: "Merchant One Ltd",
                status: "active"
            }
        );
    });

    await assertFails(getDocs(collection(
        merchant,
        "merchants"
    )));
});

test("Administrator claims do not bypass merchant application ownership", async () => {
    const admin = testEnv.authenticatedContext(
        "admin-1",
        {
            email_verified: true,
            admin: true
        }
    ).firestore();

    await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(
            doc(context.firestore(), "merchantApplications/app-1"),
            {
                applicantUid: "applicant-1",
                businessName: "Applicant One Ltd",
                status: "pending"
            }
        );
    });

    await assertFails(getDoc(doc(
        admin,
        "merchantApplications/app-1"
    )));
});
