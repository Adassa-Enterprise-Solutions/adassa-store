"use strict";

const {
    before,
    after,
    beforeEach,
    test
} = require("node:test");

const assert = require("node:assert/strict");
const crypto = require("node:crypto");

process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8081";

const {
    initializeApp,
    deleteApp
} = require("firebase-admin/app");

const {
    getFirestore,
    FieldValue,
    Timestamp
} = require("firebase-admin/firestore");

const {
    createMerchantManagementService,
    validateApplicant,
    validateApplicationData
} = require("./merchant-management-service");

const PROJECT_ID = "adassa-store-dfdd1";
const TEST_PREFIX = "merchant-service-test-";

let app;
let db;
let service;
let testUid;

const validApplication = {
    businessName: "Test Business Limited",
    tradingName: "Test Trading",
    businessType: "Retail",
    contactName: "Test Applicant",
    contactEmail: "applicant@example.com",
    contactPhone: "+18765551234",
    country: "Jamaica",
    parish: "Kingston",
    businessAddress: "Kingston, Jamaica",
    businessDescription: "A test business application."
};

function verifiedAuth(uid) {
    return {
        uid,
        token: {
            email_verified: true
        }
    };
}

function adminAuth(uid = `${TEST_PREFIX}admin-${crypto.randomUUID()}`) {
    return {
        uid,
        token: {
            admin: true
        }
    };
}

async function createPendingApplication(uid = testUid) {
    const applicationRef = db
        .collection("merchantApplications")
        .doc();

    await applicationRef.set({
        ...validApplication,
        applicantUid: uid,
        status: "pending",
        submittedAt: Timestamp.now()
    });

    await db
        .collection("merchantApplicationSlots")
        .doc(uid)
        .set({
            pendingApplicationId: applicationRef.id
        });

    return applicationRef;
}

async function createListingApplication({
    status = "pending",
    submittedAt = Timestamp.now(),
    extraFields = {}
} = {}) {
    const applicationRef = db
        .collection("merchantApplications")
        .doc();

    await applicationRef.set({
        ...validApplication,
        applicantUid: `${TEST_PREFIX}listing-${crypto.randomUUID()}`,
        status,
        submittedAt,
        ...extraFields
    });

    return applicationRef;
}

async function deleteTestData() {
    const applications = await db
        .collection("merchantApplications")
        .where("applicantUid", ">=", TEST_PREFIX)
        .where("applicantUid", "<", `${TEST_PREFIX}\uf8ff`)
        .get();

    const batch = db.batch();

    applications.docs.forEach(document => {
        batch.delete(document.ref);
    });

    const slots = await db
        .collection("merchantApplicationSlots")
        .where("__name__", ">=", TEST_PREFIX)
        .where("__name__", "<", `${TEST_PREFIX}\uf8ff`)
        .get();

    slots.docs.forEach(document => {
        batch.delete(document.ref);
    });

    const merchants = await db
        .collection("merchants")
        .where("__name__", ">=", TEST_PREFIX)
        .where("__name__", "<", `${TEST_PREFIX}\uf8ff`)
        .get();

    merchants.docs.forEach(document => {
        batch.delete(document.ref);
    });

    const auditLogs = await db
        .collection("adminAuditLogs")
        .where("actorUid", ">=", TEST_PREFIX)
        .where("actorUid", "<", `${TEST_PREFIX}\uf8ff`)
        .get();

    auditLogs.docs.forEach(document => {
        batch.delete(document.ref);
    });

    if (
        !applications.empty ||
        !slots.empty ||
        !merchants.empty ||
        !auditLogs.empty
    ) {
        await batch.commit();
    }
}

before(async () => {
    app = initializeApp(
        {projectId: PROJECT_ID},
        `merchant-service-tests-${crypto.randomUUID()}`
    );

    db = getFirestore(app);

    service = createMerchantManagementService({
        db,
        fieldValue: FieldValue
    });
});

beforeEach(async () => {
    // Remove records left by earlier tests or interrupted test runs.
    await deleteTestData();

    testUid = `${TEST_PREFIX}${crypto.randomUUID()}`;
});

after(async () => {
    await deleteTestData();
    await deleteApp(app);
});

test("accepts a verified applicant", () => {
    assert.doesNotThrow(() => {
        validateApplicant(verifiedAuth(testUid));
    });
});

test("rejects an unauthenticated applicant", () => {
    assert.throws(
        () => validateApplicant(null),
        error => error.code === "unauthenticated"
    );
});

test("rejects an applicant with an unverified email", () => {
    assert.throws(
        () => validateApplicant({
            uid: testUid,
            token: {email_verified: false}
        }),
        error => error.code === "permission-denied"
    );
});

test("validates and normalizes application fields", () => {
    const result = validateApplicationData({
        ...validApplication,
        businessName: "  Test Business Limited  "
    });

    assert.equal(result.businessName, "Test Business Limited");
    assert.equal(result.country, "Jamaica");
});

test("rejects missing required application fields", () => {
    const invalid = {...validApplication};
    delete invalid.businessName;

    assert.throws(
        () => validateApplicationData(invalid),
        error => error.code === "invalid-argument"
    );
});

test("rejects unsupported application fields", () => {
    assert.throws(
        () => validateApplicationData({
            ...validApplication,
            status: "approved"
        }),
        error => error.code === "invalid-argument"
    );
});

