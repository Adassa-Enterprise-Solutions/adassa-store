
import test from "node:test";
import assert from "node:assert/strict";

import {
createMockCatalogueDatabase
        } from "../repositories/adapters/mock-catalogue-database.js";

import {
createProduct
        } from "../models/product.js";

import {
createOffer
        } from "../models/offer.js";

const platformActor = {
    id: "dpbennett",
    type: "platform"
};

const merchantActor = {
    id: "merchant-123",
    type: "merchant"
};

function createValidPair( {
productId = "dpbennett:product-001",
        offerId = "dpbennett:offer-001",
        title = "DPB&A Test Product",
        amount = "3500.00",
        productOwnerId = "dpbennett",
        productOwnerType = "platform",
        offerOwnerId = "dpbennett",
        offerOwnerType = "platform"
        } = {}) {
    const product = createProduct({
        id: productId,
        title,
        ownership: {
            ownerId: productOwnerId,
            ownerType: productOwnerType
        }
    });

    const offer = createOffer({
        id: offerId,
        productId,
        provider: offerOwnerId,
        offerType: offerOwnerType === "platform"
                ? "direct"
                : "marketplace",
        price: {
            amount,
            currency: "JMD"
        },
        ownership: {
            ownerId: offerOwnerId,
            ownerType: offerOwnerType
        }
    });

    return {product, offer};
}

test("creates a new platform-owned Product and Offer", async () => {
    const database = createMockCatalogueDatabase();
    const pair = createValidPair();

    const result = await database.saveProductOffer({
        ...pair,
        actor: platformActor
    });

    assert.deepEqual(result.product, pair.product);
    assert.deepEqual(result.offer, pair.offer);
    assert.deepEqual(database.getProduct(pair.product.id), pair.product);
    assert.deepEqual(database.getOffer(pair.offer.id), pair.offer);
});

test("updates existing platform Product and Offer", async () => {
    const database = createMockCatalogueDatabase();
    const original = createValidPair();

    await database.saveProductOffer({
        ...original,
        actor: platformActor
    });

    const updated = createValidPair({
        title: "Updated DPB&A Test Product",
        amount: "4200.00"
    });

    await database.saveProductOffer({
        ...updated,
        actor: platformActor
    });

    assert.equal(
            database.getProduct(updated.product.id).title,
            "Updated DPB&A Test Product"
            );

    assert.equal(
            database.getOffer(updated.offer.id).price.amount,
            "4200.00"
            );
});

test("allows a merchant to create its own Offer for an existing Product", async () => {
    const database = createMockCatalogueDatabase();
    const platformPair = createValidPair();

    await database.saveProductOffer({
        ...platformPair,
        actor: platformActor
    });

    const merchantPair = createValidPair({
        offerId: "merchant-123:offer-001",
        title: "Merchant submitted title",
        offerOwnerId: "merchant-123",
        offerOwnerType: "merchant"
    });

    const result = await database.saveProductOffer({
        ...merchantPair,
        actor: merchantActor
    });

    assert.equal(
            database.getProduct(platformPair.product.id).title,
            "DPB&A Test Product"
            );

    assert.equal(
            result.product.title,
            "DPB&A Test Product"
            );

    assert.deepEqual(
            database.getOffer(merchantPair.offer.id),
            merchantPair.offer
            );
});

test("rejects a merchant creating an Offer for a nonexistent Product", async () => {
    const database = createMockCatalogueDatabase();

    const pair = createValidPair({
        offerId: "merchant-123:offer-001",
        offerOwnerId: "merchant-123",
        offerOwnerType: "merchant"
    });

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: merchantActor
            }),
            /existing canonical Product/
            );

    assert.equal(database.getProduct(pair.product.id), null);
    assert.equal(database.getOffer(pair.offer.id), null);
});

test("rejects a merchant attempting to modify canonical Product data", async () => {
    const database = createMockCatalogueDatabase();
    const original = createValidPair();

    await database.saveProductOffer({
        ...original,
        actor: platformActor
    });

    const altered = createValidPair({
        title: "Unauthorized Product Modification",
        offerId: "merchant-123:offer-001",
        offerOwnerId: "merchant-123",
        offerOwnerType: "merchant"
    });

    await database.saveProductOffer({
        ...altered,
        actor: merchantActor
    });

    assert.equal(
            database.getProduct(original.product.id).title,
            "DPB&A Test Product"
            );
});

