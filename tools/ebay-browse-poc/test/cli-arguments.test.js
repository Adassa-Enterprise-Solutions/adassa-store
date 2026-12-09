
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
parseArguments
        } from "../cli/parse-arguments.js";


describe("CLI argument parser", () => {
    it("uses the default provider and query when no arguments are supplied", () => {
        assert.deepEqual(parseArguments([]), {
            provider: "ebay",
            query: "wireless mouse"
        });
    });

    it("accepts a positional search query", () => {
        assert.deepEqual(
                parseArguments(["wireless", "mouse"]),
                {
                    provider: "ebay",
                    query: "wireless mouse"
                }
        );
    });

    it("accepts an explicit provider before the query", () => {
        assert.deepEqual(
                parseArguments([
                    "--provider",
                    "ebay",
                    "wireless",
                    "mouse"
                ]),
                {
                    provider: "ebay",
                    query: "wireless mouse"
                }
        );
    });

    it("accepts an explicit provider after the query", () => {
        assert.deepEqual(
                parseArguments([
                    "wireless",
                    "mouse",
                    "--provider",
                    "ebay"
                ]),
                {
                    provider: "ebay",
                    query: "wireless mouse"
                }
        );
    });

    it("accepts the equals form of the provider option", () => {
        assert.deepEqual(
                parseArguments([
                    "wireless mouse",
                    "--provider=ebay"
                ]),
                {
                    provider: "ebay",
                    query: "wireless mouse"
                }
        );
    });

    it("trims whitespace around the provider identifier", () => {
        assert.deepEqual(
                parseArguments([
                    "--provider",
                    " ebay ",
                    "wireless mouse"
                ]),
                {
                    provider: "ebay",
                    query: "wireless mouse"
                }
        );
    });

    it("uses the default query when only a provider is supplied", () => {
        assert.deepEqual(
                parseArguments(["--provider", "ebay"]),
                {
                    provider: "ebay",
                    query: "wireless mouse"
                }
        );
    });

    it("trims whitespace around the search query", () => {
        assert.deepEqual(
                parseArguments(["  wireless", "mouse  "]),
                {
                    provider: "ebay",
                    query: "wireless mouse"
                }
        );
    });

    it("rejects a provider option without a value", () => {
        assert.throws(
                () => parseArguments(["--provider"]),
                /requires a provider identifier/
                );
    });

    it("rejects an empty equals-form provider", () => {
        assert.throws(
                () => parseArguments(["--provider="]),
                /requires a provider identifier/
                );
    });

    it("rejects duplicate provider options", () => {
        assert.throws(
                () => parseArguments([
                "--provider",
                "ebay",
                "--provider=ebay"
            ]),
                /may only be specified once/
                );
    });

    it("rejects unknown command-line options", () => {
        assert.throws(
                () => parseArguments(["wireless mouse", "--limit", "10"]),
                /Unknown command-line option: --limit/
                );
    });

    it("allows option-like query text after the -- separator", () => {
        assert.deepEqual(
                parseArguments([
                    "--provider",
                    "ebay",
                    "--",
                    "--special-query"
                ]),
                {
                    provider: "ebay",
                    query: "--special-query"
                }
        );
    });

    it("rejects a non-array argument collection", () => {
        assert.throws(
                () => parseArguments("wireless mouse"),
                /array of strings/
                );
    });

    it("rejects non-string arguments", () => {
        assert.throws(
                () => parseArguments(["wireless", 123]),
                /array of strings/
                );
    });
});
