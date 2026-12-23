/* Starts Node inside the app. Node's own entry point is node::Start, named here the way the C++ compiler names it. */
#include <jni.h>
#include <stddef.h>
extern int _ZN4node5StartEiPPc(int argc, char **argv);
extern int setenv(const char *, const char *, int);
extern int open(const char *, int, ...);
extern int dup2(int, int);
extern int close(int);
extern void *calloc(size_t, size_t);
extern size_t strlen(const char *);
extern void *memcpy(void *, const void *, size_t);
extern long write(int, const void *, size_t);
extern int __cxa_atexit(void (*)(void *), void *, void *); /* what atexit() uses inside Android's libc, which exports this one */

static void say(const char *m) { write(2, m, strlen(m)); }
/* runs if anything in Node calls exit(), so a quiet exit still leaves a line in the log */
static void bye(void *x) { (void)x; say("Node's process is ending: something called exit()\n"); }

/* env is name, value, name, value. log is where everything Node prints goes. */
JNIEXPORT jint JNICALL Java_app_growdouble_ServerService_run(JNIEnv *e, jclass c, jobjectArray args, jobjectArray env, jstring log) {
  (void)c;
  const char *f = (*e)->GetStringUTFChars(e, log, 0);
  int fd = open(f, 02001 | 0100, 0600); /* write only, append, create */
  (*e)->ReleaseStringUTFChars(e, log, f);
  if (fd >= 0) { dup2(fd, 1); dup2(fd, 2); if (fd > 2) close(fd); }
  say("Node's log is ready\n");
  __cxa_atexit(bye, 0, 0);
  int n = (*e)->GetArrayLength(e, env);
  for (int i = 0; i + 1 < n; i += 2) {
    jstring a = (*e)->GetObjectArrayElement(e, env, i), b = (*e)->GetObjectArrayElement(e, env, i + 1);
    const char *k = (*e)->GetStringUTFChars(e, a, 0), *v = (*e)->GetStringUTFChars(e, b, 0);
    setenv(k, v, 1);
    (*e)->ReleaseStringUTFChars(e, a, k); (*e)->ReleaseStringUTFChars(e, b, v);
  }
  /* Node needs its arguments next to each other in memory */
  int argc = (*e)->GetArrayLength(e, args); size_t all = 0;
  for (int i = 0; i < argc; i++) { jstring s = (*e)->GetObjectArrayElement(e, args, i); all += (size_t)(*e)->GetStringUTFLength(e, s) + 1; }
  char *buf = calloc(all, 1), **argv = calloc((size_t)argc + 1, sizeof(char *));
  if (!buf || !argv) return 1;
  for (int i = 0; i < argc; i++) {
    jstring s = (*e)->GetObjectArrayElement(e, args, i); const char *t = (*e)->GetStringUTFChars(e, s, 0); size_t l = strlen(t) + 1;
    memcpy(buf, t, l); argv[i] = buf; buf += l; (*e)->ReleaseStringUTFChars(e, s, t);
  }
  say("Handing over to Node\n");
  return _ZN4node5StartEiPPc(argc, argv);
}
