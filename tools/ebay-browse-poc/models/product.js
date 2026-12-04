export function createProduct( {
id,
        title,
        subtitle = null,
        description = null,
        brand = null,
        identifiers = {},
        category = null,
        attributes = [],
        images = {},
        status = "draft",
        createdAt = new Date().toISOString(),
        updatedAt = new Date().toISOString()
        }) {
    return {
        schemaVersion: "1.0",
        id,
        title,
        subtitle,
        description,
        brand,
        identifiers: {
            gtin: identifiers?.gtin ?? null,
            mpn: identifiers?.mpn ?? null,
            upc: identifiers?.upc ?? null,
            ean: identifiers?.ean ?? null,
            isbn: identifiers?.isbn ?? null
        },
        category,
        attributes: Array.isArray(attributes)
                ? [...attributes]
                : [],
        images: {
            primary: images?.primary ?? null,
            gallery: Array.isArray(images?.gallery)
                    ? [...images.gallery]
                    : []
        },
        status,
        createdAt,
        updatedAt
    };
}
