// The parts of the C++ library that ESP sketches use most. The compiler Banao has comes without it, so these are short versions written for Banao.
const BASE = `#pragma once
#include <Arduino.h>
namespace std {
template <class T> struct initializer_list {
  typedef const T *iterator; iterator from; size_t many;
  constexpr initializer_list(iterator a, size_t n) : from(a), many(n) {} constexpr initializer_list() : from(0), many(0) {}
  constexpr size_t size() const { return many; } constexpr iterator begin() const { return from; } constexpr iterator end() const { return from + many; }
};
template <class T> struct remove_reference { typedef T type; }; template <class T> struct remove_reference<T&> { typedef T type; }; template <class T> struct remove_reference<T&&> { typedef T type; };
template <class T> constexpr typename remove_reference<T>::type &&move(T &&x) { return static_cast<typename remove_reference<T>::type &&>(x); }
template <class T> void swap(T &a, T &b) { T t = move(a); a = move(b); b = move(t); }
template <class A, class B> struct pair { typedef A first_type; typedef B second_type; A first; B second; pair() : first(), second() {} pair(const A &a, const B &b) : first(a), second(b) {} };
template <class A, class B> pair<A, B> make_pair(A a, B b) { return pair<A, B>(a, b); }
using ::min; using ::max;
}
`

