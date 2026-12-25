// The page of a board, made ready for its closed frame
import { expect, test } from 'vitest'
import { live, withFiles } from '../../src/instruments/live'
import { ownWifi, servesPages } from '../../src/instruments/tabs'

test('a page asks where it is, and goes somewhere else', () => {
  expect(live('var ws = new WebSocket("ws://" + window.location.hostname + ":81/"); location.href = "/a"; x = document.location.host', '/')).toBe('var ws = new WebSocket("ws://" + bzPage.hostname + ":81/"); bzPage.href= "/a"; x = bzPage.host')
  expect(live('var location = 3; my.location.host; mylocation.host', '/')).toBe('var location = 3; my.location.host; mylocation.host')
})
test('style and script from files of the board come into the page', async () => {
  const asked: string[] = [], get = async (p: string) => { asked.push(p); return p === '/gone.js' ? null : p.endsWith('css') ? 'b{}</style>' : 'f("</script>")' }
  const out = await withFiles('<link rel="icon" href="data:,"><link rel=stylesheet href=style.css><p><script src="/a.js"></script><script src="gone.js"></script><script src="https://x.org/y.js"></script><script>1</script>', '/', get)
  expect(asked).toEqual(['/style.css', '/a.js', '/gone.js'])
  expect(out).toBe('<link rel="icon" href="data:,"><style>b{}<\\/style></style><p><script>f("<\\/script>")</script><script src="gone.js"></script><script src="https://x.org/y.js"></script><script>1</script>')
  asked.length = 0; await withFiles('<script src="b.js"></script>', '/sub/page.html?x=/1', get); expect(asked).toEqual(['/sub/b.js'])
})
test('which code serves pages, and on which Wi-Fi', () => {
  expect(servesPages('AsyncWebServer server(80);')).toBe(true); expect(servesPages('WiFiManager wm;')).toBe(true); expect(servesPages('int WebServer;')).toBe(false)
  expect(ownWifi('WiFi.softAP("a");')).toBe(true); expect(ownWifi('WiFi.softAP("a"); WiFi.begin("b");')).toBe(false)
})
