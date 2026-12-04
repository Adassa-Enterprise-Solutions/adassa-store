const isNonEmptyString = value =>
    typeof value === "string" && value.trim().length > 0;

const isValidMoney = money =>
    money === null ||
            (
                    money &&
                    typeof money === "object" &&
                    /^\d+(\.\d+)?$/.test(money.amount) &&
                    /^[A-Z]{3}$/.test(money.currency)
                    );

export function validateProduct(product) {
    const errors = [];

    if (!product || typeof product !== "object") {
        return ["Product must be an object."];
    }

    if (product.schemaVersion !== "1.0") {
        errors.push("Unsupported product schema version.");
    }

    if (!isNonEmptyString(product.id)) {
        errors.push("Product ID is required.");
    }

    if (!isNonEmptyString(product.provider)) {
        errors.push("Product provider is required.");
    }

    if (!isNonEmptyString(product.providerItemId)) {
        errors.push("Provider item ID is required.");
    }

    if (!isNonEmptyString(product.title)) {
        errors.push("Product title is required.");
    }

    if (!isNonEmptyString(product.marketplace)) {
        errors.push("Product marketplace is required.");
    }

    if (!isValidMoney(product.price)) {
        errors.push("Product price has an invalid structure.");
    }

    if (
            !product.images ||
            !Array.isArray(product.images.gallery)
            ) {
        errors.push("Product image gallery must be an array.");
    } else {
        const gallery = product.images.gallery;

        if (gallery.some(url => !isNonEmptyString(url))) {
            errors.push("Image gallery contains an invalid URL.");
        }

        if (new Set(gallery).size !== gallery.length) {
            errors.push("Image gallery contains duplicate URLs.");
        }

        if ((gallery[0] ?? null) !== (product.images.primary ?? null)) {
            errors.push("Primary image must be the first gallery image.");
        }
    }

    if (
            !product.purchase ||
            typeof product.purchase !== "object"
            ) {
        errors.push("Purchase information is required.");
    }

    if (
            !product.providerData ||
            typeof product.providerData !== "object"
            ) {
        errors.push("Provider-specific metadata is required.");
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