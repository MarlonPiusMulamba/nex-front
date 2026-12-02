// Legacy entry point kept for browsers/PWAs that still have this script registered.
// ONE service worker (sw.js) now owns push display, notification clicks and caching,
// so the two scripts no longer fight over the '/' scope and notices are never shown twice.
importScripts('/sw.js');
