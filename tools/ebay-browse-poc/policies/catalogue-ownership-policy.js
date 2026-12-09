
const PLATFORM_OWNER_ID = "dpbennett";

function isObject(value) {
    return (
            value !== null &&
            typeof value === "object" &&
            !Array.isArray(value)
            );
}

function assertValidActor(actor) {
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

    if (
            actor.type === "merchant" &&
            actor.id === PLATFORM_OWNER_ID
            ) {
        throw new Error(
                "The dpbennett identity is reserved for the platform."
                );
    }
}

export function assertCatalogueWriteAuthorized( {
actor,
        product,
        offer
        } = {}) {
    assertValidActor(actor);

    if (!isObject(product) || !isObject(offer)) {
        throw new Error(
                "Valid Product and Offer records are required for authorization."
                );
    }

    // Canonical Products must always belong to DPB&A.
    if (
            !isObject(product.ownership) ||
            product.ownership.ownerId !== PLATFORM_OWNER_ID ||
            product.ownership.ownerType !== "platform"
            ) {
        throw new Error(
                "Canonical Products must be owned by the DPB&A platform."
                );
    }

    // Only DPB&A may create or update canonical Products.
    if (actor.type === "merchant") {
        // A merchant may reference the Product, but cannot write it.
        // The database adapter must verify that it already exists.
    }

    if (!isObject(offer.ownership)) {
        throw new Error(
                "Offer ownership is required for persistence."
                );
    }

    if (actor.type === "platform") {
        if (
                offer.ownership.ownerId !== PLATFORM_OWNER_ID ||
                offer.ownership.ownerType !== "platform"
                ) {
            throw new Error(
                    "The platform actor may only manage platform-owned Offers."
                    );
        }
    }

    if (actor.type === "merchant") {
        if (
                offer.ownership.ownerId !== actor.id ||
                offer.ownership.ownerType !== "merchant"
                ) {
            throw new Error(
                    "A merchant may only manage its own Offers."
                    );
        }
    }

    return true;
}
