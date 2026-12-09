
const ALLOWED_SOURCE_TYPES = new Set([
    "first_party",
    "merchant_owned",
    "independent"
]);

const ALLOWED_FIRST_PARTY_OWNERS = new Set([
    "dpbennett"
]);

export function assertPersistenceEligible(source, actor = null) {
    if (
            !source ||
            typeof source !== "object" ||
            Array.isArray(source)
            ) {
        throw new Error(
                "Persistence source information is required."
                );
    }

    if (
            typeof source.type !== "string" ||
            !source.type.trim()
            ) {
        throw new Error(
                "Persistence source type is required."
                );
    }

    const sourceType = source.type.trim().toLowerCase();

    // This prohibition is unconditional.
    if (sourceType === "ebay") {
        throw new Error(
                "eBay-derived data cannot be persisted under the current account exemption."
                );
    }

    if (!ALLOWED_SOURCE_TYPES.has(sourceType)) {
        throw new Error(
                `Persistence is not authorized for source type: ${sourceType}.`
                );
    }

    if (sourceType === "first_party") {
        if (
                typeof source.owner !== "string" ||
                !source.owner.trim()
                ) {
            throw new Error(
                    "First-party persistence requires an identified owner."
                    );
        }

        const owner = source.owner.trim().toLowerCase();

        if (!ALLOWED_FIRST_PARTY_OWNERS.has(owner)) {
            throw new Error(
                    `First-party owner is not authorized: ${owner}.`
                    );
        }

        if (
                !actor ||
                typeof actor !== "object" ||
                Array.isArray(actor) ||
                actor.id !== "dpbennett" ||
                actor.type !== "platform"
                ) {
            throw new Error(
                    "First-party persistence requires the authenticated DPB&A platform actor."
                    );
        }
    }

    if (sourceType === "merchant_owned") {
        if (
                typeof source.ownerId !== "string" ||
                !source.ownerId.trim()
                ) {
            throw new Error(
                    "Merchant-owned persistence requires an identified merchant owner."
                    );
        }

        if (
                !actor ||
                typeof actor !== "object" ||
                Array.isArray(actor) ||
                typeof actor.id !== "string" ||
                !actor.id.trim() ||
                actor.id !== actor.id.trim() ||
                actor.type !== "merchant"
                ) {
            throw new Error(
                    "Merchant-owned persistence requires an authenticated merchant."
                    );
        }

        if (source.ownerId !== source.ownerId.trim()) {
            throw new Error(
                    "Merchant source owner ID must not contain surrounding whitespace."
                    );
        }

        if (source.ownerId !== actor.id) {
            throw new Error(
                    "Merchant source owner must match the authenticated merchant."
                    );
        }
    }

    if (sourceType === "independent") {
        if (
                typeof source.reference !== "string" ||
                !source.reference.trim()
                ) {
            throw new Error(
                    "Independent sources require a source reference."
                    );
        }

        if (source.usageRightsConfirmed !== true) {
            throw new Error(
                    "Independent source usage rights must be confirmed before persistence."
                    );
        }
    }

    return true;
}
