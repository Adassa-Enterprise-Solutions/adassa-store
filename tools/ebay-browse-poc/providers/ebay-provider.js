import { assertProvider } from "./provider-contract.js";
import { searchItems } from "../browse.js";
import { mapEbayListing } from "../product-model.js";
import { assertProduct } from "../schemas/product-schema.js";
import { assertOffer } from "../schemas/offer-schema.js";

const ebayProvider = {
    id: "ebay",

    async searchProducts(request) {
        const marketplace = request.marketplace ?? "EBAY_US";

        const result = await searchItems(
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

export default assertProvider(ebayProvider);