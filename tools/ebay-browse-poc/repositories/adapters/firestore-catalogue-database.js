
import {
assertCatalogueWriteAuthorized
        } from "../../policies/catalogue-ownership-policy.js";

import {
assertFirestoreCompatible
        } from "../../utils/firestore-data-validator.js";

import {
validateDocumentId as assertValidDocumentId,
        readOwnDataProperty as readSharedOwnDataProperty
        } from "../../utils/catalogue-record-validation.js";

const PLATFORM_OWNER_ID = "dpbennett";

const COLLECTIONS = {
    products: "products",
    offers: "offers"
};

const DATABASE_ERROR_CODES = new Set([
    "INVALID_ARGUMENT",
    "NOT_FOUND",
    "ALREADY_EXISTS",
    "PERMISSION_DENIED",
    "FAILED_PRECONDITION",
    "DATA_INTEGRITY_ERROR",
    "ABORTED",
    "UNAVAILABLE",
    "DEADLINE_EXCEEDED",
    "RESOURCE_EXHAUSTED",
    "INTERNAL"
]);

export class CatalogueDatabaseError extends Error {
    constructor(code, message, options = {}) {
        super(message, options);

        this.name = "CatalogueDatabaseError";
        this.code = code;
    }
}

function fail(code, message) {
    throw new CatalogueDatabaseError(code, message);
}

function isObject(value) {
    return value !== null &&
            typeof value === "object" &&
            !Array.isArray(value);
}

function readOwnDataProperty(object, property, recordName) {
    try {
        return readSharedOwnDataProperty(
                object,
                property,
                recordName
                );
    } catch (error) {
        if (error instanceof TypeError) {
            fail(
                    "INVALID_ARGUMENT",
                    error.message
                    );
        }

        throw error;
    }
}

function snapshotActor(actor) {
    if (!isObject(actor)) {
        return actor;
    }

    return {
        id: readOwnDataProperty(actor, "id", "Actor"),
        type: readOwnDataProperty(actor, "type", "Actor")
    };
}

function clone(value) {
    return structuredClone(value);
}

function validateDocumentId(id, recordName) {
    try {
        assertValidDocumentId(id, recordName);
    } catch (error) {
        if (error instanceof TypeError) {
            fail(
                    "INVALID_ARGUMENT",
                    error.message
                    );
        }

        throw error;
    }
}

function validateActor(actor) {
    if (
            !isObject(actor) ||
            typeof actor.id !== "string" ||
            !actor.id ||
            actor.id !== actor.id.trim() ||
            !["platform", "merchant"].includes(actor.type)
            ) {
        fail(
                "PERMISSION_DENIED",
                "A valid authenticated catalogue actor is required."
                );
    }

    if (
            actor.type === "platform" &&
            actor.id !== PLATFORM_OWNER_ID
            ) {
        fail(
                "PERMISSION_DENIED",
                "The platform actor is not authorized."
                );
    }
}

function validateRequest(product, offer, actor) {
    if (!isObject(product) || !isObject(offer)) {
        fail(
                "INVALID_ARGUMENT",
                "A valid Product and Offer are required."
                );
    }

    validateActor(actor);

    validateDocumentId(product.id, "Product");
    validateDocumentId(offer.id, "Offer");

    if (
            !isObject(product.ownership) ||
            !isObject(offer.ownership)
            ) {
        fail(
                "INVALID_ARGUMENT",
                "Product and Offer ownership information is required."
                );
    }

    if (offer.productId !== product.id) {
        fail(
                "INVALID_ARGUMENT",
                "Offer productId must match Product id."
                );
    }

    // The namespace is a consistency check, not authorization.
    if (!offer.id.startsWith(`${actor.id}:`)) {
        fail(
                "PERMISSION_DENIED",
                "The Offer ID namespace does not match its owner."
                );
    }
}

function validateFirestoreData(product, offer) {
    try {
        assertFirestoreCompatible({
            product,
            offer
        });
    } catch (error) {
        if (error instanceof TypeError) {
            fail(
                    "INVALID_ARGUMENT",
                    error.message
                    );
        }

        throw error;
    }
}

function assertCanonicalProductRecord(product, expectedId) {
    if (
            !isObject(product) ||
            product.id !== expectedId ||
            !isObject(product.ownership) ||
            product.ownership.ownerId !== PLATFORM_OWNER_ID ||
            product.ownership.ownerType !== "platform"
            ) {
        fail(
                "DATA_INTEGRITY_ERROR",
                "The stored canonical Product is inconsistent or improperly owned."
                );
    }
}

