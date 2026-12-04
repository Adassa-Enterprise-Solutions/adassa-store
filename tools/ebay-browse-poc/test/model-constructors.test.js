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