test("rejects an invalid contact email", () => {
    assert.throws(
        () => validateApplicationData({
            ...validApplication,
            contactEmail: "not-an-email"
        }),
        error => error.code === "invalid-argument"
    );
});

test("submits an application and creates its slot atomically", async () => {
    const result = await service.submitMerchantApplication(
        validApplication,
        verifiedAuth(testUid)
    );

    assert.equal(result.status, "pending");
    assert.ok(result.applicationId);

    const applicationSnapshot = await db
        .collection("merchantApplications")
        .doc(result.applicationId)
        .get();

    const slotSnapshot = await db
        .collection("merchantApplicationSlots")
        .doc(testUid)
        .get();

    assert.equal(applicationSnapshot.exists, true);
    assert.equal(applicationSnapshot.data().applicantUid, testUid);
    assert.equal(applicationSnapshot.data().status, "pending");
    assert.equal(
        slotSnapshot.data().pendingApplicationId,
        result.applicationId
    );
});

test("rejects a second pending application", async () => {
    await service.submitMerchantApplication(
        validApplication,
        verifiedAuth(testUid)
    );

    await assert.rejects(
        service.submitMerchantApplication(
            validApplication,
            verifiedAuth(testUid)
        ),
        error => error.code === "already-exists"
    );
});

test("rejects a malformed existing application slot", async () => {
    await db
        .collection("merchantApplicationSlots")
        .doc(testUid)
        .set({invalid: true});

    await assert.rejects(
        service.submitMerchantApplication(
            validApplication,
            verifiedAuth(testUid)
        ),
        error => error.code === "failed-precondition"
    );
});

test("rejects a slot referencing a missing application", async () => {
    await db
        .collection("merchantApplicationSlots")
        .doc(testUid)
        .set({
            pendingApplicationId: "missing-application"
        });

    await assert.rejects(
        service.submitMerchantApplication(
            validApplication,
            verifiedAuth(testUid)
        ),
        error => error.code === "failed-precondition"
    );
});

test("rejects a slot referencing another applicant's application", async () => {
    const otherUid = `${TEST_PREFIX}${crypto.randomUUID()}`;

    const otherApplication = await db
        .collection("merchantApplications")
        .add({
            ...validApplication,
            applicantUid: otherUid,
            status: "pending"
        });

    await db
        .collection("merchantApplicationSlots")
        .doc(testUid)
        .set({
            pendingApplicationId: otherApplication.id
        });

    await assert.rejects(
        service.submitMerchantApplication(
            validApplication,
            verifiedAuth(testUid)
        ),
        error => error.code === "failed-precondition"
    );
});

test("rejects an orphaned pending application", async () => {
    await db
        .collection("merchantApplications")
        .add({
            ...validApplication,
            applicantUid: testUid,
            status: "pending"
        });

    await assert.rejects(
        service.submitMerchantApplication(
            validApplication,
            verifiedAuth(testUid)
        ),
        error => error.code === "failed-precondition"
    );
});

test("approves an application and creates its merchant profile atomically", async () => {
    const applicationRef = await createPendingApplication();
    const administrator = adminAuth();

    const result = await service.reviewMerchantApplication(
        {
            applicationId: applicationRef.id,
            decision: "approve"
        },
        administrator
    );

    assert.deepEqual(result, {
        applicationId: applicationRef.id,
        status: "approved"
    });

    const application = (await applicationRef.get()).data();
    const merchant = (
        await db.collection("merchants").doc(testUid).get()
    ).data();

    const slot = await db
        .collection("merchantApplicationSlots")
        .doc(testUid)
        .get();

    const auditLogs = await db
        .collection("adminAuditLogs")
        .where("targetId", "==", applicationRef.id)
        .get();

    assert.equal(application.status, "approved");
    assert.equal(application.reviewedBy, administrator.uid);
    assert.ok(application.reviewedAt);

    assert.equal(merchant.ownerUid, testUid);
    assert.equal(merchant.status, "active");
    assert.equal(merchant.approvedBy, administrator.uid);

    for (const field of Object.keys(validApplication)) {
        assert.equal(merchant[field], validApplication[field]);
    }

    assert.equal(slot.exists, false);
    assert.equal(auditLogs.size, 1);

    const audit = auditLogs.docs[0].data();

    assert.equal(audit.actorUid, administrator.uid);
    assert.equal(audit.action, "merchant_application_approved");
    assert.equal(audit.targetType, "merchantApplication");
    assert.equal(audit.targetId, applicationRef.id);
    assert.equal(audit.previousStatus, "pending");
    assert.equal(audit.newStatus, "approved");
    assert.ok(audit.createdAt);
});

