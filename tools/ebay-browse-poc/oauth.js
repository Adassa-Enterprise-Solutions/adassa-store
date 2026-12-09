import dotenv from "dotenv";
import { homedir } from "node:os";
import { join } from "node:path";

const credentialsPath = join(
    homedir(),
    ".config",
    "adassa-store",
    "ebay-browse-poc",
    ".env"
);

const TOKEN_URL =
    "https://api.ebay.com/identity/v1/oauth2/token";

const SCOPE =
    "https://api.ebay.com/oauth/api_scope";

function loadCredentials() {
    const config = dotenv.config({ path: credentialsPath });

    if (config.error) {
        throw new Error(
            "Unable to load the private eBay credentials file."
        );
    }

    const {
        EBAY_CLIENT_ID,
        EBAY_CLIENT_SECRET
    } = process.env;

    if (!EBAY_CLIENT_ID || !EBAY_CLIENT_SECRET) {
        throw new Error(
            "EBAY_CLIENT_ID or EBAY_CLIENT_SECRET is missing."
        );
    }

    return {
        clientId: EBAY_CLIENT_ID,
        clientSecret: EBAY_CLIENT_SECRET
    };
}

export async function getApplicationAccessToken() {
    const { clientId, clientSecret } = loadCredentials();

    const credentials = Buffer
        .from(`${clientId}:${clientSecret}`)
        .toString("base64");

    const body = new URLSearchParams({
        grant_type: "client_credentials",
        scope: SCOPE
    });

    const response = await fetch(TOKEN_URL, {
        method: "POST",
        headers: {
            Authorization: `Basic ${credentials}`,
            "Content-Type": "application/x-www-form-urlencoded"
        },
        body,
        signal: AbortSignal.timeout(15000)
    });

    const result = await response.json().catch(() => null);

    if (!response.ok) {
        const errorDescription =
            result?.error_description ??
            result?.errors?.[0]?.message ??
            "No error description supplied.";

        throw new Error(
            `eBay OAuth failed (HTTP ${response.status}): ${errorDescription}`
        );
    }

    if (
        typeof result?.access_token !== "string" ||
        !result.access_token.trim() ||
        !Number.isFinite(result?.expires_in) ||
        result.expires_in <= 0
    ) {
        throw new Error(
            "eBay returned an incomplete OAuth response."
        );
    }

    return {
        accessToken: result.access_token,
        tokenType: result.token_type,
        expiresIn: result.expires_in
    };
}