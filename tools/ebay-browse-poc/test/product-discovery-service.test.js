
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createProduct } from "../models/product.js";
import { createOffer } from "../models/offer.js";

import {
createProductDiscoveryService
        } from "../services/product-discovery-service.js";


function createMockProvider(id, {
result,
        searchImpl
        } = {}) {
    const calls = [];

    const provider = {
        id,

        async searchProducts(request) {
            calls.push(request);

            if (searchImpl) {
                return searchImpl(request);
            }

            return result ?? {
                provider: id,
                total: 0,
                products: []
            };
        }
    };

    return {
        provider,
        calls
    };
}


describe("Product discovery service", () => {

    it("uses the default provider when none is specified", async () => {
        const mock = createMockProvider("ebay");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        const result = await service.searchProducts({
            query: "wireless mouse"
        });

        assert.equal(result.provider, "ebay");
        assert.equal(result.query, "wireless mouse");
        assert.equal(result.total, 0);
        assert.equal(result.returned, 0);
        assert.deepEqual(result.products, []);

        assert.equal(mock.calls.length, 1);
    });


    it("selects an explicitly requested provider", async () => {
        const ebay = createMockProvider("ebay");
        const mock = createMockProvider("mock");

        const service = createProductDiscoveryService({
            providers: [
                ebay.provider,
                mock.provider
            ]
        });

        const result = await service.searchProducts({
            provider: "mock",
            query: "keyboard"
        });

        assert.equal(result.provider, "mock");
        assert.equal(ebay.calls.length, 0);
        assert.equal(mock.calls.length, 1);
    });


    it("matches provider identifiers without regard to case", async () => {
        const mock = createMockProvider("Catalog");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        const result = await service.searchProducts({
            provider: "CATALOG",
            query: "monitor"
        });

        assert.equal(result.provider, "Catalog");
        assert.equal(mock.calls.length, 1);
    });


    it("trims the query and applies the default limit", async () => {
        const mock = createMockProvider("ebay");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        const result = await service.searchProducts({
            query: "  wireless mouse  "
        });

        assert.equal(result.query, "wireless mouse");

        assert.deepEqual(mock.calls[0], {
            query: "wireless mouse",
            limit: 5,
            marketplace: undefined
        });
    });


    it("forwards an explicitly supplied limit", async () => {
        const mock = createMockProvider("ebay");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await service.searchProducts({
            query: "keyboard",
            limit: 12
        });

        assert.equal(mock.calls[0].limit, 12);
    });


    it("forwards the marketplace to the selected provider", async () => {
        const mock = createMockProvider("ebay");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await service.searchProducts({
            query: "laptop",
            marketplace: "EBAY_GB"
        });

        assert.equal(
                mock.calls[0].marketplace,
                "EBAY_GB"
                );
    });


    it("rejects a missing search query", async () => {
        const mock = createMockProvider("ebay");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await assert.rejects(
                service.searchProducts({}),
                /keyword/
                );
    });


    it("rejects a query containing only whitespace", async () => {
        const mock = createMockProvider("ebay");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await assert.rejects(
                service.searchProducts({
                    query: "   "
                }),
                /keyword/
                );
    });


    it("rejects a non-string query", async () => {
        const mock = createMockProvider("ebay");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await assert.rejects(
                service.searchProducts({
                    query: 123
                }),
                /keyword/
                );
    });


    it("rejects a query exceeding 100 characters", async () => {
        const mock = createMockProvider("ebay");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await assert.rejects(
                service.searchProducts({
                    query: "a".repeat(101)
                }),
                /100 characters/
                );
    });


    it("rejects invalid search limits", async () => {
        const mock = createMockProvider("ebay");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        for (const limit of [0, 51, 1.5, "5", null]) {
            await assert.rejects(
                    service.searchProducts({
                        query: "keyboard",
                        limit
                    }),
                    /Limit must be an integer/
                    );
        }
    });


    it("rejects a missing provider identifier", async () => {
        const mock = createMockProvider("ebay");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await assert.rejects(
                service.searchProducts({
                    query: "keyboard",
                    provider: ""
                }),
                /provider is required/
                );
    });


    it("rejects a non-string provider identifier", async () => {
        const mock = createMockProvider("ebay");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await assert.rejects(
                service.searchProducts({
                    query: "keyboard",
                    provider: 123
                }),
                /provider is required/
                );
    });


    it("rejects an unsupported provider", async () => {
        const mock = createMockProvider("ebay");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await assert.rejects(
                service.searchProducts({
                    query: "keyboard",
                    provider: "amazon"
                }),
                /Unsupported product provider/
                );
    });


    it("rejects a provider collection that is not an array", () => {
        assert.throws(
                () => createProductDiscoveryService({
                providers: {}
            }),
                /array/
                );
    });


    it("rejects duplicate provider identifiers regardless of case", () => {
        const first = createMockProvider("ebay");
        const second = createMockProvider("EBAY");

        assert.throws(
                () => createProductDiscoveryService({
                providers: [
                    first.provider,
                    second.provider
                ]
            }),
                /Duplicate product provider identifier/
                );
    });


    it("allows an empty provider collection", async () => {
        const service = createProductDiscoveryService({
            providers: []
        });

        await assert.rejects(
                service.searchProducts({
                    query: "keyboard"
                }),
                /Unsupported product provider/
                );
    });


    it("propagates errors raised by the selected provider", async () => {
        const mock = createMockProvider("ebay", {
            searchImpl: async () => {
                throw new Error("Simulated provider failure");
            }
        });

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await assert.rejects(
                service.searchProducts({
                    query: "keyboard"
                }),
                /Simulated provider failure/
                );
    });


    it("rejects a provider result with a mismatched provider identifier", async () => {
        const mock = createMockProvider("ebay", {
            result: {
                provider: "amazon",
                total: 0,
                products: []
            }
        });

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await assert.rejects(
                service.searchProducts({
                    query: "keyboard"
                })
                );
    });


    it("rejects a provider result without a products array", async () => {
        const mock = createMockProvider("ebay", {
            result: {
                provider: "ebay",
                total: 0
            }
        });

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await assert.rejects(
                service.searchProducts({
                    query: "keyboard"
                })
                );
    });


    it("rejects a provider result with an invalid total", async () => {
        const mock = createMockProvider("ebay", {
            result: {
                provider: "ebay",
                total: -1,
                products: []
            }
        });

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await assert.rejects(
                service.searchProducts({
                    query: "keyboard"
                })
                );
    });


    it("rejects malformed product and offer records", async () => {
        const mock = createMockProvider("ebay", {
            result: {
                provider: "ebay",
                total: 1,
                products: [
                    {
                        product: {},
                        offer: {}
                    }
                ]
            }
        });

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        await assert.rejects(
                service.searchProducts({
                    query: "keyboard"
                })
                );
    });


    it("returns the normalized discovery response structure", async () => {
        const mock = createMockProvider("ebay", {
            result: {
                provider: "ebay",
                total: 25,
                products: []
            }
        });

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        const result = await service.searchProducts({
            query: "  wireless keyboard  ",
            limit: 10
        });

        assert.deepEqual(result, {
            query: "wireless keyboard",
            provider: "ebay",
            total: 25,
            returned: 0,
            products: []
        });
    });


    it("returns a frozen service object", () => {
        const mock = createMockProvider("ebay");

        const service = createProductDiscoveryService({
            providers: [mock.provider]
        });

        assert.equal(Object.isFrozen(service), true);
    });


    it("supports a new provider without modifying the discovery service", async () => {
        const product = createProduct({
            id: "fish-farm:tilapia-001",
            title: "Fresh Tilapia"
        });

        const offer = createOffer({
            id: "fish-farm:offer-001",
            productId: product.id,
            provider: "fish-farm",
            offerType: "direct"
        });

        const fishFarmProvider = {
            id: "fish-farm",

            async searchProducts(request) {
                assert.equal(request.query, "fresh tilapia");

                return {
                    provider: "fish-farm",
                    total: 1,
                    products: [
                        {
                            product,
                            offer
                        }
                    ]
                };
            }
        };

        const service = createProductDiscoveryService({
            providers: [fishFarmProvider]
        });

        const result = await service.searchProducts({
            provider: "fish-farm",
            query: "fresh tilapia"
        });

        assert.equal(result.provider, "fish-farm");
        assert.equal(result.total, 1);
        assert.equal(result.returned, 1);

        assert.equal(
                result.products[0].product.id,
                "fish-farm:tilapia-001"
                );

        assert.equal(
                result.products[0].offer.provider,
                "fish-farm"
                );
    });


    it("isolates provider registries between service instances", async () => {
        const ebayProvider = {
            id: "ebay",

            async searchProducts() {
                return {
                    provider: "ebay",
                    total: 0,
                    products: []
                };
            }
        };

        const fishFarmProvider = {
            id: "fish-farm",

            async searchProducts() {
                return {
                    provider: "fish-farm",
                    total: 0,
                    products: []
                };
            }
        };

        const ebayService = createProductDiscoveryService({
            providers: [ebayProvider]
        });

        const fishFarmService = createProductDiscoveryService({
            providers: [fishFarmProvider]
        });

        const ebayResult = await ebayService.searchProducts({
            query: "mouse"
        });

        const fishFarmResult = await fishFarmService.searchProducts({
            provider: "fish-farm",
            query: "tilapia"
        });

        assert.equal(ebayResult.provider, "ebay");
        assert.equal(fishFarmResult.provider, "fish-farm");

        await assert.rejects(
                ebayService.searchProducts({
                    provider: "fish-farm",
                    query: "tilapia"
                }),
                /Unsupported product provider/
                );

        await assert.rejects(
                fishFarmService.searchProducts({
                    provider: "ebay",
                    query: "mouse"
                }),
                /Unsupported product provider/
                );
    });


    it("preserves the registered provider identity and implementation after external mutation", async () => {
        let originalSearchCalls = 0;
        let replacementSearchCalls = 0;

        const provider = {
            id: "catalog",

            async searchProducts() {
                originalSearchCalls++;

                return {
                    provider: "catalog",
                    total: 0,
                    products: []
                };
            }
        };

        const service = createProductDiscoveryService({
            providers: [provider]
        });

        // Attempt to modify the provider after registration.
        provider.id = "modified-catalog";

        provider.searchProducts = async () => {
            replacementSearchCalls++;

            return {
                provider: "modified-catalog",
                total: 0,
                products: []
            };
        };

        const result = await service.searchProducts({
            provider: "catalog",
            query: "wireless mouse"
        });

        assert.equal(result.provider, "catalog");
        assert.equal(originalSearchCalls, 1);
        assert.equal(replacementSearchCalls, 0);
    });

});


