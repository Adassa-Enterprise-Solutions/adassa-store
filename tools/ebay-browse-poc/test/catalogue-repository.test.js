
import test from "node:test";
import assert from "node:assert/strict";

import {
createCatalogueRepository
        } from "../repositories/catalogue-repository.js";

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

function createValidPair() {
    const product = createProduct({
        id: "dpbennett:product-001",
        title: "DPB&A Test Product",
        ownership: {
            ownerId: "dpbennett",
            ownerType: "platform"
        }
    });

    const offer = createOffer({
        id: "dpbennett:offer-001",
        productId: product.id,
        provider: "dpbennett",
        offerType: "direct",
        ownership: {
            ownerId: "dpbennett",
            ownerType: "platform"
        }
    });

    return {product, offer};
}

function createMockDatabase() {
    const calls = [];

    return {
        calls,

        database: {
            async saveProductOffer(request) {
                calls.push(request);
                return request;
            }
        }
    };
}

test("delegates Product, Offer and actor to the database adapter", async () => {
    const mock = createMockDatabase();

    const repository = createCatalogueRepository({
        database: mock.database
    });

    const {product, offer} = createValidPair();

    const result = await repository.saveProductOffer({
        product,
        offer,
        actor: platformActor
    });

    assert.equal(result.product, product);
    assert.equal(result.offer, offer);
    assert.equal(result.actor, platformActor);

    assert.equal(mock.calls.length, 1);
    assert.equal(mock.calls[0].product, product);
    assert.equal(mock.calls[0].offer, offer);
    assert.equal(mock.calls[0].actor, platformActor);
});

test("rejects a missing database adapter", () => {
    assert.throws(
            () => createCatalogueRepository(),
            /valid catalogue database adapter is required/
            );
});

test("rejects an invalid database adapter", () => {
    assert.throws(
            () => createCatalogueRepository({
            database: {}
        }),
            /valid catalogue database adapter is required/
            );
});

test("rejects an invalid persistence request", async () => {
    const mock = createMockDatabase();

    const repository = createCatalogueRepository({
        database: mock.database
    });

    await assert.rejects(
            repository.saveProductOffer(null),
            /valid catalogue persistence request is required/
            );

    assert.equal(mock.calls.length, 0);
});

test("rejects a missing Product or Offer", async () => {
    const mock = createMockDatabase();

    const repository = createCatalogueRepository({
        database: mock.database
    });

    const {product, offer} = createValidPair();

    await assert.rejects(
            repository.saveProductOffer({
                offer,
                actor: platformActor
            }),
            /valid Product is required/
            );

    await assert.rejects(
            repository.saveProductOffer({
                product,
                actor: platformActor
            }),
            /valid Offer is required/
            );

    assert.equal(mock.calls.length, 0);
});

test("rejects a missing authenticated actor", async () => {
    const mock = createMockDatabase();

    const repository = createCatalogueRepository({
        database: mock.database
    });

    const {product, offer} = createValidPair();

    await assert.rejects(
            repository.saveProductOffer({
                product,
                offer
            }),
            /valid authenticated actor is required/
            );

    assert.equal(mock.calls.length, 0);
});

test("propagates database adapter failures", async () => {
    const databaseError = new Error(
            "Simulated database persistence failure."
            );

    const database = {
        async saveProductOffer() {
            throw databaseError;
        }
    };

    const repository = createCatalogueRepository({
        database
    });

    const {product, offer} = createValidPair();

    await assert.rejects(
            repository.saveProductOffer({
                product,
                offer,
                actor: platformActor
            }),
            error => {
                assert.equal(error, databaseError);
                return true;
            }
    );
});
