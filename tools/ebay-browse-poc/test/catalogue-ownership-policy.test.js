import test from "node:test";
import assert from "node:assert/strict";

import {
assertCatalogueWriteAuthorized
} from "../policies/catalogue-ownership-policy.js";

function createValidPair( {
productOwnerId = "dpbennett",
        productOwnerType = "platform",
        offerOwnerId = "dpbennett",
        offerOwnerType = "platform"
} = {}) {
    return {
        product: {
            id: "product-001",
            ownership: {
                ownerId: productOwnerId,
                ownerType: productOwnerType
            }
        },
        offer: {
            id: "offer-001",
            productId: "product-001",
            ownership: {
                ownerId: offerOwnerId,
                ownerType: offerOwnerType
            }
        }
    };
}

test("allows DPB&A to manage its canonical Product and Offer", () => {
    const pair = createValidPair();

    assert.equal(
            assertCatalogueWriteAuthorized({
                actor: {
                    id: "dpbennett",
                    type: "platform"
                },
                ...pair
            }),
            true
            );
});

test("allows a merchant to create its own Offer referencing a canonical Product", () => {
    const pair = createValidPair({
        offerOwnerId: "merchant-123",
        offerOwnerType: "merchant"
    });

    assert.equal(
            assertCatalogueWriteAuthorized({
                actor: {
                    id: "merchant-123",
                    type: "merchant"
                },
                ...pair
            }),
            true
            );
});

test("rejects a missing actor", () => {
    const pair = createValidPair();

    assert.throws(
            () => assertCatalogueWriteAuthorized(pair),
            /authenticated catalogue actor is required/
            );
});

test("rejects an invalid actor type", () => {
    const pair = createValidPair();

    assert.throws(
            () => assertCatalogueWriteAuthorized({
            actor: {
                id: "merchant-123",
                type: "administrator"
            },
            ...pair
        }),
            /authenticated catalogue actor is required/
            );
});

test("rejects an unauthorized platform identity", () => {
    const pair = createValidPair();

    assert.throws(
            () => assertCatalogueWriteAuthorized({
            actor: {
                id: "unknown-platform",
                type: "platform"
            },
            ...pair
        }),
            /platform actor is not authorized/
            );
});

test("rejects a Product not owned by DPB&A", () => {
    const pair = createValidPair({
        productOwnerId: "merchant-123",
        productOwnerType: "merchant"
    });

    assert.throws(
            () => assertCatalogueWriteAuthorized({
            actor: {
                id: "merchant-123",
                type: "merchant"
            },
            ...pair
        }),
            /Canonical Products must be owned by the DPB&A platform/
            );
});

test("rejects a merchant attempting to manage another merchant's Offer", () => {
    const pair = createValidPair({
        offerOwnerId: "merchant-456",
        offerOwnerType: "merchant"
    });

    assert.throws(
            () => assertCatalogueWriteAuthorized({
            actor: {
                id: "merchant-123",
                type: "merchant"
            },
            ...pair
        }),
            /merchant may only manage its own Offers/
            );
});

test("rejects a merchant attempting to manage a platform Offer", () => {
    const pair = createValidPair();

    assert.throws(
            () => assertCatalogueWriteAuthorized({
            actor: {
                id: "merchant-123",
                type: "merchant"
            },
            ...pair
        }),
            /merchant may only manage its own Offers/
            );
});

test("rejects the platform attempting to manage a merchant Offer", () => {
    const pair = createValidPair({
        offerOwnerId: "merchant-123",
        offerOwnerType: "merchant"
    });

    assert.throws(
            () => assertCatalogueWriteAuthorized({
            actor: {
                id: "dpbennett",
                type: "platform"
            },
            ...pair
        }),
            /platform actor may only manage platform-owned Offers/
            );
});

test("rejects an Offer without ownership", () => {
    const pair = createValidPair();
    pair.offer.ownership = null;

    assert.throws(
            () => assertCatalogueWriteAuthorized({
            actor: {
                id: "dpbennett",
                type: "platform"
            },
            ...pair
        }),
            /Offer ownership is required/
            );
});

test("rejects a platform actor ID with leading or trailing whitespace", () => {
    const pair = createValidPair();

    assert.throws(
            () => assertCatalogueWriteAuthorized({
            actor: {
                id: " dpbennett",
                type: "platform"
            },
            ...pair
        }),
            /authenticated catalogue actor is required/
            );
});


test("rejects a merchant actor ID with leading or trailing whitespace", () => {
    const pair = createValidPair({
        offerOwnerId: "merchant-123",
        offerOwnerType: "merchant"
    });

    assert.throws(
            () => assertCatalogueWriteAuthorized({
            actor: {
                id: "merchant-123 ",
                type: "merchant"
            },
            ...pair
        }),
            /authenticated catalogue actor is required/
            );
});

test("rejects dpbennett being used as a merchant identity", () => {
    const pair = createValidPair({
        offerOwnerId: "dpbennett",
        offerOwnerType: "merchant"
    });

    assert.throws(
            () => assertCatalogueWriteAuthorized({
            actor: {
                id: "dpbennett",
                type: "merchant"
            },
            ...pair
        }),
            /reserved for the platform/
            );
});