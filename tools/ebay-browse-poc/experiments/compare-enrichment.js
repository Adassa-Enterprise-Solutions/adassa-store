import "dotenv/config";
import {performance} from "node:perf_hooks";

import {
searchItems,
        getItem
} from "../browse.js";

import {
mapEbayListing
} from "../product-model.js";


const DEFAULT_QUERY = "wireless mouse";
const DEFAULT_LIMIT = 20;

const marketplace =
        process.env.EBAY_MARKETPLACE_ID || "EBAY_US";

const NON_INFORMATIVE_VALUES = new Set([
    "unbranded",
    "unknown",
    "not applicable",
    "n/a",
    "none",
    "null"
]);


function isObject(value) {
    return Boolean(
            value &&
            typeof value === "object" &&
            !Array.isArray(value)
            );
}


function hasUsefulValue(value) {
    if (typeof value !== "string") {
        return false;
    }

    const normalized = value.trim().toLowerCase();

    return normalized.length > 0 &&
            !NON_INFORMATIVE_VALUES.has(normalized);
}


function hasMoney(value) {
    return isObject(value) &&
            hasUsefulValue(
                    value.amount === undefined ||
                    value.amount === null
                    ? null
                    : String(value.amount)
                    ) &&
            hasUsefulValue(value.currency);
}


function getAspectNames(item) {
    const aspects = Array.isArray(item?.localizedAspects)
            ? item.localizedAspects
            : [];

    return new Set(
            aspects
            .filter(isObject)
            .map(aspect =>
                typeof aspect.name === "string"
                        ? aspect.name.trim().toLowerCase()
                        : ""
            )
            .filter(Boolean)
            );
}


function hasAspect(item, names) {
    const aspectNames = getAspectNames(item);

    return names.some(name => aspectNames.has(name));
}


function getRawMetrics(item) {
    const aspects = Array.isArray(item?.localizedAspects)
            ? item.localizedAspects
            : [];

    return {
        productContainer: isObject(item?.product),

        brandAspect: hasAspect(item, [
            "brand"
        ]),

        gtinAspect: hasAspect(item, [
            "gtin",
            "upc",
            "ean",
            "isbn",
            "universal product code"
        ]),

        mpnAspect: hasAspect(item, [
            "mpn",
            "manufacturer part number",
            "manufacturer's part number"
        ]),

        localizedAspectCount: aspects.length,

        description: hasUsefulValue(item?.description) ||
                hasUsefulValue(item?.shortDescription)
    };
}


function mapMetrics(item) {
    try {
        const {product, offer} = mapEbayListing(
                item,
                marketplace
                );

        return {
            brand: hasUsefulValue(product.brand),

            gtin: hasUsefulValue(
                    product.identifiers?.gtin
                    ),

            mpn: hasUsefulValue(
                    product.identifiers?.mpn
                    ),

            category: isObject(product.category),

            description: hasUsefulValue(
                    product.description
                    ) || hasUsefulValue(product.subtitle),

            images: Array.isArray(product.images?.gallery)
                    ? product.images.gallery.length
                    : 0,

            price: hasMoney(offer.price),

            condition: hasUsefulValue(offer.condition),

            shipping: Array.isArray(offer.shipping)
                    ? offer.shipping.length
                    : 0,

            seller: isObject(offer.seller)
        };
    } catch {
        return null;
    }
}


function createMetrics() {
    return {
        productContainer: 0,
        brandAspect: 0,
        gtinAspect: 0,
        mpnAspect: 0,
        localizedAspectCount: 0,
        description: 0,

        brand: 0,
        gtin: 0,
        mpn: 0,
        category: 0,
        mappedDescription: 0,
        images: 0,
        price: 0,
        condition: 0,
        shipping: 0,
        seller: 0
    };
}


