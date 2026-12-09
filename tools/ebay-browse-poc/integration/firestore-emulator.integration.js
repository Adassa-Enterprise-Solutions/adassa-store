
import test, { after } from "node:test";
import assert from "node:assert/strict";
import {
generateKeyPairSync,
        randomUUID
        } from "node:crypto";

import {
cert,
        initializeApp,
        deleteApp
        } from "firebase-admin/app";

import {
getFirestore
        } from "firebase-admin/firestore";

import {
createProduct
        } from "../models/product.js";

import {
createOffer
        } from "../models/offer.js";

import {
createFirestoreCatalogueDatabase
        } from "../repositories/adapters/firestore-catalogue-database.js";

const PROJECT_ID = "demo-adassa-store-firestore-test";
const EMULATOR_HOST = "127.0.0.1:8085";
const APP_NAME = "adassa-store-firestore-integration";

// Refuse to run unless the expected local emulator is configured.
if (process.env.FIRESTORE_EMULATOR_HOST !== EMULATOR_HOST) {
    throw new Error(
            `Firestore integration tests require FIRESTORE_EMULATOR_HOST=${EMULATOR_HOST}`
            );
}

if (process.env.GCLOUD_PROJECT !== PROJECT_ID) {
    throw new Error(
            `Firestore integration tests require GCLOUD_PROJECT=${PROJECT_ID}`
            );
}

// Generate a temporary, test-only RSA key pair.
// No real Google Cloud credentials or ADC discovery are used.
const {privateKey} = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: {
        type: "spki",
        format: "pem"
    },
    privateKeyEncoding: {
        type: "pkcs8",
        format: "pem"
    }
});

const app = initializeApp(
        {
            projectId: PROJECT_ID,
            credential: cert({
                projectId: PROJECT_ID,
                clientEmail:
                        `firestore-emulator-test@${PROJECT_ID}.iam.gserviceaccount.com`,
                privateKey
            })
        },
        APP_NAME
        );

const firestore = getFirestore(app);

const database = createFirestoreCatalogueDatabase({
    firestore
});

const platformActor = {
    id: "dpbennett",
    type: "platform"
};

const merchantActor = {
    id: "merchant-123",
    type: "merchant"
};

const otherMerchantActor = {
    id: "merchant-456",
    type: "merchant"
};

const cleanupRefs = [];

function trackDocument(collectionName, documentId) {
    const ref = firestore
            .collection(collectionName)
            .doc(documentId);

    cleanupRefs.push(ref);

    return ref;
}

function createPlatformPair() {
    const suffix = randomUUID();

    const productId = `dpbennett:product-${suffix}`;
    const offerId = `dpbennett:offer-${suffix}`;

    const product = createProduct({
        id: productId,
        title: "Firestore Emulator Integration Product",
        brand: "DPB&A",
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
            amount: "3500.00",
            currency: "JMD"
        },
        ownership: {
            ownerId: "dpbennett",
            ownerType: "platform"
        }
    });

    trackDocument("products", productId);
    trackDocument("offers", offerId);

    return {product, offer};
}

function createMerchantOffer(productId) {
    const offerId =
            `merchant-123:listing-${randomUUID()}`;

    const offer = createOffer({
        id: offerId,
        productId,
        provider: "merchant-marketplace",
        offerType: "direct",
        price: {
            amount: "4200.00",
            currency: "JMD"
        },
        ownership: {
            ownerId: "merchant-123",
            ownerType: "merchant"
        }
    });

    trackDocument("offers", offerId);

    return offer;
}

after(async () => {
    try {
        await Promise.allSettled(
                cleanupRefs.map(ref => ref.delete())
                );
    } finally {
        await deleteApp(app);
    }
});

