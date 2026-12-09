
import test from "node:test";
import assert from "node:assert/strict";

import {
createFirestoreCatalogueDatabase
} from "../repositories/adapters/firestore-catalogue-database.js";

import {
createFakeFirestore
} from "./fakes/fake-firestore.js";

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
        amount = "3500.00"
} = {}) {
    const product = createProduct({
        id: productId,
        title,
        ownership: {
            ownerId: "dpbennett",
            ownerType: "platform"
        }
    });

    const offer = createOffer({
        id: offerId,
        productId,
        provider: "dpbennett",
        offerType: "direct",
        price: {
            amount,
            currency: "JMD"
        },
        ownership: {
            ownerId: "dpbennett",
            ownerType: "platform"
        }
    });

    return {product, offer};
}

function createMerchantOffer( {
productId = "dpbennett:product-001",
        offerId = "merchant-123:listing-001",
        amount = "4200.00",
        ownerId = "merchant-123"
} = {}) {
    return createOffer({
        id: offerId,
        productId,
        provider: "merchant-marketplace",
        offerType: "marketplace",
        price: {
            amount,
            currency: "JMD"
        },
        ownership: {
            ownerId,
            ownerType: "merchant"
        }
    });
}

function createDatabase(options = {}) {
    const firestore = createFakeFirestore(options);

    const database = createFirestoreCatalogueDatabase({
        firestore
    });

    return {
        firestore,
        database
    };
}

async function assertInvalidPairRejectedBeforeTransaction(pair) {
    const {firestore, database} = createDatabase();

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            }),
            error => {
                assert.equal(
                        error.code,
                        "INVALID_ARGUMENT"
                        );

                assert.match(
                        error.message,
                        /Firestore data validation failed/
                        );

                return true;
            }
    );

    assert.deepEqual(
            firestore.getStats(),
            {
                transactionAttempts: 0,
                successfulCommits: 0
            }
    );

    assert.equal(
            firestore.hasDocument("products", pair.product.id),
            false
            );

    assert.equal(
            firestore.hasDocument("offers", pair.offer.id),
            false
            );
}

async function assertInvalidAccessorRejectedBeforeTransaction(
        request,
        wasGetterInvoked
        ) {
    const {firestore, database} = createDatabase();

    await assert.rejects(
            database.saveProductOffer(request),
            error => {
                assert.equal(
                        error.code,
                        "INVALID_ARGUMENT"
                        );

                return true;
            }
    );

    assert.equal(
            wasGetterInvoked(),
            false,
            "The accessor getter must not execute."
            );

    assert.deepEqual(
            firestore.getStats(),
            {
                transactionAttempts: 0,
                successfulCommits: 0
            }
    );
}

test("rejects a request product getter without invoking it", async () => {
    const pair = createValidPair();
    let getterInvoked = false;

    const request = {
        offer: pair.offer,
        actor: platformActor
    };

    Object.defineProperty(request, "product", {
        enumerable: true,
        configurable: true,
        get() {
            getterInvoked = true;
            return pair.product;
        }
    });

    await assertInvalidAccessorRejectedBeforeTransaction(
            request,
            () => getterInvoked
    );
});

test("rejects a Product id getter without invoking it", async () => {
    const pair = createValidPair();
    let getterInvoked = false;

    Object.defineProperty(pair.product, "id", {
        enumerable: true,
        configurable: true,
        get() {
            getterInvoked = true;
            return "dpbennett:product-001";
        }
    });

    await assertInvalidAccessorRejectedBeforeTransaction(
            {
                ...pair,
                actor: platformActor
            },
            () => getterInvoked
    );
});

test("rejects an Offer productId getter without invoking it", async () => {
    const pair = createValidPair();
    let getterInvoked = false;

    Object.defineProperty(pair.offer, "productId", {
        enumerable: true,
        configurable: true,
        get() {
            getterInvoked = true;
            return pair.product.id;
        }
    });

    await assertInvalidAccessorRejectedBeforeTransaction(
            {
                ...pair,
                actor: platformActor
            },
            () => getterInvoked
    );
});

test("rejects an actor id getter without invoking it", async () => {
    const pair = createValidPair();
    let getterInvoked = false;

    const actor = {
        type: "platform"
    };

    Object.defineProperty(actor, "id", {
        enumerable: true,
        configurable: true,
        get() {
            getterInvoked = true;
            return "dpbennett";
        }
    });

    await assertInvalidAccessorRejectedBeforeTransaction(
            {
                ...pair,
                actor
            },
            () => getterInvoked
    );
});

