
const {onRequest, onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");

const {searchEbayProducts} = require("./ebay-search");

const {initializeApp, getApps} = require("firebase-admin/app");
const {getFirestore} = require("firebase-admin/firestore");

const {
    createMerchantManagementService
} = require("./merchant-management-service");

const adminApp = getApps().length > 0
    ? getApps()[0]
    : initializeApp();

const merchantManagementService = createMerchantManagementService({
    db: getFirestore(adminApp)
});


const EBAY_CLIENT_ID = defineSecret("EBAY_CLIENT_ID");
const EBAY_CLIENT_SECRET = defineSecret("EBAY_CLIENT_SECRET");
const EBAY_CAMPAIGN_ID = defineSecret("EBAY_CAMPAIGN_ID");

const PRODUCTION_ORIGIN = "https://store.adassa.com.jm";

const LOCAL_DEVELOPMENT_ORIGINS = [
    "http://localhost:4000",
    "http://127.0.0.1:4000",
    "http://localhost:4001",
    "http://127.0.0.1:4001"
];

const ALLOWED_ORIGINS =
        process.env.FUNCTIONS_EMULATOR === "true"
        ? [PRODUCTION_ORIGIN, ...LOCAL_DEVELOPMENT_ORIGINS]
        : [PRODUCTION_ORIGIN];

/**
 * Public diagnostic endpoint.
 */
exports.health = onRequest(
        {
            region: "us-east1",
            cors: ALLOWED_ORIGINS,
            maxInstances: 5
        },
        (req, res) => {
    res.set("Cache-Control", "no-store");

    if (req.method !== "GET") {
        res.set("Allow", "GET");
        return res.status(405).json({
            error: "method-not-allowed"
        });
    }

    return res.status(200).json({
        service: "adassa-store-api",
        status: "ok"
    });
}
);

/**
 * Public, read-only product search.
 *
 * Marketplace results are transient and are never persisted.
 */
exports.searchProducts = onRequest(
        {
            region: "us-east1",
            cors: ALLOWED_ORIGINS,
            maxInstances: 5,
            timeoutSeconds: 30,
            memory: "256MiB",
            secrets: [
                EBAY_CLIENT_ID,
                EBAY_CLIENT_SECRET,
                EBAY_CAMPAIGN_ID
            ]
        },
        async (req, res) => {
    res.set("Cache-Control", "no-store");

    if (req.method !== "GET") {
        res.set("Allow", "GET");
        return res.status(405).json({
            error: "method-not-allowed"
        });
    }

    const query = req.query.q;
    const requestedLimit = req.query.limit ?? "12";

    if (
            typeof query !== "string" ||
            !query.trim() ||
            query.trim().length > 100
            ) {
        return res.status(400).json({
            error: "invalid-query",
            message: "Enter a search term of up to 100 characters."
        });
    }

    const limit = Number(requestedLimit);

    if (
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 50
            ) {
        return res.status(400).json({
            error: "invalid-limit",
            message: "The result limit must be between 1 and 50."
        });
    }

    try {
        const result = await searchEbayProducts({
            query: query.trim(),
            limit,
            clientId: EBAY_CLIENT_ID.value(),
            clientSecret: EBAY_CLIENT_SECRET.value(),
            campaignId: EBAY_CAMPAIGN_ID.value(),
            marketplaceId:
                    process.env.EBAY_MARKETPLACE_ID || "EBAY_US"
        });

        return res.status(200).json(result);

    } catch (error) {
        // Keep technical details in server logs only.
        console.error(
                "ADASSA Store product search failed:",
                error.message
                );

        return res.status(502).json({
            error: "search-unavailable",
            message: "Product search is temporarily unavailable. Please try again later."
        });
    }
}
);

/**
 * Submit a merchant application.
 *
 * Requires an authenticated user with a verified email address.
 * Application data is validated and persisted by the merchant service.
 */
exports.submitMerchantApplication = onCall(
    {
        region: "us-east1",
        cors: ALLOWED_ORIGINS,
        maxInstances: 5
    },
    async request => {
        try {
            return await merchantManagementService
                .submitMerchantApplication(request.data, request.auth);

        } catch (error) {
            const allowedCodes = [
                "unauthenticated",
                "permission-denied",
                "invalid-argument",
                "already-exists",
                "failed-precondition"
            ];

            if (allowedCodes.includes(error.code)) {
                throw new HttpsError(error.code, error.message);
            }

            console.error(
                "ADASSA Store merchant application submission failed:",
                error.message
            );

            throw new HttpsError(
                "internal",
                "Your application could not be submitted. Please try again later."
            );
        }
    }
);

/**
 * List merchant applications for the protected administrator review queue.
 *
 * Requires an administrator with the trusted admin custom claim.
 * Application records are retrieved through the Admin SDK and are never
 * exposed through unrestricted browser Firestore access.
 */
exports.listMerchantApplications = onCall(
    {
        region: "us-east1",
        cors: ALLOWED_ORIGINS,
        maxInstances: 5
    },
    async request => {
        try {
            return await merchantManagementService
                .listMerchantApplications(request.data, request.auth);

        } catch (error) {
            const allowedCodes = [
                "unauthenticated",
                "permission-denied",
                "invalid-argument",
                "failed-precondition"
            ];

            if (allowedCodes.includes(error.code)) {
                throw new HttpsError(error.code, error.message);
            }

            console.error(
                "ADASSA Store merchant application listing failed:",
                error.message
            );

            throw new HttpsError(
                "internal",
                "Merchant applications could not be retrieved. Please try again later."
            );
        }
    }
);

/**
 * List merchant profiles for the protected administrator dashboard.
 *
 * Requires an administrator with the trusted admin custom claim.
 */
exports.listMerchants = onCall(
    {
        region: "us-east1",
        cors: ALLOWED_ORIGINS,
        maxInstances: 5
    },
    async request => {
        try {
            return await merchantManagementService
                .listMerchants(request.data, request.auth);

        } catch (error) {
            const allowedCodes = [
                "unauthenticated",
                "permission-denied",
                "invalid-argument",
                "failed-precondition"
            ];

            if (allowedCodes.includes(error.code)) {
                throw new HttpsError(error.code, error.message);
            }

            console.error(
                "ADASSA Store merchant listing failed:",
                error.message
            );

            throw new HttpsError(
                "internal",
                "Merchants could not be retrieved. Please try again later."
            );
        }
    }
);

/**
 * List administrator audit history.
 *
 * Requires an administrator with the trusted admin custom claim.
 * Audit records are retrieved through the Admin SDK and remain inaccessible
 * to browser clients through direct Firestore access.
 */
exports.listAdminAuditLogs = onCall(
    {
        region: "us-east1",
        cors: ALLOWED_ORIGINS,
        maxInstances: 5
    },
    async request => {
        try {
            return await merchantManagementService
                .listAdminAuditLogs(request.data, request.auth);

        } catch (error) {
            const allowedCodes = [
                "unauthenticated",
                "permission-denied",
                "invalid-argument",
                "failed-precondition"
            ];

            if (allowedCodes.includes(error.code)) {
                throw new HttpsError(error.code, error.message);
            }

            console.error(
                "ADASSA Store audit listing failed:",
                error.message
            );

            throw new HttpsError(
                "internal",
                "Audit history could not be retrieved. Please try again later."
            );
        }
    }
);

/**
 * Update a merchant's operational status.
 *
 * Requires an administrator with the trusted admin custom claim.
 * Suspension and reactivation are performed atomically with audit logging.
 */
exports.updateMerchantStatus = onCall(
    {
        region: "us-east1",
        cors: ALLOWED_ORIGINS,
        maxInstances: 5
    },
    async request => {
        try {
            return await merchantManagementService
                .updateMerchantStatus(request.data, request.auth);

        } catch (error) {
            const allowedCodes = [
                "unauthenticated",
                "permission-denied",
                "invalid-argument",
                "not-found",
                "failed-precondition"
            ];

            if (allowedCodes.includes(error.code)) {
                throw new HttpsError(error.code, error.message);
            }

            console.error(
                "ADASSA Store merchant status update failed:",
                error.message
            );

            throw new HttpsError(
                "internal",
                "The merchant status could not be updated. Please try again later."
            );
        }
    }
);

/**
 * Review a merchant application.
 *
 * Requires an administrator with the trusted admin custom claim.
 * Approval or rejection is performed atomically by the merchant service.
 */
exports.reviewMerchantApplication = onCall(
    {
        region: "us-east1",
        cors: ALLOWED_ORIGINS,
        maxInstances: 5
    },
    async request => {
        try {
            return await merchantManagementService
                .reviewMerchantApplication(request.data, request.auth);

        } catch (error) {
            const allowedCodes = [
                "unauthenticated",
                "permission-denied",
                "invalid-argument",
                "not-found",
                "failed-precondition"
            ];

            if (allowedCodes.includes(error.code)) {
                throw new HttpsError(error.code, error.message);
            }

            console.error(
                "ADASSA Store merchant application review failed:",
                error.message
            );

            throw new HttpsError(
                "internal",
                "The application could not be reviewed. Please try again later."
            );
        }
    }
);
