function displayValue(value, fallback = "Not supplied") {
    if (typeof value !== "string") {
        return fallback;
    }

    const normalized = value.trim();

    return normalized || fallback;
}


function formatMoney(money) {
    if (
            !money ||
            typeof money !== "object" ||
            Array.isArray(money) ||
            typeof money.amount !== "string" ||
            typeof money.currency !== "string"
            ) {
        return "Not supplied";
    }

    return `${money.amount} ${money.currency}`;
}


function formatTimestamp(value) {
    if (typeof value !== "string" || !value.trim()) {
        return "Not supplied";
    }

    const normalized = value.trim();

    const isoDateTimePattern =
            /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

    const match = normalized.match(isoDateTimePattern);

    if (!match) {
        return "Not supplied";
    }

    const [
        ,
        year,
        month,
        day,
        hour,
        minute,
        second
    ] = match.map((part, index) =>
        index === 0 ? part : Number(part)
    );

    const calendarDate = new Date(0);
    calendarDate.setUTCFullYear(year, month - 1, day);

    if (
            calendarDate.getUTCFullYear() !== year ||
            calendarDate.getUTCMonth() !== month - 1 ||
            calendarDate.getUTCDate() !== day ||
            hour > 23 ||
            minute > 59 ||
            second > 59
            ) {
        return "Not supplied";
    }

    const timestamp = Date.parse(normalized);

    if (!Number.isFinite(timestamp)) {
        return "Not supplied";
    }

    const date = new Date(timestamp);

    const months = [
        "Jan", "Feb", "Mar", "Apr",
        "May", "Jun", "Jul", "Aug",
        "Sep", "Oct", "Nov", "Dec"
    ];

    const pad = number => String(number).padStart(2, "0");

    return [
        `${pad(date.getUTCDate())} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()},`,
        `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} UTC`
    ].join(" ");
}

function formatDeliveryDate(value) {
    const timestamp = formatTimestamp(value);

    if (timestamp === "Not supplied") {
        return "Not supplied";
    }

    return timestamp.split(",")[0];
}

function formatAvailabilityStatus(status) {
    const labels = {
        in_stock: "In Stock",
        out_of_stock: "Out of Stock",
        preorder: "Pre-order",
        unknown: "Unknown"
    };

    if (
            typeof status !== "string" ||
            !Object.hasOwn(labels, status)
            ) {
        return "Unknown";
    }

    return labels[status];
}


function formatAvailability(availability) {
    if (
            !availability ||
            typeof availability !== "object" ||
            Array.isArray(availability)
            ) {
        return "Unknown";
    }

    const status = formatAvailabilityStatus(
            availability.status
            );

    const quantity = availability.quantity;

    if (Number.isInteger(quantity) && quantity >= 0) {
        return `${status} (${quantity} available)`;
    }

    return status;
}


function formatSeller(seller) {
    if (
            !seller ||
            typeof seller !== "object" ||
            Array.isArray(seller)
            ) {
        return "Not supplied";
    }

    const name = displayValue(seller.name, "");
    const id = displayValue(seller.id, "");
    const location = displayValue(seller.location, "");

    const parts = [];

    if (name) {
        parts.push(name);
    }

    if (id) {
        parts.push(`ID: ${id}`);
    }

    if (location) {
        parts.push(`Location: ${location}`);
    }

    return parts.length > 0
            ? parts.join(" | ")
            : "Not supplied";
}


function formatShipping(shipping) {
    if (!Array.isArray(shipping) || shipping.length === 0) {
        return "Not supplied";
    }

    return shipping.map((entry, index) => {
        if (
                !entry ||
                typeof entry !== "object" ||
                Array.isArray(entry)
                ) {
            return `${index + 1}. Not supplied`;
        }

        const service = displayValue(entry.service);
        const cost = formatMoney(entry.cost);

        const deliveryStart = formatDeliveryDate(
                entry.estimatedDeliveryStart
                );

        const deliveryEnd = formatDeliveryDate(
                entry.estimatedDeliveryEnd
                );

        let delivery = "Not supplied";

        if (
                deliveryStart !== "Not supplied" &&
                deliveryEnd !== "Not supplied"
                ) {
            delivery = `${deliveryStart} to ${deliveryEnd}`;
        } else if (deliveryStart !== "Not supplied") {
            delivery = deliveryStart;
        } else if (deliveryEnd !== "Not supplied") {
            delivery = deliveryEnd;
        }

        return `${index + 1}. ${service}; Cost: ${cost}; Estimated delivery: ${delivery}`;
    }).join("\n");
}