test("creates a platform Product and Offer atomically", async () => {
    const {firestore, database} = createDatabase();
    const pair = createValidPair();

    const result = await database.saveProductOffer({
        ...pair,
        actor: platformActor
    });

    assert.deepEqual(result.product, pair.product);
    assert.deepEqual(result.offer, pair.offer);

    assert.deepEqual(
            firestore.readDocument("products", pair.product.id),
            pair.product
            );

    assert.deepEqual(
            firestore.readDocument("offers", pair.offer.id),
            pair.offer
            );

    assert.deepEqual(
            firestore.getStats(),
            {
                transactionAttempts: 1,
                successfulCommits: 1
            }
    );
});

test("updates an existing platform Product and Offer", async () => {
    const {firestore, database} = createDatabase();

    const original = createValidPair();

    await database.saveProductOffer({
        ...original,
        actor: platformActor
    });

    const updated = createValidPair({
        title: "Updated DPB&A Test Product",
        amount: "4500.00"
    });

    const result = await database.saveProductOffer({
        ...updated,
        actor: platformActor
    });

    assert.equal(
            result.product.title,
            "Updated DPB&A Test Product"
            );

    assert.equal(
            result.offer.price.amount,
            "4500.00"
            );

    assert.deepEqual(
            firestore.readDocument("products", updated.product.id),
            updated.product
            );

    assert.deepEqual(
            firestore.readDocument("offers", updated.offer.id),
            updated.offer
            );
});

test("allows a merchant to create its own Offer without writing the Product", async () => {
    const {firestore, database} = createDatabase();

    const pair = createValidPair();

    firestore.seed(
            "products",
            pair.product.id,
            pair.product
            );

    const merchantOffer = createMerchantOffer();

    const result = await database.saveProductOffer({
        product: pair.product,
        offer: merchantOffer,
        actor: merchantActor
    });

    assert.deepEqual(result.product, pair.product);
    assert.deepEqual(result.offer, merchantOffer);

    assert.deepEqual(
            firestore.readDocument("products", pair.product.id),
            pair.product
            );

    assert.deepEqual(
            firestore.readDocument("offers", merchantOffer.id),
            merchantOffer
            );
});

test("allows a merchant to update its own existing Offer", async () => {
    const {firestore, database} = createDatabase();

    const pair = createValidPair();
    const originalOffer = createMerchantOffer();

    firestore.seed(
            "products",
            pair.product.id,
            pair.product
            );

    firestore.seed(
            "offers",
            originalOffer.id,
            originalOffer
            );

    const updatedOffer = createMerchantOffer({
        amount: "4800.00"
    });

    const result = await database.saveProductOffer({
        product: pair.product,
        offer: updatedOffer,
        actor: merchantActor
    });

    assert.equal(
            result.offer.price.amount,
            "4800.00"
            );

    assert.deepEqual(
            firestore.readDocument("products", pair.product.id),
            pair.product
            );

    assert.deepEqual(
            firestore.readDocument("offers", updatedOffer.id),
            updatedOffer
            );
});

test("rejects a merchant Offer when the canonical Product does not exist", async () => {
    const {database} = createDatabase();
    const pair = createValidPair();
    const offer = createMerchantOffer();

    await assert.rejects(
            database.saveProductOffer({
                product: pair.product,
                offer,
                actor: merchantActor
            }),
            error => {
                assert.equal(error.code, "NOT_FOUND");
                return true;
            }
    );
});

test("rejects a stored Offer whose ID namespace conflicts with its owner", async () => {
    const {firestore, database} = createDatabase();

    const pair = createValidPair();

    firestore.seed(
            "products",
            pair.product.id,
            pair.product
            );

    const corruptedOffer = createOffer({
        id: "merchant-123:listing-001",
        productId: pair.product.id,
        provider: "merchant-marketplace",
        offerType: "marketplace",
        ownership: {
            ownerId: "merchant-456",
            ownerType: "merchant"
        }
    });

    firestore.seed(
            "offers",
            corruptedOffer.id,
            corruptedOffer
            );

    const incomingOffer = createMerchantOffer();

    await assert.rejects(
            database.saveProductOffer({
                product: pair.product,
                offer: incomingOffer,
                actor: merchantActor
            }),
            error => {
                assert.equal(error.code, "DATA_INTEGRITY_ERROR");
                return true;
            }
    );

    assert.deepEqual(
            firestore.readDocument(
                    "offers",
                    corruptedOffer.id
                    ),
            corruptedOffer
            );

    assert.deepEqual(
            firestore.getStats(),
            {
                transactionAttempts: 1,
                successfulCommits: 0
            }
    );
});

