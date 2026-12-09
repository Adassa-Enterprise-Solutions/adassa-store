
const isNonEmptyString = value =>
    typeof value === "string" && value.trim().length > 0;
const isNullableString = value =>
    value === null || isNonEmptyString(value);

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

const isValidImagePath = value => {
    if (!isNonEmptyString(value)) {
        return false;
    }

    if (value.startsWith("/")) {
        return !value.startsWith("//") &&
                !value.includes("\\") &&
                !/[?#]/.test(value);
    }

    try {
        const url = new URL(value);

        return url.protocol === "https:" &&
                url.hostname.length > 0;
    } catch {
        return false;
    }
};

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

const VALID_STATUSES = [
    "draft",
    "published",
    "archived"
];

export function validateProduct(product) {
    const errors = [];

    if (!isObject(product)) {
        return ["Product must be an object."];
    }

    if (product.schemaVersion !== "1.0") {
        errors.push("Unsupported product schema version.");
    }

    if (!isNonEmptyString(product.id)) {
        errors.push("Product ID is required.");
    }

    if (!isNonEmptyString(product.title)) {
        errors.push("Product title is required.");
    }

    if (!isNullableString(product.subtitle)) {
        errors.push("Product subtitle must be a string or null.");
    }

    if (!isNullableString(product.description)) {
        errors.push("Product description must be a string or null.");
    }

    if (!isNullableString(product.brand)) {
        errors.push("Product brand must be a string or null.");
    }

    if (!isObject(product.identifiers)) {
        errors.push("Product identifiers must be an object.");
    } else {
        const identifierFields = [
            "gtin",
            "mpn",
            "upc",
            "ean",
            "isbn"
        ];

        for (const field of identifierFields) {
            if (!isNullableString(product.identifiers[field])) {
                errors.push(
                        `Product identifier ${field} must be a non-empty string or null.`
                        );
            }
        }
    }

    if (!Array.isArray(product.attributes)) {
        errors.push("Product attributes must be an array.");
    } else {
        for (const attribute of product.attributes) {
            if (!isObject(attribute)) {
                errors.push("Product attribute must be an object.");
                continue;
            }

            if (!isNonEmptyString(attribute.name)) {
                errors.push("Product attribute name is required.");
            }

            const value = attribute.value;

            if (
                    !isNonEmptyString(value) &&
                    !(typeof value === "number" && Number.isFinite(value))
                    ) {
                errors.push(
                        "Product attribute value must be a non-empty string or finite number."
                        );
            }

            if (
                    attribute.unit !== undefined &&
                    !isNullableString(attribute.unit)
                    ) {
                errors.push(
                        "Product attribute unit must be a non-empty string or null."
                        );
            }
        }
    }

    if (
            product.category !== null &&
            !isObject(product.category)
            ) {
        errors.push("Product category must be an object or null.");
    } else if (isObject(product.category)) {
        if (!isNonEmptyString(product.category.id)) {
            errors.push("Product category ID is required.");
        }

        if (!isNonEmptyString(product.category.name)) {
            errors.push("Product category name is required.");
        }

        if (
                product.category.parentId !== undefined &&
                product.category.parentId !== null &&
                !isNonEmptyString(product.category.parentId)
                ) {
            errors.push(
                    "Product category parent ID must be a non-empty string or null."
                    );
        }
    }

    if (!isObject(product.images)) {
        errors.push("Product images must be an object.");
    } else {
        const {primary, gallery} = product.images;

        if (primary !== null && !isValidImagePath(primary)) {
            errors.push(
                    "Primary image must be a valid root-relative path or HTTPS URL."
                    );
        }

        if (!Array.isArray(gallery)) {
            errors.push("Product image gallery must be an array.");
        } else {
            if (gallery.some(url => !isValidImagePath(url))) {
                errors.push("Image gallery contains an invalid entry.");
            }

            if (new Set(gallery).size !== gallery.length) {
                errors.push("Image gallery contains duplicate entries.");
            }

            if ((gallery[0] ?? null) !== primary) {
                errors.push(
                        "Primary image must be the first gallery image."
                        );
            }
        }
    }

    if (!isValidOwnership(product.ownership)) {
        errors.push("Product ownership has an invalid structure.");
    }

    if (!VALID_STATUSES.includes(product.status)) {
        errors.push("Product status is invalid.");
    }

    if (!isValidIsoDateTime(product.createdAt)) {
        errors.push(
                "Product creation timestamp must be a valid ISO 8601 date-time."
                );
    }

    if (!isValidIsoDateTime(product.updatedAt)) {
        errors.push(
                "Product update timestamp must be a valid ISO 8601 date-time."
                );
    }

    return errors;
}

export function assertProduct(product) {
    const errors = validateProduct(product);

    if (errors.length > 0) {
        throw new Error(
                `Invalid product:\n- ${errors.join("\n- ")}`
                );
    }

    return product;
}
