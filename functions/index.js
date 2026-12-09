
const {onRequest} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");

const {searchEbayProducts} = require("./ebay-search");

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