test("rejects an application and records the reason atomically", async () => {
    const applicationRef = await createPendingApplication();
    const administrator = adminAuth();
    const reason = "The submitted business information could not be verified.";

    const result = await service.reviewMerchantApplication(
        {
            applicationId: applicationRef.id,
            decision: "reject",
            rejectionReason: `  ${reason}  `
        },
        administrator
    );

    assert.deepEqual(result, {
        applicationId: applicationRef.id,
        status: "rejected"
    });

    const application = (await applicationRef.get()).data();

    const merchant = await db
        .collection("merchants")
        .doc(testUid)
        .get();

    const slot = await db
        .collection("merchantApplicationSlots")
        .doc(testUid)
        .get();

    const auditLogs = await db
        .collection("adminAuditLogs")
        .where("targetId", "==", applicationRef.id)
        .get();

    assert.equal(application.status, "rejected");
    assert.equal(application.reviewedBy, administrator.uid);
    assert.equal(application.rejectionReason, reason);
    assert.ok(application.reviewedAt);

    assert.equal(merchant.exists, false);
    assert.equal(slot.exists, false);
    assert.equal(auditLogs.size, 1);

    const audit = auditLogs.docs[0].data();

    assert.equal(audit.actorUid, administrator.uid);
    assert.equal(audit.action, "merchant_application_rejected");
    assert.equal(audit.previousStatus, "pending");
    assert.equal(audit.newStatus, "rejected");
    assert.equal(audit.reason, reason);
    assert.ok(audit.createdAt);
});

test("rejects an unauthenticated administrator review", async () => {
    const applicationRef = await createPendingApplication();

    await assert.rejects(
        service.reviewMerchantApplication(
            {
                applicationId: applicationRef.id,
                decision: "approve"
            },
            null
        ),
        error => error.code === "unauthenticated"
    );
});

test("rejects a caller without the administrator claim", async () => {
    const applicationRef = await createPendingApplication();

    await assert.rejects(
        service.reviewMerchantApplication(
            {
                applicationId: applicationRef.id,
                decision: "approve"
            },
            verifiedAuth(`${TEST_PREFIX}ordinary-user-${crypto.randomUUID()}`)
        ),
        error => error.code === "permission-denied"
    );
});

test("rejects an administrator review with an invalid decision", async () => {
    const applicationRef = await createPendingApplication();

    await assert.rejects(
        service.reviewMerchantApplication(
            {
                applicationId: applicationRef.id,
                decision: "suspend"
            },
            adminAuth()
        ),
        error => error.code === "invalid-argument"
    );
});

test("requires a rejection reason", async () => {
    const applicationRef = await createPendingApplication();

    await assert.rejects(
        service.reviewMerchantApplication(
            {
                applicationId: applicationRef.id,
                decision: "reject"
            },
            adminAuth()
        ),
        error => error.code === "invalid-argument"
    );
});

test("rejects a rejection reason supplied for approval", async () => {
    const applicationRef = await createPendingApplication();

    await assert.rejects(
        service.reviewMerchantApplication(
            {
                applicationId: applicationRef.id,
                decision: "approve",
                rejectionReason: "Not applicable"
            },
            adminAuth()
        ),
        error => error.code === "invalid-argument"
    );
});

test("rejects unsupported review input fields", async () => {
    const applicationRef = await createPendingApplication();

    await assert.rejects(
        service.reviewMerchantApplication(
            {
                applicationId: applicationRef.id,
                decision: "approve",
                reviewedBy: "attacker"
            },
            adminAuth()
        ),
        error => error.code === "invalid-argument"
    );
});

test("rejects a review for a missing application", async () => {
    await assert.rejects(
        service.reviewMerchantApplication(
            {
                applicationId: "missing-application",
                decision: "approve"
            },
            adminAuth()
        ),
        error => error.code === "not-found"
    );
});

test("rejects an application that is no longer pending", async () => {
    const applicationRef = await createPendingApplication();

    await applicationRef.update({
        status: "rejected"
    });

    await assert.rejects(
        service.reviewMerchantApplication(
            {
                applicationId: applicationRef.id,
                decision: "approve"
            },
            adminAuth()
        ),
        error => error.code === "failed-precondition"
    );

    const slot = await db
        .collection("merchantApplicationSlots")
        .doc(testUid)
        .get();

    assert.equal(slot.exists, true);
});

test("rejects an application with a missing coordination slot", async () => {
    const applicationRef = await createPendingApplication();

    await db
        .collection("merchantApplicationSlots")
        .doc(testUid)
        .delete();

    await assert.rejects(
        service.reviewMerchantApplication(
            {
                applicationId: applicationRef.id,
                decision: "approve"
            },
            adminAuth()
        ),
        error => error.code === "failed-precondition"
    );

    assert.equal((await applicationRef.get()).data().status, "pending");
});

test("rejects an application with a mismatched coordination slot", async () => {
    const applicationRef = await createPendingApplication();

    await db
        .collection("merchantApplicationSlots")
        .doc(testUid)
        .update({
            pendingApplicationId: "different-application"
        });

    await assert.rejects(
        service.reviewMerchantApplication(
            {
                applicationId: applicationRef.id,
                decision: "approve"
            },
            adminAuth()
        ),
        error => error.code === "failed-precondition"
    );

    assert.equal((await applicationRef.get()).data().status, "pending");
});

test("does not overwrite an existing merchant profile during approval", async () => {
    const applicationRef = await createPendingApplication();

    const existingMerchant = {
        ownerUid: testUid,
        businessName: "Existing Merchant",
        status: "active"
    };

    await db
        .collection("merchants")
        .doc(testUid)
        .set(existingMerchant);

    await assert.rejects(
        service.reviewMerchantApplication(
            {
                applicationId: applicationRef.id,
                decision: "approve"
            },
            adminAuth()
        ),
        error => error.code === "failed-precondition"
    );

    const application = (await applicationRef.get()).data();
    const merchant = (
        await db.collection("merchants").doc(testUid).get()
    ).data();

    const slot = await db
        .collection("merchantApplicationSlots")
        .doc(testUid)
        .get();

    const auditLogs = await db
        .collection("adminAuditLogs")
        .where("targetId", "==", applicationRef.id)
        .get();

    assert.equal(application.status, "pending");
    assert.deepEqual(merchant, existingMerchant);
    assert.equal(slot.exists, true);
    assert.equal(auditLogs.size, 0);
});