test("allows a merchant to update its own Offer", async () => {
    const database = createMockCatalogueDatabase();
    const platformPair = createValidPair();

    await database.saveProductOffer({
        ...platformPair,
        actor: platformActor
    });

    const original = createValidPair({
        offerId: "merchant-123:offer-001",
        offerOwnerId: "merchant-123",
        offerOwnerType: "merchant"
    });

    await database.saveProductOffer({
        ...original,
        actor: merchantActor
    });

    const updated = createValidPair({
        offerId: "merchant-123:offer-001",
        amount: "4200.00",
        offerOwnerId: "merchant-123",
        offerOwnerType: "merchant"
    });

    await database.saveProductOffer({
        ...updated,
        actor: merchantActor
    });

    assert.equal(
            database.getOffer(updated.offer.id).price.amount,
            "4200.00"
            );
});

test("rejects a merchant updating another merchant's Offer", async () => {
    const database = createMockCatalogueDatabase();
    const platformPair = createValidPair();

    await database.saveProductOffer({
        ...platformPair,
        actor: platformActor
    });

    const otherMerchantPair = createValidPair({
        offerId: "merchant-456:offer-001",
        offerOwnerId: "merchant-456",
        offerOwnerType: "merchant"
    });

    await database.saveProductOffer({
        ...otherMerchantPair,
        actor: {
            id: "merchant-456",
            type: "merchant"
        }
    });

    const attemptedUpdate = createValidPair({
        offerId: "merchant-456:offer-001",
        amount: "9999.00",
        offerOwnerId: "merchant-456",
        offerOwnerType: "merchant"
    });

    await assert.rejects(
            database.saveProductOffer({
                ...attemptedUpdate,
                actor: merchantActor
            }),
            /merchant may only manage its own Offers/
            );

    assert.equal(
            database.getOffer(otherMerchantPair.offer.id).price.amount,
            "3500.00"
            );
});

test("rejects changing Product ownership", async () => {
    const database = createMockCatalogueDatabase();
    const original = createValidPair();

    await database.saveProductOffer({
        ...original,
        actor: platformActor
    });

    const changed = createValidPair({
        productOwnerId: "another-owner"
    });

    await assert.rejects(
            database.saveProductOffer({
                ...changed,
                actor: platformActor
            }),
            /Product ownership cannot be changed/
            );
});

test("rejects changing Offer ownership", async () => {
    const database = createMockCatalogueDatabase();
    const original = createValidPair();

    await database.saveProductOffer({
        ...original,
        actor: platformActor
    });

    const changed = createValidPair({
        offerOwnerId: "merchant-123",
        offerOwnerType: "merchant"
    });

    await assert.rejects(
            database.saveProductOffer({
                ...changed,
                actor: platformActor
            }),
            /platform actor may only manage platform-owned Offers/
            );
});

test("rejects changing an existing Offer productId", async () => {
    const database = createMockCatalogueDatabase();

    const first = createValidPair();

    await database.saveProductOffer({
        ...first,
        actor: platformActor
    });

    const secondProduct = createValidPair({
        productId: "dpbennett:product-002",
        offerId: first.offer.id
    });

    await database.saveProductOffer({
        product: secondProduct.product,
        offer: createOffer({
            id: "dpbennett:offer-002",
            productId: secondProduct.product.id,
            provider: "dpbennett",
            offerType: "direct",
            ownership: {
                ownerId: "dpbennett",
                ownerType: "platform"
            }
        }),
        actor: platformActor
    });

    const attemptedUpdate = createValidPair({
        productId: secondProduct.product.id,
        offerId: first.offer.id
    });

    await assert.rejects(
            database.saveProductOffer({
                ...attemptedUpdate,
                actor: platformActor
            }),
            /existing Offer's productId cannot be changed/
            );

    assert.equal(
            database.getOffer(first.offer.id).productId,
            first.product.id
            );
});

test("does not partially commit when the operation fails", async () => {
    const databaseError = new Error("Simulated commit failure.");

    const database = createMockCatalogueDatabase({
        async beforeCommit() {
            throw databaseError;
        }
    });

    const pair = createValidPair();

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            }),
            error => error === databaseError
    );

    assert.equal(database.getProduct(pair.product.id), null);
    assert.equal(database.getOffer(pair.offer.id), null);
});

