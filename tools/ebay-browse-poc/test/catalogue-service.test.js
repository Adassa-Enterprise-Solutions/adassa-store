
import test from "node:test";
import assert from "node:assert/strict";

import {
createCatalogueService
        } from "../services/catalogue-service.js";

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

const platformProvenance = {
    source: {
        type: "first_party",
        owner: "dpbennett"
    },
    providerId: "dpbennett"
};

function createDeferred() {
    let resolve;
    let reject;

    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });

    return {
        promise,
        resolve,
        reject
    };
}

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

function createMockRepositories() {
    const calls = {
        catalogue: []
    };

    return {
        calls,

        catalogueRepository: {
            async saveProductOffer(request) {
                calls.catalogue.push(request);
                return request;
            }
        }
    };
}

function createService(
        catalogueRepository,
        actor = platformActor,
        provenance = platformProvenance
        ) {
    return createCatalogueService({
        catalogueRepository,
        getAuthenticatedActor: async () => actor,
        resolveTrustedSource: async () => provenance
    });
}

test("persists an eligible first-party Product and Offer", async () => {
    const repositories = createMockRepositories();
    const service = createService(repositories.catalogueRepository);
    const {product, offer} = createValidPair();

    const result = await service.saveProductOffer({
        product,
        offer
    });

    assert.notEqual(result.product, product);
    assert.notEqual(result.offer, offer);

    assert.deepEqual(result.product, product);
    assert.deepEqual(result.offer, offer);

    assert.deepEqual(result.actor, platformActor);
    assert.equal(repositories.calls.catalogue.length, 1);
});

test("ignores caller-supplied actor and source information", async () => {
    const repositories = createMockRepositories();

    const trustedActor = {
        id: "dpbennett",
        type: "platform"
    };

    const service = createService(
            repositories.catalogueRepository,
            trustedActor
            );

    const {product, offer} = createValidPair();

    await service.saveProductOffer({
        product,
        offer,
        actor: {
            id: "attacker-123",
            type: "merchant"
        },
        source: {
            type: "ebay"
        }
    });

    assert.deepEqual(
            repositories.calls.catalogue[0].actor,
            trustedActor
            );

    assert.notEqual(
            repositories.calls.catalogue[0].actor.id,
            "attacker-123"
            );

    assert.equal(repositories.calls.catalogue.length, 1);
});

test("rejects eBay provenance before repository calls", async () => {
    const repositories = createMockRepositories();

    const ebayProvenance = {
        source: {
            type: "ebay"
        },
        providerId: "ebay"
    };

    const service = createService(
            repositories.catalogueRepository,
            platformActor,
            ebayProvenance
            );

    const {product, offer} = createValidPair();

    await assert.rejects(
            service.saveProductOffer({
                product,
                offer
            }),
            /eBay-derived data cannot be persisted/
            );

    assert.equal(repositories.calls.catalogue.length, 0);
});

test("rejects caller-supplied first-party source when trusted provenance is eBay", async () => {
    const repositories = createMockRepositories();

    const service = createService(
            repositories.catalogueRepository,
            platformActor,
            {
                source: {
                    type: "ebay"
                },
                providerId: "ebay"
            }
    );

    const {product, offer} = createValidPair();

    await assert.rejects(
            service.saveProductOffer({
                source: {
                    type: "first_party",
                    owner: "dpbennett"
                },
                product,
                offer
            }),
            /eBay-derived data cannot be persisted/
            );

    assert.equal(repositories.calls.catalogue.length, 0);
});

test("allows an authenticated merchant to persist its own Offer", async () => {
    const repositories = createMockRepositories();

    const merchantActor = {
        id: "merchant-123",
        type: "merchant"
    };

    const merchantProvenance = {
        source: {
            type: "merchant_owned",
            ownerId: "merchant-123"
        },
        providerId: "merchant-123"
    };

    const service = createService(
            repositories.catalogueRepository,
            merchantActor,
            merchantProvenance
            );

    const product = createProduct({
        id: "dpbennett:product-001",
        title: "DPB&A Test Product",
        ownership: {
            ownerId: "dpbennett",
            ownerType: "platform"
        }
    });

    const offer = createOffer({
        id: "merchant-123:listing-456",
        productId: product.id,
        provider: "merchant-123",
        offerType: "direct",
        ownership: {
            ownerId: "merchant-123",
            ownerType: "merchant"
        }
    });

    const result = await service.saveProductOffer({
        product,
        offer
    });

    assert.equal(result.actor.id, "merchant-123");
    assert.equal(result.offer.id, offer.id);
    assert.equal(repositories.calls.catalogue.length, 1);
});

