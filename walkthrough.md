# Genesis OS Voice Tutor TTS Streaming Diagnostic Walkthrough

This guide explains how to enable and use the isolated staging experiment for comparing the existing complete-WAV response with progressive PCM delivery. It is for staging diagnostics only. It does not integrate streaming into the production voice tutor.

## 1. What the prototype does

The diagnostic uses the existing OpenRouter endpoint and model:

- Endpoint: `https://openrouter.ai/api/v1/audio/speech`
- Model: `google/gemini-3.8-flash-lite-tts`
- Upstream audio: 24 kHz, mono, signed 16-bit PCM

It provides two manually selected test modes:

1. **Existing WAV** calls the current Django speech endpoint, waits for the full WAV response, then plays it.
2. **Streaming PCM prototype** calls a separate diagnostic endpoint. Django requests upstream delivery with `output_delivery: "stream"` and yields aligned PCM bytes as they arrive. The browser reads the response with `ReadableStream`, buffers a small amount, and passes PCM to an `AudioWorklet`.

The experiment does not change `InteractiveVoiceTutor`, microphone capture or consent, learner confirmation, answer reveal, the production speech endpoint, or the production WAV response format.

```text
Admin diagnostic page
  ├─ Existing WAV ──> current Django speech endpoint ──> full WAV ──> browser playback
  └─ Streaming PCM ─> staging diagnostic endpoint ─────> PCM chunks ─> AudioWorklet playback
                                        │
                                        └─ OpenRouter / Gemini TTS
```

Relevant implementation:

- Backend endpoint and stream handling: [views.py](Website_Portal/ai_coach_questions/views.py)
- Endpoint URL registration: [urls.py](Website_Portal/ai_coach_questions/urls.py)
- Backend feature flag: [settings.py](Website_Portal/Website_Portal/settings.py)
- Diagnostic page: [TtsStreamingDiagnostic.jsx](PortalFrontEnd/src/pages/Learn/Projection/TtsStreamingDiagnostic.jsx)
- PCM playback processor: [ttsPcmAudioWorklet.js](PortalFrontEnd/src/pages/Learn/Projection/ttsPcmAudioWorklet.js)
- Conditional frontend route: [index.jsx](PortalFrontEnd/src/routes/index.jsx)
- Route path: [paths.js](PortalFrontEnd/src/routes/paths.js)

## 2. Safety and access controls

Keep the diagnostic in a non-production environment:

- The backend flag `VOICE_TUTOR_STREAMING_DIAGNOSTIC_ENABLED` defaults to `false`.
- The backend returns 404 if the environment is production, even if the feature flag is accidentally enabled.
- The diagnostic endpoint requires an authenticated Genesis `ADMIN` role or a superuser, except for opted-in local development requests from a loopback address.
- Local loopback development requests are not throttled. Outside local development, the endpoint is rate-limited to **5 requests per hour** per authenticated user.
- The endpoint rejects unsupported PCM formats, enforces an 8 MiB audio limit, and uses the existing `(5, 25)` second connect/read timeout.
- The frontend diagnostic route is omitted unless `VITE_ENABLE_TTS_STREAMING_DIAGNOSTIC=true` is set at frontend build/start time. In Vite development only, that opt-in route is outside the login-protected admin layout.
- The OpenRouter key must remain server-side as `OPENROUTER_API_KEY`. Never add it to a `VITE_` variable, source file, browser request, or browser log.

Use the page's built-in synthetic lesson text. Do not paste learner speech, personal data, or conversation content into diagnostic requests.

## 3. Enable in staging

Configure these values in the staging deployment's secret/environment configuration. Do not commit credentials or a local `.env` file.

### Django backend

```text
DJANGO_ENV=staging
VOICE_TUTOR_STREAMING_DIAGNOSTIC_ENABLED=true
OPENROUTER_API_KEY=<staging secret>
```

