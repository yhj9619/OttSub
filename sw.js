'use strict';

var CACHE_NAME = 'ottsub-pwa-v137';
var APP_SHELL = [
  './study.html',
  './settings.html',
  './manifest.webmanifest',
  './assets/dark-mode.css',
  './assets/dark-mode.js',
  './assets/stt-shadowing.js',
  './assets/tts.js',
  './assets/auth-core.js',
  './assets/study.css',
  './assets/study.js',
  './assets/study-cards.js',
  './assets/chat-core.js',
  './assets/chat-practice-ui.js',
  './assets/chat-voice.js',
  './assets/gemini-connect.js',
  './assets/study-chat.js',
  './assets/quiz-sfx.js',
  './assets/study-lab.js',
  './assets/ranking-ui.js',
  './assets/settings.js',
  './assets/icon.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icons/vocab.png',
  './assets/icons/sentences.png',
  './assets/icons/cards.png',
  './assets/icons/quiz.png',
  './assets/icons/stats.png',
  './assets/icons/rank.png',
  './assets/icons/settings.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(APP_SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) {
          return caches.delete(k);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (!req || req.method !== 'GET') return;

  // Never intercept authenticated or cross-origin requests (Supabase, external links)
  if (req.headers && req.headers.get('Authorization')) return;

  var url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Never cache OAuth callback URLs
  if (url.search && /[?&](code|access_token|error)=/i.test(url.search)) return;

  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(req, copy).catch(function () {});
        });
      }
      return res;
    }).catch(function () {
      // 오프라인: ?v= 쿼리가 달라도 APP_SHELL 사본으로 대체
      return caches.match(req).then(function (hit) {
        return hit || caches.match(req, { ignoreSearch: true });
      });
    })
  );
});
