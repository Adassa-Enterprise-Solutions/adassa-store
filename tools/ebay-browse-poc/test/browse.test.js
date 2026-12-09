import { after, test } from "node:test";
import assert from "node:assert/strict";
import { getItem, searchItems } from "../browse.js";

const originalCampaignId = process.env.EBAY_CAMPAIGN_ID;

after(() => {
    if (originalCampaignId === undefined) {
        delete process.env.EBAY_CAMPAIGN_ID;
    } else {
        process.env.EBAY_CAMPAIGN_ID = originalCampaignId;
    }
});

function configureCampaign() {
    process.env.EBAY_CAMPAIGN_ID = "test-campaign";
}

function createDependencies( {
token = { accessToken: "test-access-token" },
        result = {
        total: 0,
                itemSummaries: []
        },
        status = 200,
        jsonError = false,
        fetchError = null
        } = {}) {
    let tokenCalls = 0;
    let fetchCalls = 0;
    let capturedUrl;
    let capturedOptions;

    return {
        dependencies: {
            async getAccessToken() {
                tokenCalls++;
                return token;
            },

            async fetchImpl(url, options) {
                fetchCalls++;
                capturedUrl = url;
                capturedOptions = options;

                if (fetchError) {
                    throw fetchError;
                }

                return {
                    ok: status >= 200 && status < 300,
                    status,

                    async json() {
                        if (jsonError) {
                            throw new Error("Invalid JSON");
                        }

                        return result;
                    }
                };
            }
        },

        get tokenCalls() {
            return tokenCalls;
        },

        get fetchCalls() {
            return fetchCalls;
        },

        get capturedUrl() {
            return capturedUrl;
        },

        get capturedOptions() {
            return capturedOptions;
        }
    };
}

test("searches eBay using the expected request parameters", async () => {
    configureCampaign();

    const mock = createDependencies();

    const result = await searchItems(
            "  fresh fish  ",
            5,
            "EBAY_US",
            mock.dependencies
            );

    assert.equal(result.total, 0);

    assert.equal(
            mock.capturedUrl.searchParams.get("q"),
            "fresh fish"
            );

    assert.equal(
            mock.capturedUrl.searchParams.get("limit"),
            "5"
            );

    assert.equal(
            mock.capturedOptions.headers.Authorization,
            "Bearer test-access-token"
            );

    assert.equal(
            mock.capturedOptions.headers["X-EBAY-C-MARKETPLACE-ID"],
            "EBAY_US"
            );

    assert.equal(
            mock.capturedOptions.headers["X-EBAY-C-ENDUSERCTX"],
            "affiliateCampaignId=test-campaign"
            );

    assert.equal(mock.tokenCalls, 1);
    assert.equal(mock.fetchCalls, 1);
});

test("uses default limit and marketplace", async () => {
    configureCampaign();

    const mock = createDependencies();

    await searchItems(
            "fresh fish",
            undefined,
            "EBAY_US",
            mock.dependencies
            );

    assert.equal(
            mock.capturedUrl.searchParams.get("limit"),
            "5"
            );

    assert.equal(
            mock.capturedOptions.headers["X-EBAY-C-MARKETPLACE-ID"],
            "EBAY_US"
            );
});

test("rejects a missing campaign ID before requesting a token", async () => {
    delete process.env.EBAY_CAMPAIGN_ID;

    const mock = createDependencies();

    await assert.rejects(
            searchItems("fish", 5, "EBAY_US", mock.dependencies),
            /EBAY_CAMPAIGN_ID is missing/
            );

    assert.equal(mock.tokenCalls, 0);
    assert.equal(mock.fetchCalls, 0);

    configureCampaign();
});

test("rejects an empty search query", async () => {
    configureCampaign();

    const mock = createDependencies();

    await assert.rejects(
            searchItems("   ", 5, "EBAY_US", mock.dependencies),
            /keyword is required/
            );

    assert.equal(mock.tokenCalls, 0);
});

