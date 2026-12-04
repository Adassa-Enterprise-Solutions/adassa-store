import ebayProvider from "../providers/ebay-provider.js";
import {
assertProvider,
        assertProviderResult
} from "../providers/provider-contract.js";

const providers = new Map([
    [ebayProvider.id, assertProvider(ebayProvider)]
]);

export async function searchProducts( {
provider = "ebay",
        query,
        limit = 5,
        marketplace
} = {}) {
    if (typeof query !== "string" || !query.trim()) {
        throw new Error("A product search keyword is required.");
    }

    if (query.trim().length > 100) {
        throw new Error("Search query must not exceed 100 characters.");
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        throw new Error("Limit must be an integer between 1 and 50.");
    }

    if (typeof provider !== "string" || !provider.trim()) {
        throw new Error("A product provider is required.");
    }

    const selectedProvider = providers.get(provider.toLowerCase());

    if (!selectedProvider) {
        throw new Error(`Unsupported product provider: ${provider}`);
    }

    const rawResult = await selectedProvider.searchProducts({
        query: query.trim(),
        limit,
        marketplace
    });

    const result = assertProviderResult(
            rawResult,
            selectedProvider.id
            );

    return {
        query: query.trim(),
        provider: result.provider,
        total: result.total,
        returned: result.products.length,
        products: result.products
    };
}

