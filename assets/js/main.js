
/**
 * ADASSA STORE
 * Public eBay Product Search
 *
 * Search requests are sent to the existing Cloud Run endpoint.
 * eBay credentials and API requests remain server-side.
 *
 * Firebase integration:
 * - Authentication state monitoring
 * - Search history for verified users
 * - Automatic restoration of the most recent search
 */

import { auth } from "./firebase/firebase.js";

import {
onAuthStateChanged
        } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
getLatestSearch,
        saveSearch
        } from "./firebase/search-history.js";


const IS_LOCAL_DEVELOPMENT = [
    "localhost",
    "127.0.0.1"
].includes(window.location.hostname);

const SEARCH_ENDPOINT = IS_LOCAL_DEVELOPMENT
    ? "http://127.0.0.1:5001/adassa-store-dfdd1/us-east1/searchProducts"
    : "https://searchproducts-57lo6o5n5q-ue.a.run.app";

const SEARCH_LIMIT = 12;

const searchForm = document.getElementById("productSearchForm");
const searchInput = document.getElementById("productSearchInput");
const searchContainer = document.getElementById("recentProductSearch");
const searchStatus = document.getElementById("productSearchStatus");
const searchResults = document.getElementById("productSearchResults");


// Firebase authentication state.

let authenticatedUser = null;
let restoredForUid = null;

let resolveAuthReady;

const authReady = new Promise(resolve => {
    resolveAuthReady = resolve;
});


function setSearchStatus(message, state = "info") {
    if (!searchStatus) {
        return;
    }

    searchStatus.textContent = message;
    searchStatus.dataset.state = state;
}


function setLoading(isLoading) {
    if (searchContainer) {
        searchContainer.setAttribute(
                "aria-busy",
                String(isLoading)
                );
    }

    if (searchInput) {
        searchInput.disabled = isLoading;
    }
}


function clearSearchResults() {
    if (searchResults) {
        searchResults.replaceChildren();
    }
}


function createTextElement(tag, className, value) {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    element.textContent = value ?? "";

    return element;
}


/**
 * Accepts only valid HTTPS URLs.
 * Used for externally hosted product images.
 */
function getSafeUrl(value, requireHttps = false) {
    if (typeof value !== "string" || !value.trim()) {
        return null;
    }

    try {
        const url = new URL(value);

        const allowedProtocols = requireHttps
                ? ["https:"]
                : ["http:", "https:"];

        return allowedProtocols.includes(url.protocol)
                ? url.href
                : null;
    } catch {
        return null;
}
}


/**
 * Accepts only HTTPS purchase URLs hosted on ebay.com
 * or one of its subdomains.
 */
function getSafeEbayPurchaseUrl(value) {
    const safeUrl = getSafeUrl(value, true);

    if (!safeUrl) {
        return null;
    }

    try {
        const url = new URL(safeUrl);
        const hostname = url.hostname.toLowerCase();

        const isEbayDomain =
                hostname === "ebay.com" ||
                hostname.endsWith(".ebay.com");

        return isEbayDomain ? url.href : null;

    } catch {
        return null;
    }
}


function formatPrice(price) {
    if (
            !price ||
            typeof price.amount !== "string" ||
            typeof price.currency !== "string"
            ) {
        return "Price unavailable";
    }

    const amount = Number(price.amount);

    if (!Number.isFinite(amount)) {
        return "Price unavailable";
    }

    try {
        return new Intl.NumberFormat(undefined, {
            style: "currency",
            currency: price.currency
        }).format(amount);
    } catch {
        return `${price.amount} ${price.currency}`;
    }
}


function formatShipping(shipping) {
    if (!Array.isArray(shipping) || shipping.length === 0) {
        return null;
    }

    const firstOption = shipping[0];

    if (!firstOption || !firstOption.cost) {
        return null;
    }

    const price = formatPrice(firstOption.cost);

    return price === "Price unavailable"
            ? null
            : `Shipping: ${price}`;
}