test("allows rejection when a merchant profile already exists", async () => {
    const applicationRef = await createPendingApplication();

    await db
        .collection("merchants")
        .doc(testUid)
        .set({
            ownerUid: testUid,
            businessName: "Existing Merchant",
            status: "active"
        });

    const result = await service.reviewMerchantApplication(
        {
            applicationId: applicationRef.id,
            decision: "reject",
            rejectionReason: "The application is not eligible."
        },
        adminAuth()
    );

    assert.equal(result.status, "rejected");

    const application = (await applicationRef.get()).data();
    const merchant = (
        await db.collection("merchants").doc(testUid).get()
    ).data();

    assert.equal(application.status, "rejected");
    assert.equal(merchant.businessName, "Existing Merchant");
});


async function createTestMerchant(status = "active") {
    const merchant = {
        ownerUid: testUid,
        businessName: "Merchant Status Test Business",
        contactName: "Test Merchant",
        status,
        updatedAt: new Date("2020-01-01T00:00:00.000Z")
    };

    const ref = db.collection("merchants").doc(testUid);
    await ref.set(merchant);

    return { ref, merchant };
}

test("suspends an active merchant and records the audit entry", async () => {
    const { ref, merchant } = await createTestMerchant();
    const admin = adminAuth();

    const result = await service.updateMerchantStatus(
        {
            merchantId: ` ${testUid} `,
            status: "suspended",
            reason: "Merchant verification is required."
        },
        admin
    );

    assert.deepEqual(result, {
        merchantId: testUid,
        status: "suspended"
    });

    const updatedMerchant = (await ref.get()).data();

    assert.equal(updatedMerchant.status, "suspended");
    assert.ok(updatedMerchant.updatedAt.toDate() > merchant.updatedAt);
    assert.equal(updatedMerchant.ownerUid, merchant.ownerUid);
    assert.equal(updatedMerchant.businessName, merchant.businessName);
    assert.equal(updatedMerchant.contactName, merchant.contactName);

    const auditLogs = await db
        .collection("adminAuditLogs")
        .where("actorUid", "==", admin.uid)
        .where("targetId", "==", testUid)
        .get();

    assert.equal(auditLogs.size, 1);

    const audit = auditLogs.docs[0].data();

    assert.equal(audit.actorUid, admin.uid);
    assert.equal(audit.action, "merchant_suspended");
    assert.equal(audit.targetType, "merchant");
    assert.equal(audit.targetId, testUid);
    assert.equal(audit.previousStatus, "active");
    assert.equal(audit.newStatus, "suspended");
    assert.equal(audit.reason, "Merchant verification is required.");
    assert.ok(audit.createdAt);
});

test("reactivates a suspended merchant and records the audit entry", async () => {
    await createTestMerchant("suspended");
    const admin = adminAuth();

    const result = await service.updateMerchantStatus(
        {
            merchantId: testUid,
            status: "active",
            reason: "The verification requirements have been satisfied."
        },
        admin
    );

    assert.deepEqual(result, {
        merchantId: testUid,
        status: "active"
    });

    const merchant = (
        await db.collection("merchants").doc(testUid).get()
    ).data();

    assert.equal(merchant.status, "active");

    const auditLogs = await db
        .collection("adminAuditLogs")
        .where("actorUid", "==", admin.uid)
        .where("targetId", "==", testUid)
        .get();

    assert.equal(auditLogs.size, 1);

    const audit = auditLogs.docs[0].data();

    assert.equal(audit.action, "merchant_reactivated");
    assert.equal(audit.previousStatus, "suspended");
    assert.equal(audit.newStatus, "active");
    assert.equal(
        audit.reason,
        "The verification requirements have been satisfied."
    );
});

test("rejects an unauthenticated merchant status update", async () => {
    await createTestMerchant();

    await assert.rejects(
        service.updateMerchantStatus(
            {
                merchantId: testUid,
                status: "suspended",
                reason: "Test reason"
            },
            null
        ),
        error => error.code === "unauthenticated"
    );
});

test("rejects a merchant status update without the administrator claim", async () => {
    await createTestMerchant();

    await assert.rejects(
        service.updateMerchantStatus(
            {
                merchantId: testUid,
                status: "suspended",
                reason: "Test reason"
            },
            verifiedAuth(testUid)
        ),
        error => error.code === "permission-denied"
    );
});

test("rejects invalid merchant status update data", async () => {
    const admin = adminAuth();

    for (const invalidData of [null, undefined, [], "invalid"]) {
        await assert.rejects(
            service.updateMerchantStatus(invalidData, admin),
            error => error.code === "invalid-argument"
        );
    }
});

test("rejects unsupported merchant status update fields", async () => {
    await createTestMerchant();

    await assert.rejects(
        service.updateMerchantStatus(
            {
                merchantId: testUid,
                status: "suspended",
                reason: "Test reason",
                ownerUid: "attacker"
            },
            adminAuth()
        ),
        error => error.code === "invalid-argument"
    );
});

