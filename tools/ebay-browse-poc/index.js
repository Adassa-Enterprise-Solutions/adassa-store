
import "dotenv/config";

import {
searchProducts
} from "./services/product-discovery-service.js";

import {
parseArguments
} from "./cli/parse-arguments.js";

import {
formatSearchResults
} from "./cli/format-results.js";


try {
    const {
        provider,
        query
    } = parseArguments(process.argv.slice(2));

    const result = await searchProducts({
        provider,
        query,
        limit: 5
    });

    console.log(formatSearchResults(result));

} catch (error) {
    console.error("\n===== PRODUCT DISCOVERY ERROR =====");
    console.error(error.message);

    process.exitCode = 1;
}
