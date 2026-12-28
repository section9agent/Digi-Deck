// The browser identity the app's web lookups use. It names the Chromium this copy of Electron really is (and the system it runs
// on): sites behind a "Verify you are human" check compare the User-Agent with what the browser itself reports (client hints,
// its behaviour), and a mismatch - an older Chrome version, say - makes the check fail again after it has been ticked.
function browserUA() {
  const v = String(process.versions.chrome || '138.0.0.0').split('.')[0];
  const os = { win32: 'Windows NT 10.0; Win64; x64', darwin: 'Macintosh; Intel Mac OS X 10_15_7', linux: 'X11; Linux x86_64' }[process.platform] || 'Windows NT 10.0; Win64; x64';
  return `Mozilla/5.0 (${os}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v}.0.0.0 Safari/537.36`;
}
const UA = browserUA();
// a web session (partition) that every page, picture and check in it sees with that same identity
const done = new Set();
function session(partition) {
  const { session: S } = require('electron'); const s = S.fromPartition(partition);
  if (!done.has(partition)) { done.add(partition); try { s.setUserAgent(UA, 'en-US,en'); } catch {} }
  return s;
}
// The page a request says it came from (its Referer), as a browser would put it: the whole address to the same site, only the site
// itself to another one, nothing from a secure page to an insecure address. The browser engine cancels a request that says more
// than that (net::ERR_BLOCKED_BY_CLIENT), so a file kept on a site's other server could never be fetched.
function refererFor(url, page) {
  try {
    const to = new URL(url), from = new URL(page); if (!/^https?:$/.test(from.protocol)) return undefined;
    if (from.origin === to.origin) return from.href.split('#')[0];
    return from.protocol === 'https:' && to.protocol !== 'https:' ? undefined : from.origin + '/';
  } catch { return undefined; }
}
module.exports = { UA, browserUA, session, refererFor };
