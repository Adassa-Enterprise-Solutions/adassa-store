
const DEFAULT_PROVIDER = "ebay";
const DEFAULT_QUERY = "wireless mouse";

export function parseArguments(args) {
    if (!Array.isArray(args) ||
            !args.every(argument => typeof argument === "string")) {
        throw new Error("Command-line arguments must be an array of strings.");
    }

    let provider = DEFAULT_PROVIDER;
    let providerSpecified = false;
    let positionalOnly = false;

    const queryParts = [];

    for (let index = 0; index < args.length; index++) {
        const argument = args[index];

        if (!positionalOnly && argument === "--") {
            positionalOnly = true;
            continue;
        }

        if (!positionalOnly && argument === "--provider") {
            if (providerSpecified) {
                throw new Error("The --provider option may only be specified once.");
            }

            const value = args[index + 1];

            if (!value || value.startsWith("-")) {
                throw new Error("The --provider option requires a provider identifier.");
            }

            provider = value.trim();

            if (!provider) {
                throw new Error("The --provider option requires a provider identifier.");
            }

            providerSpecified = true;
            index++;
            continue;
        }

        if (!positionalOnly && argument.startsWith("--provider=")) {
            if (providerSpecified) {
                throw new Error("The --provider option may only be specified once.");
            }

            provider = argument.slice("--provider=".length).trim();

            if (!provider) {
                throw new Error("The --provider option requires a provider identifier.");
            }

            providerSpecified = true;
            continue;
        }

        if (!positionalOnly && argument.startsWith("-")) {
            throw new Error(`Unknown command-line option: ${argument}`);
        }

        queryParts.push(argument);
    }

    const query = queryParts.join(" ").trim() || DEFAULT_QUERY;

    return {
        provider,
        query
    };
}
