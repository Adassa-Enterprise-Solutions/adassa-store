const API_BASE_URL = "https://api.ebay.com/buy/browse/v1";
const TOKEN_URL = "https://api.ebay.com/identity/v1/oauth2/token";
const OAUTH_SCOPE = "https://api.ebay.com/oauth/api_scope";

function safeHttpsUrl(value) {
    if (typeof value !== "string" || !value.trim()) {
        return null;
    }

    try {
        const url = new URL(value);

        return url.protocol === "https:" && url.hostname
                ? url.href
                : null;
    } catch {
        return null;
    }
}

function safePurchaseUrl(value) {
    if (typeof value !== "string" || !value.trim()) {
        return null;
    }

    try {
        const url = new URL(value);
        const hostname = url.hostname.toLowerCase();

        const isEbayDomain =
                hostname === "ebay.com" ||
                hostname.endsWith(".ebay.com");

        if (url.protocol !== "https:" || !isEbayDomain) {
            return null;
        }

        return url.href;
    } catch {
        return null;
    }
}

function normalizeMoney(money) {
    if (!money || typeof money !== "object") {
        return null;
    }

    const amount = String(money.value ?? "").trim();
    const currency = String(money.currency ?? "").trim();

    // Zero-priced listings are valid and must be retained.
    if (
            !/^(?:0|[1-9]\d*)(?:\.\d{1,4})?$/.test(amount) ||
            !/^[A-Z]{3}$/.test(currency)
            ) {
        return null;
    }

    try {
        new Intl.NumberFormat("en", {
            style: "currency",
            currency
        });
    } catch {
        return null;
    }

    return {
        amount,
        currency
    };
}

function normalizeShipping(options) {
    if (!Array.isArray(options)) {
        return [];
    }

    return options
            .filter(option => option && typeof option === "object")
            .map(option => ({
                    cost: normalizeMoney(option.shippingCost),
                    service: typeof option.shippingServiceCode === "string"
                            ? option.shippingServiceCode
                            : null
                }))
            .filter(shipping =>
                shipping.cost !== null || shipping.service !== null
            );
}

function normalizeBrand(item) {
    if (typeof item.brand === "string" && item.brand.trim()) {
        return item.brand.trim();
    }

    if (!Array.isArray(item.localizedAspects)) {
        return null;
    }

    const brandAspect = item.localizedAspects.find(aspect =>
        aspect &&
                typeof aspect.name === "string" &&
                aspect.name.trim().toLowerCase() === "brand"
    );

    return typeof brandAspect?.value === "string"
            ? brandAspect.value.trim() || null
            : null;
}

function mapListing(item) {
    const title = typeof item.title === "string"
            ? item.title.trim()
            : "";

    if (!title) {
        return null;
    }

    const images = [
        item.image?.imageUrl,
        ...(Array.isArray(item.additionalImages)
                ? item.additionalImages.map(image => image?.imageUrl)
                : [])
    ]
            .map(safeHttpsUrl)
            .filter(Boolean);

    const sellerName = typeof item.seller?.username === "string"
            ? item.seller.username.trim()
            : null;

    return {
        product: {
            title,
            brand: normalizeBrand(item),
            images: {
                primary: images[0] ?? null
            }
        },
        offer: {
            provider: "eBay",
            price: normalizeMoney(item.price),
            condition: typeof item.condition === "string"
                    ? item.condition
                    : null,
            seller: sellerName
                    ? {name: sellerName}
            : null,
            shipping: normalizeShipping(item.shippingOptions),
            purchaseUrl: safePurchaseUrl(item.itemAffiliateWebUrl)
        }
    };
}

async function getAccessToken(clientId, clientSecret) {
    if (!clientId || !clientSecret) {
        throw new Error("eBay OAuth credentials are not configured.");
    }

    const credentials = Buffer
            .from(`${clientId}:${clientSecret}`)
            .toString("base64");

    const body = new URLSearchParams({
        grant_type: "client_credentials",
        scope: OAUTH_SCOPE
    });

    const response = await fetch(TOKEN_URL, {
        method: "POST",
        headers: {
            Authorization: `Basic ${credentials}`,
            "Content-Type": "application/x-www-form-urlencoded"
        },
        body,
        signal: AbortSignal.timeout(15000)
    });

    const result = await response.json().catch(() => null);

    if (
            !response.ok ||
            typeof result?.access_token !== "string" ||
            !result.access_token.trim()
            ) {
        throw new Error("eBay authentication failed.");
    }

    return result.access_token;
}

async function searchBrowseApi( {
query,
        limit,
        marketplaceId,
        campaignId,
        accessToken
        }) {
    const url = new URL(`${API_BASE_URL}/item_summary/search`);

    url.searchParams.set("q", query);
    url.searchParams.set("limit", String(limit));

    const response = await fetch(url, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${accessToken}`,
            "X-EBAY-C-ENDUSERCTX": `affiliateCampaignId=${campaignId}`,
            "X-EBAY-C-MARKETPLACE-ID": marketplaceId,
            Accept: "application/json"
        },
        signal: AbortSignal.timeout(20000)
    });

    const result = await response.json().catch(() => null);

    if (!response.ok) {
        throw new Error("eBay product search failed.");
    }

    if (
            !result ||
            typeof result !== "object" ||
            !Array.isArray(result.itemSummaries ?? [])
            ) {
        throw new Error("eBay returned an invalid search response.");
    }

    return result;
}

async function searchEbayProducts( {
query,
        limit = 12,
        clientId,
        clientSecret,
        campaignId,
        marketplaceId = "EBAY_US"
        }) {
    const accessToken = await getAccessToken(
            clientId,
            clientSecret
            );

    const result = await searchBrowseApi({
        query,
        limit,
        marketplaceId,
        campaignId,
        accessToken
    });

    const products = (result.itemSummaries ?? [])
            .map(mapListing)
            .filter(Boolean);

    return {
        query,
        provider: "ebay",
        total: Number.isInteger(result.total)
                ? result.total
                : products.length,
        returned: products.length,
        products
    };
}

module.exports = {
    searchEbayProducts,
    normalizeMoney,
    mapListing,
    safePurchaseUrl
};