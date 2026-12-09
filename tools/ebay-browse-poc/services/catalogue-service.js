
import {
assertPersistenceEligible
        } from "../policies/catalogue-persistence-policy.js";

import {
assertProduct
        } from "../schemas/product-schema.js";

import {
assertOffer
        } from "../schemas/offer-schema.js";

function isObject(value) {
    return value !== null &&
            typeof value === "object" &&
            !Array.isArray(value);
}

function snapshotRecord(record, recordName) {
    try {
        return structuredClone(record);
    } catch (error) {
        throw new TypeError(
                `${recordName} could not be safely snapshotted.`,
                {cause: error}
        );
    }
}

function snapshotAuthenticatedActor(actor) {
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

    // Capture only the identity fields used by catalogue authorization.
    return {
        id: actor.id,
        type: actor.type
    };
}

export function createCatalogueService( {
catalogueRepository,
        getAuthenticatedActor,
        resolveTrustedSource
        } = {}) {
    if (
            !catalogueRepository ||
            typeof catalogueRepository.saveProductOffer !== "function"
            ) {
        throw new Error(
                "A valid catalogue repository is required."
                );
    }

    if (typeof getAuthenticatedActor !== "function") {
        throw new Error(
                "A trusted authenticated actor provider is required."
                );
    }

    if (typeof resolveTrustedSource !== "function") {
        throw new Error(
                "A trusted source provenance resolver is required."
                );
    }

    async function saveProductOffer(request) {
        if (
                !isObject(request)
                ) {
            throw new Error(
                    "A valid catalogue persistence request is required."
                    );
        }

        // Capture the submitted records before the first await.
        // Later caller mutations cannot change this persistence operation.
        const submittedProduct = request.product;
        const submittedOffer = request.offer;

        if (
                !isObject(submittedProduct) ||
                !isObject(submittedOffer)
                ) {
            throw new Error(
                    "A valid Product and Offer are required."
                    );
        }

        const product = snapshotRecord(
                submittedProduct,
                "Product"
                );

        const offer = snapshotRecord(
                submittedOffer,
                "Offer"
                );

        // Obtain the actor from trusted server-side authentication.
        // Never accept an actor supplied by the persistence request.
        const authenticatedActor = await getAuthenticatedActor();

        // Snapshot the authenticated identity before the next await.
        const actor = snapshotAuthenticatedActor(
                authenticatedActor
                );

        // Resolve provenance from trusted server-side execution context.
        // Never accept source information from the persistence request.
        const provenance = await resolveTrustedSource();

        if (
                !isObject(provenance)
                ) {
            throw new Error(
                    "Trusted source provenance is required."
                    );
        }

        const {source, providerId} = provenance;

        // Enforce source persistence eligibility using the authenticated actor.
        assertPersistenceEligible(source, actor);

        // Ensure that trusted provenance identifies its provider.
        if (
                typeof providerId !== "string" ||
                !providerId.trim() ||
                providerId !== providerId.trim()
                ) {
            throw new Error(
                    "Trusted source provider identity is required."
                    );
        }

        // Validate the captured Product and Offer structures.
        assertProduct(product);
        assertOffer(offer);

        // Ensure that the Offer references the submitted Product.
        if (offer.productId !== product.id) {
            throw new Error(
                    "Offer productId must match Product id."
                    );
        }

        // Prevent provider identity from being substituted by the caller.
        if (offer.provider !== providerId) {
            throw new Error(
                    "Offer provider must match trusted source provider."
                    );
        }

        // Delegate final ownership authorization and persistence.
        return catalogueRepository.saveProductOffer({
            product,
            offer,
            actor
        });
    }

    return {
        saveProductOffer
    };
}
