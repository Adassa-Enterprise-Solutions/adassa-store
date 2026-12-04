
import { createProduct } from "./models/product.js";
import { createOffer } from "./models/offer.js";

const first = (...values) =>
    values.find(value => value !== undefined && value !== null) ?? null;

const asArray = value =>
    Array.isArray(value) ? value : [];

function normalizeMoney(money) {
    if (!money || money.value === undefined || money.value === null) {
        return null;
    }

    const amount = String(money.value).trim();
    const currency = money.currency;

    if (!/^\d+(\.\d+)?$/.test(amount)) {
        return null;
    }

    if (
            typeof currency !== "string" ||
            !/^[A-Z]{3}$/.test(currency)
            ) {
        return null;
    }

    return {amount, currency};
}

export function mapEbayListing(item, marketplace = "EBAY_US") {

    if (
            !item ||
            typeof item !== "object" ||
            Array.isArray(item)
            ) {
        throw new Error("Invalid eBay listing: expected an object.");
    }

    if (
            typeof item.itemId !== "string" ||
            !item.itemId.trim()
            ) {
        throw new Error("Invalid eBay listing: itemId is required.");
    }

    const images = [
        item.image?.imageUrl,
        ...asArray(item.additionalImages)
                .map(image => image?.imageUrl),
        ...asArray(item.thumbnailImages)
                .map(image => image?.imageUrl)
    ].filter(
            url => typeof url === "string" && url.trim().length > 0
    );

    const uniqueImages = [...new Set(images)];

    const productId = `ebay:${item.itemId}`;
    const offerId = `ebay:${item.itemId}:offer`;

    const product = createProduct({
        id: productId,
        title: item.title ?? null,
        subtitle: item.shortDescription ?? null,
        brand: item.brand ?? null,
        identifiers: {
            gtin: Array.isArray(item.gtin)
                    ? first(...item.gtin)
                    : first(item.gtin),
            mpn: null,
            upc: null,
            ean: null,
            isbn: null
        },
        category: asArray(item.categories)[0]
                ? {
                    id: asArray(item.categories)[0].categoryId ?? null,
                    name: asArray(item.categories)[0].categoryName ?? null
                }
        : null,
        attributes: [],
        images: {
            primary: uniqueImages[0] ?? null,
            gallery: uniqueImages
        },
        status: "published"
    });

    const offer = createOffer({
        id: offerId,
        productId,
        provider: "ebay",
        offerType: "affiliate",
        externalProductId: item.itemId ?? null,
        marketplace,
        price: normalizeMoney(item.price),
        availability: {
            status: "unknown",
            quantity: null
        },
        condition: item.condition ?? null,
        purchaseUrl: item.itemAffiliateWebUrl ?? null,
        shipping: asArray(item.shippingOptions)
                .filter(option =>
                    option &&
                            typeof option === "object" &&
                            !Array.isArray(option)
                )
                .map(option => ({
                        cost: normalizeMoney(option.shippingCost),
                        service: option.shippingServiceCode ?? null,
                        estimatedDeliveryStart: option.minEstimatedDeliveryDate ?? null,
                        estimatedDeliveryEnd: option.maxEstimatedDeliveryDate ?? null
                    })),
        seller: item.seller
                ? {
                    id: item.seller.username ?? null,
                    feedbackScore: item.seller.feedbackScore ?? null,
                    feedbackPercentage: item.seller.feedbackPercentage ?? null
                }
        : null,
        providerData: {
            ebay: {
                itemId: item.itemId ?? null,
                conditionId: item.conditionId ?? null,
                buyingOptions: asArray(item.buyingOptions),
                listingUrl: item.itemWebUrl ?? null,
                itemLocation: item.itemLocation
                        ? {
                            city: item.itemLocation.city ?? null,
                            region: item.itemLocation.stateOrProvince ?? null,
                            country: item.itemLocation.country ?? null
                        }
                : null
            }
        }
    });

    return {product, offer};
}