test("rejects a non-string search query", async () => {
    configureCampaign();

    const mock = createDependencies();

    await assert.rejects(
            searchItems(null, 5, "EBAY_US", mock.dependencies),
            /keyword is required/
            );
});

test("rejects a search query longer than 100 characters", async () => {
    configureCampaign();

    const mock = createDependencies();

    await assert.rejects(
            searchItems("x".repeat(101), 5, "EBAY_US", mock.dependencies),
            /must not exceed 100 characters/
            );
});

test("accepts a trimmed query of exactly 100 characters", async () => {
    configureCampaign();

    const mock = createDependencies();

    await searchItems(
            `  ${"x".repeat(100)}  `,
            5,
            "EBAY_US",
            mock.dependencies
            );

    assert.equal(
            mock.capturedUrl.searchParams.get("q").length,
            100
            );
});

test("rejects invalid search limits", async () => {
    configureCampaign();

    for (const limit of [0, -1, 1.5, 51, "5", null]) {
        const mock = createDependencies();
        await assert.rejects(
                searchItems("fish", limit, "EBAY_US", mock.dependencies),
                /limit must be an integer/
                );

        assert.equal(mock.tokenCalls, 0);
    }
});

test("accepts the maximum search limit", async () => {
    configureCampaign();

    const mock = createDependencies();

    await searchItems(
            "fish",
            50,
            "EBAY_US",
            mock.dependencies
            );

    assert.equal(
            mock.capturedUrl.searchParams.get("limit"),
            "50"
            );
});

test("rejects invalid marketplace identifiers", async () => {
    configureCampaign();

    for (const marketplace of ["", " ", " EBAY_US ", null, 123]) {
        const mock = createDependencies();
        await assert.rejects(
                searchItems("fish", 5, marketplace, mock.dependencies),
                /Invalid eBay marketplace ID/
                );

        assert.equal(mock.tokenCalls, 0);
    }
});

test("rejects an invalid fetch implementation", async () => {
    configureCampaign();

    await assert.rejects(
            searchItems("fish", 5, "EBAY_US", {
                fetchImpl: null,
                getAccessToken: async () => ({
                        accessToken: "token"
                    })
            }),
            /valid fetch implementation/
            );
});

test("rejects an invalid token provider", async () => {
    configureCampaign();

    await assert.rejects(
            searchItems("fish", 5, "EBAY_US", {
                fetchImpl: async () => {
                },
                getAccessToken: null
            }),
            /valid access token provider/
            );
});

test("rejects an incomplete OAuth token", async () => {
    configureCampaign();

    const mock = createDependencies({
        token: {accessToken: " "}
    });

    await assert.rejects(
            searchItems("fish", 5, "EBAY_US", mock.dependencies),
            /invalid access token/
            );

    assert.equal(mock.fetchCalls, 0);
});

test("propagates OAuth failures without making a Browse request", async () => {
    configureCampaign();

    const mock = createDependencies();

    mock.dependencies.getAccessToken = async () => {
        throw new Error("OAuth unavailable");
    };

    await assert.rejects(
            searchItems("fish", 5, "EBAY_US", mock.dependencies),
            /OAuth unavailable/
            );

    assert.equal(mock.fetchCalls, 0);
});

test("reports Browse API HTTP errors", async () => {
    configureCampaign();

    const mock = createDependencies({
        status: 400,
        result: {
            errors: [
                {message: "Invalid request"}
            ]
        }
    });

    await assert.rejects(
            searchItems("fish", 5, "EBAY_US", mock.dependencies),
            /Browse API failed \(HTTP 400\): Invalid request/
            );
});

test("handles malformed error details safely", async () => {
    configureCampaign();

    const mock = createDependencies({
        status: 500,
        result: {
            errors: "Unexpected error format"
        }
    });

    await assert.rejects(
            searchItems("fish", 5, "EBAY_US", mock.dependencies),
            /No error description supplied/
            );
});