test("preserves existing records when an update fails", async () => {
    let shouldFail = false;

    const database = createMockCatalogueDatabase({
        async beforeCommit() {
            if (shouldFail) {
                throw new Error("Simulated update failure.");
            }
        }
    });

    const original = createValidPair();

    await database.saveProductOffer({
        ...original,
        actor: platformActor
    });

    shouldFail = true;

    const updated = createValidPair({
        title: "Updated Product",
        amount: "4200.00"
    });

    await assert.rejects(
            database.saveProductOffer({
                ...updated,
                actor: platformActor
            }),
            /Simulated update failure/
            );

    assert.equal(
            database.getProduct(original.product.id).title,
            "DPB&A Test Product"
            );

    assert.equal(
            database.getOffer(original.offer.id).price.amount,
            "3500.00"
            );
});

test("rejects mismatched Product and Offer IDs", async () => {
    const database = createMockCatalogueDatabase();
    const pair = createValidPair();

    pair.offer.productId = "another-product";

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            }),
            /Offer productId must match Product id/
            );

    assert.equal(database.getProduct(pair.product.id), null);
    assert.equal(database.getOffer(pair.offer.id), null);
});

test("rejects a Product without an ID", async () => {
    const database = createMockCatalogueDatabase();
    const pair = createValidPair();

    pair.product.id = "";

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            }),
            /valid Product with an ID is required/
            );
});

test("rejects an Offer without an ID", async () => {
    const database = createMockCatalogueDatabase();
    const pair = createValidPair();

    pair.offer.id = "";

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            }),
            /valid Offer with an ID is required/
            );
});

test("returns copies rather than exposing internal records", async () => {
    const database = createMockCatalogueDatabase();
    const pair = createValidPair();

    const result = await database.saveProductOffer({
        ...pair,
        actor: platformActor
    });

    result.product.title = "Externally Modified Product";
    result.offer.price.amount = "9999.00";

    assert.equal(
            database.getProduct(pair.product.id).title,
            "DPB&A Test Product"
            );

    assert.equal(
            database.getOffer(pair.offer.id).price.amount,
            "3500.00"
            );
});

test("serializes merchant Offer creation behind concurrent Product creation", async () => {
    let signalStarted;
    let releaseCommit;

    const started = new Promise(resolve => {
        signalStarted = resolve;
    });

    const commitGate = new Promise(resolve => {
        releaseCommit = resolve;
    });

    const database = createMockCatalogueDatabase({
        async beforeCommit( {actor}) {
            if (actor.type === "platform") {
                signalStarted();
                await commitGate;
        }
        }
    });

    const platformPair = createValidPair();

    const platformWrite = database.saveProductOffer({
        ...platformPair,
        actor: platformActor
    });

    // Wait until the platform operation reaches its commit hook.
    await started;

    const merchantPair = createValidPair({
        offerId: "merchant-123:offer-001",
        title: "Merchant submitted title",
        offerOwnerId: "merchant-123",
        offerOwnerType: "merchant"
    });

    const merchantWrite = database.saveProductOffer({
        ...merchantPair,
        actor: merchantActor
    });

    // Allow the platform Product creation to complete.
    releaseCommit();

    const [platformResult, merchantResult] = await Promise.all([
        platformWrite,
        merchantWrite
    ]);

    assert.equal(
            platformResult.product.title,
            "DPB&A Test Product"
            );

    assert.equal(
            merchantResult.product.title,
            "DPB&A Test Product"
            );

    assert.equal(
            database.getProduct(platformPair.product.id).title,
            "DPB&A Test Product"
            );

    assert.deepEqual(
            database.getOffer(merchantPair.offer.id),
            merchantPair.offer
            );
});