test("validates merchant ID, status, and reason", async () => {
    const admin = adminAuth();

    const invalidInputs = [
        { merchantId: "", status: "suspended", reason: "Reason" },
        { merchantId: "x".repeat(129), status: "suspended", reason: "Reason" },
        { merchantId: testUid, status: "pending", reason: "Reason" },
        { merchantId: testUid, status: "suspended", reason: "" },
        { merchantId: testUid, status: "suspended", reason: "   " },
        { merchantId: testUid, status: "suspended", reason: "x".repeat(1001) }
    ];

    for (const input of invalidInputs) {
        await assert.rejects(
            service.updateMerchantStatus(input, admin),
            error => error.code === "invalid-argument"
        );
    }
});

test("rejects a status update for a missing merchant", async () => {
    await assert.rejects(
        service.updateMerchantStatus(
            {
                merchantId: testUid,
                status: "suspended",
                reason: "Test reason"
            },
            adminAuth()
        ),
        error => error.code === "not-found"
    );
});

test("rejects a merchant with an invalid existing status", async () => {
    const { ref } = await createTestMerchant("pending");
    const admin = adminAuth();

    await assert.rejects(
        service.updateMerchantStatus(
            {
                merchantId: testUid,
                status: "suspended",
                reason: "Test reason"
            },
            admin
        ),
        error => error.code === "failed-precondition"
    );

    assert.equal((await ref.get()).data().status, "pending");

    const auditLogs = await db
        .collection("adminAuditLogs")
        .where("actorUid", "==", admin.uid)
        .get();

    assert.equal(auditLogs.size, 0);
});

test("rejects a duplicate status transition without changing data or creating an audit entry", async () => {
    const { ref, merchant } = await createTestMerchant("active");
    const admin = adminAuth();

    await assert.rejects(
        service.updateMerchantStatus(
            {
                merchantId: testUid,
                status: "active",
                reason: "Duplicate activation"
            },
            admin
        ),
        error => error.code === "failed-precondition"
    );

    const unchangedMerchant = (await ref.get()).data();

    assert.equal(unchangedMerchant.ownerUid, merchant.ownerUid);
    assert.equal(unchangedMerchant.businessName, merchant.businessName);
    assert.equal(unchangedMerchant.contactName, merchant.contactName);
    assert.equal(unchangedMerchant.status, merchant.status);
    assert.equal(
        unchangedMerchant.updatedAt.toMillis(),
        merchant.updatedAt.getTime()
    );

    const auditLogs = await db
        .collection("adminAuditLogs")
        .where("actorUid", "==", admin.uid)
        .where("targetId", "==", testUid)
        .get();

    assert.equal(auditLogs.size, 0);
});


test("requires authentication and the administrator claim to list applications", async () => {
    await assert.rejects(
        service.listMerchantApplications({}, null),
        error => error.code === "unauthenticated"
    );

    await assert.rejects(
        service.listMerchantApplications({}, {
            uid: `${TEST_PREFIX}non-admin`,
            token: {}
        }),
        error => error.code === "permission-denied"
    );
});

test("lists pending applications by default and supports all status filters", async () => {
    const pending = await createListingApplication({
        status: "pending"
    });

    await createListingApplication({
        status: "approved"
    });

    await createListingApplication({
        status: "rejected"
    });

    const admin = adminAuth();

    const defaultResult = await service.listMerchantApplications(
        undefined,
        admin
    );

    assert.equal(defaultResult.applications.length, 1);
    assert.equal(
        defaultResult.applications[0].applicationId,
        pending.id
    );
    assert.equal(defaultResult.applications[0].status, "pending");

    for (const status of ["pending", "approved", "rejected"]) {
        const result = await service.listMerchantApplications(
            {status},
            admin
        );

        assert.ok(result.applications.length >= 1);
        assert.ok(
            result.applications.every(
                application => application.status === status
            )
        );
    }

    const nullDataResult = await service.listMerchantApplications(
        null,
        admin
    );

    assert.equal(nullDataResult.applications.length, 1);
    assert.equal(
        nullDataResult.applications[0].applicationId,
        pending.id
    );
});

test("rejects invalid listing filters, page sizes, and unsupported fields", async () => {
    const admin = adminAuth();

    await assert.rejects(
        service.listMerchantApplications(
            {status: "withdrawn"},
            admin
        ),
        error => error.code === "invalid-argument"
    );

    for (const pageSize of [0, 51, 1.5, "20"]) {
        await assert.rejects(
            service.listMerchantApplications(
                {pageSize},
                admin
            ),
            error => error.code === "invalid-argument"
        );
    }

    await assert.rejects(
        service.listMerchantApplications(
            {unexpectedField: true},
            admin
        ),
        error => error.code === "invalid-argument"
    );

    await assert.rejects(
        service.listMerchantApplications(
            {pageToken: "not-a-valid-token"},
            admin
        ),
        error => error.code === "invalid-argument"
    );
});

test("rejects a pagination token used with a different status filter", async () => {
    await createListingApplication({status: "pending"});
    await createListingApplication({status: "pending"});

    const admin = adminAuth();

    const firstPage = await service.listMerchantApplications(
        {status: "pending", pageSize: 1},
        admin
    );

    assert.ok(firstPage.nextPageToken);

    await assert.rejects(
        service.listMerchantApplications(
            {
                status: "approved",
                pageSize: 1,
                pageToken: firstPage.nextPageToken
            },
            admin
        ),
        error => error.code === "invalid-argument"
    );
});