test("rejects malformed JSON from a successful response", async () => {
    configureCampaign();

    const mock = createDependencies({
        jsonError: true
    });

    await assert.rejects(
            searchItems("fish", 5, "EBAY_US", mock.dependencies),
            /returned invalid JSON/
            );
});

test("rejects a null successful response", async () => {
    configureCampaign();

    const mock = createDependencies({
        result: null
    });

    await assert.rejects(
            searchItems("fish", 5, "EBAY_US", mock.dependencies),
            /invalid response/
            );
});

test("rejects an array as the successful response", async () => {
    configureCampaign();

    const mock = createDependencies({
        result: []
    });

    await assert.rejects(
            searchItems("fish", 5, "EBAY_US", mock.dependencies),
            /invalid response/
            );
});

test("rejects a non-array itemSummaries field", async () => {
    configureCampaign();

    const mock = createDependencies({
        result: {
            total: 1,
            itemSummaries: {}
        }
    });

    await assert.rejects(
            searchItems("fish", 5, "EBAY_US", mock.dependencies),
            /invalid itemSummaries/
            );
});

test("rejects an invalid total", async () => {
    configureCampaign();

    for (const total of [-1, 1.5, "5", null]) {
        const mock = createDependencies({
            result: {
                total,
                itemSummaries: []
            }
        });
        await assert.rejects(
                searchItems("fish", 5, "EBAY_US", mock.dependencies),
                /invalid total/
                );
    }
});

test("rejects a total smaller than the returned item count", async () => {
    configureCampaign();

    const mock = createDependencies({
        result: {
            total: 1,
            itemSummaries: [{}, {}]
        }
    });

    await assert.rejects(
            searchItems("fish", 5, "EBAY_US", mock.dependencies),
            /invalid total/
            );
});

test("accepts a response without itemSummaries", async () => {
    configureCampaign();

    const mock = createDependencies({
        result: {
            total: 0
        }
    });

    const result = await searchItems(
            "fish",
            5,
            "EBAY_US",
            mock.dependencies
            );

    assert.equal(result.total, 0);
});

test("accepts an empty search result", async () => {
    configureCampaign();

    const mock = createDependencies({
        result: {
            total: 0,
            itemSummaries: []
        }
    });

    const result = await searchItems(
            "fish",
            5,
            "EBAY_US",
            mock.dependencies
            );

    assert.deepEqual(result.itemSummaries, []);
});

test("propagates network failures", async () => {
    configureCampaign();

    const mock = createDependencies({
        fetchError: new Error("Network unavailable")
    });

    await assert.rejects(
            searchItems("fish", 5, "EBAY_US", mock.dependencies),
            /Network unavailable/
            );
});

test("uses a request timeout signal", async () => {
    configureCampaign();

    const mock = createDependencies();

    await searchItems(
            "fish",
            5,
            "EBAY_US",
            mock.dependencies
            );

    assert.ok(mock.capturedOptions.signal instanceof AbortSignal);
});


test("retrieves an eBay item with PRODUCT fieldgroup", async () => {
    configureCampaign();

    const mock = createDependencies({
        result: {
            itemId: "v1|123456789|0",
            title: "Wireless Mouse",
            product: {
                title: "Wireless Mouse",
                aspects: {
                    Brand: ["Example Brand"]
                }
            }
        }
    });

    const result = await getItem(
            "v1|123456789|0",
            "EBAY_US",
            mock.dependencies
            );

    assert.equal(result.itemId, "v1|123456789|0");
    assert.equal(
            result.product.aspects.Brand[0],
            "Example Brand"
            );

    assert.equal(
            mock.capturedUrl.pathname,
            "/buy/browse/v1/item/v1%7C123456789%7C0"
            );

    assert.equal(
            mock.capturedUrl.searchParams.get("fieldgroups"),
            "PRODUCT"
            );

    assert.equal(
            mock.capturedOptions.headers.Authorization,
            "Bearer test-access-token"
            );

    assert.equal(
            mock.capturedOptions.headers["X-EBAY-C-MARKETPLACE-ID"],
            "EBAY_US"
            );

    assert.equal(
            mock.capturedOptions.headers["X-EBAY-C-ENDUSERCTX"],
            "affiliateCampaignId=test-campaign"
            );

    assert.equal(mock.tokenCalls, 1);
    assert.equal(mock.fetchCalls, 1);
});

