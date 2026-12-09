
import {
assertCatalogueWriteAuthorized
        } from "../../policies/catalogue-ownership-policy.js";
import {
assertFirestoreCompatible
        } from "../../utils/firestore-data-validator.js";

import {
validateDocumentId,
        readOwnDataProperty
        } from "../../utils/catalogue-record-validation.js";

const PLATFORM_OWNER_ID = "dpbennett";

function isObject(value) {
    return value !== null &&
            typeof value === "object" &&
            !Array.isArray(value);
}

function clone(value) {
    return structuredClone(value);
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

function validateActor(actor) {
    if (
            !isObject(actor) ||
            typeof actor.id !== "string" ||
            !actor.id ||
            actor.id !== actor.id.trim() ||
            !["platform", "merchant"].includes(actor.type)
            ) {
        throw new Error(
                "A valid authenticated catalogue actor is required."
                );
    }

    if (
            actor.type === "platform" &&
            actor.id !== PLATFORM_OWNER_ID
            ) {
        throw new Error(
                "The platform actor is not authorized."
                );
    }
}

function validateOfferNamespace(offer, actor) {
    if (!offer.id.startsWith(`${actor.id}:`)) {
        throw new Error(
                "The Offer ID namespace does not match its owner."
                );
    }
}

function validateFirestoreData(product, offer) {
    assertFirestoreCompatible({
        product,
        offer
    });
}

function createInitialMap(records, recordName) {
    const map = new Map();

    for (const record of records) {
        if (!isObject(record)) {
            throw new Error(
                    `Every initial ${recordName} must be a valid object.`
                    );
        }

        // Validate before accessing properties or cloning the record.
        assertFirestoreCompatible(record);

        const id = readOwnDataProperty(
                record,
                "id",
                recordName
                );

        validateDocumentId(id, recordName);

        if (map.has(id)) {
            throw new Error(
                    `Duplicate initial ${recordName} ID.`
                    );
        }

        map.set(id, clone(record));
    }

    return map;
}

export function createMockCatalogueDatabase( {
beforeCommit,
        initialProducts = [],
        initialOffers = []
        } = {}) {
    if (
            beforeCommit !== undefined &&
            typeof beforeCommit !== "function"
            ) {
        throw new Error(
                "beforeCommit must be a function."
                );
    }

    if (
            !Array.isArray(initialProducts) ||
            !Array.isArray(initialOffers)
            ) {
        throw new Error(
                "Initial Products and Offers must be arrays."
                );
    }

    const products = createInitialMap(
            initialProducts,
            "Product"
            );

    const offers = createInitialMap(
            initialOffers,
            "Offer"
            );

    // Serializes complete write operations.
    let writeQueue = Promise.resolve();

    function enqueueWrite(operation) {
        const result = writeQueue.then(operation);

        // Keep the queue usable even if an operation fails.
        writeQueue = result.catch(() => {
        });

        return result;
    }

    async function saveProductOffer(request) {
        if (!isObject(request)) {
            throw new Error(
                    "A valid catalogue persistence request is required."
                    );
        }

        // Extract request fields without invoking accessor properties.
        const suppliedProduct = readOwnDataProperty(
                request,
                "product",
                "Request"
                );

        const suppliedOffer = readOwnDataProperty(
                request,
                "offer",
                "Request"
                );

        const suppliedActor = readOwnDataProperty(
                request,
                "actor",
                "Request"
                );

        // Snapshot only the actor identity fields used by authorization.
        const requestActor = snapshotActor(suppliedActor);

        if (
                !isObject(suppliedProduct) ||
                !isObject(suppliedOffer)
                ) {
            throw new Error(
                    "A valid Product and Offer are required."
                    );
        }

        // Reject unsupported values and accessors before reading record fields.
        validateFirestoreData(
                suppliedProduct,
                suppliedOffer
                );

        validateActor(requestActor);

        const productId = readOwnDataProperty(
                suppliedProduct,
                "id",
                "Product"
                );

        const offerId = readOwnDataProperty(
                suppliedOffer,
                "id",
                "Offer"
                );

        const offerProductId = readOwnDataProperty(
                suppliedOffer,
                "productId",
                "Offer"
                );

        // Preserve the established missing-ID error messages.
        if (
                typeof productId !== "string" ||
                !productId.trim()
                ) {
            throw new Error(
                    "A valid Product with an ID is required."
                    );
        }

        if (
                typeof offerId !== "string" ||
                !offerId.trim()
                ) {
            throw new Error(
                    "A valid Offer with an ID is required."
                    );
        }

        // Apply shared Firestore document-ID validation.
        validateDocumentId(productId, "Product");
        validateDocumentId(offerId, "Offer");

        if (offerProductId !== productId) {
            throw new Error(
                    "Offer productId must match Product id."
                    );
        }

        // Capture independent snapshots before entering the write queue.
        const product = clone(suppliedProduct);
        const offer = clone(suppliedOffer);

        const actor = {
            id: requestActor.id,
            type: requestActor.type
        };

        return enqueueWrite(async () => {
            // Read existing records inside the serialized operation.
            const existingProduct =
                    products.get(product.id) ?? null;

            const existingOffer =
                    offers.get(offer.id) ?? null;

            // Platform Product and Offer must always exist as a pair.
            if (
                    actor.type === "platform" &&
                    Boolean(existingProduct) !== Boolean(existingOffer)
                    ) {
                throw new Error(
                        "Platform Product and Offer existence states do not match."
                        );
            }

            // Merchants may reference existing canonical Products,
            // but may never create or update them.
            if (
                    actor.type === "merchant" &&
                    !existingProduct
                    ) {
                throw new Error(
                        "A merchant may only reference an existing canonical Product."
                        );
            }

            const effectiveProduct =
                    actor.type === "merchant"
                    ? existingProduct
                    : product;

            // Existing Product ownership is immutable.
            if (
                    existingProduct &&
                    (
                            existingProduct.ownership?.ownerId !==
                            product.ownership?.ownerId ||
                            existingProduct.ownership?.ownerType !==
                            product.ownership?.ownerType
                            )
                    ) {
                throw new Error(
                        "Product ownership cannot be changed."
                        );
            }

            // Authorize against the actual stored records.
            // This ensures a merchant cannot update another merchant's Offer,
            // even if the submitted Offer claims different ownership.
            assertCatalogueWriteAuthorized({
                actor,
                product: effectiveProduct,
                offer,
                existingProduct,
                existingOffer
            });

            // Namespace is a consistency check, not authorization.
            // For an existing Offer, validate against its stored owner.
            if (existingOffer) {
                validateOfferNamespace(
                        existingOffer,
                        {
                            id: existingOffer.ownership?.ownerId
                        }
                );
            } else {
                validateOfferNamespace(offer, actor);
            }

            // Existing Offer ownership and Product association are immutable.
            if (existingOffer) {
                if (
                        existingOffer.ownership?.ownerId !==
                        offer.ownership?.ownerId ||
                        existingOffer.ownership?.ownerType !==
                        offer.ownership?.ownerType
                        ) {
                    throw new Error(
                            "Offer ownership cannot be changed."
                            );
                }

                if (existingOffer.productId !== offer.productId) {
                    throw new Error(
                            "An existing Offer's productId cannot be changed."
                            );
                }
            }

            // Prepare records before committing.
            const productRecord = clone(effectiveProduct);
            const offerRecord = clone(offer);

            // Simulate failure before commit.
            if (beforeCommit) {
                await beforeCommit({
                    product: clone(productRecord),
                    offer: clone(offerRecord),
                    actor: clone(actor)
                });
            }

            // Commit only after all checks and hooks succeed.
            // Merchant operations never write to Products.
            if (actor.type === "platform") {
                products.set(
                        product.id,
                        clone(productRecord)
                        );
            }

            offers.set(
                    offer.id,
                    clone(offerRecord)
                    );

            return {
                product: clone(productRecord),
                offer: clone(offerRecord)
            };
        });
    }

    function getProduct(productId) {
        const product = products.get(productId);
        return product ? clone(product) : null;
    }

    function getOffer(offerId) {
        const offer = offers.get(offerId);
        return offer ? clone(offer) : null;
    }

    return {
        saveProductOffer,
        getProduct,
        getOffer
    };
}