function assertStoredOfferIntegrity(offer, expectedId) {
    const ownership = offer?.ownership;
    const ownerId = ownership?.ownerId;
    const ownerType = ownership?.ownerType;

    if (
            !isObject(offer) ||
            offer.id !== expectedId ||
            typeof offer.productId !== "string" ||
            !isObject(ownership) ||
            typeof ownerId !== "string" ||
            !ownerId ||
            ownerId !== ownerId.trim() ||
            !["platform", "merchant"].includes(ownerType) ||
            !offer.id.startsWith(`${ownerId}:`) ||
            (
                    ownerType === "platform" &&
                    ownerId !== PLATFORM_OWNER_ID
                    )
            ) {
        fail(
                "DATA_INTEGRITY_ERROR",
                "The stored Offer is inconsistent."
                );
    }
}

function assertStoredOfferOwnedByActor(offer, actor) {
    const expectedOwnerType = actor.type;

    if (
            offer.ownership.ownerId !== actor.id ||
            offer.ownership.ownerType !== expectedOwnerType
            ) {
        fail(
                "PERMISSION_DENIED",
                "The actor is not authorized to manage this existing Offer."
                );
    }
}

function assertOwnershipUnchanged(existing, incoming, recordName) {
    if (
            existing.ownership.ownerId !== incoming.ownership?.ownerId ||
            existing.ownership.ownerType !== incoming.ownership?.ownerType
            ) {
        fail(
                "FAILED_PRECONDITION",
                `${recordName} ownership cannot be changed.`
                );
    }
}

function assertOfferProductUnchanged(existing, incoming) {
    if (existing.productId !== incoming.productId) {
        fail(
                "FAILED_PRECONDITION",
                "An existing Offer's productId cannot be changed."
                );
    }
}

const NUMERIC_FIRESTORE_ERROR_CODES = new Map([
    [3, "INVALID_ARGUMENT"],
    [4, "DEADLINE_EXCEEDED"],
    [5, "NOT_FOUND"],
    [6, "ALREADY_EXISTS"],
    [7, "PERMISSION_DENIED"],
    [8, "RESOURCE_EXHAUSTED"],
    [9, "FAILED_PRECONDITION"],
    [10, "ABORTED"],
    [13, "INTERNAL"],
    [14, "UNAVAILABLE"]
]);

function normalizeFirestoreError(error) {
    if (error instanceof CatalogueDatabaseError) {
        return error;
    }

    let rawCode = "";

    if (typeof error?.code === "number") {
        rawCode =
                NUMERIC_FIRESTORE_ERROR_CODES.get(error.code) ?? "";
    } else if (typeof error?.code === "string") {
        rawCode = error.code
                .split("/")
                .pop()
                .replaceAll("-", "_")
                .toUpperCase();
    }

    if (DATABASE_ERROR_CODES.has(rawCode)) {
        return new CatalogueDatabaseError(
                rawCode,
                "Catalogue database operation failed.",
                {cause: error}
        );
    }

    return new CatalogueDatabaseError(
            "INTERNAL",
            "An internal catalogue database error occurred.",
            {cause: error}
    );
}

