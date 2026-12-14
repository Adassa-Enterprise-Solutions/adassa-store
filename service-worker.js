
const CACHE = 'as-cache-v2';

const FILES_TO_CACHE = [
    '/',
    '/index.html',
    '/assets/css/font-awesome.min.css',
    '/assets/css/global.css',
    '/assets/css/responsive.css',
    '/assets/css/style.css',
    '/assets/css/utility.css',
    '/assets/js/main.js',
    '/assets/js/lunr.js',
    '/assets/manifest.json',
    '/assets/media/logo.png',
    '/assets/icons/icon-192.png',
    '/assets/icons/icon-512.png'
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
                        .filter(key => key !== CACHE)
                        .map(key => caches.delete(key))
                        ))
            .then(() => self.clients.claim())
            );
});

self.addEventListener('fetch', event => {
    const request = event.request;

    if (
            request.method !== 'GET' ||
            new URL(request.url).origin !== self.location.origin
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
                        return await caches.match('/index.html') ||
                                await caches.match('/');
                    }

                    throw error;
                }
            })()
            );
});
