export function createOffer( {
id,
        productId,
        provider,
        offerType,
        externalProductId = null,
        marketplace = null,
        price = null,
        availability = {},
        condition = null,
        purchaseUrl = null,
        shipping = [],
        seller = null,
        providerData = {},
        lastUpdated = new Date().toISOString()
        }) {
    return {
        schemaVersion: "1.0",
        id,
        productId,
        provider,
        offerType,
        externalProductId,
        marketplace,
        price,
        availability: {
            status: availability?.status ?? "unknown",
            quantity: availability?.quantity ?? null
        },
        condition,
        purchaseUrl,
        shipping: Array.isArray(shipping)
                ? [...shipping]
                : [],
        seller,
        providerData:
                providerData &&
                typeof providerData === "object" &&
                !Array.isArray(providerData)
                ? structuredClone(providerData)
                : {},
        lastUpdated
    };
}