it("preserves the original provider instance as this when invoking its registered method", async () => {
    class StatefulProvider {
        constructor() {
            this.id = "stateful";
            this.calls = 0;
        }

        async searchProducts() {
            this.calls++;

            return {
                provider: this.id,
                total: 0,
                products: []
            };
        }
    }

    const provider = new StatefulProvider();

    const service = createProductDiscoveryService({
        providers: [provider]
    });

    const result = await service.searchProducts({
        provider: "stateful",
        query: "wireless mouse"
    });

    assert.equal(result.provider, "stateful");
    assert.equal(provider.calls, 1);
});


it("registers a provider with an inherited identifier and inherited searchProducts method", async () => {
    const providerPrototype = {
        id: "inherited-provider",

        async searchProducts() {
            return {
                provider: this.id,
                total: 0,
                products: []
            };
        }
    };

    const provider = Object.create(providerPrototype);

    const service = createProductDiscoveryService({
        providers: [provider]
    });

    const result = await service.searchProducts({
        provider: "inherited-provider",
        query: "wireless mouse"
    });

    assert.equal(result.provider, "inherited-provider");
    assert.equal(result.total, 0);
    assert.equal(result.returned, 0);
    assert.deepEqual(result.products, []);
});


it("registers and uses a provider with a null prototype", async () => {
    const provider = Object.create(null);

    provider.id = "null-prototype-provider";

    provider.searchProducts = async function () {
        return {
            provider: this.id,
            total: 0,
            products: []
        };
    };

    const service = createProductDiscoveryService({
        providers: [provider]
    });

    const result = await service.searchProducts({
        provider: "null-prototype-provider",
        query: "wireless mouse"
    });

    assert.equal(result.provider, "null-prototype-provider");
    assert.equal(result.total, 0);
    assert.equal(result.returned, 0);
    assert.deepEqual(result.products, []);
});


it("preserves the registered provider method after its prototype is mutated", async () => {
    const providerPrototype = {
        id: "original-provider",

        async searchProducts() {
            return {
                provider: "original-provider",
                total: 0,
                products: []
            };
        }
    };

    const provider = Object.create(providerPrototype);

    const service = createProductDiscoveryService({
        providers: [provider]
    });

    // Mutate the inherited identifier and method after registration.
    providerPrototype.id = "mutated-provider";

    providerPrototype.searchProducts = async function () {
        return {
            provider: "mutated-provider",
            total: 99,
            products: []
        };
    };

    const result = await service.searchProducts({
        provider: "original-provider",
        query: "wireless mouse"
    });

    assert.equal(result.provider, "original-provider");
    assert.equal(result.total, 0);
    assert.equal(result.returned, 0);
    assert.deepEqual(result.products, []);

    await assert.rejects(
            () => service.searchProducts({
            provider: "mutated-provider",
            query: "wireless mouse"
        }),
            /Unsupported product provider/
            );
});
