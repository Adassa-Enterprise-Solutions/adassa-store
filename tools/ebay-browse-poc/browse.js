
import { getApplicationAccessToken } from "./oauth.js";

const API_BASE_URL =
        "https://api.ebay.com/buy/browse/v1";

const SEARCH_API_URL =
        `${API_BASE_URL}/item_summary/search`;

const ITEM_API_URL =
        `${API_BASE_URL}/item`;

function assertMarketplaceId(marketplaceId) {
    if (
            typeof marketplaceId !== "string" ||
            !marketplaceId.trim() ||
            marketplaceId !== marketplaceId.trim()
            ) {
        throw new Error("Invalid eBay marketplace ID.");
    }
}

function assertBrowseObjectResponse(result) {
    if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result)
            ) {
        throw new Error(
                "eBay Browse API returned an invalid response."
                );
    }

    return result;
}

function assertBrowseResponse(result) {
    assertBrowseObjectResponse(result);

    if (
            result.itemSummaries !== undefined &&
            !Array.isArray(result.itemSummaries)
            ) {
        throw new Error(
                "eBay Browse API returned an invalid itemSummaries field."
                );
    }

    const itemCount = result.itemSummaries?.length ?? 0;

    if (
            result.total !== undefined &&
            (
                    !Number.isInteger(result.total) ||
                    result.total < itemCount
                    )
            ) {
        throw new Error(
                "eBay Browse API returned an invalid total."
                );
    }

    return result;
}

function getApiErrorMessage(result) {
    if (Array.isArray(result?.errors)) {
        const messages = result.errors
                .map(error => error?.message)
                .filter(message =>
                    typeof message === "string" && message.trim()
                );

        if (messages.length > 0) {
            return messages.join("; ");
        }
    }

    return "No error description supplied.";
}

async function requestBrowse(
        url,
        marketplaceId,
        campaignId,
        dependencies
        ) {
    const {
        fetchImpl = globalThis.fetch,
        getAccessToken = getApplicationAccessToken
    } = dependencies ?? {};

    if (typeof fetchImpl !== "function") {
        throw new Error(
                "A valid fetch implementation is required."
                );
    }

    if (typeof getAccessToken !== "function") {
        throw new Error(
                "A valid access token provider is required."
                );
    }

    const token = await getAccessToken();

    if (
            !token ||
            typeof token.accessToken !== "string" ||
            !token.accessToken.trim()
            ) {
        throw new Error(
                "The OAuth provider returned an invalid access token."
                );
    }

    const response = await fetchImpl(url, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${token.accessToken}`,
            "X-EBAY-C-ENDUSERCTX":
                    `affiliateCampaignId=${campaignId}`,
            "X-EBAY-C-MARKETPLACE-ID": marketplaceId,
            Accept: "application/json"
        },
        signal: AbortSignal.timeout(20000)
    });

    // Distinguish malformed JSON from a valid JSON null response.
    let result;
    let jsonParsed = true;

    try {
        result = await response.json();
    } catch {
        jsonParsed = false;
    }

    if (!response.ok) {
        throw new Error(
                `Browse API failed (HTTP ${response.status}): ${getApiErrorMessage(result)}`
                );
    }

    if (!jsonParsed) {
        throw new Error(
                "eBay Browse API returned invalid JSON."
                );
    }

    return assertBrowseObjectResponse(result);
}

export async function searchItems(
        query,
        limit = 5,
        marketplaceId = process.env.EBAY_MARKETPLACE_ID || "EBAY_US",
        dependencies = {}
) {
    const campaignId = process.env.EBAY_CAMPAIGN_ID;

    if (!campaignId) {
        throw new Error("EBAY_CAMPAIGN_ID is missing.");
    }

    if (typeof query !== "string" || !query.trim()) {
        throw new Error(
                "A product search keyword is required."
                );
    }

    const normalizedQuery = query.trim();

    if (normalizedQuery.length > 100) {
        throw new Error(
                "Search query must not exceed 100 characters."
                );
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        throw new Error(
                "Search limit must be an integer between 1 and 50."
                );
    }

    assertMarketplaceId(marketplaceId);

    const url = new URL(SEARCH_API_URL);

    url.searchParams.set("q", normalizedQuery);
    url.searchParams.set("limit", String(limit));

    const result = await requestBrowse(
            url,
            marketplaceId,
            campaignId,
            dependencies
            );

    return assertBrowseResponse(result);
}

export async function getItem(
        itemId,
        marketplaceId = process.env.EBAY_MARKETPLACE_ID || "EBAY_US",
        dependencies = {}
) {
    const campaignId = process.env.EBAY_CAMPAIGN_ID;

    if (!campaignId) {
        throw new Error("EBAY_CAMPAIGN_ID is missing.");
    }

    if (typeof itemId !== "string" || !itemId.trim()) {
        throw new Error(
                "A valid eBay item ID is required."
                );
    }

    const normalizedItemId = itemId.trim();

    assertMarketplaceId(marketplaceId);

    const url = new URL(
            `${ITEM_API_URL}/${encodeURIComponent(normalizedItemId)}`
            );

    url.searchParams.set("fieldgroups", "PRODUCT");

    return requestBrowse(
            url,
            marketplaceId,
            campaignId,
            dependencies
            );
}
