
export function validateDocumentId(id, recordName = "Catalogue") {
    if (
            typeof id !== "string" ||
            !id ||
            id !== id.trim() ||
            id.includes("/") ||
            id === "." ||
            id === ".." ||
            /^__.*__$/.test(id) ||
            new TextEncoder().encode(id).length > 1500
            ) {
        throw new TypeError(
                `Invalid ${recordName} document ID.`
                );
}
}

export function readOwnDataProperty(
        object,
        property,
        recordName = "Record"
        ) {
    const descriptor = Object.getOwnPropertyDescriptor(
            object,
            property
            );

    if (!descriptor) {
        return undefined;
    }

    if (
            !descriptor.enumerable ||
            !Object.hasOwn(descriptor, "value")
            ) {
        throw new TypeError(
                `${recordName} property "${property}" must be an enumerable data property.`
                );
    }

    return descriptor.value;
}
