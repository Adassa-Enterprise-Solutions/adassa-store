
import test from "node:test";
import assert from "node:assert/strict";

import {
assertProvider,
        assertProviderResult
} from "../providers/provider-contract.js";

import { createProduct } from "../models/product.js";
import { createOffer } from "../models/offer.js";

const validProvider = {
    id: "fish-farm",
    async searchProducts() {
        return {
            provider: "fish-farm",
            total: 0,
            products: []
        };
    }
};

function createValidPair(provider = "fish-farm") {
    const product = createProduct({
        id: "product-1",
        title: "Fresh Fish"
    });

    const offer = createOffer({
        id: "offer-1",
        productId: product.id,
        provider,
        offerType: "direct"
    });

    return {product, offer};
}

function createValidResult(provider = "fish-farm") {
    return {
        provider,
        total: 1,
        products: [createValidPair(provider)]
    };
}

test("accepts a valid provider", () => {
    assert.equal(assertProvider(validProvider), validProvider);
});

test("rejects null provider", () => {
    assert.throws(
            () => assertProvider(null),
            /Invalid product provider/
            );
});

test("rejects an array as provider", () => {
    assert.throws(
            () => assertProvider([]),
            /Invalid product provider/
            );
});

test("rejects a provider without a valid identifier", () => {
    assert.throws(
            () => assertProvider({
            id: " ",
            searchProducts() {}
        }),
            /valid identifier/
            );
});

test("rejects a provider without searchProducts", () => {
    assert.throws(
            () => assertProvider({
            id: "fish-farm"
        }),
            /must implement searchProducts/
            );
});

test("accepts a valid provider result", () => {
    const result = createValidResult();

    assert.equal(
            assertProviderResult(result, "fish-farm"),
            result
            );
});

test("accepts a provider result with null total", () => {
    const result = createValidResult();
    result.total = null;

    assert.equal(
            assertProviderResult(result, "fish-farm"),
            result
            );
});

test("rejects null provider result", () => {
    assert.throws(
            () => assertProviderResult(null, "fish-farm"),
            /invalid result/
            );
});

test("rejects an array as provider result", () => {
    assert.throws(
            () => assertProviderResult([], "fish-farm"),
            /invalid result/
            );
});

test("rejects a provider identifier mismatch", () => {
    assert.throws(
            () => assertProviderResult(
                createValidResult("ebay"),
                "fish-farm"
                ),
            /does not match/
            );
});

test("rejects a missing products array", () => {
    assert.throws(
            () => assertProviderResult({
            provider: "fish-farm",
            total: 0
        }, "fish-farm"),
            /products array/
            );
});

test("rejects invalid provider totals", () => {
    const invalidTotals = [-1, 1.5, "5", undefined];

    for (const total of invalidTotals) {
        const result = createValidResult();
        result.total = total;

        assert.throws(
                () => assertProviderResult(result, "fish-farm"),
                /invalid total/
                );
    }
});

test("rejects an invalid product/offer pair", () => {
    const result = createValidResult();
    result.products[0] = null;

    assert.throws(
            () => assertProviderResult(result, "fish-farm"),
            /invalid product\/offer pair/
            );
});

test("rejects a missing product", () => {
    const result = createValidResult();
    result.products[0].product = null;

    assert.throws(
            () => assertProviderResult(result, "fish-farm"),
            /invalid product at index/
            );
});

test("rejects a missing offer", () => {
    const result = createValidResult();
    result.products[0].offer = null;

    assert.throws(
            () => assertProviderResult(result, "fish-farm"),
            /invalid offer at index/
            );
});

test("rejects a product that fails its canonical schema", () => {
    const result = createValidResult();
    result.products[0].product.title = "";

    assert.throws(
            () => assertProviderResult(result, "fish-farm"),
            /Invalid product/
            );
});

test("rejects an offer that fails its canonical schema", () => {
    const result = createValidResult();
    result.products[0].offer.offerType = "invalid";

    assert.throws(
            () => assertProviderResult(result, "fish-farm"),
            /Invalid offer/
            );
});

