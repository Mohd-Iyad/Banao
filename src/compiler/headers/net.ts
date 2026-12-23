// Web pages for the ESP boards: HTTPClient opens a page of the internet, WebServer answers to a page that somebody opens in Banao.
// The words go through a few registers of our own (src/sim/board/esp.ts). The page itself is fetched by the browser (src/sim/net.ts).
import type { EspBoard } from '../boards.ts'

const CLIENT = `#pragma once
#include <Arduino.h>
/** Only a name to hand on. Banao opens web pages with HTTPClient, not with a line of its own. */
class WiFiClient { public: void setInsecure() {} void setTimeout(long) {} void stop() {} bool connected() { return false; } };
typedef WiFiClient WiFiClientSecure;
static void bzNetPut(const String &s) { for (unsigned i = 0; i < s.length(); i++) BZ8(0xF0) = s[i]; }
static unsigned bzNetSize(volatile uint8_t &from) { unsigned a = from; return a | (unsigned)from << 8; }
static String bzNetGet(volatile uint8_t &from) { unsigned n = bzNetSize(from); String s; s.reserve(n); while (n--) s += (char)from; return s; }
`
const HTTP = (wifi: string) => `#pragma once
#include <${wifi}>
#include <WiFiClient.h>
#define HTTP_CODE_OK 200
#define HTTP_CODE_CREATED 201
#define HTTP_CODE_NOT_FOUND 404
#define HTTPC_ERROR_CONNECTION_REFUSED (-1)
#define HTTPC_ERROR_READ_TIMEOUT (-11)
class HTTPClient {
  String url, extra, body; unsigned long most;
  long ask(const char *how, const String &with) {
    body = String(); if (!url.length() || !WiFi.isConnected()) return HTTPC_ERROR_CONNECTION_REFUSED;
    bzNetPut(String(how) + "\\n" + url + "\\n" + extra + "\\n"); bzNetPut(with); BZ8(0xF1) = 1;
    unsigned long from = millis(); while (BZ8(0xF2) == 1) { if (millis() - from > most) { BZ8(0xF1) = 3; return HTTPC_ERROR_READ_TIMEOUT; } delay(5); }
    if (BZ8(0xF2) != 2) return HTTPC_ERROR_CONNECTION_REFUSED;
    int16_t code = (int16_t)bzNetSize(BZ8(0xF4)); body = bzNetGet(BZ8(0xF4)); BZ8(0xF1) = 3; return code;
  }
public:
  HTTPClient() : most(15000) {}
  bool begin(const String &to) { url = to; extra = String(); return to.startsWith("http"); } bool begin(WiFiClient &, const String &to) { return begin(to); }
  void end() { url = extra = body = String(); } void setTimeout(long ms) { most = ms; } void setConnectTimeout(long) {} void setReuse(bool) {} void setFollowRedirects(long) {}
  void addHeader(const String &name, const String &value) { extra += name + ": " + value + "\\n"; }
  long GET() { return ask("GET", String()); } long POST(const String &s) { return ask("POST", s); } long PUT(const String &s) { return ask("PUT", s); } long sendRequest(const char *how, const String &s = String()) { return ask(how, s); }
  String getString() { return body; } long getSize() { return body.length(); } bool connected() { return false; }
  static String errorToString(long code) { return code == HTTPC_ERROR_READ_TIMEOUT ? String("read Timeout") : code < 0 ? String("connection refused") : String(); }
};
`
const SERVER = (wifi: string, name: string) => `#pragma once
#include <${wifi}>
#include <WiFiClient.h>
enum HTTPMethod { HTTP_ANY, HTTP_GET, HTTP_POST, HTTP_PUT, HTTP_DELETE };
/** Answers when somebody opens a page of this board, in Instruments, Web page */
class ${name} {
  typedef void (*Do)();
  struct Way { String path; HTTPMethod how; Do run; }; Way ways[16]; uint8_t many; Do lost; bool on_, done;
  String who, path, body, extra, names[8], values[8]; uint8_t count; HTTPMethod how;
  static String plain(const String &s) {
    String r; for (unsigned i = 0; i < s.length(); i++) { char c = s[i]; if (c == '+') r += ' '; else if (c == '%' && i + 2 < s.length()) { char hex[3] = {s[i + 1], s[i + 2], 0}; r += (char)strtol(hex, 0, 16); i += 2; } else r += c; } return r;
  }
  void take(const String &all) {
    long at = 0; while (at < (long)all.length() && count < 8) { long end = all.indexOf('&', at); if (end < 0) end = all.length(); String one = all.substring(at, end); long eq = one.indexOf('=');
      if (one.length()) { names[count] = plain(eq < 0 ? one : one.substring(0, eq)); values[count++] = eq < 0 ? String() : plain(one.substring(eq + 1)); } at = end + 1; }
  }
public:
  ${name}(long = 80) : many(0), lost(0), on_(false), done(true), count(0), how(HTTP_GET) {}
  void begin() { on_ = true; } void begin(long) { begin(); } void close() { on_ = false; } void stop() { close(); }
  void on(const String &p, Do run) { on(p, HTTP_ANY, run); }
  void on(const String &p, HTTPMethod m, Do run) { if (many < 16) { ways[many].path = p; ways[many].how = m; ways[many++].run = run; } }
  void onNotFound(Do run) { lost = run; }
  void handleClient() {
    if (!on_ || !WiFi.isConnected() || !BZ8(0xF3)) return;
    String all = bzNetGet(BZ8(0xF5)); long a = all.indexOf('\\n'), b = all.indexOf('\\n', a + 1), c = all.indexOf('\\n', b + 1);
    who = all.substring(0, a); String m = all.substring(a + 1, b); path = all.substring(b + 1, c); body = all.substring(c + 1); all = String();
    how = m == "POST" ? HTTP_POST : m == "PUT" ? HTTP_PUT : m == "DELETE" ? HTTP_DELETE : HTTP_GET; count = 0; done = false; extra = String();
    long q = path.indexOf('?'); if (q >= 0) { take(path.substring(q + 1)); path = path.substring(0, q); }
    if (how != HTTP_GET && count < 8 && body.length()) { if (body[0] != '{' && body.indexOf('=') > 0) take(body); if (count < 8) { names[count] = "plain"; values[count++] = body; } }
    Do run = 0; for (uint8_t i = 0; i < many && !run; i++) if (ways[i].path == path && (ways[i].how == HTTP_ANY || ways[i].how == how)) run = ways[i].run;
    if (!run) run = lost; if (run) run(); else send(404, "text/plain", String("Not found: ") + path);
    if (!done) send(200, "text/plain", String());
  }
  void send(long code, const char *type = "text/plain", const String &text = String()) {
    if (done) return; done = true;
    bzNetPut(who + "\\n" + String(code) + "\\n" + type + "\\n" + extra + "\\n"); bzNetPut(text); BZ8(0xF1) = 2;
  }
  void send(long code, const String &type, const String &text) { send(code, type.c_str(), text); }
  void send_P(long code, const char *type, const char *text) { send(code, type, String((const __FlashStringHelper *)text)); }
  void sendHeader(const String &name, const String &value, bool = false) { extra += name + ": " + value + "\\n"; }
  String uri() { return path; } HTTPMethod method() { return how; } WiFiClient client() { return WiFiClient(); }
  bool hasArg(const String &n) { for (uint8_t i = 0; i < count; i++) if (names[i] == n) return true; return false; }
  String arg(const String &n) { for (uint8_t i = 0; i < count; i++) if (names[i] == n) return values[i]; return String(); }
  String arg(long i) { return i >= 0 && i < count ? values[i] : String(); } String argName(long i) { return i >= 0 && i < count ? names[i] : String(); } long args() { return count; }
};
`
/** Sends and hears messages (MQTT). The practice server is src/sim/mqtt.ts. Takes the same words as the PubSubClient library for real boards. */
const MQTT = (wifi: string) => `#pragma once
#include <${wifi}>
#include <WiFiClient.h>
#define MQTT_CONNECTION_LOST (-3)
#define MQTT_CONNECT_FAILED (-2)
#define MQTT_DISCONNECTED (-1)
#define MQTT_CONNECTED 0
class PubSubClient {
  typedef void (*Hear)(char *, uint8_t *, unsigned long);
  String server; Hear hear; long now; unsigned long most;
  void put(const String &s) { bzNetPut(s); BZ8(0xF1) = 4; }
public:
  PubSubClient() : hear(0), now(MQTT_DISCONNECTED), most(256) {}
  PubSubClient(WiFiClient &) : hear(0), now(MQTT_DISCONNECTED), most(256) {}
  template <class S> PubSubClient(S to, long, WiFiClient &) : server(to), hear(0), now(MQTT_DISCONNECTED), most(256) {}
  template <class S> PubSubClient(S to, long, Hear h, WiFiClient &) : server(to), hear(h), now(MQTT_DISCONNECTED), most(256) {}
  PubSubClient &setServer(const char *to, long) { server = to; return *this; }
  PubSubClient &setServer(IPAddress to, long) { server = String((long)to[0]) + "." + String((long)to[1]) + "." + String((long)to[2]) + "." + String((long)to[3]); return *this; }
  PubSubClient &setCallback(Hear h) { hear = h; return *this; } PubSubClient &setClient(WiFiClient &) { return *this; }
  PubSubClient &setKeepAlive(long) { return *this; } PubSubClient &setSocketTimeout(long) { return *this; }
  bool setBufferSize(unsigned long n) { most = n; return n > 0; } unsigned long getBufferSize() { return most; }
  bool connect(const char *) {
    if (!server.length() || !WiFi.isConnected()) { now = MQTT_CONNECT_FAILED; return false; }
    delay(40); while (BZ8(0xF6)) { bzNetGet(BZ8(0xF7)); bzNetGet(BZ8(0xF7)); } put(String("C\\n") + server); now = MQTT_CONNECTED; return true;
  }
  bool connect(const char *id, const char *, const char *) { return connect(id); }
  bool connect(const char *id, const char *, long, bool, const char *) { return connect(id); }
  bool connect(const char *id, const char *, const char *, const char *, long, bool, const char *) { return connect(id); }
  void disconnect() { if (now == MQTT_CONNECTED) put("D"); now = MQTT_DISCONNECTED; }
  bool connected() { if (now == MQTT_CONNECTED && !WiFi.isConnected()) { now = MQTT_CONNECTION_LOST; put("D"); } return now == MQTT_CONNECTED; }
  long state() { return now; }
  bool subscribe(const char *topic, long = 0) { if (!connected()) return false; put(String("S\\n") + topic); return true; }
  bool unsubscribe(const char *topic) { if (!connected()) return false; put(String("U\\n") + topic); return true; }
  bool publish(const char *topic, const char *text, bool keep = false) {
    if (!connected() || strlen(topic) + strlen(text) + 7 > most) return false;
    bzNetPut(String(keep ? "P\\n1\\n" : "P\\n0\\n") + topic + "\\n"); bzNetPut(text); BZ8(0xF1) = 4; return true;
  }
  bool publish(const char *topic, const uint8_t *text, unsigned long n, bool keep = false) { String s; while (n--) s += (char)*text++; return publish(topic, s.c_str(), keep); }
  bool loop() {
    if (!connected()) return false;
    if (BZ8(0xF6)) { String topic = bzNetGet(BZ8(0xF7)), text = bzNetGet(BZ8(0xF7)); if (hear && topic.length() + text.length() + 7 <= most) hear((char *)topic.c_str(), (uint8_t *)text.c_str(), text.length()); }
    return true;
  }
};
`
export const netHeaders = (board: EspBoard): Record<string, string> => board === 'esp32'
  ? { 'WiFiClient.h': CLIENT, 'WiFiClientSecure.h': CLIENT, 'HTTPClient.h': HTTP('WiFi.h'), 'WebServer.h': SERVER('WiFi.h', 'WebServer'), 'PubSubClient.h': MQTT('WiFi.h') }
  : { 'WiFiClient.h': CLIENT, 'WiFiClientSecure.h': CLIENT, 'ESP8266HTTPClient.h': HTTP('ESP8266WiFi.h'), 'ESP8266WebServer.h': SERVER('ESP8266WiFi.h', 'ESP8266WebServer'), 'PubSubClient.h': MQTT('ESP8266WiFi.h') }