function addMetrics(target, raw, mapped) {
    for (const field of [
        "productContainer",
        "brandAspect",
        "gtinAspect",
        "mpnAspect",
        "description"
    ]) {
        if (raw[field]) {
            target[field]++;
        }
    }

    target.localizedAspectCount +=
            raw.localizedAspectCount;

    if (!mapped) {
        return;
    }

    for (const field of [
        "brand",
        "gtin",
        "mpn",
        "category",
        "price",
        "condition",
        "seller"
    ]) {
        if (mapped[field]) {
            target[field]++;
        }
    }

    if (mapped.description) {
        target.mappedDescription++;
    }

    if (mapped.images > 0) {
        target.images++;
    }

    if (mapped.shipping > 0) {
        target.shipping++;
    }
}


function createGains() {
    return {
        brand: 0,
        gtin: 0,
        mpn: 0,
        category: 0,
        description: 0,
        images: 0,
        price: 0,
        condition: 0,
        shipping: 0,
        seller: 0
    };
}


function addGains(gains, summary, detail) {
    if (!summary || !detail) {
        return;
    }

    for (const field of [
        "brand",
        "gtin",
        "mpn",
        "category",
        "description",
        "price",
        "condition",
        "seller"
    ]) {
        if (!summary[field] && detail[field]) {
            gains[field]++;
        }
    }

    if (summary.images === 0 && detail.images > 0) {
        gains.images++;
    }

    if (summary.shipping === 0 && detail.shipping > 0) {
        gains.shipping++;
    }
}


function calculateAverage(values) {
    if (values.length === 0) {
        return null;
    }

    return values.reduce(
            (sum, value) => sum + value,
            0
            ) / values.length;
}


function calculateMedian(values) {
    if (values.length === 0) {
        return null;
    }

    const sorted = [...values].sort(
            (a, b) => a - b
    );

    const middle = Math.floor(sorted.length / 2);

    return sorted.length % 2 === 0
            ? (sorted[middle - 1] + sorted[middle]) / 2
            : sorted[middle];
}


function formatMilliseconds(value) {
    return value === null
            ? "Not available"
            : `${value.toFixed(1)} ms`;
}


function formatPercentage(count, total) {
    return total === 0
            ? "0.0%"
            : `${(count / total * 100).toFixed(1)}%`;
}


function printComparison(
        label,
        summary,
        detail,
        total
        ) {
    console.log(`\n${label}`);
    console.log("-".repeat(65));

    const fields = [
        ["Product container", "productContainer"],
        ["Brand aspect", "brandAspect"],
        ["GTIN aspect", "gtinAspect"],
        ["MPN aspect", "mpnAspect"],
        ["Description", "description"],
        ["Mapped brand", "brand"],
        ["Mapped GTIN", "gtin"],
        ["Mapped MPN", "mpn"],
        ["Mapped category", "category"],
        ["Mapped description", "mappedDescription"],
        ["Mapped images", "images"],
        ["Mapped price", "price"],
        ["Mapped condition", "condition"],
        ["Mapped shipping", "shipping"],
        ["Mapped seller", "seller"]
    ];

    console.log(
            "Field".padEnd(28) +
            "Summary".padStart(12) +
            "Detailed".padStart(12)
            );

    for (const [label, field] of fields) {
        const summaryCount = summary[field];
        const detailCount = detail[field];

        console.log(
                label.padEnd(28) +
                `${summaryCount}/${total}`.padStart(12) +
                `${detailCount}/${total}`.padStart(12)
                );
    }
}