test("paginates applications with identical timestamps without duplicates or omissions", async () => {
    const timestamp = new Timestamp(1798000000, 123456789);
    const expectedIds = [];

    for (let index = 0; index < 5; index += 1) {
        const application = await createListingApplication({
            status: "pending",
            submittedAt: timestamp
        });

        expectedIds.push(application.id);
    }

    expectedIds.sort();

    const admin = adminAuth();
    const collectedIds = [];
    const pages = [];

    let pageToken = undefined;

    do {
        const result = await service.listMerchantApplications(
            {
                status: "pending",
                pageSize: 2,
                ...(pageToken ? {pageToken} : {})
            },
            admin
        );

        pages.push(result);

        for (const application of result.applications) {
            collectedIds.push(application.applicationId);

            assert.deepEqual(application.submittedAt, {
                seconds: timestamp.seconds,
                // Firestore stores timestamps at microsecond precision.
                nanoseconds: Math.floor(timestamp.nanoseconds / 1000) * 1000
            });
        }

        pageToken = result.nextPageToken;
    } while (pageToken);

    assert.equal(pages.length, 3);
    assert.equal(pages[0].hasMore, true);
    assert.equal(pages[1].hasMore, true);
    assert.equal(pages[2].hasMore, false);
    assert.equal(pages[2].nextPageToken, null);

    assert.deepEqual(collectedIds, expectedIds);
    assert.equal(new Set(collectedIds).size, 5);
});

test("returns only approved review fields and excludes internal application data", async () => {
    const application = await createListingApplication({
        status: "rejected",
        extraFields: {
            privateInternalNote: "Must not be returned",
            reviewedBy: `${TEST_PREFIX}admin`,
            rejectionReason: "Incomplete information",
            reviewedAt: new Timestamp(1798000000, 987654321)
        }
    });

    const result = await service.listMerchantApplications(
        {status: "rejected"},
        adminAuth()
    );

    assert.equal(result.applications.length, 1);

    const returned = result.applications[0];

    assert.equal(returned.applicationId, application.id);
    assert.equal(returned.businessName, validApplication.businessName);
    assert.equal(returned.reviewedBy, `${TEST_PREFIX}admin`);
    assert.equal(returned.rejectionReason, "Incomplete information");

    assert.deepEqual(returned.reviewedAt, {
        seconds: 1798000000,
        nanoseconds: 987654000
    });

    assert.equal(
        Object.hasOwn(returned, "privateInternalNote"),
        false
    );

    assert.equal(
        Object.hasOwn(returned, "submittedAt"),
        true
    );
});

test("rejects an application with an invalid review timestamp", async () => {
    await createListingApplication({
        status: "rejected",
        extraFields: {
            reviewedAt: {
                seconds: 1798000000,
                nanoseconds: 1000000000
            }
        }
    });

    await assert.rejects(
        service.listMerchantApplications(
            {status: "rejected"},
            adminAuth()
        ),
        error =>
            error.code === "failed-precondition" &&
            error.message.includes("invalid review timestamp")
    );
});

test("returns an empty result and a null cursor when no further page exists", async () => {
    const admin = adminAuth();

    const emptyResult = await service.listMerchantApplications(
        {status: "rejected"},
        admin
    );

    assert.deepEqual(emptyResult, {
        applications: [],
        hasMore: false,
        nextPageToken: null
    });

    await createListingApplication({status: "pending"});

    const singlePage = await service.listMerchantApplications(
        {status: "pending", pageSize: 1},
        admin
    );

    assert.equal(singlePage.applications.length, 1);
    assert.equal(singlePage.hasMore, false);
    assert.equal(singlePage.nextPageToken, null);
});


// Administrator merchant and audit listing fixtures.
async function createListingMerchant({
    id = `${TEST_PREFIX}merchant-${crypto.randomUUID()}`,
    status = "active",
    createdAt = Timestamp.now(),
    extraFields = {}
} = {}) {
    const ref = db.collection("merchants").doc(id);

    await ref.set({
        ownerUid: `${TEST_PREFIX}owner-${crypto.randomUUID()}`,
        ...validApplication,
        status,
        approvedBy: `${TEST_PREFIX}admin`,
        approvedAt: createdAt,
        createdAt,
        updatedAt: createdAt,
        ...extraFields
    });

    return ref;
}

async function createListingAuditLog({
    actorUid,
    action = "merchant.suspended",
    targetType = "merchant",
    targetId = `${TEST_PREFIX}target`,
    createdAt = Timestamp.now(),
    extraFields = {}
} = {}) {
    const ref = db.collection("adminAuditLogs").doc();

    await ref.set({
        actorUid,
        action,
        targetType,
        targetId,
        previousStatus: "active",
        newStatus: "suspended",
        reason: "Test audit entry",
        createdAt,
        ...extraFields
    });

    return ref;
}

test("requires authentication and administrator privileges to list merchants", async () => {
    await assert.rejects(
        service.listMerchants({}, null),
        error => error.code === "unauthenticated"
    );

    await assert.rejects(
        service.listMerchants({}, {
            uid: `${TEST_PREFIX}non-admin`,
            token: {}
        }),
        error => error.code === "permission-denied"
    );
});

