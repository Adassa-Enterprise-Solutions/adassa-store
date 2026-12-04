import { getApplicationAccessToken } from "./oauth.js";

const API_URL =
  "https://api.ebay.com/buy/browse/v1/item_summary/search";

export async function searchItems(
  query,
  limit = 5,
  marketplaceId = process.env.EBAY_MARKETPLACE_ID || "EBAY_US"
) {
  const campaignId = process.env.EBAY_CAMPAIGN_ID;

  if (!campaignId) {
    throw new Error("EBAY_CAMPAIGN_ID is missing.");
  }

  if (typeof query !== "string" || !query.trim()) {
    throw new Error("A product search keyword is required.");
  }

  if (query.length > 100) {
    throw new Error("Search query must not exceed 100 characters.");
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new Error("Search limit must be an integer between 1 and 50.");
  }

  const { accessToken } = await getApplicationAccessToken();

  const url = new URL(API_URL);
  url.searchParams.set("q", query.trim());
  url.searchParams.set("limit", String(limit));

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "X-EBAY-C-ENDUSERCTX":
        `affiliateCampaignId=${campaignId}`,
      "X-EBAY-C-MARKETPLACE-ID": marketplaceId,
      Accept: "application/json"
    },
    signal: AbortSignal.timeout(20000)
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      result?.errors?.map(error => error.message).join("; ") ||
      "No error description supplied.";

    throw new Error(
      `Browse API failed (HTTP ${response.status}): ${message}`
    );
  }

  return result;
}