test("uses the default marketplace when retrieving an item", async () => {
    configureCampaign();

    const mock = createDependencies();

    await getItem(
            "v1|123456789|0",
            undefined,
            mock.dependencies
            );

    assert.equal(
            mock.capturedOptions.headers["X-EBAY-C-MARKETPLACE-ID"],
            "EBAY_US"
            );
});

test("rejects missing or invalid item IDs", async () => {
    configureCampaign();

    for (const itemId of [undefined, null, "", "   ", 123]) {
        const mock = createDependencies();
        await assert.rejects(
                getItem(itemId, "EBAY_US", mock.dependencies),
                /valid eBay item ID/
                );

        assert.equal(mock.tokenCalls, 0);
        assert.equal(mock.fetchCalls, 0);
    }
});

test("trims an eBay item ID before requesting it", async () => {
    configureCampaign();

    const mock = createDependencies();

    await getItem(
            "  v1|123456789|0  ",
            "EBAY_US",
            mock.dependencies
            );

    assert.equal(
            mock.capturedUrl.pathname,
            "/buy/browse/v1/item/v1%7C123456789%7C0"
            );
});

test("rejects an invalid marketplace when retrieving an item", async () => {
    configureCampaign();

    for (const marketplace of ["", " ", " EBAY_US ", null, 123]) {
        const mock = createDependencies();
        await assert.rejects(
                getItem(
                        "v1|123456789|0",
                        marketplace,
                        mock.dependencies
                        ),
                /Invalid eBay marketplace ID/
                );

        assert.equal(mock.tokenCalls, 0);
    }
});

test("rejects a missing campaign ID when retrieving an item", async () => {
    delete process.env.EBAY_CAMPAIGN_ID;

    const mock = createDependencies();

    await assert.rejects(
            getItem(
                    "v1|123456789|0",
                    "EBAY_US",
                    mock.dependencies
                    ),
            /EBAY_CAMPAIGN_ID is missing/
            );

    assert.equal(mock.tokenCalls, 0);
    assert.equal(mock.fetchCalls, 0);

    configureCampaign();
});

test("reports HTTP errors when retrieving an item", async () => {
    configureCampaign();

    const mock = createDependencies({
        status: 404,
        result: {
            errors: [
                {message: "Item not found"}
            ]
        }
    });

    await assert.rejects(
            getItem(
                    "v1|123456789|0",
                    "EBAY_US",
                    mock.dependencies
                    ),
            /Browse API failed \(HTTP 404\): Item not found/
            );
});

test("rejects malformed JSON when retrieving an item", async () => {
    configureCampaign();

    const mock = createDependencies({
        jsonError: true
    });

    await assert.rejects(
            getItem(
                    "v1|123456789|0",
                    "EBAY_US",
                    mock.dependencies
                    ),
            /returned invalid JSON/
            );
});

test("rejects an invalid item response", async () => {
    configureCampaign();

    for (const result of [null, []]) {
        const mock = createDependencies({result});
        await assert.rejects(
                getItem(
                        "v1|123456789|0",
                        "EBAY_US",
                        mock.dependencies
                        ),
                /invalid response/
                );
    }
});

test("propagates network failures when retrieving an item", async () => {
    configureCampaign();

    const mock = createDependencies({
        fetchError: new Error("Network unavailable")
    });

    await assert.rejects(
            getItem(
                    "v1|123456789|0",
                    "EBAY_US",
                    mock.dependencies
                    ),
            /Network unavailable/
            );
});

test("uses a request timeout when retrieving an item", async () => {
    configureCampaign();

    const mock = createDependencies();

    await getItem(
            "v1|123456789|0",
            "EBAY_US",
            mock.dependencies
            );

    assert.ok(mock.capturedOptions.signal instanceof AbortSignal);
});
