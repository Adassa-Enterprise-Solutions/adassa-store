
import { assertProvider } from "./provider-contract.js";
import { searchItems } from "../browse.js";
import { mapEbayListing } from "../product-model.js";
import { assertProduct } from "../schemas/product-schema.js";
import { assertOffer } from "../schemas/offer-schema.js";

export function createEbayProvider( {
searchItemsImpl = searchItems
        } = {}) {
    const ebayProvider = {
        id: "ebay",

        async searchProducts(request) {
            if (
                    !request ||
                    typeof request !== "object" ||
                    Array.isArray(request)
                    ) {
                throw new Error(
                        "An eBay product search request is required."
                        );
            }

            const marketplace =
                    request.marketplace ??
                    process.env.EBAY_MARKETPLACE_ID ??
                    "EBAY_US";

            const result = await searchItemsImpl(
                    request.query,
                    request.limit,
                    marketplace
                    );

            const products = (result.itemSummaries ?? []).map(item => {
                const mapped = mapEbayListing(item, marketplace);

                return {
                    product: assertProduct(mapped.product),
                    offer: assertOffer(mapped.offer)
                };
            });

            return {
                provider: "ebay",
                total: result.total ?? products.length,
                products
            };
        }
    };

    return assertProvider(ebayProvider);
}

export default createEbayProvider();
