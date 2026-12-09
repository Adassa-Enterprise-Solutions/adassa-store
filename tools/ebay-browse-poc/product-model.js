
import { createProduct } from "./models/product.js";
import { createOffer } from "./models/offer.js";

const VALID_CURRENCIES = new Set(
        Intl.supportedValuesOf("currency")
        );

function normalizeString(value) {
    if (typeof value !== "string") {
        return null;
    }

    const normalized = value.trim();
    return normalized.length > 0 ? normalized : null;
}

function normalizeArray(value) {
    return Array.isArray(value) ? value : [];
}

function normalizeBrand(item) {
    const directBrand = normalizeString(item.brand);

    if (directBrand) {
        return directBrand;
    }

    for (const aspect of normalizeArray(item.localizedAspects)) {
        if (
                !aspect ||
                typeof aspect !== "object" ||
                Array.isArray(aspect)
                ) {
            continue;
        }

        const aspectName = normalizeString(aspect.name);

        if (aspectName?.toLowerCase() !== "brand") {
            continue;
        }

        const brand = normalizeString(aspect.value);

        if (brand) {
            return brand;
        }
    }

    return null;
}

function normalizeMoney(money) {
    if (
            !money ||
            typeof money !== "object" ||
            Array.isArray(money)
            ) {
        return null;
    }

    const amount = normalizeString(
            money.value === undefined || money.value === null
            ? null
            : String(money.value)
            );

    const currency = normalizeString(money.currency);

    if (
            !amount ||
            !/^(?:0|[1-9]\d*)(?:\.\d{1,4})?$/.test(amount) ||
            !/[1-9]/.test(amount) ||
            !currency ||
            !VALID_CURRENCIES.has(currency)
            ) {
        return null;
    }

    return {amount, currency};
}

function normalizeImageUrl(value) {
    const imageUrl = normalizeString(value);

    if (!imageUrl) {
        return null;
    }

    try {
        const url = new URL(imageUrl);

        return url.protocol === "https:" &&
                url.hostname.length > 0
                ? url.href
                : null;
    } catch {
        return null;
    }
}

function normalizeDateTime(value) {
    const dateTime = normalizeString(value);

    if (!dateTime) {
        return null;
    }

    const match = dateTime.match(
            /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|([+-])(\d{2}):(\d{2}))$/
            );

    if (!match) {
        return null;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = Number(match[6]);

    const offsetHour = match[9] === undefined
            ? 0
            : Number(match[9]);

    const offsetMinute = match[10] === undefined
            ? 0
            : Number(match[10]);

    const isLeapYear =
            year % 4 === 0 &&
            (year % 100 !== 0 || year % 400 === 0);

    const daysInMonth = [
        31,
        isLeapYear ? 29 : 28,
        31, 30, 31, 30,
        31, 31, 30, 31, 30, 31
    ];

    if (
            month < 1 ||
            month > 12 ||
            day < 1 ||
            day > daysInMonth[month - 1] ||
            hour > 23 ||
            minute > 59 ||
            second > 59 ||
            offsetHour > 14 ||
            offsetMinute > 59 ||
            (offsetHour === 14 && offsetMinute !== 0)
            ) {
        return null;
    }

    const timestamp = Date.parse(dateTime);

    return Number.isFinite(timestamp)
            ? new Date(timestamp).toISOString()
            : null;
}

function normalizeLocation(location) {
    if (
            !location ||
            typeof location !== "object" ||
            Array.isArray(location)
            ) {
        return null;
    }

    return {
        city: normalizeString(location.city),
        region: normalizeString(location.stateOrProvince),
        country: normalizeString(location.country)
    };
}

function normalizeSeller(seller) {
    if (
            !seller ||
            typeof seller !== "object" ||
            Array.isArray(seller)
            ) {
        return null;
    }

    return seller;
}

function normalizeCategory(item) {
    const categories = normalizeArray(item.categories);

    for (const category of categories) {
        if (
                !category ||
                typeof category !== "object" ||
                Array.isArray(category)
                ) {
            continue;
        }

        const id = normalizeString(category.categoryId);
        const name = normalizeString(category.categoryName);

        if (id && name) {
            return {id, name};
        }
    }

    // Detailed eBay item responses use categoryId and categoryPath.
    const id = normalizeString(item.categoryId);
    const categoryPath = normalizeString(item.categoryPath);

    if (!id || !categoryPath) {
        return null;
    }

    const pathSegments = categoryPath
            .split("|")
            .map(normalizeString)
            .filter(Boolean);

    const name = pathSegments.at(-1);

    return name ? {id, name} : null;
}