test("serializes competing merchant updates and enforces Offer ownership", async () => {
    const database = createMockCatalogueDatabase();
    const platformPair = createValidPair();

    await database.saveProductOffer({
        ...platformPair,
        actor: platformActor
    });

    const otherMerchant = {
        id: "merchant-456",
        type: "merchant"
    };

    const originalOffer = createValidPair({
        offerId: "merchant-456:offer-001",
        offerOwnerId: "merchant-456",
        offerOwnerType: "merchant"
    });

    await database.saveProductOffer({
        ...originalOffer,
        actor: otherMerchant
    });

    const authorizedUpdate = createValidPair({
        offerId: originalOffer.offer.id,
        amount: "4200.00",
        offerOwnerId: "merchant-456",
        offerOwnerType: "merchant"
    });

    const unauthorizedUpdate = createValidPair({
        offerId: originalOffer.offer.id,
        amount: "9999.00",
        offerOwnerId: "merchant-456",
        offerOwnerType: "merchant"
    });

    const authorizedWrite = database.saveProductOffer({
        ...authorizedUpdate,
        actor: otherMerchant
    });

    const unauthorizedWrite = database.saveProductOffer({
        ...unauthorizedUpdate,
        actor: merchantActor
    });

    const results = await Promise.allSettled([
        authorizedWrite,
        unauthorizedWrite
    ]);

    assert.equal(results[0].status, "fulfilled");
    assert.equal(results[1].status, "rejected");

    assert.match(
            results[1].reason.message,
            /merchant may only manage its own Offers/
            );

    assert.equal(
            database.getOffer(originalOffer.offer.id).price.amount,
            "4200.00"
            );
});

test("continues processing queued writes after a failed operation", async () => {
    let attempts = 0;

    const database = createMockCatalogueDatabase({
        async beforeCommit() {
            attempts++;

            if (attempts === 1) {
                throw new Error("Simulated first write failure.");
            }
        }
    });

    const firstPair = createValidPair();

    const secondPair = createValidPair({
        productId: "dpbennett:product-002",
        offerId: "dpbennett:offer-002",
        title: "Second Test Product"
    });

    const results = await Promise.allSettled([
        database.saveProductOffer({
            ...firstPair,
            actor: platformActor
        }),
        database.saveProductOffer({
            ...secondPair,
            actor: platformActor
        })
    ]);

    assert.equal(results[0].status, "rejected");

    assert.match(
            results[0].reason.message,
            /Simulated first write failure/
            );

    assert.equal(results[1].status, "fulfilled");

    assert.equal(
            database.getProduct(firstPair.product.id),
            null
            );

    assert.equal(
            database.getOffer(firstPair.offer.id),
            null
            );

    assert.deepEqual(
            database.getProduct(secondPair.product.id),
            secondPair.product
            );

    assert.deepEqual(
            database.getOffer(secondPair.offer.id),
            secondPair.offer
            );

    assert.equal(attempts, 2);
});

test("rejects a platform write when Product exists but Offer is missing", async () => {
    const pair = createValidPair();

    const database = createMockCatalogueDatabase({
        initialProducts: [pair.product]
    });

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            }),
            /Product and Offer existence states do not match/
            );

    assert.deepEqual(
            database.getProduct(pair.product.id),
            pair.product
            );

    assert.equal(
            database.getOffer(pair.offer.id),
            null
            );
});

test("rejects a platform write when Offer exists but Product is missing", async () => {
    const pair = createValidPair();

    const database = createMockCatalogueDatabase({
        initialOffers: [pair.offer]
    });

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            }),
            /Product and Offer existence states do not match/
            );

    assert.equal(
            database.getProduct(pair.product.id),
            null
            );

    assert.deepEqual(
            database.getOffer(pair.offer.id),
            pair.offer
            );
});

test("captures request snapshots before waiting in the write queue", async () => {
    let releaseFirstCommit;

    const firstCommitGate = new Promise(resolve => {
        releaseFirstCommit = resolve;
    });

    let signalFirstCommitStarted;

    const firstCommitStarted = new Promise(resolve => {
        signalFirstCommitStarted = resolve;
    });

    const firstPair = createValidPair({
        productId: "dpbennett:product-001",
        offerId: "dpbennett:offer-001"
    });

    const secondPair = createValidPair({
        productId: "dpbennett:product-002",
        offerId: "dpbennett:offer-002",
        title: "Original Second Product",
        amount: "4200.00"
    });

    const database = createMockCatalogueDatabase({
        beforeCommit: async ({product}) => {
            if (product.id === firstPair.product.id) {
                signalFirstCommitStarted();
                await firstCommitGate;
        }
        }
    });

    // Start the first write and hold it inside beforeCommit.
    const firstSave = database.saveProductOffer({
        ...firstPair,
        actor: {...platformActor}
    });

    await firstCommitStarted;

    // Queue a second write while the first write is still pending.
    const secondActor = {
        ...platformActor
    };

    const secondSave = database.saveProductOffer({
        ...secondPair,
        actor: secondActor
    });

    // Mutate the caller-owned objects before the second write executes.
    secondPair.product.title = "Mutated Second Product";
    secondPair.offer.price.amount = "9999.00";
    secondActor.id = "attacker";
    secondActor.type = "merchant";

    // Allow the first write to finish and the second to execute.
    releaseFirstCommit();

    await Promise.all([
        firstSave,
        secondSave
    ]);

    assert.equal(
            database.getProduct(secondPair.product.id).title,
            "Original Second Product"
            );

    assert.equal(
            database.getOffer(secondPair.offer.id).price.amount,
            "4200.00"
            );

    assert.deepEqual(
            database.getProduct(secondPair.product.id).ownership,
            {
                ownerId: "dpbennett",
                ownerType: "platform"
            }
    );
});