test("rejects merchant provenance belonging to another merchant", async () => {
    const repositories = createMockRepositories();

    const merchantActor = {
        id: "merchant-123",
        type: "merchant"
    };

    const service = createService(
            repositories.catalogueRepository,
            merchantActor,
            {
                source: {
                    type: "merchant_owned",
                    ownerId: "merchant-456"
                },
                providerId: "merchant-456"
            }
    );

    const {product, offer} = createValidPair();

    await assert.rejects(
            service.saveProductOffer({
                product,
                offer
            }),
            /must match the authenticated merchant/
            );

    assert.equal(repositories.calls.catalogue.length, 0);
});

test("rejects an Offer whose provider differs from trusted provenance", async () => {
    const repositories = createMockRepositories();

    const service = createService(
            repositories.catalogueRepository,
            platformActor,
            {
                source: {
                    type: "first_party",
                    owner: "dpbennett"
                },
                providerId: "another-provider"
            }
    );

    const {product, offer} = createValidPair();

    await assert.rejects(
            service.saveProductOffer({
                product,
                offer
            }),
            /Offer provider must match trusted source provider/
            );

    assert.equal(repositories.calls.catalogue.length, 0);
});

test("rejects trusted provenance without a provider identity", async () => {
    const repositories = createMockRepositories();

    const service = createService(
            repositories.catalogueRepository,
            platformActor,
            {
                source: {
                    type: "first_party",
                    owner: "dpbennett"
                }
            }
    );

    const {product, offer} = createValidPair();

    await assert.rejects(
            service.saveProductOffer({
                product,
                offer
            }),
            /Trusted source provider identity is required/
            );

    assert.equal(repositories.calls.catalogue.length, 0);
});

test("rejects an invalid Product before repository calls", async () => {
    const repositories = createMockRepositories();
    const service = createService(repositories.catalogueRepository);
    const {product, offer} = createValidPair();

    product.title = null;

    await assert.rejects(
            service.saveProductOffer({
                product,
                offer
            }),
            /Invalid product/
            );

    assert.equal(repositories.calls.catalogue.length, 0);
});

test("rejects an invalid Offer before repository calls", async () => {
    const repositories = createMockRepositories();
    const service = createService(repositories.catalogueRepository);
    const {product, offer} = createValidPair();

    offer.price = "invalid";

    await assert.rejects(
            service.saveProductOffer({
                product,
                offer
            }),
            /Invalid offer/
            );

    assert.equal(repositories.calls.catalogue.length, 0);
});

test("rejects an Offer linked to a different Product", async () => {
    const repositories = createMockRepositories();
    const service = createService(repositories.catalogueRepository);
    const {product, offer} = createValidPair();

    offer.productId = "another-product";

    await assert.rejects(
            service.saveProductOffer({
                product,
                offer
            }),
            /Offer productId must match Product id/
            );

    assert.equal(repositories.calls.catalogue.length, 0);
});

test("rejects a missing catalogue repository", () => {
    assert.throws(
            () => createCatalogueService({
            getAuthenticatedActor: async () => platformActor,
            resolveTrustedSource: async () => platformProvenance
        }),
            /valid catalogue repository is required/
            );
});

test("rejects an invalid catalogue repository", () => {
    assert.throws(
            () => createCatalogueService({
            catalogueRepository: {},
            getAuthenticatedActor: async () => platformActor,
            resolveTrustedSource: async () => platformProvenance
        }),
            /valid catalogue repository is required/
            );
});

test("rejects a missing authenticated actor provider", () => {
    assert.throws(
            () => createCatalogueService({
            catalogueRepository: {
                async saveProductOffer() {}
            },
            resolveTrustedSource: async () => platformProvenance
        }),
            /trusted authenticated actor provider is required/
            );
});

test("rejects a missing trusted source resolver", () => {
    assert.throws(
            () => createCatalogueService({
            catalogueRepository: {
                async saveProductOffer() {}
            },
            getAuthenticatedActor: async () => platformActor
        }),
            /trusted source provenance resolver is required/
            );
});