function normalizeGtin(gtin) {
    const candidates = Array.isArray(gtin)
            ? gtin
            : [gtin];

    for (const candidate of candidates) {
        const normalized = normalizeString(candidate);
        if (normalized) {
            return normalized;
        }
    }

    return null;
}

function normalizePurchaseUrl(value) {
    const purchaseUrl = normalizeString(value);

    if (!purchaseUrl) {
        return null;
    }

    try {
        const url = new URL(purchaseUrl);

        return ["https:", "http:"].includes(url.protocol) &&
                url.hostname.length > 0
                ? url.href
                : null;
    } catch {
        return null;
    }
}

function normalizeShippingOptions(options) {
    return normalizeArray(options)
            .filter(option =>
                option &&
                        typeof option === "object" &&
                        !Array.isArray(option)
            )
            .map(option => ({
                    cost: normalizeMoney(option.shippingCost),
                    service: normalizeString(option.shippingServiceCode),
                    estimatedDeliveryStart: normalizeDateTime(
                            option.minEstimatedDeliveryDate
                            ),
                    estimatedDeliveryEnd: normalizeDateTime(
                            option.maxEstimatedDeliveryDate
                            )
                }));
}

export function mapEbayListing(
        item,
        marketplace = "EBAY_US"
        ) {
    if (
            !item ||
            typeof item !== "object" ||
            Array.isArray(item)
            ) {
        throw new Error(
                "Invalid eBay listing: expected an object."
                );
    }

    const itemId = normalizeString(item.itemId);

    if (!itemId) {
        throw new Error(
                "Invalid eBay listing: itemId is required."
                );
    }

    const title = normalizeString(item.title);

    if (!title) {
        throw new Error(
                "Invalid eBay listing: title is required."
                );
    }

    const normalizedMarketplace = normalizeString(marketplace);

    if (!normalizedMarketplace) {
        throw new Error(
                "Invalid eBay listing: marketplace is required."
                );
    }

    const images = [
        item.image?.imageUrl,
        ...normalizeArray(item.additionalImages)
                .map(image => image?.imageUrl),
        ...normalizeArray(item.thumbnailImages)
                .map(image => image?.imageUrl)
    ]
            .map(normalizeImageUrl)
            .filter(Boolean);

    const uniqueImages = [...new Set(images)];

    const seller = normalizeSeller(item.seller);
    const sellerId = normalizeString(seller?.username);
    const itemLocation = normalizeLocation(item.itemLocation);

    // This is a transient external listing identity.
    // It is not a DPB&A canonical Product identifier.
    const productId = `ebay:${itemId}`;
    const offerId = `ebay:${itemId}:offer`;

    const product = createProduct({
        id: productId,
        title,
        subtitle: normalizeString(item.shortDescription),
        brand: normalizeBrand(item),
        identifiers: {
            gtin: normalizeGtin(item.gtin),
            mpn: null,
            upc: null,
            ean: null,
            isbn: null
        },
        category: normalizeCategory(item),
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
        externalProductId: itemId,
        marketplace: normalizedMarketplace,
        price: normalizeMoney(item.price),
        availability: {
            status: "unknown",
            quantity: null
        },
        condition: normalizeString(item.condition),
        purchaseUrl: normalizePurchaseUrl(
                item.itemAffiliateWebUrl
                ),
        shipping: normalizeShippingOptions(
                item.shippingOptions
                ),
        seller: sellerId
                ? {
                    id: sellerId,
                    name: null,
                    location: itemLocation
                            ? [
                                itemLocation.city,
                                itemLocation.region,
                                itemLocation.country
                            ].filter(Boolean).join(", ") || null
                            : null
                }
        : null,
        providerData: {
            ebay: {
                itemId,
                conditionId: normalizeString(item.conditionId),
                buyingOptions: normalizeArray(item.buyingOptions)
                        .map(normalizeString)
                        .filter(Boolean),
                listingUrl: normalizePurchaseUrl(item.itemWebUrl),
                itemLocation,
                seller: seller
                        ? {
                            username: sellerId,
                            feedbackScore: seller.feedbackScore ?? null,
                            feedbackPercentage:
                                    seller.feedbackPercentage ?? null
                        }
                : null
            }
        }
    });

    return {product, offer};
}