test("rejects a platform write when only the Product exists", async () => {
    const {firestore, database} = createDatabase();
    const pair = createValidPair();

    firestore.seed(
            "products",
            pair.product.id,
            pair.product
            );

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            }),
            error => {
                assert.equal(error.code, "DATA_INTEGRITY_ERROR");
                return true;
            }
    );

    assert.deepEqual(
            firestore.readDocument("products", pair.product.id),
            pair.product
            );

    assert.equal(
            firestore.hasDocument("offers", pair.offer.id),
            false
            );
});

test("rejects a platform write when only the Offer exists", async () => {
    const {firestore, database} = createDatabase();
    const pair = createValidPair();

    firestore.seed(
            "offers",
            pair.offer.id,
            pair.offer
            );

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            }),
            error => {
                assert.equal(error.code, "DATA_INTEGRITY_ERROR");
                return true;
            }
    );

    assert.equal(
            firestore.hasDocument("products", pair.product.id),
            false
            );

    assert.deepEqual(
            firestore.readDocument("offers", pair.offer.id),
            pair.offer
            );
});

test("rejects changing an existing Offer productId", async () => {
    const {firestore, database} = createDatabase();

    const pair = createValidPair();

    firestore.seed(
            "products",
            pair.product.id,
            pair.product
            );

    const existingOffer = createMerchantOffer({
        productId: "dpbennett:another-product"
    });

    firestore.seed(
            "offers",
            existingOffer.id,
            existingOffer
            );

    const incomingOffer = createMerchantOffer();

    await assert.rejects(
            database.saveProductOffer({
                product: pair.product,
                offer: incomingOffer,
                actor: merchantActor
            }),
            error => {
                assert.equal(error.code, "FAILED_PRECONDITION");
                return true;
            }
    );

    assert.deepEqual(
            firestore.readDocument("offers", existingOffer.id),
            existingOffer
            );
});

test("rejects a platform attempting to change an existing Offer productId", async () => {
    const {firestore, database} = createDatabase();

    const pair = createValidPair();

    const existingOffer = {
        ...pair.offer,
        productId: "dpbennett:another-product"
    };

    firestore.seed(
            "products",
            pair.product.id,
            pair.product
            );

    firestore.seed(
            "offers",
            existingOffer.id,
            existingOffer
            );

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            }),
            error => {
                assert.equal(
                        error.code,
                        "FAILED_PRECONDITION"
                        );

                return true;
            }
    );

    assert.deepEqual(
            firestore.readDocument(
                    "offers",
                    existingOffer.id
                    ),
            existingOffer
            );

    assert.deepEqual(
            firestore.readDocument(
                    "products",
                    pair.product.id
                    ),
            pair.product
            );

    assert.deepEqual(
            firestore.getStats(),
            {
                transactionAttempts: 1,
                successfulCommits: 0
            }
    );
});

test("does not partially commit when the Firestore commit fails", async () => {
    const commitError = Object.assign(
            new Error("Simulated Firestore outage."),
            {code: "unavailable"}
    );

    const {firestore, database} = createDatabase({
        async beforeCommit() {
            throw commitError;
        }
    });

    const pair = createValidPair();

    await assert.rejects(
            database.saveProductOffer({
                ...pair,
                actor: platformActor
            }),
            error => {
                assert.equal(error.code, "UNAVAILABLE");
                assert.equal(
                        error.message,
                        "Catalogue database operation failed."
                        );
                return true;
            }
    );

    assert.equal(
            firestore.hasDocument("products", pair.product.id),
            false
            );

    assert.equal(
            firestore.hasDocument("offers", pair.offer.id),
            false
            );

    assert.deepEqual(
            firestore.getStats(),
            {
                transactionAttempts: 1,
                successfulCommits: 0
            }
    );
});

test("safely reruns the transaction callback after a simulated retry", async () => {
    const {firestore, database} = createDatabase({
        retryFirstAttempt: true
    });

    const pair = createValidPair();

    const result = await database.saveProductOffer({
        ...pair,
        actor: platformActor
    });

    assert.deepEqual(result.product, pair.product);
    assert.deepEqual(result.offer, pair.offer);

    assert.deepEqual(
            firestore.getStats(),
            {
                transactionAttempts: 2,
                successfulCommits: 1
            }
    );

    assert.deepEqual(
            firestore.readDocument("products", pair.product.id),
            pair.product
            );

    assert.deepEqual(
            firestore.readDocument("offers", pair.offer.id),
            pair.offer
            );
});

