import test from "node:test";
import assert from "node:assert/strict";

import { mapEbayListing } from "../product-model.js";
import { validateProduct } from "../schemas/product-schema.js";
import { validateOffer } from "../schemas/offer-schema.js";

test("maps an eBay listing into a valid Product and Offer", () => {
    const item = {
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
        additionalImages: [
            {imageUrl: "https://example.com/mouse-side.jpg"},
            {imageUrl: "https://example.com/mouse.jpg"}
        ],
        price: {
            value: "25.99",
            currency: "USD"
        },
        condition: "New",
        conditionId: "1000",
        itemAffiliateWebUrl: "https://example.com/affiliate",
        seller: {
            username: "example-seller",
            feedbackScore: 1000,
            feedbackPercentage: "99.5"
        }
    };

    const {product, offer} = mapEbayListing(item);

    assert.deepEqual(validateProduct(product), []);
    assert.deepEqual(validateOffer(offer), []);

    assert.equal(product.id, "ebay:v1|123456789|0");
    assert.equal(product.title, "Wireless Mouse");
    assert.equal(product.brand, "Example Brand");
    assert.equal(product.identifiers.gtin, "1234567890123");

    assert.equal(product.images.gallery.length, 2);
    assert.equal(
            product.images.primary,
            "https://example.com/mouse.jpg"
            );

    assert.equal(offer.productId, product.id);
    assert.equal(offer.provider, "ebay");
    assert.deepEqual(offer.price, {
        amount: "25.99",
        currency: "USD"
    });
    assert.equal(offer.condition, "New");
    assert.equal(offer.providerData.ebay.conditionId, "1000");
    assert.equal(
            offer.purchaseUrl,
            "https://example.com/affiliate"
            );
});
test("handles missing optional arrays", () => {
    const item = {
        itemId: "v1|missing-arrays|0",
        title: "Basic Product"
    };

    const {product, offer} = mapEbayListing(item);

    assert.deepEqual(validateProduct(product), []);
    assert.deepEqual(validateOffer(offer), []);
    assert.deepEqual(product.images.gallery, []);
    assert.equal(product.images.primary, null);
    assert.deepEqual(offer.shipping, []);
    assert.deepEqual(offer.providerData.ebay.buyingOptions, []);
});

test("handles null entries in optional arrays", () => {
    const item = {
        itemId: "v1|null-entries|0",
        title: "Product with Null Entries",
        additionalImages: [
            null,
            {imageUrl: "https://example.com/image.jpg"}
        ],
        categories: [null],
        shippingOptions: [null]
    };

    const {product, offer} = mapEbayListing(item);

    assert.deepEqual(validateProduct(product), []);
    assert.deepEqual(validateOffer(offer), []);
    assert.deepEqual(product.images.gallery, [
        "https://example.com/image.jpg"
    ]);
    assert.equal(product.category, null);
    assert.deepEqual(offer.shipping, []);
});

test("rejects invalid optional price data safely", () => {
    const item = {
        itemId: "v1|invalid-price|0",
        title: "Product with Invalid Price",
        price: {
            value: "not-a-price",
            currency: "USD"
        }
    };

    const {product, offer} = mapEbayListing(item);

    assert.deepEqual(validateProduct(product), []);
    assert.deepEqual(validateOffer(offer), []);
    assert.equal(offer.price, null);
});