`DJANGO_ENV` is read by Django as the `ENVIRONMENT` setting. Do not set `DJANGO_ENV=production` for this experiment: the backend deliberately disables the diagnostic in production.

Restart or redeploy Django after changing its environment. Confirm that the deployed backend includes the diagnostic endpoint and that its normal OpenRouter configuration is available.

### React frontend

Set this variable in the frontend staging build environment:

```text
VITE_ENABLE_TTS_STREAMING_DIAGNOSTIC=true
```

Rebuild/redeploy the frontend after changing it. This is a build-time route gate; changing the variable after the frontend bundle is built will not add the route to that bundle.

### Local development

For this repository's local development setup, the flags are kept in ignored, machine-local files:

- `Website_Portal/.env.local`: `DJANGO_ENV=development` and `VOICE_TUTOR_STREAMING_DIAGNOSTIC_ENABLED=true`
- `PortalFrontEnd/.env.local`: `VITE_ENABLE_TTS_STREAMING_DIAGNOSTIC=true`

The backend's existing `Website_Portal/.env` supplies the OpenRouter key; keep it server-side and do not copy it into the frontend environment. Restart Django and the Vite dev server after changing these files. Vite uses `/static` as its development router base (port 5173), so open `/static/admin/diagnostics/voice-tts-stream` on the local frontend without signing in.

The backend permits anonymous diagnostic requests only when Django has `DJANGO_ENV=development`, `DEBUG=true`, and the feature flag enabled, and both the request's client address and host are local loopback/localhost values. The authenticated admin path remains available in non-production environments. Production remains blocked.

### Open the page in staging

In staging, sign in to Genesis Learn as a user with the `ADMIN` role and the access required by the admin route. Open:

```text
/admin/diagnostics/voice-tts-stream
```

The streaming playback path requires browser support for `AudioWorklet`, `ReadableStream`, and Web Audio. Use HTTPS in staging (or localhost during local development), and allow the page to play audio when prompted by the browser.

The backend API routes are:

```text
POST /api/ai-coach/question-generator/public/tutor/speech/
POST /api/ai-coach/question-generator/public/tutor/speech-stream-test/
```

The second route is only for the diagnostic. Do not point the production tutor at it.

## 4. Run a comparison

The page provides fixed **Short**, **Medium**, and **Long** synthetic speech inputs. The selected text and its character count are shown before each request.

For each text length:

1. Select the length.
2. Select **Existing WAV** and click **Run WAV test**.
3. Wait for playback to finish. Record the request ID, visible event timings, audio size, and playback result.
4. Select **Streaming PCM** and click **Run streaming test**.
5. Wait for playback to finish. Record the same details, including underruns.
6. Repeat for the other lengths.

Only one request should run at a time. Local loopback testing is not throttled. Non-local environments retain the five-requests-per-hour limit, so plan staging repetitions accordingly.

For a fair comparison:

- Keep the preset text, voice, browser, device, and network unchanged between the two modes.
- Alternate which mode is run first across repeated trials if the rate limit permits.
- Use multiple trials before drawing conclusions. OpenRouter response time varies between calls; one WAV request and one streaming request are not a controlled or paired provider measurement.
- Do not use the test client's timings as browser playback timings. Use the actual staging page for browser measurements.

Use **Stop test** to cancel a run. The page records an interruption and attempts to abort the request, cancel the reader, stop playback, and release audio resources.

## 5. Read the browser measurements

The page displays elapsed time from the test click. The browser console also receives structured entries prefixed with `[TTS streaming diagnostic]`. Each event includes elapsed time, request elapsed time, request IDs, input character count, and audio byte count. It does not log the speech text or raw audio.

Important browser events:

| Event | Meaning |
|---|---|
| `tts_request_initiated` | Browser starts the POST request. |
| `response_headers_received` | Fetch receives the HTTP response headers. |
| `first_browser_audio_byte_received` | First response-body audio byte is available to the browser. |
| `complete_audio_arrival` | The browser has read the complete response body. |
| `audio_playback_requested` | Playback is requested. In streaming mode this happens after the startup buffer is available; in WAV mode it happens after the complete body has been collected. |
| `first_audio_rendered_to_output` | Browser playback proxy: `AudioWorklet` output rendering for PCM or the audio element's `playing` event for WAV. This is not a physical measurement of sound leaving the device. |
| `audio_underrun` | The worklet ran out of queued samples before more PCM arrived. |
| `playback_completed` | The browser reports that playback drained/completed. |
| `interrupted` / `diagnostic_error` | The test was stopped or failed. Check the displayed message and matching server logs. |

For learner-perceived latency, compare **test click to `first_audio_rendered_to_output`** between modes. Also record underruns and whether the streamed audio sounds complete and intelligible. `response_headers_received` and first-byte timings alone are not time-to-audible-playback.

In the current implementation, streaming starts after a nominal 60 ms PCM startup buffer (or sooner when a short response has fully arrived). The worklet adapts the 24 kHz mono input to the browser audio context and counts starvation events.

## 6. Correlate with Django logs

Each request has a backend-generated `X-Voice-Tutor-Request-ID` response header. The browser shows that ID in the results area. The frontend also sends a client request ID. Use the backend request ID to find the corresponding Django log entries.

Search the staging application log for:

```text
AI tutor streaming diagnostic request_id=<request-id>
```

Important backend stages:

| Stage | Meaning |
|---|---|
| `request_received` | Django entered the diagnostic request. |
| `validation_completed` | Input validation completed; logs include character count, not the text. |
| `openrouter_request_started` | Django began the upstream request. |
| `openrouter_response_headers_received` | OpenRouter returned headers. This is a key measurement of the initial upstream wait. |
| `first_upstream_audio_byte` | Django read the first non-empty upstream body chunk. |
| `first_django_forwarded_byte` | Django yielded the first aligned PCM bytes to its response iterator. |
| `upstream_stream_complete` | OpenRouter's body stream finished. |
| `django_stream_complete` | Django finished iterating the response body. |
| `django_stream_interrupted` | Stream did not complete; inspect the error category and interruption context. |

The diagnostic response also includes the 24 kHz sample rate, mono channel count, and 16-bit depth headers. `X-Accel-Buffering: no` is set for Nginx-compatible deployments, but confirm that the actual staging proxy/CDN does not buffer or recombine the response. A Django iterator yielding chunks does not guarantee that each chunk reaches the browser immediately.

Example shape (values are illustrative):

```text
INFO AI tutor streaming diagnostic request_id=... stage=openrouter_response_headers_received duration_ms=6304.912 input_characters=293 audio_output_bytes=0 http_status=None provider_http_status=200 provider_error_category=none
INFO AI tutor streaming diagnostic request_id=... stage=first_upstream_audio_byte duration_ms=6307.044 input_characters=293 audio_output_bytes=0 http_status=200 provider_http_status=200 provider_error_category=none
INFO AI tutor streaming diagnostic request_id=... stage=first_django_forwarded_byte duration_ms=6307.559 input_characters=293 audio_output_bytes=0 http_status=200 provider_http_status=200 provider_error_category=none
INFO AI tutor streaming diagnostic request_id=... stage=django_stream_complete duration_ms=7175.907 input_characters=293 audio_output_bytes=1181760 http_status=200 provider_http_status=200 provider_error_category=none
```

Logs are designed to contain stage durations, IDs, byte counts, status, error category, and character count—not speech text, conversation content, API keys, or raw audio. Do not enable HTTP body logging or capture response audio while troubleshooting.

## 7. Interpret results and limitations

The earlier local live comparison made one buffered and one streamed request for each preset through Django's in-process test client. All six returned HTTP 200. The observed timings were:

| Text | Buffered upstream headers / complete endpoint | Stream upstream headers / first Django byte / stream complete |
|---|---:|---:|
| Short, 55 characters | 5.38 / 5.85 s | 7.93 / 7.93 / 8.60 s |
| Medium, 293 characters | 6.37 / 7.31 s | 6.30 / 6.31 / 7.18 s |
| Long, 651 characters | 7.84 / 8.84 s | 9.29 / 9.29 / 10.29 s |

These are illustrative one-off results, not a paired benchmark. The streamed first byte closely followed the OpenRouter headers in those runs, while total streamed delivery took roughly another 0.67–1.00 seconds. The variation in upstream header wait was larger than that tail. This confirms that Django can yield multiple chunks, but it does not prove that the model generated audio progressively or that a user heard audio sooner.

The test client bypasses the real browser, network transport, reverse proxy, and physical audio output. Only a browser run on the staging deployment can measure the browser's first-render proxy and expose proxy buffering, AudioWorklet startup, and underruns. Even that proxy is not a microphone-based measurement of acoustic output.

If streamed and buffered times differ substantially, compare the stage timings and repeat under comparable conditions. In particular:

- Long `openrouter_response_headers_received` duration means the initial provider wait dominates; this prototype cannot remove that wait.
- A long interval from headers/first upstream byte to `upstream_stream_complete` identifies the body transfer tail.
- A long delay between `first_django_forwarded_byte` and `first_browser_audio_byte_received` suggests network/proxy delivery delay.
- A long delay from first browser byte to `first_audio_rendered_to_output` points toward the startup buffer, worklet setup, browser scheduling, or output device.
- Underruns indicate that bytes are not arriving or being consumed smoothly enough for the current queue/startup strategy.
- Do not infer model-side progressive generation from HTTP chunking alone.

Errors before streaming begins can return an HTTP error. After response headers have been sent, a later upstream failure can only terminate the stream; the status cannot be changed. Treat a short/cut-off stream as a failed test, not a successful low-latency result.

## 8. Run focused tests

From PowerShell, run the focused Django tests:

```powershell
Set-Location C:\Users\user\Documents\GitHub\Genesis-Operating-System-master\Website_Portal
python manage.py test ai_coach_questions.tests.PublicQuestionSpeechTests ai_coach_questions.tests.VoiceTutorStreamingDiagnosticTests
```

Run the PCM worklet tests:

```powershell
Set-Location C:\Users\user\Documents\GitHub\Genesis-Operating-System-master\PortalFrontEnd
node --test src/pages/Learn/Projection/ttsPcmAudioWorklet.test.js
```

The Django tests cover the existing WAV endpoint and the diagnostic's disabled-by-default behavior, admin authorization, PCM chunk alignment, and upstream cleanup. The worklet tests cover 24 kHz PCM handling, resampling, underrun reporting, and completion after playback drains.

The focused Django suite (8 tests) and worklet tests (2 tests) passed during prototype validation. Python syntax compilation also passed. Targeted ESLint checks passed for the new diagnostic component/worklet/tests and route paths. Linting the central route module reports existing React Refresh errors, and a full frontend build was not completed because an earlier build attempt exhausted Node heap. Repeat the focused tests after any changes before using the prototype.

## 9. Shut down the experiment

When testing is complete:

1. Set `VOICE_TUTOR_STREAMING_DIAGNOSTIC_ENABLED=false` or remove it from the staging backend environment, then restart/redeploy Django.
2. Remove `VITE_ENABLE_TTS_STREAMING_DIAGNOSTIC` or set it to `false`, then rebuild/redeploy the frontend.
3. Confirm the admin route is no longer available and the endpoint returns 404.
4. Keep the existing production WAV endpoint and tutor flow unchanged unless a separate production integration is approved.

## 10. Adoption decision

Do not adopt the streaming path into the production tutor based only on successful chunk delivery or the local test-client results. Consider a separate integration only after staging runs show a repeatable reduction in browser click-to-first-render time without unacceptable underruns, audio defects, or deployment-proxy buffering. Keep the current WAV implementation as the production fallback until that decision is made.