test("rejects an offer with a mismatched product ID", () => {
    const result = createValidResult();
    result.products[0].offer.productId = "another-product";

    assert.throws(
            () => assertProviderResult(result, "fish-farm"),
            /productId does not match/
            );
});

test("rejects an offer with a mismatched provider", () => {
    const result = createValidResult();
    result.products[0].offer.provider = "ebay";

    assert.throws(
            () => assertProviderResult(result, "fish-farm"),
            /mismatched provider/
            );
});


test("rejects provider identifiers with surrounding whitespace", () => {
    assert.throws(
            () => assertProvider({
            id: " fish-farm ",
            searchProducts() {}
        }),
            /valid identifier/
            );
});

test("rejects provider result identifiers with surrounding whitespace", () => {
    const result = createValidResult();
    result.provider = " fish-farm ";

    assert.throws(
            () => assertProviderResult(result, "fish-farm"),
            /does not match/
            );
});

test("rejects a missing expected provider identifier", () => {
    assert.throws(
            () => assertProviderResult(
                createValidResult(),
                ""
                ),
            /Expected provider identifier/
            );
});

test("rejects a provider total smaller than returned products", () => {
    const result = createValidResult();
    result.total = 0;

    assert.throws(
            () => assertProviderResult(result, "fish-farm"),
            /invalid total/
            );
});

test("accepts a provider total equal to returned products", () => {
    const result = createValidResult();
    result.total = result.products.length;

    assert.equal(
            assertProviderResult(result, "fish-farm"),
            result
            );
});

test("accepts a provider total greater than returned products", () => {
    const result = createValidResult();
    result.total = 100;

    assert.equal(
            assertProviderResult(result, "fish-farm"),
            result
            );
});

test("accepts null total when the provider cannot determine it", () => {
    const result = createValidResult();
    result.total = null;

    assert.equal(
            assertProviderResult(result, "fish-farm"),
            result
            );
});


test("accepts a class-based provider with an inherited searchProducts method", () => {
    class FishFarmProvider {
        constructor() {
            this.id = "fish-farm";
        }

        async searchProducts() {
            return {
                provider: "fish-farm",
                total: 0,
                products: []
            };
        }
    }

    const provider = new FishFarmProvider();

    assert.equal(assertProvider(provider), provider);
});


test("rejects a provider with an accessor-based identifier without invoking the getter", () => {
    let getterCalls = 0;

    const provider = {
        async searchProducts() {
            return {
                provider: "fish-farm",
                total: 0,
                products: []
            };
        },

        get id() {
            getterCalls++;
            return "fish-farm";
        }
    };

    assert.throws(
            () => assertProvider(provider),
            /data property/
            );

    assert.equal(getterCalls, 0);
});


test("rejects a provider with an accessor-based searchProducts method without invoking the getter", () => {
    let getterCalls = 0;

    const provider = {
        id: "fish-farm",

        get searchProducts() {
            getterCalls++;

            return async () => ({
                    provider: "fish-farm",
                    total: 0,
                    products: []
                });
        }
    };

    assert.throws(
            () => assertProvider(provider),
            /data property/
            );

    assert.equal(getterCalls, 0);
});


test("rejects an inherited accessor-based identifier without invoking the getter", () => {
    let getterCalls = 0;

    const prototype = {
        get id() {
            getterCalls++;
            return "fish-farm";
        },

        async searchProducts() {
            return {
                provider: "fish-farm",
                total: 0,
                products: []
            };
        }
    };

    const provider = Object.create(prototype);

    assert.throws(
            () => assertProvider(provider),
            /data property/
            );

    assert.equal(getterCalls, 0);
});


test("rejects an inherited accessor-based searchProducts method without invoking the getter", () => {
    let getterCalls = 0;

    const prototype = {
        id: "fish-farm",

        get searchProducts() {
            getterCalls++;

            return async () => ({
                    provider: "fish-farm",
                    total: 0,
                    products: []
                });
        }
    };

    const provider = Object.create(prototype);

    assert.throws(
            () => assertProvider(provider),
            /data property/
            );

    assert.equal(getterCalls, 0);
});