test("Firestore Admin SDK integration", async t => {
    await t.test(
            "platform creates and updates Product and Offer documents",
            async () => {
        const {product, offer} = createPlatformPair();

        await database.saveProductOffer({
            product,
            offer,
            actor: platformActor
        });

        const productRef = firestore
                .collection("products")
                .doc(product.id);

        const offerRef = firestore
                .collection("offers")
                .doc(offer.id);

        const [productSnapshot, offerSnapshot] =
                await Promise.all([
                    productRef.get(),
                    offerRef.get()
                ]);

        assert.equal(productSnapshot.exists, true);
        assert.equal(offerSnapshot.exists, true);

        assert.deepEqual(productSnapshot.data(), product);
        assert.deepEqual(offerSnapshot.data(), offer);

        const updatedProduct = createProduct({
            ...product,
            title: "Updated Firestore Integration Product",
            updatedAt: new Date().toISOString()
        });

        const updatedOffer = createOffer({
            ...offer,
            price: {
                amount: "3750.00",
                currency: "JMD"
            },
            lastUpdated: new Date().toISOString()
        });

        await database.saveProductOffer({
            product: updatedProduct,
            offer: updatedOffer,
            actor: platformActor
        });

        const [updatedProductSnapshot, updatedOfferSnapshot] =
                await Promise.all([
                    productRef.get(),
                    offerRef.get()
                ]);

        assert.equal(
                updatedProductSnapshot.data().title,
                "Updated Firestore Integration Product"
                );

        assert.equal(
                updatedOfferSnapshot.data().price.amount,
                "3750.00"
                );
    }
    );

    await t.test(
            "merchant creates its Offer without changing the canonical Product",
            async () => {
        const {product, offer: platformOffer} =
                createPlatformPair();

        await database.saveProductOffer({
            product,
            offer: platformOffer,
            actor: platformActor
        });

        const productRef = firestore
                .collection("products")
                .doc(product.id);

        const originalProductSnapshot =
                await productRef.get();

        const originalProductData =
                originalProductSnapshot.data();

        const merchantOffer =
                createMerchantOffer(product.id);

        await database.saveProductOffer({
            product,
            offer: merchantOffer,
            actor: merchantActor
        });

        const [finalProductSnapshot, merchantOfferSnapshot] =
                await Promise.all([
                    productRef.get(),
                    firestore
                            .collection("offers")
                            .doc(merchantOffer.id)
                            .get()
                ]);

        assert.equal(finalProductSnapshot.exists, true);
        assert.equal(merchantOfferSnapshot.exists, true);

        assert.deepEqual(
                finalProductSnapshot.data(),
                originalProductData
                );

        assert.deepEqual(
                merchantOfferSnapshot.data(),
                merchantOffer
                );
    }
    );

    await t.test(
            "merchant updates its own existing Offer without changing the canonical Product",
            async () => {
        const {product, offer: platformOffer} =
                createPlatformPair();

        await database.saveProductOffer({
            product,
            offer: platformOffer,
            actor: platformActor
        });

        const productRef = firestore
                .collection("products")
                .doc(product.id);

        const merchantOffer =
                createMerchantOffer(product.id);

        await database.saveProductOffer({
            product,
            offer: merchantOffer,
            actor: merchantActor
        });

        const originalProductSnapshot =
                await productRef.get();

        const originalProductData =
                originalProductSnapshot.data();

        const updatedMerchantOffer = createOffer({
            ...merchantOffer,
            price: {
                amount: "4500.00",
                currency: "JMD"
            },
            lastUpdated: new Date().toISOString()
        });

        await database.saveProductOffer({
            product,
            offer: updatedMerchantOffer,
            actor: merchantActor
        });

        const [finalProductSnapshot, updatedOfferSnapshot] =
                await Promise.all([
                    productRef.get(),
                    firestore
                            .collection("offers")
                            .doc(merchantOffer.id)
                            .get()
                ]);

        assert.equal(finalProductSnapshot.exists, true);
        assert.equal(updatedOfferSnapshot.exists, true);

        assert.deepEqual(
                finalProductSnapshot.data(),
                originalProductData
                );

        assert.equal(
                updatedOfferSnapshot.data().price.amount,
                "4500.00"
                );

        assert.deepEqual(
                updatedOfferSnapshot.data().ownership,
                merchantOffer.ownership
                );

        assert.equal(
                updatedOfferSnapshot.data().productId,
                product.id
                );
    }
    );

    await t.test(
            "merchant cannot modify another merchant's Offer",
            async () => {
        const {product, offer: platformOffer} =
                createPlatformPair();

        await database.saveProductOffer({
            product,
            offer: platformOffer,
            actor: platformActor
        });

        const merchantOffer =
                createMerchantOffer(product.id);

        await database.saveProductOffer({
            product,
            offer: merchantOffer,
            actor: merchantActor
        });

        const offerRef = firestore
                .collection("offers")
                .doc(merchantOffer.id);

        const originalSnapshot = await offerRef.get();
        const originalData = originalSnapshot.data();

        const attemptedUpdate = createOffer({
            ...merchantOffer,
            price: {
                amount: "1.00",
                currency: "JMD"
            },
            lastUpdated: new Date().toISOString()
        });

        await assert.rejects(
                database.saveProductOffer({
                    product,
                    offer: attemptedUpdate,
                    actor: otherMerchantActor
                }),
                error => error.code === "PERMISSION_DENIED"
        );

        const finalSnapshot = await offerRef.get();

        assert.deepEqual(
                finalSnapshot.data(),
                originalData
                );
    }
    );

    await t.test(
            "merchant cannot create an Offer for a missing Product",
            async () => {
        const missingProductId =
                `dpbennett:product-missing-${randomUUID()}`;

        const merchantOffer =
                createMerchantOffer(missingProductId);

        const offerRef = firestore
                .collection("offers")
                .doc(merchantOffer.id);

        await assert.rejects(
                database.saveProductOffer({
                    product: createProduct({
                        id: missingProductId,
                        title: "Missing Product",
                        ownership: {
                            ownerId: "dpbennett",
                            ownerType: "platform"
                        }
                    }),
                    offer: merchantOffer,
                    actor: merchantActor
                }),
                error => error.code === "NOT_FOUND"
        );

        const offerSnapshot = await offerRef.get();

        assert.equal(offerSnapshot.exists, false);
    }
    );
});