export function formatProductEntry(entry, productNumber = 1) {
    const product =
            entry?.product &&
            typeof entry.product === "object" &&
            !Array.isArray(entry.product)
            ? entry.product
            : {};

    const offer =
            entry?.offer &&
            typeof entry.offer === "object" &&
            !Array.isArray(entry.offer)
            ? entry.offer
            : {};

    const galleryImages = Array.isArray(product.images?.gallery)
            ? product.images.gallery.length
            : 0;

    const category = product.category &&
            typeof product.category === "object"
            ? displayValue(product.category.name)
            : "Not supplied";

    const identifiers = product.identifiers &&
            typeof product.identifiers === "object"
            ? product.identifiers
            : {};

    const availableIdentifiers = [
        ["GTIN", identifiers.gtin],
        ["MPN", identifiers.mpn],
        ["UPC", identifiers.upc],
        ["EAN", identifiers.ean],
        ["ISBN", identifiers.isbn]
    ]
            .filter(([, value]) =>
                typeof value === "string" && value.trim()
            )
            .map(([name, value]) => `${name}: ${value}`);

    const primaryImage = displayValue(
            product.images?.primary
            );

    const purchaseUrl = displayValue(
            offer.purchaseUrl,
            ""
            );

    const lines = [
        `----- PRODUCT ${productNumber} -----`,
        `Product ID: ${displayValue(product.id)}`,
        `Title: ${displayValue(product.title)}`,
        `Subtitle: ${displayValue(product.subtitle)}`,
        `Brand: ${displayValue(product.brand)}`,
        `Category: ${category}`,
        `Description: ${displayValue(product.description)}`,
        `Identifiers: ${
                availableIdentifiers.length > 0
                ? availableIdentifiers.join(" | ")
                : "Not supplied"
                }`,
        `Primary image: ${primaryImage}`,
        `Gallery images: ${galleryImages}`,
        `Product Record Created: ${formatTimestamp(product.createdAt)}`,
        `Product Record Updated: ${formatTimestamp(product.updatedAt)}`,
        "",
        `Offer ID: ${displayValue(offer.id)}`,
        `Offer provider: ${displayValue(offer.provider)}`,
        `Offer type: ${displayValue(offer.offerType)}`,
        `Marketplace: ${displayValue(offer.marketplace)}`,
        `Price: ${formatMoney(offer.price)}`,
        `Condition: ${displayValue(offer.condition)}`,
        `Availability: ${formatAvailability(offer.availability)}`,
        `Seller: ${formatSeller(offer.seller)}`,
        "Shipping:",
        formatShipping(offer.shipping),
        `Offer Record Updated: ${formatTimestamp(offer.lastUpdated)}`,
        "Purchase URL:",
        purchaseUrl
                ? `    ${purchaseUrl}`
                : "    NOT RETURNED"
    ];

    return lines.join("\n");
}


export function formatSearchResults(result) {
    if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result)
            ) {
        throw new Error("A valid product search result is required.");
    }

    if (!Array.isArray(result.products)) {
        throw new Error("Search result products must be an array.");
    }

    const lines = [
        "===== ADASSA STORE PRODUCT DISCOVERY =====",
        `Search query: ${displayValue(result.query)}`,
        `Provider: ${displayValue(result.provider)}`,
        `Total results: ${result.total ?? "Unknown"}`,
        `Results returned: ${result.products.length}`
    ];

    if (result.products.length === 0) {
        lines.push(
                "",
                "No products were returned for this search."
                );
    } else {
        for (const [index, entry] of result.products.entries()) {
            lines.push(
                    "",
                    formatProductEntry(entry, index + 1));
        }
    }

    lines.push(
            "",
            "===== DISCOVERY COMPLETED ====="
            );

    return lines.join("\n");
}