function createProductCard(pair) {
    const product = pair?.product;
    const offer = pair?.offer;

    if (!product || !offer) {
        return null;
    }

    const card = document.createElement("article");
    card.className = "product-search-card";

    const purchaseUrl = getSafeEbayPurchaseUrl(
            offer.purchaseUrl
            );

    const imageUrl = getSafeUrl(
            product.images?.primary,
            true
            );

    if (imageUrl) {
        const imageContainer = document.createElement("div");
        imageContainer.className = "product-search-card-image";

        const image = document.createElement("img");
        image.src = imageUrl;
        image.alt = product.title || "Product image";
        image.loading = "lazy";
        image.referrerPolicy = "no-referrer";

        if (purchaseUrl) {
            const imageLink = document.createElement("a");
            imageLink.href = purchaseUrl;
            imageLink.target = "_blank";
            imageLink.rel = "noopener noreferrer sponsored";
            imageLink.setAttribute(
                    "aria-label",
                    `View ${product.title || "product"} on eBay`
                    );

            imageLink.appendChild(image);
            imageContainer.appendChild(imageLink);
        } else {
            imageContainer.appendChild(image);
        }

        card.appendChild(imageContainer);
    }

    card.appendChild(
            createTextElement(
                    "h3",
                    "product-title",
                    product.title || "Untitled product"
                    )
            );

    if (offer.provider) {
        card.appendChild(
                createTextElement(
                        "p",
                        "product-source",
                        `Marketplace: ${offer.provider}`
                        )
                );
    }

    if (product.brand) {
        card.appendChild(
                createTextElement(
                        "p",
                        "product-brand",
                        `Brand: ${product.brand}`
                        )
                );
    }

    card.appendChild(
            createTextElement(
                    "p",
                    "product-price",
                    formatPrice(offer.price)
                    )
            );

    if (offer.condition) {
        card.appendChild(
                createTextElement(
                        "p",
                        "product-condition",
                        `Condition: ${offer.condition}`
                        )
                );
    }

    if (offer.seller?.name) {
        card.appendChild(
                createTextElement(
                        "p",
                        "product-seller",
                        `Seller: ${offer.seller.name}`
                        )
                );
    }

    const shippingText = formatShipping(offer.shipping);

    if (shippingText) {
        card.appendChild(
                createTextElement(
                        "p",
                        "product-shipping",
                        shippingText
                        )
                );
    }

    if (purchaseUrl) {
        const action = document.createElement("div");
        action.className = "product-buy";

        const link = document.createElement("a");
        link.className = "btn";
        link.href = purchaseUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer sponsored";
        link.textContent = "View Product";

        action.appendChild(link);
        card.appendChild(action);
    }

    return card;
}


function displaySearchResults(data) {
    clearSearchResults();

    const products = Array.isArray(data.products)
            ? data.products
            : [];

    const cards = products
            .map(createProductCard)
            .filter(Boolean);

    if (cards.length === 0) {
        setSearchStatus(
                "No products were found. Try another search.",
                "empty"
                );
        return;
    }

    const total = Number.isInteger(data.total)
            ? data.total
            : cards.length;

    setSearchStatus(
            `${cards.length} products displayed. ${total} matching results reported by the marketplace.`,
            "success"
            );

    const fragment = document.createDocumentFragment();

    cards.forEach(card => fragment.appendChild(card));

    searchResults.appendChild(fragment);
}


/**
 * Save a completed search for a verified user.
 *
 * Authentication must be initialized before accessing
 * the user's Firestore search history.
 *
 * A history failure must never interrupt product searching.
 */
async function recordSearch(query) {
    await authReady;

    const user = authenticatedUser;

    if (!user || !user.emailVerified) {
        return;
    }

    try {
        await saveSearch(user, query);

    } catch (error) {
        console.warn(
                "ADASSA search history could not be saved:",
                error
                );
    }
}


/**
 * Search the existing eBay Cloud Run endpoint.
 *
 * saveToHistory is false when replaying a previous search.
 */
