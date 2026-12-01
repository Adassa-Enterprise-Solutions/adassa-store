const { onRequest } = require("firebase-functions/v2/https");

const ALLOWED_ORIGINS = [
  "https://store.adassa.com.jm",
  "http://localhost:4000",
  "http://127.0.0.1:4000"
];

/**
 * Public diagnostic endpoint.
 *
 * This endpoint deliberately exposes no configuration, credentials,
 * project metadata, or third-party API details.
 *
 * CORS is restricted to the production storefront and local Jekyll
 * development origins. CORS is not an authentication mechanism.
 */
exports.health = onRequest(
  {
    region: "us-east1",
    cors: ALLOWED_ORIGINS,
    maxInstances: 5
  },
  (req, res) => {
    res.set("Cache-Control", "no-store");

    if (req.method !== "GET") {
      res.set("Allow", "GET");
      return res.status(405).json({
        error: "method-not-allowed"
      });
    }

    return res.status(200).json({
      service: "adassa-store-api",
      status: "ok"
    });
  }
);
