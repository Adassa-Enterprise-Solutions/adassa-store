import { searchProducts } from "./services/product-discovery-service.js";
const query = process.argv.slice(2).join(" ") || "wireless mouse";

try {
    console.log("===== ADASSA STORE PRODUCT DISCOVERY TEST =====");

    const result = await searchProducts({
        provider: "ebay",
        query,
        limit: 5
    });

    console.log(`Search query: ${result.query}`);
    console.log(`Provider: ${result.provider}`);
    console.log(`Total results: ${result.total ?? "Unknown"}`);
    console.log(`Results returned: ${result.returned}`);

    for (const [index, entry] of result.products.entries()) {
        const {product, offer} = entry;
        console.log(`\n----- PRODUCT ${index + 1} -----`);
        console.log(`Product ID: ${product.id ?? "Not supplied"}`);
        console.log(`Title: ${product.title ?? "Not supplied"}`);

        console.log(`Offer ID: ${offer.id ?? "Not supplied"}`);
        console.log(`Offer provider: ${offer.provider}`);

        console.log(
                `Price: ${offer.price
                ? `${offer.price.amount} ${offer.price.currency}`
                : "Not supplied"}`
                );

        console.log(
                `Condition: ${offer.condition?.label ?? "Not supplied"}`
                );

        console.log(`Images: ${product.images.gallery.length}`);

        console.log(
                `Affiliate URL: ${
                offer.purchaseUrl ? "Available" : "NOT RETURNED"
                }`
                );
    }

    console.log("\n===== DISCOVERY SERVICE TEST COMPLETED =====");

} catch (error) {
    console.error("\n===== PRODUCT DISCOVERY ERROR =====");
    console.error(error.message);
    process.exitCode = 1;
}