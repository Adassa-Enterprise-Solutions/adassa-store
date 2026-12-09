
import test from "node:test";
import assert from "node:assert/strict";

import { createEbayProvider } from "../providers/ebay-provider.js";

const validListing = {
    itemId: "v1|123456789|0",
    title: "Wireless Mouse",
    brand: "Example Brand",
    gtin: ["1234567890123"],
    categories: [
        {
            categoryId: "123",
            categoryName: "Computer Accessories"
        }
    ],
    image: {
        imageUrl: "https://example.com/mouse.jpg"
    },
    price: {
        value: "25.99",
        currency: "USD"
    },
    condition: "New",
    itemAffiliateWebUrl: "https://example.com/affiliate",
    seller: {
        username: "example-seller"
    }
};

test("searches eBay and maps listings into canonical products and offers", async () => {
    let receivedArguments;

    const provider = createEbayProvider({
        searchItemsImpl: async (...args) => {
            receivedArguments = args;

            return {
                total: 1,
                itemSummaries: [validListing]
            };
        }
    });

    const result = await provider.searchProducts({
        query: "wireless mouse",
        limit: 5,
        marketplace: "EBAY_US"
    });

    assert.deepEqual(receivedArguments, [
        "wireless mouse",
        5,
        "EBAY_US"
    ]);

    assert.equal(result.provider, "ebay");
    assert.equal(result.total, 1);
    assert.equal(result.products.length, 1);

    const {product, offer} = result.products[0];

    assert.equal(product.id, "ebay:v1|123456789|0");
    assert.equal(product.title, "Wireless Mouse");
    assert.equal(offer.productId, product.id);
    assert.equal(offer.provider, "ebay");
    assert.equal(offer.purchaseUrl, "https://example.com/affiliate");
});

test("returns an empty product collection when no listings are found", async () => {
    const provider = createEbayProvider({
        searchItemsImpl: async () => ({
                total: 0,
                itemSummaries: []
            })
    });

    const result = await provider.searchProducts({
        query: "nonexistent product"
    });

    assert.deepEqual(result, {
        provider: "ebay",
        total: 0,
        products: []
    });
});

test("defaults missing itemSummaries to an empty collection", async () => {
    const provider = createEbayProvider({
        searchItemsImpl: async () => ({
                total: 0
            })
    });

    const result = await provider.searchProducts({
        query: "wireless mouse"
    });

    assert.deepEqual(result.products, []);
    assert.equal(result.total, 0);
});

test("defaults total to the number of mapped products", async () => {
    const provider = createEbayProvider({
        searchItemsImpl: async () => ({
                itemSummaries: [validListing]
            })
    });

    const result = await provider.searchProducts({
        query: "wireless mouse"
    });

    assert.equal(result.total, 1);
});

test("preserves the total returned by the Browse API", async () => {
    const provider = createEbayProvider({
        searchItemsImpl: async () => ({
                total: 125,
                itemSummaries: [validListing]
            })
    });

    const result = await provider.searchProducts({
        query: "wireless mouse"
    });

    assert.equal(result.total, 125);
});

test("uses the configured default marketplace", async () => {
    const originalMarketplace = process.env.EBAY_MARKETPLACE_ID;
    process.env.EBAY_MARKETPLACE_ID = "EBAY_GB";

    try {
        let receivedMarketplace;

        const provider = createEbayProvider({
            searchItemsImpl: async (query, limit, marketplace) => {
                receivedMarketplace = marketplace;

                return {
                    itemSummaries: []
                };
            }
        });

        await provider.searchProducts({
            query: "wireless mouse"
        });

        assert.equal(receivedMarketplace, "EBAY_GB");
    } finally {
        if (originalMarketplace === undefined) {
            delete process.env.EBAY_MARKETPLACE_ID;
        } else {
            process.env.EBAY_MARKETPLACE_ID = originalMarketplace;
        }
    }
});

test("uses EBAY_US when no marketplace is configured", async () => {
    const originalMarketplace = process.env.EBAY_MARKETPLACE_ID;
    delete process.env.EBAY_MARKETPLACE_ID;

    try {
        let receivedMarketplace;

        const provider = createEbayProvider({
            searchItemsImpl: async (query, limit, marketplace) => {
                receivedMarketplace = marketplace;

                return {
                    itemSummaries: []
                };
            }
        });

        await provider.searchProducts({
            query: "wireless mouse"
        });

        assert.equal(receivedMarketplace, "EBAY_US");
    } finally {
        if (originalMarketplace === undefined) {
            delete process.env.EBAY_MARKETPLACE_ID;
        } else {
            process.env.EBAY_MARKETPLACE_ID = originalMarketplace;
        }
    }
});

test("uses an explicitly requested marketplace over the environment default", async () => {
    const originalMarketplace = process.env.EBAY_MARKETPLACE_ID;
    process.env.EBAY_MARKETPLACE_ID = "EBAY_GB";

    try {
        let receivedMarketplace;

        const provider = createEbayProvider({
            searchItemsImpl: async (query, limit, marketplace) => {
                receivedMarketplace = marketplace;

                return {
                    itemSummaries: []
                };
            }
        });

        await provider.searchProducts({
            query: "wireless mouse",
            marketplace: "EBAY_US"
        });

        assert.equal(receivedMarketplace, "EBAY_US");
    } finally {
        if (originalMarketplace === undefined) {
            delete process.env.EBAY_MARKETPLACE_ID;
        } else {
            process.env.EBAY_MARKETPLACE_ID = originalMarketplace;
        }
    }
});

test("rejects an invalid search request", async () => {
    const provider = createEbayProvider({
        searchItemsImpl: async () => {
            throw new Error("Should not be called.");
        }
    });

    await assert.rejects(
            provider.searchProducts(null),
            /An eBay product search request is required/
            );
});

test("propagates Browse API errors", async () => {
    const provider = createEbayProvider({
        searchItemsImpl: async () => {
            throw new Error("Browse API unavailable.");
        }
    });

    await assert.rejects(
            provider.searchProducts({
                query: "wireless mouse"
            }),
            /Browse API unavailable/
            );
});

test("rejects listings that cannot map into valid canonical products", async () => {
    const provider = createEbayProvider({
        searchItemsImpl: async () => ({
                itemSummaries: [
                    {
                        title: "Listing without an item ID"
                    }
                ]
            })
    });

    await assert.rejects(
            provider.searchProducts({
                query: "wireless mouse"
            })
            );
});