// -----------------------------------------------------------------------------
// Shared document-ID validation regression tests
// -----------------------------------------------------------------------------

test("rejects invalid Product document IDs", async t => {
    const invalidIds = [
        {
            label: "slash",
            value: "dpbennett:product/001"
        },
        {
            label: "single dot",
            value: "."
        },
        {
            label: "double dot",
            value: ".."
        },
        {
            label: "reserved Firestore ID",
            value: "__reserved__"
        },
        {
            label: "leading whitespace",
            value: " dpbennett:product-001"
        },
        {
            label: "trailing whitespace",
            value: "dpbennett:product-001 "
        },
        {
            label: "exceeds 1500 UTF-8 bytes",
            value: `dpbennett:${"😀".repeat(400)}`
        }
    ];

    for (const invalidId of invalidIds) {
        await t.test(invalidId.label, async () => {
            const database = createMockCatalogueDatabase();
            const pair = createValidPair({
                productId: invalidId.value
            });

            await assert.rejects(
                    database.saveProductOffer({
                        ...pair,
                        actor: platformActor
                    }),
                    /Invalid Product document ID/
                    );

            assert.equal(database.getProduct(invalidId.value), null);
            assert.equal(database.getOffer(pair.offer.id), null);
        });
    }
});

test("rejects invalid Offer document IDs", async t => {
    const invalidIds = [
        {
            label: "slash",
            value: "dpbennett:offer/001"
        },
        {
            label: "single dot",
            value: "."
        },
        {
            label: "double dot",
            value: ".."
        },
        {
            label: "reserved Firestore ID",
            value: "__reserved__"
        },
        {
            label: "leading whitespace",
            value: " dpbennett:offer-001"
        },
        {
            label: "trailing whitespace",
            value: "dpbennett:offer-001 "
        },
        {
            label: "exceeds 1500 UTF-8 bytes",
            value: `dpbennett:${"😀".repeat(400)}`
        }
    ];

    for (const invalidId of invalidIds) {
        await t.test(invalidId.label, async () => {
            const database = createMockCatalogueDatabase();
            const pair = createValidPair({
                offerId: invalidId.value
            });

            await assert.rejects(
                    database.saveProductOffer({
                        ...pair,
                        actor: platformActor
                    }),
                    /Invalid Offer document ID/
                    );

            assert.equal(database.getProduct(pair.product.id), null);
            assert.equal(database.getOffer(invalidId.value), null);
        });
    }
});

// -----------------------------------------------------------------------------
// Offer namespace consistency regression tests
// -----------------------------------------------------------------------------

test("rejects a platform Offer with a non-platform ID namespace", async () => {
    const database = createMockCatalogueDatabase();

    const pair = createValidPair({
        offerId: "merchant-123:offer-001"
    });

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            }),
            /Offer ID namespace does not match its owner/
            );

    assert.equal(database.getProduct(pair.product.id), null);
    assert.equal(database.getOffer(pair.offer.id), null);
});

