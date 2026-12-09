
import { assertProduct } from "../schemas/product-schema.js";
import { assertOffer } from "../schemas/offer-schema.js";

/**
 * @typedef {Object} ProductProvider
 * @property {string} id
 * @property {function(ProductSearchRequest): Promise<ProductSearchResult>}
 *   searchProducts
 */

/**
 * @typedef {Object} ProductSearchRequest
 * @property {string} query
 * @property {number} [limit]
 * @property {string} [marketplace]
 * @property {Object} [filters]
 * @property {string} [sort]
 */

/**
 * @typedef {Object} ProductOfferPair
 * @property {Object} product
 * @property {Object} offer
 */

/**
 * @typedef {Object} ProductSearchResult
 * @property {string} provider
 * @property {number|null} total
 * @property {Array<ProductOfferPair>} products
 */

function isValidIdentifier(value) {
    return typeof value === "string" &&
            value.length > 0 &&
            value.trim().length > 0 &&
            value === value.trim();
}

/**
 * Retrieves a data property from an object or its prototype chain.
 *
 * Accessor properties are rejected without invoking their getters.
 * This supports class-based providers whose methods are inherited.
 */
function getDataProperty(object, propertyName) {
    let current = object;

    while (current !== null) {
        const descriptor = Object.getOwnPropertyDescriptor(
                current,
                propertyName
                );

        if (descriptor) {
            if (!Object.hasOwn(descriptor, "value")) {
                throw new Error(
                        `Provider property "${propertyName}" must be a data property.`
                        );
            }

            return descriptor.value;
        }

        current = Object.getPrototypeOf(current);
    }

    return undefined;
}

export function assertProvider(provider) {
    if (
            !provider ||
            typeof provider !== "object" ||
            Array.isArray(provider)
            ) {
        throw new Error("Invalid product provider.");
    }

    const id = getDataProperty(provider, "id");
    const searchProducts = getDataProperty(
            provider,
            "searchProducts"
            );

    if (!isValidIdentifier(id)) {
        throw new Error(
                "Provider must have a valid identifier."
                );
    }

    if (typeof searchProducts !== "function") {
        throw new Error(
                `Provider "${id}" must implement searchProducts().`
                );
    }

    return provider;
}

export function assertProviderResult(result, providerId) {
    if (!isValidIdentifier(providerId)) {
        throw new Error(
                "Expected provider identifier must be valid."
                );
    }

    if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result)
            ) {
        throw new Error(
                `Provider "${providerId}" returned an invalid result.`
                );
    }

    if (
            !isValidIdentifier(result.provider) ||
            result.provider !== providerId
            ) {
        throw new Error(
                `Provider result identifier does not match "${providerId}".`
                );
    }

    if (!Array.isArray(result.products)) {
        throw new Error(
                `Provider "${providerId}" must return a products array.`
                );
    }

    if (
            result.total !== null &&
            (
                    !Number.isInteger(result.total) ||
                    result.total < result.products.length
                    )
            ) {
        throw new Error(
                `Provider "${providerId}" returned an invalid total.`
                );
    }

    for (const [index, pair] of result.products.entries()) {
        if (
                !pair ||
                typeof pair !== "object" ||
                Array.isArray(pair)
                ) {
            throw new Error(
                    `Provider "${providerId}" returned an invalid product/offer pair at index ${index}.`
                    );
        }

        const {product, offer} = pair;

        if (
                !product ||
                typeof product !== "object" ||
                Array.isArray(product)
                ) {
            throw new Error(
                    `Provider "${providerId}" returned an invalid product at index ${index}.`
                    );
        }

        if (
                !offer ||
                typeof offer !== "object" ||
                Array.isArray(offer)
                ) {
            throw new Error(
                    `Provider "${providerId}" returned an invalid offer at index ${index}.`
                    );
        }

        assertProduct(product);
        assertOffer(offer);

        if (offer.productId !== product.id) {
            throw new Error(
                    `Provider "${providerId}" returned an offer whose productId does not match its product at index ${index}.`
                    );
        }

        if (offer.provider !== providerId) {
            throw new Error(
                    `Provider "${providerId}" returned an offer with a mismatched provider at index ${index}.`
                    );
        }
    }

    return result;
}