test("lists active merchants by default and supports suspended merchants", async () => {
    const active = await createListingMerchant({status: "active"});
    await createListingMerchant({status: "suspended"});

    const admin = adminAuth();

    const defaultResult = await service.listMerchants(undefined, admin);

    assert.equal(defaultResult.merchants.length, 1);
    assert.equal(defaultResult.merchants[0].merchantId, active.id);
    assert.equal(defaultResult.merchants[0].status, "active");

    const suspendedResult = await service.listMerchants(
        {status: "suspended"},
        admin
    );

    assert.equal(suspendedResult.merchants.length, 1);
    assert.equal(suspendedResult.merchants[0].status, "suspended");

    const nullResult = await service.listMerchants(null, admin);
    assert.equal(nullResult.merchants.length, 1);
    assert.equal(nullResult.merchants[0].merchantId, active.id);
});

test("rejects invalid merchant listing filters and pagination parameters", async () => {
    const admin = adminAuth();

    for (const status of ["pending", "rejected", "", null]) {
        await assert.rejects(
            service.listMerchants({status}, admin),
            error => error.code === "invalid-argument"
        );
    }

    for (const pageSize of [0, 51, 1.5, "20"]) {
        await assert.rejects(
            service.listMerchants({pageSize}, admin),
            error => error.code === "invalid-argument"
        );
    }

    await assert.rejects(
        service.listMerchants({unexpectedField: true}, admin),
        error => error.code === "invalid-argument"
    );

    await assert.rejects(
        service.listMerchants({pageToken: "invalid-token"}, admin),
        error => error.code === "invalid-argument"
    );
});

test("paginates merchants with identical timestamps without duplicates or omissions", async () => {
    const timestamp = new Timestamp(1798000000, 123456789);
    const expectedIds = [];

    for (let index = 0; index < 5; index += 1) {
        const merchant = await createListingMerchant({
            createdAt: timestamp
        });
        expectedIds.push(merchant.id);
    }

    expectedIds.sort();

    const admin = adminAuth();
    const collectedIds = [];
    const pages = [];
    let pageToken;

    do {
        const result = await service.listMerchants(
            {
                status: "active",
                pageSize: 2,
                ...(pageToken ? {pageToken} : {})
            },
            admin
        );

        pages.push(result);

        for (const merchant of result.merchants) {
            collectedIds.push(merchant.merchantId);
            assert.deepEqual(merchant.createdAt, {
                seconds: timestamp.seconds,
                nanoseconds: Math.floor(timestamp.nanoseconds / 1000) * 1000
            });
        }

        pageToken = result.nextPageToken;
    } while (pageToken);

    assert.equal(pages.length, 3);
    assert.equal(pages[0].hasMore, true);
    assert.equal(pages[1].hasMore, true);
    assert.equal(pages[2].hasMore, false);
    assert.equal(pages[2].nextPageToken, null);
    assert.deepEqual(collectedIds, expectedIds);
    assert.equal(new Set(collectedIds).size, 5);
});

test("rejects a merchant pagination token used with a different status", async () => {
    await createListingMerchant({status: "active"});
    await createListingMerchant({status: "active"});

    const admin = adminAuth();
    const firstPage = await service.listMerchants(
        {status: "active", pageSize: 1},
        admin
    );

    assert.ok(firstPage.nextPageToken);

    await assert.rejects(
        service.listMerchants(
            {
                status: "suspended",
                pageSize: 1,
                pageToken: firstPage.nextPageToken
            },
            admin
        ),
        error => error.code === "invalid-argument"
    );
});

test("returns only allowlisted merchant fields", async () => {
    const merchant = await createListingMerchant({
        extraFields: {
            privateInternalNote: "Do not expose",
            secretConfiguration: "Do not expose"
        }
    });

    const result = await service.listMerchants({}, adminAuth());

    assert.equal(result.merchants.length, 1);
    const returned = result.merchants[0];

    assert.equal(returned.merchantId, merchant.id);
    assert.equal(returned.businessName, validApplication.businessName);
    assert.equal(returned.status, "active");
    assert.equal(
        Object.hasOwn(returned, "privateInternalNote"),
        false
    );
    assert.equal(
        Object.hasOwn(returned, "secretConfiguration"),
        false
    );
    assert.deepEqual(returned.createdAt, {
        seconds: returned.createdAt.seconds,
        nanoseconds: returned.createdAt.nanoseconds
    });
});

test("returns an empty merchant listing with a null cursor", async () => {
    const result = await service.listMerchants(
        {status: "suspended"},
        adminAuth()
    );

    assert.deepEqual(result, {
        merchants: [],
        hasMore: false,
        nextPageToken: null
    });
});

test("requires authentication and administrator privileges to list audit logs", async () => {
    await assert.rejects(
        service.listAdminAuditLogs({}, null),
        error => error.code === "unauthenticated"
    );

    await assert.rejects(
        service.listAdminAuditLogs({}, {
            uid: `${TEST_PREFIX}non-admin`,
            token: {}
        }),
        error => error.code === "permission-denied"
    );
});