async function searchProducts(
        query,
{ saveToHistory = true } = {}
) {

    const normalizedQuery = query.trim();

    if (!normalizedQuery) {
        setSearchStatus("Enter a product name to search.");
        return;
    }

    if (normalizedQuery.length > 100) {
        setSearchStatus(
                "Search terms must not exceed 100 characters.",
                "error"
                );
        return;
    }

    if (!SEARCH_ENDPOINT) {
        clearSearchResults();

        setSearchStatus(
                "The product search service is not connected yet. Please try again after the search service has been configured.",
                "info"
                );

        return;
    }

    setLoading(true);
    clearSearchResults();

    setSearchStatus(
            `Searching for "${normalizedQuery}"...`,
            "loading"
            );

    try {
        const url = new URL(SEARCH_ENDPOINT);

        url.searchParams.set("q", normalizedQuery);
        url.searchParams.set("limit", String(SEARCH_LIMIT));

        const response = await fetch(url, {
            method: "GET",
            headers: {
                Accept: "application/json"
            },
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error(
                    `Search request failed with HTTP ${response.status}.`
                    );
        }

        const data = await response.json();

        if (
                !data ||
                typeof data !== "object" ||
                !Array.isArray(data.products)
                ) {
            throw new Error(
                    "The search service returned an invalid response."
                    );
        }

        displaySearchResults(data);

        // Save only completed user-initiated searches.
        if (saveToHistory) {
            void recordSearch(normalizedQuery);
        }

    } catch (error) {
        console.error("ADASSA product search failed:", error);

        clearSearchResults();

        setSearchStatus(
                "We could not complete your search. Please try again later.",
                "error"
                );

    } finally {
        setLoading(false);
}
}


/**
 * Handle product-search form submissions.
 */
if (searchForm && searchInput && searchContainer) {
    searchForm.addEventListener("submit", event => {

        // On pages without the search results area, allow the
        // browser to navigate to the homepage with ?q=...
        if (!searchResults) {
            return;
        }

        event.preventDefault();

        const query = searchInput.value.trim();

        if (!query) {
            searchInput.focus();
            return;
        }

        const url = new URL(window.location.href);

        url.searchParams.set("q", query);

        window.history.replaceState({}, "", url);

        searchProducts(query);
    });
}


/**
 * Detect an explicitly supplied URL search parameter.
 *
 * An explicit parameter always takes precedence over
 * saved search history, even when its value is empty.
 */
const parameters = new URLSearchParams(window.location.search);

const hasExplicitQuery = parameters.has("q");
const initialQuery = parameters.get("q");


/**
 * Execute an explicit URL search immediately.
 */
if (
        searchResults &&
        searchInput &&
        hasExplicitQuery &&
        initialQuery
        ) {

    searchInput.value = initialQuery;

    searchProducts(initialQuery);
}


/**
 * Monitor Firebase authentication state.
 *
 * Restore the latest search only when:
 * - The user is authenticated.
 * - The email address is verified.
 * - The homepage search interface is available.
 * - There is no explicit URL search parameter.
 * - The search field is still empty.
 *
 * Automatic restoration never creates another history entry.
 */
onAuthStateChanged(
        auth,
        async user => {
            authenticatedUser = user;

            // Resolve the initial authentication check.
            resolveAuthReady(user);

            if (!user) {
                restoredForUid = null;
                return;
            }

            if (
                    !searchResults ||
                    !searchInput ||
                    hasExplicitQuery ||
                    !user.emailVerified ||
                    restoredForUid === user.uid
                    ) {
                return;
            }

            // Prevent repeated restoration for the same session.
            restoredForUid = user.uid;

            try {
                const latestSearch = await getLatestSearch(user);

                // Recheck the authentication state before restoring.
                if (
                        !latestSearch ||
                        !authenticatedUser ||
                        authenticatedUser.uid !== user.uid ||
                        !authenticatedUser.emailVerified ||
                        searchInput.value.trim()
                        ) {
                    return;
                }

                searchInput.value = latestSearch;

                setSearchStatus(
                        "Restoring your most recent search...",
                        "loading"
                        );

                await searchProducts(
                        latestSearch,
                        {saveToHistory: false}
                );

            } catch (error) {
                console.warn(
                        "ADASSA search history could not be restored:",
                        error
                        );
            }
        },
        error => {
            console.error(
                    "ADASSA authentication state could not be determined:",
                    error
                    );

            // Allow normal public product searches even if
            // Firebase authentication initialization fails.
            resolveAuthReady(null);
        }
);
