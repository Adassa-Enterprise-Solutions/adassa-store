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

export function assertProvider(provider) {
  if (!provider || typeof provider !== "object") {
    throw new Error("Invalid product provider.");
  }

  if (
    typeof provider.id !== "string" ||
    !provider.id.trim()
  ) {
    throw new Error("Provider must have a valid identifier.");
  }

  if (typeof provider.searchProducts !== "function") {
    throw new Error(
      `Provider "${provider.id}" must implement searchProducts().`
    );
  }

  return provider;
}

export function assertProviderResult(result, providerId) {
  if (!result || typeof result !== "object") {
    throw new Error(
      `Provider "${providerId}" returned an invalid result.`
    );
  }

  if (result.provider !== providerId) {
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
    (!Number.isInteger(result.total) || result.total < 0)
  ) {
    throw new Error(
      `Provider "${providerId}" returned an invalid total.`
    );
  }

  return result;
}
