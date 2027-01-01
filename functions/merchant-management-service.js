"use strict";

const {
    FieldValue,
    FieldPath,
    Timestamp
} = require("firebase-admin/firestore");

const APPLICATION_COLLECTION = "merchantApplications";
const APPLICATION_SLOT_COLLECTION = "merchantApplicationSlots";

const APPLICATION_FIELDS = {
    businessName: {required: true, max: 120},
    tradingName: {required: false, max: 120},
    businessType: {required: true, max: 60},
    contactName: {required: true, max: 120},
    contactEmail: {required: true, max: 254},
    contactPhone: {required: true, max: 40},
    country: {required: true, max: 80},
    parish: {required: false, max: 80},
    businessAddress: {required: false, max: 300},
    businessDescription: {required: true, max: 2000}
};

function fail(code, message) {
    const error = new Error(message);
    error.code = code;
    throw error;
}

function validateApplicant(auth) {
    if (!auth || typeof auth.uid !== "string" || !auth.uid.trim()) {
        fail("unauthenticated", "Authentication is required.");
    }

    if (auth.token?.email_verified !== true) {
        fail("permission-denied", "A verified email address is required.");
    }
}

function validateApplicationData(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        fail("invalid-argument", "Invalid application data.");
    }

    const suppliedFields = Object.keys(data);
    const allowedFields = Object.keys(APPLICATION_FIELDS);

    const unexpectedFields = suppliedFields.filter(
        field => !allowedFields.includes(field)
    );

    if (unexpectedFields.length > 0) {
        fail("invalid-argument", "The application contains unsupported fields.");
    }

    const validated = {};

    for (const [field, rules] of Object.entries(APPLICATION_FIELDS)) {
        const value = data[field];

        if (value === undefined || value === null || value === "") {
            if (rules.required) {
                fail("invalid-argument", `${field} is required.`);
            }
            continue;
        }

        if (typeof value !== "string") {
            fail("invalid-argument", `${field} must be text.`);
        }

        const normalized = value.trim();

        if (!normalized) {
            if (rules.required) {
                fail("invalid-argument", `${field} is required.`);
            }
            continue;
        }

        if (normalized.length > rules.max) {
            fail("invalid-argument", `${field} exceeds the permitted length.`);
        }

        validated[field] = normalized;
    }

    const email = validated.contactEmail;

    if (
        email &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
        fail("invalid-argument", "Enter a valid contact email address.");
    }

    return validated;
}

