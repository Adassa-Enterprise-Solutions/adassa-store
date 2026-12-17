---
layout: null
---

const ASSET_VERSION = '{{ site.asset_version }}';
const CACHE = `as-cache-${ASSET_VERSION}`;

const FILES_TO_CACHE = [
    '/',
    '/index.html',
    '/manifest.json',

    `/assets/css/global.css?v=${ASSET_VERSION}`,
    `/assets/css/utility.css?v=${ASSET_VERSION}`,
    `/assets/css/style.css?v=${ASSET_VERSION}`,
    `/assets/css/responsive.css?v=${ASSET_VERSION}`,

    `/assets/js/main.js?v=${ASSET_VERSION}`,
    '/assets/js/lunr.js',

    '/assets/media/logo.png',
    '/assets/media/logo.svg',

    '/assets/media/icons/icon-192.png',
    '/assets/media/icons/icon-512.png',
    '/assets/media/icons/icon-192-maskable.png',
    '/assets/media/icons/icon-512-maskable.png'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE)
            .then(cache => cache.addAll(FILES_TO_CACHE))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys
                    .filter(key =>
                        key.startsWith('as-cache-') &&
                        key !== CACHE
                    )
                    .map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const request = event.request;

    const url = new URL(request.url);

    if (
        request.method !== 'GET' ||
        url.origin !== self.location.origin
    ) {
        return;
    }

    // Account and authentication resources must never be cached.
    if (
        url.pathname === '/account' ||
        url.pathname.startsWith('/account/') ||
        url.pathname.startsWith('/assets/js/firebase/') ||
        url.pathname.startsWith('/assets/css/account.css')
    ) {
        return;
    }

    event.respondWith(
        (async () => {
            try {
                const freshRequest = new Request(request, {
                    cache: 'no-cache'
                });

                const response = await fetch(freshRequest);

                if (response.ok) {
                    const cache = await caches.open(CACHE);
                    await cache.put(request, response.clone());
                }

                return response;
            } catch (error) {
                const cachedResponse = await caches.match(request);

                if (cachedResponse) {
                    return cachedResponse;
                }

                if (request.mode === 'navigate') {
                    if (
                        url.pathname === '/account' ||
                        url.pathname.startsWith('/account/')
                    ) {
                        return new Response(
                            'Account access requires an online connection.',
                            {
                                status: 503,
                                headers: {
                                    'Content-Type': 'text/plain; charset=utf-8',
                                    'Cache-Control': 'no-store'
                                }
                            }
                        );
                    }

                    return await caches.match('/index.html') ||
                        await caches.match('/');
                }

                throw error;
            }
        })()
    );
});