test("rejects a merchant Offer with a non-merchant ID namespace", async () => {
    const database = createMockCatalogueDatabase();

    const platformPair = createValidPair();

    await database.saveProductOffer({
        ...platformPair,
        actor: platformActor
    });

    const merchantPair = createValidPair({
        offerId: "dpbennett:offer-merchant-001",
        offerOwnerId: "merchant-123",
        offerOwnerType: "merchant"
    });

    await assert.rejects(
            database.saveProductOffer({
                ...merchantPair,
                actor: merchantActor
            }),
            /Offer ID namespace does not match its owner/
            );

    assert.equal(
            database.getOffer(merchantPair.offer.id),
            null
            );

    assert.deepEqual(
            database.getProduct(platformPair.product.id),
            platformPair.product
            );
});

// -----------------------------------------------------------------------------
// Accessor safety regression tests
// -----------------------------------------------------------------------------

test("does not invoke a getter on the persistence request", async () => {
    const database = createMockCatalogueDatabase();
    const pair = createValidPair();

    let getterInvoked = false;

    const request = {
        offer: pair.offer,
        actor: platformActor
    };

    Object.defineProperty(request, "product", {
        enumerable: true,
        get() {
            getterInvoked = true;
            return pair.product;
        }
    });

    await assert.rejects(
            database.saveProductOffer(request),
            /must be an enumerable data property/
            );

    assert.equal(getterInvoked, false);
    assert.equal(database.getProduct(pair.product.id), null);
    assert.equal(database.getOffer(pair.offer.id), null);
});

test("does not invoke a getter on a Product record", async () => {
    const database = createMockCatalogueDatabase();
    const pair = createValidPair();

    let getterInvoked = false;

    Object.defineProperty(pair.product, "title", {
        enumerable: true,
        configurable: true,
        get() {
            getterInvoked = true;
            return "Unexpected Product Title";
        }
    });

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            })
            );

    assert.equal(getterInvoked, false);
    assert.equal(database.getProduct(pair.product.id), null);
    assert.equal(database.getOffer(pair.offer.id), null);
});

test("does not invoke a getter on an Offer record", async () => {
    const database = createMockCatalogueDatabase();
    const pair = createValidPair();

    let getterInvoked = false;

    Object.defineProperty(pair.offer, "provider", {
        enumerable: true,
        configurable: true,
        get() {
            getterInvoked = true;
            return "unexpected-provider";
        }
    });

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            })
            );

    assert.equal(getterInvoked, false);
    assert.equal(database.getProduct(pair.product.id), null);
    assert.equal(database.getOffer(pair.offer.id), null);
});

test("does not invoke a getter on an Actor record", async () => {
    const database = createMockCatalogueDatabase();
    const pair = createValidPair();

    let getterInvoked = false;

    const actor = {
        type: "platform"
    };

    Object.defineProperty(actor, "id", {
        enumerable: true,
        get() {
            getterInvoked = true;
            return "dpbennett";
        }
    });

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor
            }),
            /must be an enumerable data property/
            );

    assert.equal(getterInvoked, false);
    assert.equal(database.getProduct(pair.product.id), null);
    assert.equal(database.getOffer(pair.offer.id), null);
});

// -----------------------------------------------------------------------------
// Initial fixture validation regression tests
// -----------------------------------------------------------------------------

test("rejects an initial Product with an invalid document ID", () => {
    const pair = createValidPair();

    pair.product.id = "dpbennett:product/001";

    assert.throws(
            () => createMockCatalogueDatabase({
            initialProducts: [pair.product]
        }),
            /Invalid Product document ID/
            );
});

test("rejects an initial Offer with an invalid document ID", () => {
    const pair = createValidPair();

    pair.offer.id = "dpbennett:offer/001";

    assert.throws(
            () => createMockCatalogueDatabase({
            initialOffers: [pair.offer]
        }),
            /Invalid Offer document ID/
            );
});

test("rejects an initial Product containing an accessor property", () => {
    const pair = createValidPair();

    let getterInvoked = false;

    Object.defineProperty(pair.product, "title", {
        enumerable: true,
        configurable: true,
        get() {
            getterInvoked = true;
            return "Unexpected Product Title";
        }
    });

    assert.throws(
            () => createMockCatalogueDatabase({
            initialProducts: [pair.product]
        })
    );

    assert.equal(getterInvoked, false);
});

test("rejects an initial Offer containing unsupported Firestore data", () => {
    const pair = createValidPair();

    pair.offer.unsupportedValue = undefined;

    assert.throws(
            () => createMockCatalogueDatabase({
            initialOffers: [pair.offer]
        })
    );
});
