// Turns the name a student gave a variable into one that C++ accepts
/** Names that C++, the Arduino core or Banao's own library files already use. Found by giving each to the real compiler as the name of a variable. */
const TAKEN = new Set(`abort abs accum acos acosf alignas alignof analogRead analogReadMilliVolts analogReadResolution analogReference analogSetAttenuation analogSetPinAttenuation analogWrite analogWriteFreq analogWriteFrequency
analogWriteRange analogWriteResolution and asin asinf asm assert atan atan2 atan2f atanf atexit atof atoi atol attachInterrupt auto below bit bitClear bitRead bitSet bitToggle bitWrite bitand bitor bool boolean break bsearch byte calloc case catch cbi cbrt
cbrtf ceil ceilf char class clearerr cli compl const constexpr constrain continue copysign copysignf cos cosf cosh coshf dacWrite decltype default degrees delay delayMicroseconds delete detachInterrupt digitalRead digitalWrite
directive div do double dtostre dtostrf else enum exit exp expf explicit export extern fabs fabsf false fclose fdevopen fdim fdimf fdopen feof ferror fflush ffs ffsl ffsll fgetc fgetpos fgets fileno float floor floorf fma fmaf fmax fmaxf fmin
fminf fmod fmodf fopen for fprintf fputc fputs fract fread free freopen frexp frexpf friend fscanf fseek fsetpos ftell fwrite getc getchar getenv gets goto highByte hypot hypotf if index init initVariant inb inline inp input int interrupts isAlpha isAlphaNumeric isAscii isControl
isDigit isGraph isHexadecimalDigit isLowerCase isPrintable isPunct isSpace isUpperCase isWhitespace isalnum isalpha isascii isblank iscntrl isdigit isfinite isfinitef isgraph isinf isinff islower isnan isnanf isprint ispunct
isspace isupper isxdigit itoa labs ldexp ldexpf ldiv ledcAttach ledcDetach ledcWrite ledcWriteTone log log10 log10f logf long loop lowByte lrint lrintf lround lroundf ltoa main makeWord malloc map max memccpy memchr memcmp memcpy memmem
memmove memrchr memset micros millis min modf modff mutable namespace new noInterrupts noTone noreturn not nullptr offsetof operator or outb output outp perror pinMode pow powf printf private protected public pulseIn pulseInLong putc putchar puts qsort radians rand random
randomSeed realloc register reinterpret remove rename return reti rewind round roundf sat sbi scanf sei serialEvent serialEventRun setbuf setup setvbuf shiftIn shiftOut short signbit signbitf signed sin sinf sinh sinhf sizeof snprintf sprintf sq sqrt sqrtf square squaref
srand srandom sscanf static statement std stderr stdin stdout strcasecmp strcasestr strcat strchr strchrnul strcmp strcoll strcpy strcspn strdup strerror strlcat strlcpy strlen strlwr strncasecmp strncat strncmp strncpy strnlen strpbrk strrchr
strrev strsep strspn strstr strtod strtok strtol strtoul struct strupr strxfrm switch system tan tanf tanh tanhf template this throw timerAlarm timerAlarmWrite timerAttachInterrupt timerBegin timerStart timerStop tmpfile tmpnam
toAscii toLowerCase toUpperCase toascii tolower tone toupper true trunc truncf try typedef typeid typename typeof ultoa ungetc union unsigned using utoa vTaskDelay vfprintf vfscanf virtual void volatile vprintf vscanf vsnprintf vsprintf wchar while word xor yield`.split(/\s+/))
const typeLike = /^(?:[us]\d+|bz[A-Z]\w*|[ux][A-Z]\w*|(?:hk|k|lk|ulk|uk|r|lr|ur|ulr|hr|uhr|llr|ullr)?bits)$/

/** "My Score!" becomes myScore. A name without any Latin letter or number becomes `value`. */
export function cppName(name: string): string {
  const words = name.normalize('NFKD').replace(/\p{M}/gu, '').split(/[^A-Za-z0-9]+/).filter(Boolean)
  const joined = words.map((w, i) => {
    const calm = w === w.toUpperCase() ? w.toLowerCase() : w // LED and other names in capitals can be the names of registers
    return i ? calm[0].toUpperCase() + calm.slice(1) : calm[0].toLowerCase() + calm.slice(1)
  }).join('').slice(0, 30)
  const safe = !joined ? 'value' : /^\d/.test(joined) ? `n${joined}` : joined
  return TAKEN.has(safe) || typeLike.test(safe) ? `${safe}Value` : safe
}

/** Gives each name out once: score, score2, score3 */
export function namer() {
  const used = new Set<string>()
  return (want: string) => { let name = want; for (let n = 2; used.has(name) || TAKEN.has(name); n++) name = `${want}${n}`; used.add(name); return name }
}