test("lists audit logs and supports each individual filter", async () => {
    const admin = adminAuth();

    await createListingAuditLog({
        actorUid: admin.uid,
        action: "merchant.suspended",
        targetType: "merchant",
        targetId: `${TEST_PREFIX}merchant-a`
    });

    await createListingAuditLog({
        actorUid: admin.uid,
        action: "merchant.reactivated",
        targetType: "merchant",
        targetId: `${TEST_PREFIX}merchant-b`
    });

    await createListingAuditLog({
        actorUid: admin.uid,
        action: "application.approved",
        targetType: "application",
        targetId: `${TEST_PREFIX}application-a`
    });

    const all = await service.listAdminAuditLogs({}, admin);
    assert.equal(all.auditLogs.length, 3);

    const byAction = await service.listAdminAuditLogs(
        {action: "merchant.suspended"},
        admin
    );
    assert.equal(byAction.auditLogs.length, 1);
    assert.equal(byAction.auditLogs[0].action, "merchant.suspended");

    const byType = await service.listAdminAuditLogs(
        {targetType: "application"},
        admin
    );
    assert.equal(byType.auditLogs.length, 1);
    assert.equal(byType.auditLogs[0].targetType, "application");

    const byTarget = await service.listAdminAuditLogs(
        {targetId: `${TEST_PREFIX}merchant-b`},
        admin
    );
    assert.equal(byTarget.auditLogs.length, 1);
    assert.equal(byTarget.auditLogs[0].targetId, `${TEST_PREFIX}merchant-b`);
});

test("rejects invalid audit filters and multiple simultaneous filters", async () => {
    const admin = adminAuth();

    await assert.rejects(
        service.listAdminAuditLogs(
            {action: "   "},
            admin
        ),
        error => error.code === "invalid-argument"
    );

    await assert.rejects(
        service.listAdminAuditLogs(
            {targetId: "x".repeat(201)},
            admin
        ),
        error => error.code === "invalid-argument"
    );

    await assert.rejects(
        service.listAdminAuditLogs(
            {action: "merchant.suspended", targetType: "merchant"},
            admin
        ),
        error => error.code === "invalid-argument"
    );

    await assert.rejects(
        service.listAdminAuditLogs(
            {unexpectedField: true},
            admin
        ),
        error => error.code === "invalid-argument"
    );

    await assert.rejects(
        service.listAdminAuditLogs(
            {pageToken: "invalid-token"},
            admin
        ),
        error => error.code === "invalid-argument"
    );
});

test("paginates audit logs with identical timestamps without duplicates or omissions", async () => {
    const admin = adminAuth();
    const timestamp = new Timestamp(1798000000, 123456789);
    const expectedIds = [];

    for (let index = 0; index < 5; index += 1) {
        const log = await createListingAuditLog({
            actorUid: admin.uid,
            createdAt: timestamp
        });
        expectedIds.push(log.id);
    }

    expectedIds.sort();

    const collectedIds = [];
    const pages = [];
    let pageToken;

    do {
        const result = await service.listAdminAuditLogs(
            {
                pageSize: 2,
                ...(pageToken ? {pageToken} : {})
            },
            admin
        );

        pages.push(result);

        for (const log of result.auditLogs) {
            collectedIds.push(log.logId);
            assert.deepEqual(log.createdAt, {
                seconds: timestamp.seconds,
                nanoseconds: Math.floor(timestamp.nanoseconds / 1000) * 1000
            });
        }

        pageToken = result.nextPageToken;
    } while (pageToken);

    assert.equal(pages.length, 3);
    assert.equal(pages[0].hasMore, true);
    assert.equal(pages[1].hasMore, true);
    assert.equal(pages[2].hasMore, false);
    assert.equal(pages[2].nextPageToken, null);
    assert.deepEqual(collectedIds, expectedIds);
    assert.equal(new Set(collectedIds).size, 5);
});

test("rejects an audit pagination token used with a different filter", async () => {
    const admin = adminAuth();

    await createListingAuditLog({
        actorUid: admin.uid,
        action: "merchant.suspended"
    });
    await createListingAuditLog({
        actorUid: admin.uid,
        action: "merchant.suspended"
    });

    const firstPage = await service.listAdminAuditLogs(
        {action: "merchant.suspended", pageSize: 1},
        admin
    );

    assert.ok(firstPage.nextPageToken);

    await assert.rejects(
        service.listAdminAuditLogs(
            {
                action: "merchant.reactivated",
                pageSize: 1,
                pageToken: firstPage.nextPageToken
            },
            admin
        ),
        error => error.code === "invalid-argument"
    );
});

test("returns only allowlisted audit fields", async () => {
    const admin = adminAuth();

    await createListingAuditLog({
        actorUid: admin.uid,
        extraFields: {
            privateInternalNote: "Do not expose",
            secretConfiguration: "Do not expose"
        }
    });

    const result = await service.listAdminAuditLogs({}, admin);

    assert.equal(result.auditLogs.length, 1);
    const returned = result.auditLogs[0];

    assert.equal(returned.actorUid, admin.uid);
    assert.equal(returned.action, "merchant.suspended");
    assert.equal(returned.reason, "Test audit entry");
    assert.ok(returned.createdAt);
    assert.equal(
        Object.hasOwn(returned, "privateInternalNote"),
        false
    );
    assert.equal(
        Object.hasOwn(returned, "secretConfiguration"),
        false
    );
});

test("returns an empty audit listing with a null cursor", async () => {
    const result = await service.listAdminAuditLogs(
        {action: "no.such.action"},
        adminAuth()
    );

    assert.deepEqual(result, {
        auditLogs: [],
        hasMore: false,
        nextPageToken: null
    });
});
