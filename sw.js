'use strict';

var CACHE_NAME = 'ottsub-pwa-v174';
// 내장 사전(assets/dict/*.json, 1MB 안팎)은 따로 둬서 CACHE_NAME을 올려도 다시 받지 않게 — 사전을 바꾸면 builtin-dict.js DICT_VER(?v=)를 올림
var DICT_CACHE = 'ottsub-dict-v1';
var APP_SHELL = [
  './study.html',
  './settings.html',
  './manifest.webmanifest',
  './assets/css/dark-mode.css',
  './assets/js/dark-mode.js',
  './assets/js/stt-shadowing.js',
  './assets/js/tts.js',
  './assets/js/auth-core.js',
  './assets/css/study.css',
  './assets/js/study.js',
  './assets/js/dict-registry.js',
  './assets/js/study-cards.js',
  './assets/js/chat-core.js',
  './assets/js/chat-practice-ui.js',
  './assets/js/chat-voice.js',
  './assets/js/gemini-connect.js',
  './assets/js/study-chat.js',
  './assets/js/builtin-dict.js',
  './assets/js/zh-function-words.js',
  './assets/js/ja-function-words.js',
  './assets/js/ja-deinflect.js',
  './assets/js/es-deinflect.js',
  './assets/js/ko-deinflect.js',
  './assets/js/quiz-sfx.js',
  './assets/js/study-lab.js',
  './assets/js/ranking-ui.js',
  './assets/js/settings.js',
  './assets/js/learner-profile.js',
  './assets/js/mic-permission.js',
  './assets/js/i18n.js',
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
        keys.filter(function (k) { return k !== CACHE_NAME && k !== DICT_CACHE; }).map(function (k) {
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

  // 내장 사전: 캐시에 있으면 그대로(같은 ?v=), 없으면 받아서 넣음
  if (/\/assets\/dict\/[a-z-]+\.json$/.test(url.pathname)) {
    event.respondWith(
      caches.open(DICT_CACHE).then(function (cache) {
        return cache.match(req).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res && res.ok && res.type === 'basic') {
              // 예전 버전(?v=) 사본은 지움
              cache.keys().then(function (ks) {
                ks.forEach(function (k) { var u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) cache.delete(k); });
              });
              cache.put(req, res.clone()).catch(function () {});
            }
            return res;
          });
        });
      })
    );
    return;
  }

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
