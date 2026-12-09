
import "dotenv/config";
import { getItem } from "./browse.js";

const itemId = process.argv[2];

if (!itemId) {
    throw new Error(
            "Usage: node inspect-item.js <ebay-item-id>"
            );
}

const item = await getItem(itemId);

console.log("\nITEM DETAILS");
console.log("Item ID:", item.itemId ?? "Not supplied");
console.log("Title:", item.title ?? "Not supplied");

console.log("\nLISTING ASPECTS");

const aspects = item.localizedAspects;

if (!Array.isArray(aspects)) {
    console.log("Listing aspects were not returned.");
} else {
    for (const aspect of aspects) {
        console.log(
                `${aspect.name}:`,
                Array.isArray(aspect.value)
                ? aspect.value.join(", ")
                : aspect.value ?? "Not supplied"
                );
    }
}