test("rejects an invalid trusted provenance result", async () => {
    const repositories = createMockRepositories();

    const service = createService(
            repositories.catalogueRepository,
            platformActor,
            null
            );

    const {product, offer} = createValidPair();

    await assert.rejects(
            service.saveProductOffer({
                product,
                offer
            }),
            /Trusted source provenance is required/
            );

    assert.equal(repositories.calls.catalogue.length, 0);
});

test("rejects a null persistence request before repository calls", async () => {
    const repositories = createMockRepositories();
    const service = createService(repositories.catalogueRepository);

    await assert.rejects(
            service.saveProductOffer(null),
            /valid catalogue persistence request is required/
            );

    assert.equal(repositories.calls.catalogue.length, 0);
});

test("propagates catalogue repository failures", async () => {
    const repositoryError = new Error(
            "Simulated catalogue persistence failure."
            );

    const catalogueRepository = {
        async saveProductOffer() {
            throw repositoryError;
        }
    };

    const service = createService(catalogueRepository);
    const {product, offer} = createValidPair();

    await assert.rejects(
            service.saveProductOffer({
                product,
                offer
            }),
            error => {
                assert.equal(error, repositoryError);
                return true;
            }
    );
});


test("snapshots Product and Offer before authentication resolves", async () => {
    const repositories = createMockRepositories();
    const authentication = createDeferred();

    const service = createCatalogueService({
        catalogueRepository: repositories.catalogueRepository,
        getAuthenticatedActor: () => authentication.promise,
        resolveTrustedSource: async () => platformProvenance
    });

    const {product, offer} = createValidPair();

    const originalTitle = product.title;
    const originalPrice = offer.price;

    const operation = service.saveProductOffer({
        product,
        offer
    });

    // Mutate the caller's objects while authentication is pending.
    product.title = "Tampered Product";
    offer.price = 999999;

    authentication.resolve(platformActor);

    await operation;

    assert.equal(repositories.calls.catalogue.length, 1);

    const saved = repositories.calls.catalogue[0];

    assert.equal(saved.product.title, originalTitle);
    assert.equal(saved.offer.price, originalPrice);
});

test("snapshots authenticated actor before provenance resolves", async () => {
    const repositories = createMockRepositories();
    const provenance = createDeferred();
    const provenanceStarted = createDeferred();

    const mutableActor = {
        id: "dpbennett",
        type: "platform"
    };

    const service = createCatalogueService({
        catalogueRepository: repositories.catalogueRepository,
        getAuthenticatedActor: async () => mutableActor,
        resolveTrustedSource: () => {
            provenanceStarted.resolve();
            return provenance.promise;
        }
    });

    const {product, offer} = createValidPair();

    const operation = service.saveProductOffer({
        product,
        offer
    });

    // Wait until authentication has completed and the service
    // has captured the authenticated actor.
    await provenanceStarted.promise;

    // Mutate the original actor while provenance is pending.
    mutableActor.id = "attacker-123";
    mutableActor.type = "merchant";

    provenance.resolve(platformProvenance);

    await operation;

    assert.equal(repositories.calls.catalogue.length, 1);

    assert.deepEqual(
            repositories.calls.catalogue[0].actor,
            platformActor
            );
});

test("rejects an invalid authenticated actor before provenance resolution", async () => {
    const repositories = createMockRepositories();

    let provenanceResolverCalled = false;

    const service = createCatalogueService({
        catalogueRepository: repositories.catalogueRepository,
        getAuthenticatedActor: async () => ({
                id: " ",
                type: "merchant"
            }),
        resolveTrustedSource: async () => {
            provenanceResolverCalled = true;
            return platformProvenance;
        }
    });

    const {product, offer} = createValidPair();

    await assert.rejects(
            service.saveProductOffer({
                product,
                offer
            }),
            /valid authenticated catalogue actor is required/
            );

    assert.equal(provenanceResolverCalled, false);
    assert.equal(repositories.calls.catalogue.length, 0);
});

test("propagates authentication failures without repository calls", async () => {
    const repositories = createMockRepositories();

    const authenticationError = new Error(
            "Authentication service unavailable."
            );

    const service = createCatalogueService({
        catalogueRepository: repositories.catalogueRepository,
        getAuthenticatedActor: async () => {
            throw authenticationError;
        },
        resolveTrustedSource: async () => platformProvenance
    });

    const {product, offer} = createValidPair();

    await assert.rejects(
            service.saveProductOffer({
                product,
                offer
            }),
            error => {
                assert.equal(error, authenticationError);
                return true;
            }
    );

    assert.equal(repositories.calls.catalogue.length, 0);
});