export function createFirestoreCatalogueDatabase( {
firestore
} = {}) {
    if (
            !firestore ||
            typeof firestore.collection !== "function" ||
            typeof firestore.runTransaction !== "function"
            ) {
        throw new Error(
                "A valid Firestore database instance is required."
                );
    }

    async function saveProductOffer(request) {
        if (!isObject(request)) {
            fail(
                    "INVALID_ARGUMENT",
                    "A valid catalogue persistence request is required."
                    );
        }

        // Extract request fields without invoking accessor properties.
        const requestProduct = readOwnDataProperty(
                request,
                "product",
                "Request"
                );

        const requestOffer = readOwnDataProperty(
                request,
                "offer",
                "Request"
                );

        const suppliedActor = readOwnDataProperty(
                request,
                "actor",
                "Request"
                );

        // Capture only the authenticated actor identity needed by this adapter.
        const requestActor = snapshotActor(suppliedActor);

        if (!isObject(requestProduct) || !isObject(requestOffer)) {
            fail(
                    "INVALID_ARGUMENT",
                    "A valid Product and Offer are required."
                    );
        }

        // Validate Product and Offer before accessing any of their properties.
        validateFirestoreData(requestProduct, requestOffer);

        // Validate the request records and trusted actor identity.
        validateRequest(
                requestProduct,
                requestOffer,
                requestActor
                );

        // Capture independent records synchronously, before the transaction
        // or any other asynchronous operation begins.
        const product = clone(requestProduct);
        const offer = clone(requestOffer);

        const actor = {
            id: requestActor.id,
            type: requestActor.type
        };

        const productRef = firestore
                .collection(COLLECTIONS.products)
                .doc(product.id);

        const offerRef = firestore
                .collection(COLLECTIONS.offers)
                .doc(offer.id);

        try {
            return await firestore.runTransaction(
                    async transaction => {
                        // Complete every read before performing any write.
                        const [productSnapshot, offerSnapshot] =
                                await Promise.all([
                                    transaction.get(productRef),
                                    transaction.get(offerRef)
                                ]);

                        const productExists = productSnapshot.exists;
                        const offerExists = offerSnapshot.exists;

                        const existingProduct = productExists
                                ? productSnapshot.data()
                                : null;

                        const existingOffer = offerExists
                                ? offerSnapshot.data()
                                : null;

                        if (actor.type === "platform") {
                            // Platform Product and Offer must be a complete pair.
                            if (productExists !== offerExists) {
                                fail(
                                        "DATA_INTEGRITY_ERROR",
                                        "Platform Product and Offer existence states do not match."
                                        );
                            }

                            if (productExists) {
                                assertCanonicalProductRecord(
                                        existingProduct,
                                        product.id
                                        );

                                assertStoredOfferIntegrity(
                                        existingOffer,
                                        offer.id
                                        );

                                assertOwnershipUnchanged(
                                        existingProduct,
                                        product,
                                        "Product"
                                        );

                                assertStoredOfferOwnedByActor(
                                        existingOffer,
                                        actor
                                        );

                                assertOwnershipUnchanged(
                                        existingOffer,
                                        offer,
                                        "Offer"
                                        );

                                assertOfferProductUnchanged(
                                        existingOffer,
                                        offer
                                        );
                            }

                            try {
                                assertCatalogueWriteAuthorized({
                                    actor,
                                    product,
                                    offer
                                });
                            } catch (error) {
                                fail(
                                        "PERMISSION_DENIED",
                                        error.message
                                        );
                            }

                            const productRecord = clone(product);
                            const offerRecord = clone(offer);

                            // Full document replacement; no merge.
                            transaction.set(
                                    productRef,
                                    productRecord
                                    );

                            transaction.set(
                                    offerRef,
                                    offerRecord
                                    );

                            return {
                                product: clone(productRecord),
                                offer: clone(offerRecord)
                            };
                        }

                        // Merchant operations require an existing
                        // DPB&A-owned canonical Product.
                        if (!productExists) {
                            fail(
                                    "NOT_FOUND",
                                    "The canonical Product does not exist."
                                    );
                        }

                        assertCanonicalProductRecord(
                                existingProduct,
                                product.id
                                );

                        if (offerExists) {
                            assertStoredOfferIntegrity(
                                    existingOffer,
                                    offer.id
                                    );

                            // Check actual stored ownership before allowing
                            // an update, not merely submitted ownership.
                            assertStoredOfferOwnedByActor(
                                    existingOffer,
                                    actor
                                    );

                            assertOwnershipUnchanged(
                                    existingOffer,
                                    offer,
                                    "Offer"
                                    );

                            assertOfferProductUnchanged(
                                    existingOffer,
                                    offer
                                    );
                        }

                        try {
                            assertCatalogueWriteAuthorized({
                                actor,
                                product: existingProduct,
                                offer
                            });
                        } catch (error) {
                            fail(
                                    "PERMISSION_DENIED",
                                    error.message
                                    );
                        }

                        const offerRecord = clone(offer);
                        const canonicalProduct = clone(existingProduct);

                        // Merchants can write only their own Offer.
                        // The canonical Product is never written here.
                        transaction.set(
                                offerRef,
                                offerRecord
                                );

                        return {
                            product: canonicalProduct,
                            offer: clone(offerRecord)
                        };
                    }
            );
        } catch (error) {
            throw normalizeFirestoreError(error);
        }
    }

    return {
        saveProductOffer
    };
}
