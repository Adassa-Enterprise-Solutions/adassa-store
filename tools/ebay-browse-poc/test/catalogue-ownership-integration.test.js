
import test from "node:test";
import assert from "node:assert/strict";

import {
createCatalogueService
} from "../services/catalogue-service.js";

import {
createCatalogueRepository
} from "../repositories/catalogue-repository.js";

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

const platformProvenance = {
    source: {
        type: "first_party",
        owner: "dpbennett"
    },
    providerId: "dpbennett"
};

test("enforces canonical Product and merchant Offer ownership end to end", async () => {
    const database = createMockCatalogueDatabase();

    const repository = createCatalogueRepository({
        database
    });

    // Step 1: DPB&A creates the canonical Product and its Offer.
    const platformService = createCatalogueService({
        catalogueRepository: repository,
        getAuthenticatedActor: async () => platformActor,
        resolveTrustedSource: async () => platformProvenance
    });

    const canonicalProduct = createProduct({
        id: "dpbennett:product-001",
        title: "Original DPB&A Product",
        ownership: {
            ownerId: "dpbennett",
            ownerType: "platform"
        }
    });

    const platformOffer = createOffer({
        id: "dpbennett:offer-001",
        productId: canonicalProduct.id,
        provider: "dpbennett",
        offerType: "direct",
        ownership: {
            ownerId: "dpbennett",
            ownerType: "platform"
        }
    });

    await platformService.saveProductOffer({
        product: canonicalProduct,
        offer: platformOffer
    });

    // Step 2: A merchant authenticates independently.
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

    const merchantService = createCatalogueService({
        catalogueRepository: repository,
        getAuthenticatedActor: async () => merchantActor,
        resolveTrustedSource: async () => merchantProvenance
    });

    // Step 3: Merchant submits an Offer referencing the canonical Product.
    // The submitted Product title is deliberately altered.
    const merchantSubmittedProduct = createProduct({
        ...canonicalProduct,
        title: "Merchant Attempted Product Modification"
    });

    const merchantOffer = createOffer({
        id: "merchant-123:listing-456",
        productId: canonicalProduct.id,
        provider: "merchant-123",
        offerType: "direct",
        ownership: {
            ownerId: "merchant-123",
            ownerType: "merchant"
        }
    });

    await merchantService.saveProductOffer({
        product: merchantSubmittedProduct,
        offer: merchantOffer
    });

    // Step 4: Verify that the canonical Product remains unchanged.
    const storedProduct = database.getProduct(canonicalProduct.id);

    assert.equal(
            storedProduct.title,
            "Original DPB&A Product"
            );

    assert.deepEqual(
            storedProduct.ownership,
            {
                ownerId: "dpbennett",
                ownerType: "platform"
            }
    );

    // Step 5: Verify that the merchant's Offer was persisted.
    const storedMerchantOffer = database.getOffer(
            merchantOffer.id
            );

    assert.ok(storedMerchantOffer);

    assert.equal(
            storedMerchantOffer.productId,
            canonicalProduct.id
            );

    assert.deepEqual(
            storedMerchantOffer.ownership,
            {
                ownerId: "merchant-123",
                ownerType: "merchant"
            }
    );

    // The original platform Offer must also remain intact.
    assert.ok(database.getOffer(platformOffer.id));
});

test("prevents eBay-derived data from entering the catalogue end to end", async () => {
    const database = createMockCatalogueDatabase();

    const repository = createCatalogueRepository({
        database
    });

    const ebayService = createCatalogueService({
        catalogueRepository: repository,
        getAuthenticatedActor: async () => platformActor,
        resolveTrustedSource: async () => ({
                source: {
                    type: "ebay"
                },
                providerId: "ebay"
            })
    });

    const product = createProduct({
        id: "ebay:test-product-001",
        title: "eBay Test Product"
    });

    const offer = createOffer({
        id: "ebay:test-product-001:offer",
        productId: product.id,
        provider: "ebay",
        offerType: "affiliate"
    });

    await assert.rejects(
            ebayService.saveProductOffer({
                product,
                offer,

                // This caller-supplied source must have no authority.
                source: {
                    type: "first_party",
                    owner: "dpbennett"
                }
            }),
            /eBay-derived data cannot be persisted/
            );

    assert.equal(database.getProduct(product.id), null);
    assert.equal(database.getOffer(offer.id), null);
});
