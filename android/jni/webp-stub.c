/* Stand-ins for libwebp, which ffmpeg links but GrowDouble never uses (photos are JPEG, timelapses MP4).
   The ready-made libwebp only loads on phones with 4 KB memory pages; these load everywhere.
   Every function reports failure, so ffmpeg's WebP encoder simply isn't available. */
#define NO(name) int name(void) { return 0; }
#define NOP(name) void *name(void) { return 0; }
NO(WebPAnimEncoderAdd) NO(WebPAnimEncoderAssemble) NO(WebPAnimEncoderDelete) NOP(WebPAnimEncoderNewInternal)
NO(WebPAnimEncoderOptionsInitInternal) NO(WebPCleanupTransparentArea) NO(WebPConfigInitInternal) NO(WebPEncode)
NO(WebPFree) NO(WebPMemoryWrite) NO(WebPMemoryWriterClear) NO(WebPMemoryWriterInit) NO(WebPPictureFree)
NO(WebPPictureInitInternal) NO(WebPValidateConfig)
