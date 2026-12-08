/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-aeb6ecaf'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "b253a24a7a76052b65349404041b1ce1"
  }, {
    "url": "pwa-512x512.png",
    "revision": "b62c789e742a98e81d3ffe5e07e1447d"
  }, {
    "url": "pwa-192x192.png",
    "revision": "cab4f9b863923050713eacfe8d721d92"
  }, {
    "url": "index.html",
    "revision": "f7fa293531886d0bcbc3097a9e8d56e1"
  }, {
    "url": "icon.svg",
    "revision": "5cff2ec4e06180c6e3d625d2b24c824d"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "b97af3b51aeb363f3df08adb6d37e13a"
  }, {
    "url": "assets/index-DGSwz8Rr.js",
    "revision": null
  }, {
    "url": "assets/index-BM7n3VQC.css",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "b97af3b51aeb363f3df08adb6d37e13a"
  }, {
    "url": "icon.svg",
    "revision": "5cff2ec4e06180c6e3d625d2b24c824d"
  }, {
    "url": "pwa-192x192.png",
    "revision": "cab4f9b863923050713eacfe8d721d92"
  }, {
    "url": "pwa-512x512.png",
    "revision": "b62c789e742a98e81d3ffe5e07e1447d"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "b253a24a7a76052b65349404041b1ce1"
  }, {
    "url": "manifest.webmanifest",
    "revision": "c6937abf8eae4004ef2784374f69c558"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//]
  }));
  workbox.registerRoute(/^\/api\/.*/i, new workbox.NetworkOnly(), 'GET');

}));
