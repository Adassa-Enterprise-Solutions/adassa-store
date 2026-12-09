
import test from "node:test";
import assert from "node:assert/strict";

import { createProduct } from "../models/product.js";
import { createOffer } from "../models/offer.js";

test("creates a Product with safe defaults", () => {
    const product = createProduct({
        id: "product-1",
        title: "Test Product"
    });

    assert.deepEqual(product.identifiers, {
        gtin: null,
        mpn: null,
        upc: null,
        ean: null,
        isbn: null
    });

    assert.deepEqual(product.attributes, []);
    assert.deepEqual(product.images, {
        primary: null,
        gallery: []
    });
    assert.equal(product.status, "draft");
});

test("handles null optional Product collections", () => {
    const product = createProduct({
        id: "product-2",
        title: "Test Product",
        identifiers: null,
        attributes: null,
        images: null
    });

    assert.deepEqual(product.identifiers, {
        gtin: null,
        mpn: null,
        upc: null,
        ean: null,
        isbn: null
    });
    assert.deepEqual(product.attributes, []);
    assert.deepEqual(product.images, {
        primary: null,
        gallery: []
    });
});

test("creates an Offer with safe defaults", () => {
    const offer = createOffer({
        id: "offer-1",
        productId: "product-1",
        provider: "fish-farm",
        offerType: "direct"
    });

    assert.deepEqual(offer.availability, {
        status: "unknown",
        quantity: null
    });
    assert.deepEqual(offer.shipping, []);
    assert.deepEqual(offer.providerData, {});
});

test("handles null optional Offer collections", () => {
    const offer = createOffer({
        id: "offer-2",
        productId: "product-1",
        provider: "fish-farm",
        offerType: "direct",
        availability: null,
        shipping: null,
        providerData: null
    });

    assert.deepEqual(offer.availability, {
        status: "unknown",
        quantity: null
    });
    assert.deepEqual(offer.shipping, []);
    assert.deepEqual(offer.providerData, {});
});

test("preserves supplied Offer availability fields", () => {
    const offer = createOffer({
        id: "offer-3",
        productId: "product-1",
        provider: "fish-farm",
        offerType: "direct",
        availability: {
            status: "in_stock",
            quantity: 25
        }
    });

    assert.deepEqual(offer.availability, {
        status: "in_stock",
        quantity: 25
    });
});

test("copies Product arrays instead of sharing references", () => {
    const attributes = [{name: "Colour", value: "Blue"}];
    const gallery = ["https://example.com/image.jpg"];

    const product = createProduct({
        id: "product-3",
        title: "Test Product",
        attributes,
        images: {
            primary: gallery[0],
            gallery
        }
    });

    attributes.push({name: "Size", value: "Large"});
    gallery.push("https://example.com/second.jpg");

    assert.equal(product.attributes.length, 1);
    assert.equal(product.images.gallery.length, 1);
});

test("copies Offer collections instead of sharing references", () => {
    const shipping = [{service: "Standard"}];
    const providerData = {
        ebay: {itemId: "12345"}
    };

    const offer = createOffer({
        id: "offer-4",
        productId: "product-1",
        provider: "ebay",
        offerType: "affiliate",
        shipping,
        providerData
    });

    shipping.push({service: "Express"});
    providerData.ebay.itemId = "changed";

    assert.equal(offer.shipping.length, 1);
    assert.equal(offer.providerData.ebay.itemId, "12345");
});

test("normalizes invalid Offer availability values", () => {
    const invalidValues = [
        [],
        "in_stock",
        123,
        true
    ];

    for (const availability of invalidValues) {
        const offer = createOffer({
            id: "offer-invalid-availability",
            productId: "product-1",
            provider: "fish-farm",
            offerType: "direct",
            availability
        });
        assert.deepEqual(offer.availability, {
            status: "unknown",
            quantity: null
        });
    }
});

test("normalizes invalid Offer seller values", () => {
    const invalidValues = [
        [],
        "seller-name",
        123,
        true
    ];

    for (const seller of invalidValues) {
        const offer = createOffer({
            id: "offer-invalid-seller",
            productId: "product-1",
            provider: "ebay",
            offerType: "affiliate",
            seller
        });
        assert.equal(offer.seller, null);
    }
});

test("deeply copies nested Offer shipping entries", () => {
    const shipping = [
        {
            service: "Standard",
            cost: {
                value: 5,
                currency: "USD"
            }
        }
    ];

    const offer = createOffer({
        id: "offer-shipping-copy",
        productId: "product-1",
        provider: "ebay",
        offerType: "affiliate",
        shipping
    });

    shipping[0].cost.value = 99;
    shipping[0].service = "Express";

    assert.equal(offer.shipping[0].service, "Standard");
    assert.equal(offer.shipping[0].cost.value, 5);
});

test("deeply copies valid Offer seller objects", () => {
    const seller = {
        id: "seller-1",
        name: "Example Seller",
        location: {
            city: "Kingston",
            country: "Jamaica"
        }
    };

    const offer = createOffer({
        id: "offer-seller-copy",
        productId: "product-1",
        provider: "ebay",
        offerType: "affiliate",
        seller
    });

    seller.name = "Changed Seller";
    seller.location.city = "Montego Bay";

    assert.equal(offer.seller.name, "Example Seller");
    assert.equal(offer.seller.location.city, "Kingston");
});
