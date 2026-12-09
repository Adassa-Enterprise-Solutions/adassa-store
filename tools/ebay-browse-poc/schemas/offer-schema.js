
const isNonEmptyString = value =>
    typeof value === "string" && value.trim().length > 0;
const isObject = value =>
    value !== null &&
            typeof value === "object" &&
            !Array.isArray(value);

const isValidOwnership = ownership =>
    ownership === null ||
            (
                    isObject(ownership) &&
                    isNonEmptyString(ownership.ownerId) &&
                    ["platform", "merchant"].includes(ownership.ownerType) &&
                    Object.keys(ownership).length === 2
                    );

const isValidIsoDateTime = value => {
    if (!isNonEmptyString(value)) {
        return false;
    }

    const match = value.match(
            /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})$/
            );

    if (!match) {
        return false;
    }

    const [
        ,
        year,
        month,
        day,
        hour,
        minute,
        second,
        ,
                timezone
    ] = match;

    const date = new Date(
            `${year}-${month}-${day}T${hour}:${minute}:${second}.000Z`
            );

    if (
            Number.isNaN(date.getTime()) ||
            date.getUTCFullYear() !== Number(year) ||
            date.getUTCMonth() + 1 !== Number(month) ||
            date.getUTCDate() !== Number(day) ||
            Number(hour) > 23 ||
            Number(minute) > 59 ||
            Number(second) > 59
            ) {
        return false;
    }

    if (timezone !== "Z") {
        const offset = timezone.slice(1).split(":").map(Number);

        if (
                offset[0] > 14 ||
                offset[1] > 59 ||
                (offset[0] === 14 && offset[1] !== 0)
                ) {
            return false;
        }
    }

    return true;
};

const VALID_CURRENCIES = new Set(
        Intl.supportedValuesOf("currency")
        );

const isValidMoney = money => {
    if (money === null) {
        return true;
    }

    if (!isObject(money)) {
        return false;
    }

    if (
            typeof money.amount !== "string" ||
            !/^(?:0|[1-9]\d*)(?:\.\d{1,4})?$/.test(money.amount)
            ) {
        return false;
    }

    if (!/[1-9]/.test(money.amount)) {
        return false;
    }

    return (
            typeof money.currency === "string" &&
            VALID_CURRENCIES.has(money.currency)
            );
};

const isValidPurchaseUrl = value => {
    if (value === null) {
        return true;
    }

    if (!isNonEmptyString(value)) {
        return false;
    }

    try {
        const url = new URL(value);

        return (
                ["http:", "https:"].includes(url.protocol) &&
                url.hostname.length > 0
                );
    } catch {
        return false;
    }
};

const VALID_OFFER_TYPES = [
    "direct",
    "affiliate"
];

const VALID_AVAILABILITY = [
    "in_stock",
    "out_of_stock",
    "preorder",
    "unknown"
];

export function validateOffer(offer) {
    const errors = [];

    if (!isObject(offer)) {
        return ["Offer must be an object."];
    }

    if (offer.schemaVersion !== "1.0") {
        errors.push("Unsupported offer schema version.");
    }

    if (!isNonEmptyString(offer.id)) {
        errors.push("Offer ID is required.");
    }

    if (!isNonEmptyString(offer.productId)) {
        errors.push("Offer product ID is required.");
    }

    if (!isNonEmptyString(offer.provider)) {
        errors.push("Offer provider is required.");
    }

    if (!VALID_OFFER_TYPES.includes(offer.offerType)) {
        errors.push("Offer type is invalid.");
    }

    if (
            offer.externalProductId !== null &&
            !isNonEmptyString(offer.externalProductId)
            ) {
        errors.push(
                "External product ID must be a string or null."
                );
    }

    if (
            offer.marketplace !== null &&
            !isNonEmptyString(offer.marketplace)
            ) {
        errors.push("Marketplace must be a string or null.");
    }

    if (!isValidMoney(offer.price)) {
        errors.push("Offer price has an invalid structure.");
    }

    if (!isValidPurchaseUrl(offer.purchaseUrl)) {
        errors.push(
                "Offer purchase URL must be a valid HTTP or HTTPS URL or null."
                );
    }

    if (
            offer.condition !== null &&
            !isNonEmptyString(offer.condition)
            ) {
        errors.push(
                "Offer condition must be a non-empty string or null."
                );
    }

    if (!isObject(offer.availability)) {
        errors.push("Offer availability must be an object.");
    } else {
        if (!VALID_AVAILABILITY.includes(
                offer.availability.status
                )) {
            errors.push("Offer availability status is invalid.");
        }

        const quantity = offer.availability.quantity;

        if (
                quantity !== null &&
                (!Number.isInteger(quantity) || quantity < 0)
                ) {
            errors.push(
                    "Offer quantity must be a non-negative integer or null."
                    );
        }
    }

    if (!Array.isArray(offer.shipping)) {
        errors.push("Offer shipping information must be an array.");
    } else {
        offer.shipping.forEach(shipping => {
            if (!isObject(shipping)) {
                errors.push("Shipping entry must be an object.");
                return;
            }

            if (!isValidMoney(shipping.cost)) {
                errors.push("Shipping cost has an invalid structure.");
            }

            if (
                    shipping.service !== null &&
                    !isNonEmptyString(shipping.service)
                    ) {
                errors.push(
                        "Shipping service must be a non-empty string or null."
                        );
            }

            if (
                    (
                            shipping.estimatedDeliveryStart !== null &&
                            !isValidIsoDateTime(shipping.estimatedDeliveryStart)
                            ) ||
                    (
                            shipping.estimatedDeliveryEnd !== null &&
                            !isValidIsoDateTime(shipping.estimatedDeliveryEnd)
                            )
                    ) {
                errors.push(
                        "Shipping delivery dates must be valid ISO 8601 date-times or null."
                        );
            }
        });
    }

    if (
            offer.seller !== null &&
            !isObject(offer.seller)
            ) {
        errors.push("Offer seller must be an object or null.");
    } else if (isObject(offer.seller)) {
        if (!isNonEmptyString(offer.seller.id)) {
            errors.push("Offer seller id must be a non-empty string.");
        }

        for (const field of ["name", "location"]) {
            if (
                    offer.seller[field] !== null &&
                    !isNonEmptyString(offer.seller[field])
                    ) {
                errors.push(
                        `Offer seller ${field} must be a non-empty string or null.`
                        );
            }
        }
    }

    if (!isObject(offer.providerData)) {
        errors.push("Provider data must be an object.");
    }

    if (!isValidOwnership(offer.ownership)) {
        errors.push("Offer ownership has an invalid structure.");
    }

    if (!isValidIsoDateTime(offer.lastUpdated)) {
        errors.push(
                "Offer update timestamp must be a valid ISO 8601 date-time."
                );
    }

    return errors;
}

export function assertOffer(offer) {
    const errors = validateOffer(offer);

    if (errors.length > 0) {
        throw new Error(
                `Invalid offer:\n- ${errors.join("\n- ")}`
                );
    }

    return offer;
}
