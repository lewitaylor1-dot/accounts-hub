// HubAIO: stop Amazon's "Sign in with a passkey" (Windows Security QR code) box.
// Amazon's sign-in pages ask the browser for a passkey even when the account has none.
// This answers that request exactly as if you had pressed Cancel, so Amazon goes
// straight to the password box. Passkey autofill (no pop-up) and creating passkeys are left alone.
(() => {
  const c = navigator.credentials;
  if (!c || !c.get || c.get.__hubaio) return;
  const orig = c.get.bind(c);
  const get = function (opts) {
    if (opts && opts.publicKey && opts.mediation !== 'conditional') {
      return Promise.reject(new DOMException('The operation either timed out or was not allowed.', 'NotAllowedError'));
    }
    return orig(opts);
  };
  get.__hubaio = true;
  try { Object.defineProperty(c, 'get', { value: get, configurable: true, writable: true }); } catch (e) { }
})();
