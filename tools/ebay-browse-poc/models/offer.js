import {
omitUndefinedProperties
        } from "../utils/omit-undefined-properties.js";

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
        ownership = null,
        lastUpdated = new Date().toISOString()
        }) {
    const validAvailability =
            availability &&
            typeof availability === "object" &&
            !Array.isArray(availability)
            ? availability
            : {};

    const validSeller =
            seller &&
            typeof seller === "object" &&
            !Array.isArray(seller)
            ? seller
            : null;

    const validShipping = Array.isArray(shipping)
            ? shipping
            : [];

    const validProviderData =
            providerData &&
            typeof providerData === "object" &&
            !Array.isArray(providerData)
            ? providerData
            : {};

    return omitUndefinedProperties({
        schemaVersion: "1.0",
        id,
        productId,
        provider,
        offerType,
        externalProductId,
        marketplace,
        price,
        availability: {
            status: validAvailability.status ?? "unknown",
            quantity: validAvailability.quantity ?? null
        },
        condition,
        purchaseUrl,
        shipping: validShipping,
        seller: validSeller,
        providerData: validProviderData,
        ownership,
        lastUpdated
    });
}