const VECTOR = `#pragma once
#include "bz_std.h"
namespace std {
template <class T> class vector {
  T *d; size_t n, room;
public:
  typedef T value_type; typedef T *iterator; typedef const T *const_iterator;
  vector() : d(0), n(0), room(0) {}
  explicit vector(size_t many) : vector() { resize(many); }
  vector(size_t many, const T &v) : vector() { assign(many, v); }
  vector(initializer_list<T> l) : vector() { reserve(l.size()); for (const T &x : l) push_back(x); }
  vector(const vector &o) : vector() { *this = o; } vector(vector &&o) : vector() { swap(o); }
  ~vector() { delete[] d; }
  vector &operator=(const vector &o) { if (this != &o) { n = 0; reserve(o.n); for (size_t i = 0; i < o.n; i++) d[i] = o.d[i]; n = o.n; } return *this; }
  vector &operator=(vector &&o) { swap(o); return *this; }
  void swap(vector &o) { std::swap(d, o.d); std::swap(n, o.n); std::swap(room, o.room); }
  void reserve(size_t want) { if (want <= room) return; T *now = new T[want]; if (!now) return; for (size_t i = 0; i < n; i++) now[i] = std::move(d[i]); delete[] d; d = now; room = want; }
  void push_back(const T &v) { T copy = v; if (n == room) reserve(room ? room * 2 : 4); if (n < room) d[n++] = std::move(copy); }
  template <class... A> void emplace_back(A... a) { push_back(T(a...)); }
  void pop_back() { if (n) d[--n] = T(); }
  void resize(size_t many, const T &v = T()) { reserve(many); while (n < many && n < room) d[n++] = v; n = many < n ? many : n; }
  void assign(size_t many, const T &v) { n = 0; resize(many, v); }
  void clear() { n = 0; } bool empty() const { return !n; } size_t size() const { return n; } size_t capacity() const { return room; }
  T &operator[](size_t i) { return d[i]; } const T &operator[](size_t i) const { return d[i]; } T &at(size_t i) { return d[i]; }
  T &front() { return d[0]; } T &back() { return d[n - 1]; } T *data() { return d; }
  iterator begin() { return d; } iterator end() { return d + n; } const_iterator begin() const { return d; } const_iterator end() const { return d + n; }
  iterator insert(iterator at, const T &v) { size_t i = at - d; T copy = v; push_back(copy); for (size_t j = n - 1; j > i; j--) d[j] = std::move(d[j - 1]); d[i] = copy; return d + i; }
  iterator erase(iterator at) { return erase(at, at + 1); }
  iterator erase(iterator a, iterator b) { iterator to = a; for (iterator p = b; p != end(); ++p, ++to) *to = std::move(*p); n = to - d; return a; }
};
}
`
const ARRAY = `#pragma once
#include "bz_std.h"
namespace std {
template <class T, size_t N> struct array {
  T d[N ? N : 1];
  constexpr size_t size() const { return N; } bool empty() const { return !N; } T &operator[](size_t i) { return d[i]; } const T &operator[](size_t i) const { return d[i]; } T &at(size_t i) { return d[i]; }
  T *begin() { return d; } T *end() { return d + N; } const T *begin() const { return d; } const T *end() const { return d + N; } T *data() { return d; } T &front() { return d[0]; } T &back() { return d[N - 1]; }
  void fill(const T &v) { for (T &x : d) x = v; }
};
}
`
const ALGORITHM = `#pragma once
#include "bz_std.h"
namespace std {
template <class T> struct BzLess { bool operator()(const T &a, const T &b) const { return a < b; } };
template <class T, class F> void bzSink(T *a, size_t i, size_t n, F less) { for (;;) { size_t k = 2 * i + 1; if (k >= n) return; if (k + 1 < n && less(a[k], a[k + 1])) k++; if (!less(a[i], a[k])) return; swap(a[i], a[k]); i = k; } }
template <class T, class F> void sort(T *a, T *b, F less) { size_t n = b - a; for (size_t i = n / 2; i-- > 0;) bzSink(a, i, n, less); for (size_t i = n; i-- > 1;) { swap(a[0], a[i]); bzSink(a, 0, i, less); } }
template <class T> void sort(T *a, T *b) { sort(a, b, BzLess<T>()); }
template <class T, class F> void stable_sort(T *a, T *b, F less) { for (T *p = a; p < b; p++) for (T *q = p; q > a && less(*q, q[-1]); q--) swap(*q, q[-1]); }
template <class I> void reverse(I a, I b) { while (a < b) swap(*a++, *--b); }
template <class I, class V> I find(I a, I b, const V &v) { while (a != b && !(*a == v)) ++a; return a; }
template <class I, class F> I find_if(I a, I b, F f) { while (a != b && !f(*a)) ++a; return a; }
template <class I, class V> size_t count(I a, I b, const V &v) { size_t n = 0; for (; a != b; ++a) if (*a == v) n++; return n; }
template <class I, class F> size_t count_if(I a, I b, F f) { size_t n = 0; for (; a != b; ++a) if (f(*a)) n++; return n; }
template <class I, class F> F for_each(I a, I b, F f) { for (; a != b; ++a) f(*a); return f; }
template <class I, class O, class F> O transform(I a, I b, O to, F f) { for (; a != b; ++a, ++to) *to = f(*a); return to; }
template <class I, class F> I remove_if(I a, I b, F f) { I to = a; for (; a != b; ++a) if (!f(*a)) *to++ = move(*a); return to; }
template <class I, class V> void fill(I a, I b, const V &v) { for (; a != b; ++a) *a = v; }
template <class I> I min_element(I a, I b) { I m = a; for (; a != b; ++a) if (*a < *m) m = a; return m; }
template <class I> I max_element(I a, I b) { I m = a; for (; a != b; ++a) if (*m < *a) m = a; return m; }
template <class I, class V> V accumulate(I a, I b, V v) { for (; a != b; ++a) v = v + *a; return v; }
}
`
const FUNCTIONAL = `#pragma once
#include "bz_std.h"
namespace std {
template <class F> class function;
template <class R, class... A> class function<R(A...)> {
  struct Any { virtual R call(A...) = 0; virtual Any *copy() = 0; virtual ~Any() {} };
  template <class F> struct One : Any { F f; One(F g) : f(g) {} R call(A... a) { return f(a...); } Any *copy() { return new One(f); } };
  Any *it;
public:
  function() : it(0) {} function(decltype(nullptr)) : it(0) {}
  template <class F> function(F f) : it(new One<F>(f)) {}
  function(const function &o) : it(o.it ? o.it->copy() : 0) {} function(function &o) : it(o.it ? o.it->copy() : 0) {}
  ~function() { delete it; }
  function &operator=(const function &o) { if (this != &o) { delete it; it = o.it ? o.it->copy() : 0; } return *this; }
  R operator()(A... a) const { return it->call(a...); }
  explicit operator bool() const { return it; }
};
}
`
const MAP = `#pragma once
#include "bz_vector.h"
namespace std {
/** Kept in order in one list: slower than a real map when it is big, but the same to use */
template <class K, class V> class map {
  vector<pair<K, V>> all;
public:
  typedef pair<K, V> value_type; typedef value_type *iterator; typedef const value_type *const_iterator;
  map() {} map(initializer_list<value_type> l) { for (const value_type &x : l) (*this)[x.first] = x.second; }
  iterator lower_bound(const K &k) { size_t a = 0, b = all.size(); while (a < b) { size_t m = (a + b) / 2; if (all[m].first < k) a = m + 1; else b = m; } return all.begin() + a; }
  iterator find(const K &k) { iterator p = lower_bound(k); return p != end() && !(k < p->first) ? p : end(); }
  V &operator[](const K &k) { iterator p = lower_bound(k); if (p == end() || k < p->first) p = all.insert(p, value_type(k, V())); return p->second; }
  V &at(const K &k) { return find(k)->second; } size_t count(const K &k) { return find(k) != end(); }
  void insert(const value_type &x) { if (!count(x.first)) (*this)[x.first] = x.second; }
  size_t erase(const K &k) { iterator p = find(k); if (p == end()) return 0; all.erase(p); return 1; }
  size_t size() const { return all.size(); } bool empty() const { return all.empty(); } void clear() { all.clear(); }
  iterator begin() { return all.begin(); } iterator end() { return all.end(); }
};
}
`
const STRING = `#pragma once
#include "bz_std.h"
namespace std {
struct string : ::String {
  static const size_t npos = (size_t)-1;
  string() : ::String("") {} string(const char *s) : ::String(s) {} string(const ::String &s) : ::String(s) {}
  size_t size() const { return length(); } bool empty() const { return !length(); } void push_back(char c) { concat(c); } void clear() { *this = string(); }
  string substr(size_t a, size_t n = npos) const { return n == npos || a + n > length() ? substring(a) : substring(a, a + n); }
  size_t find(const char *s, size_t from = 0) const { return (size_t)indexOf(s, from); } size_t find(char c, size_t from = 0) const { return (size_t)indexOf(c, from); }
};
template <class T> string to_string(T v) { return string(::String(v)); }
inline long stoi(const string &s) { return s.toInt(); } inline float stof(const string &s) { return s.toFloat(); }
}
`
const MEMORY = `#pragma once
#include "bz_std.h"
namespace std {
template <class T> class unique_ptr {
  T *p; unique_ptr(const unique_ptr &); 
public:
  explicit unique_ptr(T *q = 0) : p(q) {} unique_ptr(unique_ptr &&o) : p(o.release()) {} ~unique_ptr() { delete p; }
  unique_ptr &operator=(unique_ptr &&o) { reset(o.release()); return *this; }
  T *get() const { return p; } T *release() { T *q = p; p = 0; return q; } void reset(T *q = 0) { T *old = p; p = q; delete old; }
  T &operator*() const { return *p; } T *operator->() const { return p; } explicit operator bool() const { return p; }
};
template <class T, class... A> unique_ptr<T> make_unique(A... a) { return unique_ptr<T>(new T(a...)); }
}
`
const same = (name: string) => `#pragma once\n#include <${name}.h>\n`

const FILES: Record<string, string> = {
  std: BASE, vector: VECTOR, array: ARRAY, algorithm: ALGORITHM, numeric: ALGORITHM, functional: FUNCTIONAL, map: MAP, string: STRING, memory: MEMORY, utility: `#pragma once\n#include "bz_std.h"\n`,
  cmath: same('math'), cstdint: same('stdint'), cstring: same('string'), cstdlib: same('stdlib'), cstdio: same('stdio'),
}
/** The compiler only takes files that end in .h, so <vector> is really bz_vector.h */
export const STD = Object.fromEntries(Object.entries(FILES).map(([name, text]) => [`bz_${name}.h`, text]))
export const STD_NAMES = new RegExp(`(#\\s*include\\s*[<"])(${Object.keys(FILES).filter(x => x !== 'std').join('|')})([>"])`)
export const useStd = (code: string) => code.replace(new RegExp(STD_NAMES, 'g'), '$1bz_$2.h$3')
