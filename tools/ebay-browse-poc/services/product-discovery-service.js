
import ebayProvider from "../providers/ebay-provider.js";
import {
assertProvider,
        assertProviderResult
} from "../providers/provider-contract.js";


export function createProductDiscoveryService( {
providers = [ebayProvider]
} = {}) {
    if (!Array.isArray(providers)) {
        throw new Error("Product providers must be supplied as an array.");
    }

    const providerRegistry = new Map();

    for (const provider of providers) {
        const validatedProvider = assertProvider(provider);
        // Capture the validated identity and implementation.
        const providerId = validatedProvider.id;
        const searchProducts = validatedProvider.searchProducts;

        const identifier = providerId.toLowerCase();

        if (providerRegistry.has(identifier)) {
            throw new Error(
                    `Duplicate product provider identifier: ${providerId}`
                    );
        }

        // Preserve the original provider as the method's this context.
        // Do not freeze or modify the caller's original provider.
        const registeredProvider = Object.freeze({
            id: providerId,
            searchProducts: searchProducts.bind(validatedProvider)
        });

        providerRegistry.set(identifier, registeredProvider);
    }

    async function searchProducts( {
    provider = "ebay",
            query,
            limit = 5,
            marketplace
    } = {}) {
        if (typeof query !== "string" || !query.trim()) {
            throw new Error("A product search keyword is required.");
        }

        const normalizedQuery = query.trim();

        if (normalizedQuery.length > 100) {
            throw new Error("Search query must not exceed 100 characters.");
        }

        if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
            throw new Error("Limit must be an integer between 1 and 50.");
        }

        if (typeof provider !== "string" || !provider.trim()) {
            throw new Error("A product provider is required.");
        }

        const providerId = provider.toLowerCase();
        const selectedProvider = providerRegistry.get(providerId);

        if (!selectedProvider) {
            throw new Error(`Unsupported product provider: ${provider}`);
        }

        const rawResult = await selectedProvider.searchProducts({
            query: normalizedQuery,
            limit,
            marketplace
        });

        const result = assertProviderResult(
                rawResult,
                selectedProvider.id
                );

        return {
            query: normalizedQuery,
            provider: result.provider,
            total: result.total,
            returned: result.products.length,
            products: result.products
        };
    }

    return Object.freeze({searchProducts});
}


const defaultDiscoveryService = createProductDiscoveryService();

export const searchProducts =
        defaultDiscoveryService.searchProducts;