async function main() {
    const query = process.argv[2] || DEFAULT_QUERY;

    const requestedLimit = process.argv[3] === undefined
            ? DEFAULT_LIMIT
            : Number(process.argv[3]);

    if (
            !Number.isInteger(requestedLimit) ||
            requestedLimit < 1 ||
            requestedLimit > 20
            ) {
        throw new Error(
                "Experiment limit must be an integer between 1 and 20."
                );
    }

    console.log("\nADASSA STORE - EBAY ENRICHMENT EXPERIMENT");
    console.log("=".repeat(65));
    console.log("Marketplace:", marketplace);
    console.log("Search query:", query);
    console.log("Requested sample:", requestedLimit);

    const searchStart = performance.now();

    const searchResult = await searchItems(
            query,
            requestedLimit,
            marketplace
            );

    const searchTime = performance.now() - searchStart;

    const summaries = searchResult.itemSummaries ?? [];

    const summaryMetrics = createMetrics();
    const detailMetrics = createMetrics();
    const gains = createGains();

    const detailTimes = [];

    let detailSuccesses = 0;
    let detailFailures = 0;
    let mappingFailures = 0;
    let skippedListings = 0;

    const totalStart = performance.now();

    for (const summary of summaries) {
        if (
                typeof summary?.itemId !== "string" ||
                !summary.itemId.trim()
                ) {
            skippedListings++;
            continue;
        }

        const summaryRaw = getRawMetrics(summary);
        const summaryMapped = mapMetrics(summary);

        addMetrics(
                summaryMetrics,
                summaryRaw,
                summaryMapped
                );

        const detailStart = performance.now();

        let detail;

        try {
            detail = await getItem(
                    summary.itemId,
                    marketplace
                    );

            detailSuccesses++;
        } catch {
            detailFailures++;
            continue;
        } finally {
            detailTimes.push(
                    performance.now() - detailStart
                    );
        }

        const detailRaw = getRawMetrics(detail);
        const detailMapped = mapMetrics(detail);

        addMetrics(
                detailMetrics,
                detailRaw,
                detailMapped
                );

        if (!detailMapped) {
            mappingFailures++;
        }

        addGains(
                gains,
                summaryMapped,
                detailMapped
                );
    }

    const totalTime = performance.now() - totalStart;

    const sampleSize = summaries.length;
    const successfulDetails = detailSuccesses;

    console.log("\nREQUEST SUMMARY");
    console.log("-".repeat(65));
    console.log("Search requests:             1");
    console.log("Search results:              ", sampleSize);
    console.log("Detail requests attempted:   ", detailSuccesses + detailFailures);
    console.log("Successful detail requests:  ", detailSuccesses);
    console.log("Failed detail requests:      ", detailFailures);
    console.log("Skipped listings:            ", skippedListings);
    console.log("Mapping failures:            ", mappingFailures);

    console.log("\nTIMING");
    console.log("-".repeat(65));
    console.log("Search request:              ", formatMilliseconds(searchTime));
    console.log("Average detail request:      ",
            formatMilliseconds(calculateAverage(detailTimes)));
    console.log("Median detail request:       ",
            formatMilliseconds(calculateMedian(detailTimes)));
    console.log("Total detail retrieval:      ",
            formatMilliseconds(calculateAverage(detailTimes) === null
                    ? null
                    : detailTimes.reduce((a, b) => a + b, 0)));
    console.log("Experiment elapsed time:     ", formatMilliseconds(totalTime));

    printComparison(
            "SEARCH SUMMARY VS DETAILED RESPONSE",
            summaryMetrics,
            detailMetrics,
            sampleSize
            );

    console.log("\nADDITIONAL MAPPED DATA FROM ENRICHMENT");
    console.log("-".repeat(65));

    for (const [field, count] of Object.entries(gains)) {
        console.log(
                field.padEnd(22),
                `${count}/${successfulDetails}`,
                `(${formatPercentage(count, successfulDetails)})`
                );
    }

    console.log("\nEXPERIMENT NOTES");
    console.log("-".repeat(65));
    console.log(
            "All listing responses were processed in memory only."
            );
    console.log(
            "No raw listing data or individual listing identifiers were printed."
            );
    console.log(
            "No eBay-derived data was persisted or cached."
            );
    console.log(
            "Detail requests were performed sequentially."
            );

    console.log("\nEND OF EXPERIMENT\n");
}


main().catch(error => {
    console.error("Experiment failed:", error.message);
    process.exitCode = 1;
});