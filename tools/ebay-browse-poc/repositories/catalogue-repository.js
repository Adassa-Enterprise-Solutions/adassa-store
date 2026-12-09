export function createCatalogueRepository( {
database
        } = {}) {
    if (
            !database ||
            typeof database.saveProductOffer !== "function"
            ) {
        throw new Error(
                "A valid catalogue database adapter is required."
                );
    }

    async function saveProductOffer(request) {
        if (
                !request ||
                typeof request !== "object" ||
                Array.isArray(request)
                ) {
            throw new Error(
                    "A valid catalogue persistence request is required."
                    );
        }

        const {product, offer, actor} = request;

        if (
                !product ||
                typeof product !== "object" ||
                Array.isArray(product)
                ) {
            throw new Error(
                    "A valid Product is required."
                    );
        }

        if (
                !offer ||
                typeof offer !== "object" ||
                Array.isArray(offer)
                ) {
            throw new Error(
                    "A valid Offer is required."
                    );
        }

        if (
                !actor ||
                typeof actor !== "object" ||
                Array.isArray(actor)
                ) {
            throw new Error(
                    "A valid authenticated actor is required."
                    );
        }

        // The database adapter performs final authorization
        // and enforces persistence consistency.
        return database.saveProductOffer({
            product,
            offer,
            actor
        });
    }

    return {
        saveProductOffer
    };
}