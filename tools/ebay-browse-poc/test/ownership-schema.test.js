
import test from "node:test";
import assert from "node:assert/strict";

import { createProduct } from "../models/product.js";
import { createOffer } from "../models/offer.js";

import {
validateProduct
        } from "../schemas/product-schema.js";

import {
validateOffer
        } from "../schemas/offer-schema.js";

// Valid baseline records.

const validProduct = createProduct({
    id: "dpb-farm:swordtail",
    title: "Swordtail Fish"
});

const validOffer = createOffer({
    id: "dpb-farm:offer-swordtail",
    productId: "dpb-farm:swordtail",
    provider: "dpb-farm",
    offerType: "direct"
});

// Valid ownership examples.

const platformOwnership = {
    ownerId: "dpbennett",
    ownerType: "platform"
};

const merchantOwnership = {
    ownerId: "merchant-123",
    ownerType: "merchant"
};

// --------------------------------------------------
// Product ownership tests
// --------------------------------------------------

test("accepts a platform-owned Product", () => {
    const product = {
        ...validProduct,
        ownership: platformOwnership
    };

    assert.deepEqual(validateProduct(product), []);
});

test("accepts a merchant-owned Product at schema level", () => {
    const product = {
        ...validProduct,
        ownership: merchantOwnership
    };

    assert.deepEqual(validateProduct(product), []);
});

test("accepts a Product with null ownership", () => {
    const product = {
        ...validProduct,
        ownership: null
    };

    assert.deepEqual(validateProduct(product), []);
});

test("rejects a Product with missing ownership", () => {
    const product = {
        ...validProduct
    };

    delete product.ownership;

    assert.ok(
            validateProduct(product).includes(
            "Product ownership has an invalid structure."
            )
            );
});

test("rejects invalid Product ownership structures", () => {
    const invalidOwnershipValues = [
        {},
        {ownerId: "", ownerType: "platform"},
        {ownerId: "   ", ownerType: "platform"},
        {ownerId: "dpbennett", ownerType: "invalid"},
        {ownerId: "dpbennett", ownerType: "platform", extra: true},
        [],
        "dpbennett"
    ];

    for (const ownership of invalidOwnershipValues) {
        const product = {
            ...validProduct,
            ownership
        };
        assert.ok(
                validateProduct(product).includes(
                "Product ownership has an invalid structure."
                ),
                `Expected invalid Product ownership to be rejected: ${JSON.stringify(ownership)}`
                );
    }
});

// --------------------------------------------------
// Offer ownership tests
// --------------------------------------------------

test("accepts a platform-owned Offer", () => {
    const offer = {
        ...validOffer,
        ownership: platformOwnership
    };

    assert.deepEqual(validateOffer(offer), []);
});

test("accepts a merchant-owned Offer", () => {
    const offer = {
        ...validOffer,
        ownership: merchantOwnership
    };

    assert.deepEqual(validateOffer(offer), []);
});

test("accepts an Offer with null ownership", () => {
    const offer = {
        ...validOffer,
        ownership: null
    };

    assert.deepEqual(validateOffer(offer), []);
});

test("rejects an Offer with missing ownership", () => {
    const offer = {
        ...validOffer
    };

    delete offer.ownership;

    assert.ok(
            validateOffer(offer).includes(
            "Offer ownership has an invalid structure."
            )
            );
});

test("rejects invalid Offer ownership structures", () => {
    const invalidOwnershipValues = [
        {},
        {ownerId: "", ownerType: "platform"},
        {ownerId: "   ", ownerType: "platform"},
        {ownerId: "merchant-123", ownerType: "invalid"},
        {ownerId: "merchant-123", ownerType: "merchant", extra: true},
        [],
        "merchant-123"
    ];

    for (const ownership of invalidOwnershipValues) {
        const offer = {
            ...validOffer,
            ownership
        };
        assert.ok(
                validateOffer(offer).includes(
                "Offer ownership has an invalid structure."
                ),
                `Expected invalid Offer ownership to be rejected: ${JSON.stringify(ownership)}`
                );
    }
});