const firestoreErrorCases = [
    {
        description: "numeric UNAVAILABLE code",
        code: 14,
        expected: "UNAVAILABLE"
    },
    {
        description: "numeric NOT_FOUND code",
        code: 5,
        expected: "NOT_FOUND"
    },
    {
        description: "numeric ABORTED code",
        code: 10,
        expected: "ABORTED"
    },
    {
        description: "unknown numeric code",
        code: 999,
        expected: "INTERNAL",
        expectedMessage: "An internal catalogue database error occurred."
    },
    {
        description: "string UNAVAILABLE code",
        code: "unavailable",
        expected: "UNAVAILABLE"
    }
];

for (const testCase of firestoreErrorCases) {
    test(
            `normalizes ${testCase.description}`,
            async () => {
        const firestoreError = Object.assign(
                new Error("Simulated Firestore failure."),
                {code: testCase.code}
        );
        const {database} = createDatabase({
            async beforeCommit() {
                throw firestoreError;
            }
        });

        const pair = createValidPair();

        await assert.rejects(
                database.saveProductOffer({
                    ...pair,
                    actor: platformActor
                }),
                error => {
                    assert.equal(error.code, testCase.expected);
                    assert.equal(
                            error.message,
                            testCase.expectedMessage
                            ?? "Catalogue database operation failed."
                            );
                    assert.equal(error.cause, firestoreError);

                    return true;
                }
        );
    }
    );
}

test("rejects nested undefined values before starting a transaction", async () => {
    const pair = createValidPair();

    pair.product.attributes.push({
        name: "Colour",
        value: "Blue",
        unit: undefined
    });

    await assertInvalidPairRejectedBeforeTransaction(pair);
});

test("rejects non-finite numbers before starting a transaction", async () => {
    const pair = createValidPair();

    pair.offer.providerData = {
        metadata: {
            confidence: NaN
        }
    };

    await assertInvalidPairRejectedBeforeTransaction(pair);
});

test("rejects circular references before starting a transaction", async () => {
    const pair = createValidPair();

    const metadata = {
        source: "test"
    };

    metadata.self = metadata;

    pair.offer.providerData = {
        metadata
    };

    await assertInvalidPairRejectedBeforeTransaction(pair);
});

test("rejects unsupported object instances before starting a transaction", async () => {
    const pair = createValidPair();

    pair.offer.providerData = {
        retrievedAt: new Date()
    };

    await assertInvalidPairRejectedBeforeTransaction(pair);
});

test("persists original snapshots when caller mutates records during transaction reads", async () => {
    const firestore = createFakeFirestore();

    let releaseReads;

    const readGate = new Promise(resolve => {
        releaseReads = resolve;
    });

    let signalReadsStarted;

    const readsStarted = new Promise(resolve => {
        signalReadsStarted = resolve;
    });

    // Delay transaction reads to create a controlled mutation window.
    const delayedFirestore = {
        collection(...args) {
            return firestore.collection(...args);
        },

        runTransaction(updateFunction) {
            return firestore.runTransaction(transaction =>
                updateFunction({
                    get: async reference => {
                        signalReadsStarted();
                        await readGate;
                        return transaction.get(reference);
                    },

                    set: (...args) => transaction.set(...args)
                })
            );
        }
    };

    const database = createFirestoreCatalogueDatabase({
        firestore: delayedFirestore
    });

    const pair = createValidPair({
        title: "Original Product Title",
        amount: "3500.00"
    });

    const actor = {
        ...platformActor
    };

    const pendingSave = database.saveProductOffer({
        ...pair,
        actor
    });

    // Wait until the transaction has started its asynchronous reads.
    await readsStarted;

    // Mutate the original caller-owned objects while reads are delayed.
    pair.product.title = "Mutated Product Title";
    pair.offer.price.amount = "9999.00";
    actor.id = "attacker";
    actor.type = "merchant";

    // Allow the transaction to continue.
    releaseReads();

    const result = await pendingSave;

    assert.equal(
            result.product.title,
            "Original Product Title"
            );

    assert.equal(
            result.offer.price.amount,
            "3500.00"
            );

    assert.equal(
            firestore.readDocument(
                    "products",
                    "dpbennett:product-001"
                    ).title,
            "Original Product Title"
            );

    assert.equal(
            firestore.readDocument(
                    "offers",
                    "dpbennett:offer-001"
                    ).price.amount,
            "3500.00"
            );

    assert.deepEqual(
            result.product.ownership,
            {
                ownerId: "dpbennett",
                ownerType: "platform"
            }
    );

    assert.deepEqual(
            firestore.getStats(),
            {
                transactionAttempts: 1,
                successfulCommits: 1
            }
    );
});