function createMerchantManagementService({db, fieldValue = FieldValue}) {
    if (!db) {
        throw new Error("A Firestore database instance is required.");
    }

    async function submitMerchantApplication(data, auth) {
        validateApplicant(auth);

        const application = validateApplicationData(data);
        const applicantUid = auth.uid;

        const applicationRef = db.collection(APPLICATION_COLLECTION).doc();
        const slotRef = db
            .collection(APPLICATION_SLOT_COLLECTION)
            .doc(applicantUid);

        await db.runTransaction(async transaction => {
            const slotSnapshot = await transaction.get(slotRef);

            if (slotSnapshot.exists) {
                const slot = slotSnapshot.data();
                const pendingApplicationId = slot?.pendingApplicationId;

                if (
                    typeof pendingApplicationId !== "string" ||
                    !pendingApplicationId.trim()
                ) {
                    fail(
                        "failed-precondition",
                        "The existing application slot is invalid. Please contact support."
                    );
                }

                const pendingRef = db
                    .collection(APPLICATION_COLLECTION)
                    .doc(pendingApplicationId);

                const pendingSnapshot = await transaction.get(pendingRef);

                if (!pendingSnapshot.exists) {
                    fail(
                        "failed-precondition",
                        "The existing application slot references a missing application."
                    );
                }

                const pendingApplication = pendingSnapshot.data();

                if (
                    pendingApplication.applicantUid !== applicantUid ||
                    pendingApplication.status !== "pending"
                ) {
                    fail(
                        "failed-precondition",
                        "The existing application slot is inconsistent. Please contact support."
                    );
                }

                fail(
                    "already-exists",
                    "You already have an application awaiting review."
                );
            }

            // Detect an orphaned pending application if its slot is missing.
            const existingPendingQuery = db
                .collection(APPLICATION_COLLECTION)
                .where("applicantUid", "==", applicantUid)
                .where("status", "==", "pending")
                .limit(1);

            const existingPendingSnapshot =
                await transaction.get(existingPendingQuery);

            if (!existingPendingSnapshot.empty) {
                fail(
                    "failed-precondition",
                    "A pending application exists without its required slot. Please contact support."
                );
            }

            transaction.create(applicationRef, {
                ...application,
                applicantUid,
                status: "pending",
                submittedAt: fieldValue.serverTimestamp()
            });

            transaction.set(slotRef, {
                pendingApplicationId: applicationRef.id,
                createdAt: fieldValue.serverTimestamp(),
                updatedAt: fieldValue.serverTimestamp()
            });
        });

        return {
            applicationId: applicationRef.id,
            status: "pending"
        };
    }


    async function reviewMerchantApplication(data, auth) {
        if (!auth || typeof auth.uid !== "string" || !auth.uid.trim()) {
            fail("unauthenticated", "Authentication is required.");
        }

        if (auth.token?.admin !== true) {
            fail("permission-denied", "Administrator privileges are required.");
        }

        if (!data || typeof data !== "object" || Array.isArray(data)) {
            fail("invalid-argument", "Invalid application review data.");
        }

        const allowedFields = [
            "applicationId",
            "decision",
            "rejectionReason"
        ];

        if (Object.keys(data).some(field => !allowedFields.includes(field))) {
            fail("invalid-argument", "The review contains unsupported fields.");
        }

        const applicationId = data.applicationId;
        const decision = data.decision;
        const rejectionReason = data.rejectionReason;

        if (
            typeof applicationId !== "string" ||
            !applicationId.trim() ||
            applicationId.length > 150
        ) {
            fail("invalid-argument", "A valid application ID is required.");
        }

        if (decision !== "approve" && decision !== "reject") {
            fail("invalid-argument", "Decision must be approve or reject.");
        }

        let normalizedReason;

        if (decision === "reject") {
            if (
                typeof rejectionReason !== "string" ||
                !rejectionReason.trim() ||
                rejectionReason.trim().length > 1000
            ) {
                fail(
                    "invalid-argument",
                    "A rejection reason of no more than 1000 characters is required."
                );
            }

            normalizedReason = rejectionReason.trim();
        } else if (rejectionReason !== undefined) {
            fail(
                "invalid-argument",
                "A rejection reason is only permitted when rejecting an application."
            );
        }

        const applicationRef = db
            .collection(APPLICATION_COLLECTION)
            .doc(applicationId);

        const auditRef = db.collection("adminAuditLogs").doc();

        await db.runTransaction(async transaction => {
            const applicationSnapshot = await transaction.get(applicationRef);

            if (!applicationSnapshot.exists) {
                fail("not-found", "The merchant application was not found.");
            }

            const application = applicationSnapshot.data();

            if (application.status !== "pending") {
                fail(
                    "failed-precondition",
                    "Only pending applications can be reviewed."
                );
            }

            const applicantUid = application.applicantUid;

            if (
                typeof applicantUid !== "string" ||
                !applicantUid.trim()
            ) {
                fail(
                    "failed-precondition",
                    "The application has an invalid applicant identity."
                );
            }

            const slotRef = db
                .collection(APPLICATION_SLOT_COLLECTION)
                .doc(applicantUid);

            const merchantRef = db
                .collection("merchants")
                .doc(applicantUid);

            const slotSnapshot = await transaction.get(slotRef);

            if (
                !slotSnapshot.exists ||
                slotSnapshot.data()?.pendingApplicationId !== applicationId
            ) {
                fail(
                    "failed-precondition",
                    "The application coordination slot is missing or inconsistent."
                );
            }

            const approved = decision === "approve";

            if (approved) {
                const merchantSnapshot = await transaction.get(merchantRef);

                if (merchantSnapshot.exists) {
                    fail(
                        "failed-precondition",
                        "A merchant profile already exists for this applicant."
                    );
                }
            }
            const newStatus = approved ? "approved" : "rejected";
            const timestamp = fieldValue.serverTimestamp();

            const reviewedApplication = {
                status: newStatus,
                reviewedAt: timestamp,
                reviewedBy: auth.uid
            };

            if (!approved) {
                reviewedApplication.rejectionReason = normalizedReason;
            }

            transaction.update(applicationRef, reviewedApplication);

            if (approved) {
                const merchant = {
                    ownerUid: applicantUid,
                    status: "active",
                    approvedAt: timestamp,
                    approvedBy: auth.uid,
                    createdAt: timestamp,
                    updatedAt: timestamp
                };

                for (const field of Object.keys(APPLICATION_FIELDS)) {
                    if (application[field] !== undefined) {
                        merchant[field] = application[field];
                    }
                }

                transaction.create(merchantRef, merchant);
            }

            transaction.delete(slotRef);

            transaction.create(auditRef, {
                actorUid: auth.uid,
                action: approved
                    ? "merchant_application_approved"
                    : "merchant_application_rejected",
                targetType: "merchantApplication",
                targetId: applicationId,
                previousStatus: "pending",
                newStatus,
                ...(approved ? {} : {reason: normalizedReason}),
                createdAt: timestamp
            });
        });

        return {
            applicationId,
            status: decision === "approve" ? "approved" : "rejected"
        };
    }


    async function updateMerchantStatus(data, auth) {
        if (!auth || typeof auth.uid !== "string" || !auth.uid.trim()) {
            fail("unauthenticated", "Authentication is required.");
        }

        if (auth.token?.admin !== true) {
            fail("permission-denied", "Administrator privileges are required.");
        }

        if (!data || typeof data !== "object" || Array.isArray(data)) {
            fail("invalid-argument", "Invalid merchant status data.");
        }

        const allowedFields = ["merchantId", "status", "reason"];

        if (Object.keys(data).some(field => !allowedFields.includes(field))) {
            fail("invalid-argument", "The status update contains unsupported fields.");
        }

        const merchantId = data.merchantId;
        const newStatus = data.status;
        const reason = data.reason;

        if (
            typeof merchantId !== "string" ||
            !merchantId.trim() ||
            merchantId.trim().length > 128
        ) {
            fail("invalid-argument", "A valid merchant ID is required.");
        }

        if (newStatus !== "active" && newStatus !== "suspended") {
            fail(
                "invalid-argument",
                "Merchant status must be active or suspended."
            );
        }

        if (
            typeof reason !== "string" ||
            !reason.trim() ||
            reason.trim().length > 1000
        ) {
            fail(
                "invalid-argument",
                "A reason of no more than 1000 characters is required."
            );
        }

        const normalizedMerchantId = merchantId.trim();
        const normalizedReason = reason.trim();

        const merchantRef = db
            .collection("merchants")
            .doc(normalizedMerchantId);

        const auditRef = db.collection("adminAuditLogs").doc();

        await db.runTransaction(async transaction => {
            const merchantSnapshot = await transaction.get(merchantRef);

            if (!merchantSnapshot.exists) {
                fail("not-found", "The merchant profile was not found.");
            }

            const merchant = merchantSnapshot.data();
            const previousStatus = merchant.status;

            if (
                previousStatus !== "active" &&
                previousStatus !== "suspended"
            ) {
                fail(
                    "failed-precondition",
                    "The merchant has an invalid current status."
                );
            }

            if (previousStatus === newStatus) {
                fail(
                    "failed-precondition",
                    `The merchant is already ${newStatus}.`
                );
            }

            const action = newStatus === "suspended"
                ? "merchant_suspended"
                : "merchant_reactivated";

            const timestamp = fieldValue.serverTimestamp();

            transaction.update(merchantRef, {
                status: newStatus,
                updatedAt: timestamp
            });

            transaction.create(auditRef, {
                actorUid: auth.uid,
                action,
                targetType: "merchant",
                targetId: normalizedMerchantId,
                previousStatus,
                newStatus,
                reason: normalizedReason,
                createdAt: timestamp
            });
        });

        return {
            merchantId: normalizedMerchantId,
            status: newStatus
        };
    }

    async function listMerchantApplications(data, auth) {
        if (!auth || typeof auth.uid !== "string" || !auth.uid.trim()) {
            fail("unauthenticated", "Authentication is required.");
        }

        if (auth.token?.admin !== true) {
            fail("permission-denied", "Administrator privileges are required.");
        }

        if (data === undefined || data === null) {
            data = {};
        }

        if (typeof data !== "object" || Array.isArray(data)) {
            fail("invalid-argument", "Invalid application listing parameters.");
        }

        const allowedFields = ["status", "pageSize", "pageToken"];

        if (Object.keys(data).some(field => !allowedFields.includes(field))) {
            fail("invalid-argument", "The listing contains unsupported fields.");
        }

        const status = data.status === undefined ? "pending" : data.status;

        if (!["pending", "approved", "rejected"].includes(status)) {
            fail("invalid-argument", "Invalid application status filter.");
        }

        const pageSize = data.pageSize === undefined ? 20 : data.pageSize;

        if (
            !Number.isInteger(pageSize) ||
            pageSize < 1 ||
            pageSize > 50
        ) {
            fail("invalid-argument", "Page size must be between 1 and 50.");
        }

        let cursor;

        if (data.pageToken !== undefined) {
            if (
                typeof data.pageToken !== "string" ||
                !data.pageToken ||
                data.pageToken.length > 2048
            ) {
                fail("invalid-argument", "Invalid pagination cursor.");
            }

            try {
                const decoded = Buffer.from(
                    data.pageToken,
                    "base64url"
                ).toString("utf8");

                if (
                    Buffer.from(decoded, "utf8").toString("base64url") !==
                    data.pageToken
                ) {
                    fail("invalid-argument", "Invalid pagination cursor.");
                }

                cursor = JSON.parse(decoded);

                const expectedKeys = [
                    "v",
                    "status",
                    "seconds",
                    "nanoseconds",
                    "applicationId"
                ];

                if (
                    !cursor ||
                    typeof cursor !== "object" ||
                    Array.isArray(cursor) ||
                    Object.keys(cursor).length !== expectedKeys.length ||
                    expectedKeys.some(key => !Object.hasOwn(cursor, key)) ||
                    cursor.v !== 1 ||
                    cursor.status !== status ||
                    !Number.isSafeInteger(cursor.seconds) ||
                    cursor.seconds < -62135596800 ||
                    cursor.seconds > 253402300799 ||
                    !Number.isInteger(cursor.nanoseconds) ||
                    cursor.nanoseconds < 0 ||
                    cursor.nanoseconds > 999999999 ||
                    typeof cursor.applicationId !== "string" ||
                    !cursor.applicationId.trim() ||
                    cursor.applicationId.length > 150
                ) {
                    fail("invalid-argument", "Invalid pagination cursor.");
                }
            } catch (error) {
                if (error.code === "invalid-argument") {
                    throw error;
                }

                fail("invalid-argument", "Invalid pagination cursor.");
            }
        }

        let query = db
            .collection(APPLICATION_COLLECTION)
            .where("status", "==", status)
            .orderBy("submittedAt", "desc")
            .orderBy(FieldPath.documentId(), "asc");

        if (cursor) {
            query = query.startAfter(
                new Timestamp(cursor.seconds, cursor.nanoseconds),
                cursor.applicationId
            );
        }

        const snapshot = await query.limit(pageSize + 1).get();
        const hasMore = snapshot.docs.length > pageSize;
        const pageDocs = snapshot.docs.slice(0, pageSize);

        const responseFields = [
            "applicantUid",
            "businessName",
            "tradingName",
            "businessType",
            "contactName",
            "contactEmail",
            "contactPhone",
            "country",
            "parish",
            "businessAddress",
            "businessDescription",
            "status",
            "reviewedBy",
            "rejectionReason"
        ];

        const applications = pageDocs.map(document => {
            const application = document.data();
            const result = {
                applicationId: document.id
            };

            for (const field of responseFields) {
                if (application[field] !== undefined) {
                    result[field] = application[field];
                }
            }

            const submittedAt = application.submittedAt;

            if (
                !submittedAt ||
                !Number.isInteger(submittedAt.seconds) ||
                !Number.isInteger(submittedAt.nanoseconds)
            ) {
                fail(
                    "failed-precondition",
                    "An application has an invalid submission timestamp."
                );
            }

            result.submittedAt = {
                seconds: submittedAt.seconds,
                nanoseconds: submittedAt.nanoseconds
            };

            if (
                application.reviewedAt !== undefined &&
                application.reviewedAt !== null
            ) {
                const reviewedAt = application.reviewedAt;

                if (
                    !Number.isInteger(reviewedAt.seconds) ||
                    reviewedAt.seconds < -62135596800 ||
                    reviewedAt.seconds > 253402300799 ||
                    !Number.isInteger(reviewedAt.nanoseconds) ||
                    reviewedAt.nanoseconds < 0 ||
                    reviewedAt.nanoseconds > 999999999
                ) {
                    fail(
                        "failed-precondition",
                        "An application has an invalid review timestamp."
                    );
                }

                result.reviewedAt = {
                    seconds: reviewedAt.seconds,
                    nanoseconds: reviewedAt.nanoseconds
                };
            }

            return result;
        });

        let nextPageToken = null;

        if (hasMore && pageDocs.length > 0) {
            const lastApplication = pageDocs[pageDocs.length - 1];
            const timestamp = lastApplication.get("submittedAt");

            nextPageToken = Buffer.from(
                JSON.stringify({
                    v: 1,
                    status,
                    seconds: timestamp.seconds,
                    nanoseconds: timestamp.nanoseconds,
                    applicationId: lastApplication.id
                }),
                "utf8"
            ).toString("base64url");
        }

        return {
            applications,
            hasMore,
            nextPageToken
        };
    }


    function validateAdminListingRequest(data, allowedFields, message) {
        if (data === undefined || data === null) {
            data = {};
        }

        if (typeof data !== "object" || Array.isArray(data)) {
            fail("invalid-argument", message);
        }

        if (Object.keys(data).some(field => !allowedFields.includes(field))) {
            fail("invalid-argument", "The listing contains unsupported fields.");
        }

        const pageSize = data.pageSize === undefined ? 20 : data.pageSize;

        if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
            fail("invalid-argument", "Page size must be between 1 and 50.");
        }

        return {data, pageSize};
    }

    function decodeAdminCursor(token, expectedKeys, matches) {
        if (token === undefined) {
            return null;
        }

        if (
            typeof token !== "string" ||
            !token ||
            token.length > 2048
        ) {
            fail("invalid-argument", "Invalid pagination cursor.");
        }

        try {
            const decoded = Buffer.from(token, "base64url").toString("utf8");

            if (Buffer.from(decoded, "utf8").toString("base64url") !== token) {
                fail("invalid-argument", "Invalid pagination cursor.");
            }

            const cursor = JSON.parse(decoded);

            if (
                !cursor ||
                typeof cursor !== "object" ||
                Array.isArray(cursor) ||
                Object.keys(cursor).length !== expectedKeys.length ||
                expectedKeys.some(key => !Object.hasOwn(cursor, key)) ||
                cursor.v !== 1 ||
                !matches(cursor) ||
                !Number.isSafeInteger(cursor.seconds) ||
                cursor.seconds < -62135596800 ||
                cursor.seconds > 253402300799 ||
                !Number.isInteger(cursor.nanoseconds) ||
                cursor.nanoseconds < 0 ||
                cursor.nanoseconds > 999999999
            ) {
                fail("invalid-argument", "Invalid pagination cursor.");
            }

            return cursor;
        } catch (error) {
            if (error.code === "invalid-argument") {
                throw error;
            }

            fail("invalid-argument", "Invalid pagination cursor.");
        }
    }

    function serializeAdminTimestamp(value, field, required = false) {
        if (value === undefined || value === null) {
            if (required) {
                fail(
                    "failed-precondition",
                    `A record has an invalid ${field} timestamp.`
                );
            }
            return undefined;
        }

        if (
            !Number.isInteger(value.seconds) ||
            value.seconds < -62135596800 ||
            value.seconds > 253402300799 ||
            !Number.isInteger(value.nanoseconds) ||
            value.nanoseconds < 0 ||
            value.nanoseconds > 999999999
        ) {
            fail(
                "failed-precondition",
                `A record has an invalid ${field} timestamp.`
            );
        }

        return {
            seconds: value.seconds,
            nanoseconds: value.nanoseconds
        };
    }

    async function listMerchants(data, auth) {
        if (!auth || typeof auth.uid !== "string" || !auth.uid.trim()) {
            fail("unauthenticated", "Authentication is required.");
        }

        if (auth.token?.admin !== true) {
            fail("permission-denied", "Administrator privileges are required.");
        }

        const {data: params, pageSize} = validateAdminListingRequest(
            data,
            ["status", "pageSize", "pageToken"],
            "Invalid merchant listing parameters."
        );

        const status = params.status === undefined ? "active" : params.status;

        if (!["active", "suspended"].includes(status)) {
            fail("invalid-argument", "Invalid merchant status filter.");
        }

        const cursor = decodeAdminCursor(
            params.pageToken,
            ["v", "status", "seconds", "nanoseconds", "merchantId"],
            value =>
                value.status === status &&
                typeof value.merchantId === "string" &&
                !!value.merchantId.trim() &&
                value.merchantId.length <= 150
        );

        let query = db.collection("merchants")
            .where("status", "==", status)
            .orderBy("createdAt", "desc")
            .orderBy(FieldPath.documentId(), "asc");

        if (cursor) {
            query = query.startAfter(
                new Timestamp(cursor.seconds, cursor.nanoseconds),
                cursor.merchantId
            );
        }

        const snapshot = await query.limit(pageSize + 1).get();
        const hasMore = snapshot.docs.length > pageSize;
        const pageDocs = snapshot.docs.slice(0, pageSize);

        const responseFields = [
            "ownerUid",
            "businessName",
            "tradingName",
            "businessType",
            "contactName",
            "contactEmail",
            "contactPhone",
            "country",
            "parish",
            "businessAddress",
            "businessDescription",
            "status",
            "approvedBy"
        ];

        const merchants = pageDocs.map(document => {
            const merchant = document.data();
            const result = {merchantId: document.id};

            for (const field of responseFields) {
                if (merchant[field] !== undefined) {
                    result[field] = merchant[field];
                }
            }

            for (const field of ["approvedAt", "createdAt", "updatedAt"]) {
                const timestamp = serializeAdminTimestamp(
                    merchant[field],
                    field,
                    field === "createdAt"
                );

                if (timestamp !== undefined) {
                    result[field] = timestamp;
                }
            }

            return result;
        });

        let nextPageToken = null;

        if (hasMore && pageDocs.length > 0) {
            const lastMerchant = pageDocs[pageDocs.length - 1];
            const timestamp = lastMerchant.get("createdAt");

            nextPageToken = Buffer.from(
                JSON.stringify({
                    v: 1,
                    status,
                    seconds: timestamp.seconds,
                    nanoseconds: timestamp.nanoseconds,
                    merchantId: lastMerchant.id
                }),
                "utf8"
            ).toString("base64url");
        }

        return {merchants, hasMore, nextPageToken};
    }

    async function listAdminAuditLogs(data, auth) {
        if (!auth || typeof auth.uid !== "string" || !auth.uid.trim()) {
            fail("unauthenticated", "Authentication is required.");
        }

        if (auth.token?.admin !== true) {
            fail("permission-denied", "Administrator privileges are required.");
        }

        const {data: params, pageSize} = validateAdminListingRequest(
            data,
            ["action", "targetType", "targetId", "pageSize", "pageToken"],
            "Invalid audit listing parameters."
        );

        const filterFields = ["action", "targetType", "targetId"];
        const suppliedFilters = filterFields.filter(
            field => params[field] !== undefined
        );

        if (suppliedFilters.length > 1) {
            fail(
                "invalid-argument",
                "Only one audit filter may be supplied at a time."
            );
        }

        const filterField = suppliedFilters[0] || null;
        const filterValue = filterField ? params[filterField] : null;

        if (
            filterField &&
            (
                typeof filterValue !== "string" ||
                !filterValue.trim() ||
                filterValue.trim().length > 200
            )
        ) {
            fail("invalid-argument", `Invalid audit ${filterField} filter.`);
        }

        const normalizedFilterValue = filterField
            ? filterValue.trim()
            : null;

        const cursor = decodeAdminCursor(
            params.pageToken,
            [
                "v",
                "filterField",
                "filterValue",
                "seconds",
                "nanoseconds",
                "logId"
            ],
            value =>
                value.filterField === filterField &&
                value.filterValue === normalizedFilterValue &&
                typeof value.logId === "string" &&
                !!value.logId.trim() &&
                value.logId.length <= 150
        );

        let query = db.collection("adminAuditLogs");

        if (filterField) {
            query = query.where(filterField, "==", normalizedFilterValue);
        }

        query = query
            .orderBy("createdAt", "desc")
            .orderBy(FieldPath.documentId(), "asc");

        if (cursor) {
            query = query.startAfter(
                new Timestamp(cursor.seconds, cursor.nanoseconds),
                cursor.logId
            );
        }

        const snapshot = await query.limit(pageSize + 1).get();
        const hasMore = snapshot.docs.length > pageSize;
        const pageDocs = snapshot.docs.slice(0, pageSize);

        const responseFields = [
            "actorUid",
            "action",
            "targetType",
            "targetId",
            "previousStatus",
            "newStatus",
            "reason"
        ];

        const auditLogs = pageDocs.map(document => {
            const audit = document.data();
            const result = {logId: document.id};

            for (const field of responseFields) {
                if (audit[field] !== undefined) {
                    result[field] = audit[field];
                }
            }

            result.createdAt = serializeAdminTimestamp(
                audit.createdAt,
                "createdAt",
                true
            );

            return result;
        });

        let nextPageToken = null;

        if (hasMore && pageDocs.length > 0) {
            const lastLog = pageDocs[pageDocs.length - 1];
            const timestamp = lastLog.get("createdAt");

            nextPageToken = Buffer.from(
                JSON.stringify({
                    v: 1,
                    filterField,
                    filterValue: normalizedFilterValue,
                    seconds: timestamp.seconds,
                    nanoseconds: timestamp.nanoseconds,
                    logId: lastLog.id
                }),
                "utf8"
            ).toString("base64url");
        }

        return {auditLogs, hasMore, nextPageToken};
    }

    return {
        submitMerchantApplication,
        listMerchantApplications,
        listMerchants,
        listAdminAuditLogs,
        reviewMerchantApplication,
        updateMerchantStatus
    };
}

module.exports = {
    createMerchantManagementService,
    validateApplicant,
    validateApplicationData
};
