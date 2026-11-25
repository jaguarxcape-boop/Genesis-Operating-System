# AI Coach Voice Tutor

This guide documents the voice tutor currently shipped inside the AI Coach question projection. It covers the user flow, browser speech features, frontend state, tutor API, answer-protection rules, privacy boundaries, limits, troubleshooting, and the main files to change.

## 1. What the feature does

The voice tutor is an optional read-aloud and spoken-help layer for a live **Interactive Stage** question. It can:

- Read the current question and answer choices aloud.
- Listen for a spoken option letter, a short command, a hint request, or a question.
- Ask the learner to confirm a recognized answer before selecting it on screen.
- Send a learner's recognized text or typed question to the AI tutor for a short response.
- Read the tutor's response aloud and show it as text.
- Explain the answer after the teacher/learner reveals it.

It does not control assessment progression. The visible projection controls remain responsible for selecting, checking/revealing, and moving between questions.

## 2. Where it appears

`QuestionProjection.jsx` renders `InteractiveVoiceTutor` beneath the active question only when:

- Projection mode is `interactive`; and
- The projection is not in review mode.

`canUseVoiceTutor()` in `voiceTutorCore.js` enforces the same rule. Test mode, Timed Challenge mode, and review mode do not support the tutor.

The inactive card explains browser speech processing and offers **Start voice tutor**. Starting is a separate, explicit action. The tutor first asks for consent, then asks the browser to grant microphone access. If microphone permission is unavailable or denied, **Continue with typed help** opens the conversation without enabling microphone recognition. Canceling leaves the learner in the question with its regular on-screen controls.

## 3. User flow

1. **Start and consent.** The learner selects Start, reads the notice, and chooses Continue or Cancel. The notice explains that Continue grants browser microphone permission, that the learner must then tap Speak to start recognition, and that the browser may process microphone audio through its speech service; Genesis Learn receives recognized text and does not save microphone audio.
2. **Browser permission.** Continue calls `getUserMedia({ audio: true })`. If it succeeds, the temporary stream's tracks are immediately stopped; the app then enables the voice tutor. Speech recognition is started later, only when the learner taps Speak.
3. **Question narration.** When the tutor becomes active, it starts a session for the current question and automatically reads the question plus its available answer choices when Auto-read questions is on (the default). Learners can turn automatic question narration off while keeping Speak, tutor replies, and manual replay available. After the answer is revealed, it also reads the correct option and explanation when automatic question narration is on.
4. **Learner speaks.** Speak interrupts any current narration, then starts one non-continuous recognition attempt in `en-GB`. The browser returns a transcript to the frontend. The app does not keep listening continuously.
5. **Local command or answer handling.** Recognized answer letters and supported commands are interpreted in the browser. A recognized option is shown as a candidate and must be confirmed before it selects the visible answer option.
6. **AI response when needed.** A hint request or ordinary question is sent as text to the tutor endpoint. The response is displayed and read aloud. The app aborts an earlier tutor request if another request supersedes it, the question changes, the answer is revealed, or the tutor stops.
7. **Question change or stop.** Changing questions ends the old voice session, cancels speech/recognition, aborts pending tutor fetches, clears the in-memory conversation, restores that question's remaining tutor request budget, and starts a fresh session. Returning to a previously visited question in the same projection restores its used request count. Stop ends the active tutor session; it does not end the assessment.

## 4. Controls and spoken commands

| Control or phrase | Result |
|---|---|
| **Speak** | Stops narration if needed and starts one microphone recognition attempt. |
| **Auto-read questions** | A labeled switch in the Voice settings panel turns automatic question and post-reveal explanation narration on or off. It defaults to on for the current projection. |
| **Replay question** | Reads the current question and options again, including when auto-read is off. |
| **Voice settings (sliders icon)** | Opens a dedicated panel from the tutor toolbar. Choose Device voice or AI voice. Device voice offers the English voices exposed by the device and Slower, Natural, or Faster rates. AI voice offers Gemini TTS voices through OpenRouter. Choices are saved on this device. |
| **Pause / Resume** | Pauses or resumes browser speech synthesis or generated AI audio while narration is active. |
| **Open conversation** | Shows recent transcript text and a typed question field. |
| **Stop** | Cancels the active recognition/speech session and returns to the inactive tutor card. |
| "Option B", "choice B", "my answer is B", or a recognized letter | Creates an answer candidate. The learner must confirm it before the visible option is selected. The confirmation prompt receives keyboard focus when it appears. |
| "Repeat", "say it again", or "read it again" | Replays the question locally. |
| "Stop voice", "stop tutoring", or "stop" | Stops the voice tutor locally. |
| "Hint", "help me", or "give me a clue" | Sends the utterance to the AI tutor. Before reveal, the tutor should give a conceptual hint without giving the answer. |
| "Check my answer", "reveal answer", or "show the answer" | The tutor directs the learner to use the visible Check & Reveal control; it does not reveal by voice. |
| "Next question", "go next", or "continue" | The tutor directs the learner to use the visible Next control; it does not navigate by voice. |
| Any other recognized utterance | Sends the transcript to the AI tutor as a question about the current item. |

The recognized answer aliases include A/"ay", B/"bee", C/"see"/"sea", and D/"dee". Only an option present on the current question is accepted. Ambiguous multiple-option speech and nonexistent options are rejected with a recovery message. If the answer has already been revealed, spoken answer selection is refused.

Confirming a candidate selects the option on screen; it does **not** press Check & Reveal or submit a test answer.

## 5. Browser speech and session behavior

### Speech recognition

- Uses `window.SpeechRecognition` or `window.webkitSpeechRecognition`.
- Uses language `en-GB`, one final result, no interim results, and one alternative.
- Each recognition attempt times out after 15 seconds. If the browser does not finish after a stop request, the controller waits up to 2 seconds before finalizing.
- If the browser exposes `SpeechRecognition.available()`, the controller checks whether local processing is available. It requests local processing only when the browser reports it is available; otherwise it uses the browser's default speech service.
- Browsers without Web Speech recognition cannot accept spoken input. Visible answer controls and the optional typed tutor conversation remain the fallback after the tutor is active.

### Speech synthesis

- Uses `window.speechSynthesis` and `SpeechSynthesisUtterance`; it does not use an AI voice-generation endpoint.
- Lists English voices exposed by the device, prefers `en-GB` by default, and allows the learner to choose and preview another listed English voice. It does not silently choose an unrelated non-English voice.
- Offers three speech rates (`0.9`, `1.0`, `1.1`). Selected voice and rate are saved in browser local storage; no transcript is saved there.
- Reads question prompts and options separately, and splits tutor responses at sentence boundaries, with a short pause between parts.
- If voices load asynchronously, it waits up to 700ms for the browser's `voiceschanged` event.
- If synthesis is unavailable, the interface reports this and keeps visible question and choice text available.

The controller ensures recognition and synthesis do not run concurrently. New sessions increment an identifier and invalidate stale browser callbacks so an old question cannot update the new question's UI.

## 6. AI tutor API

### Endpoint

```http
POST /api/ai-coach/question-generator/public/tutor/
Content-Type: application/json
```

The route is public (`AllowAny`) and has no authentication requirement. It uses the `public_question_tutor` anonymous throttle configured at **60 requests per hour**. This is a separate limit from question generation. The interface also caps AI tutor attempts at four per question; this client-side cap is for cost control and is not an API security boundary.

### Optional AI speech endpoint

```http
POST /api/ai-coach/question-generator/public/tutor/speech/
Content-Type: application/json
```

When **AI voice** is selected, the browser sends the text it is about to read and the selected Gemini voice to this server endpoint. The server calls OpenRouter's `/api/v1/audio/speech` endpoint using `google/gemini-3.8-flash-lite-tts`; the OpenRouter credential never reaches the browser. OpenRouter returns 24 kHz, 16-bit mono PCM for this model, which the server wraps in a WAV container for browser playback. Requests are limited to 6,000 characters and 30 per anonymous IP per hour. The audio response is marked `no-store`; no generated audio or speech text is saved by this feature. OpenRouter and its selected model provider still process the request according to their service policies.

The voice field is restricted to `Kore`, `Aoede`, `Puck`, `Zephyr`, or `Charon`. A fixed delivery instruction asks for a warm, patient classroom tutor with clear Ghanaian English pronunciation and a steady pace. If configuration, provider generation, network playback, or browser playback fails, the current turn falls back to the selected device voice. AI speech may incur OpenRouter usage charges; the anonymous throttle limits exposure but is not a monetary spend cap. Set a usage limit on the OpenRouter key/account for a hard billing ceiling.

The endpoint requires `OPENROUTER_API_KEY` in the backend environment. It logs request duration, byte count, and OpenRouter generation ID, but not the input text. The `public_question_speech` throttle is configured at **30 requests per hour** and is independent of the four-per-question AI tutor text budget.

### Request schema

```json
{
  "projection_mode": "interactive",
  "stage": "before_reveal",
  "subject": "Mathematics",
  "class_level": "Basic 5",
  "indicator_code": "B5.1.1.1.1",
  "indicator_description": "Compare whole numbers",
  "question_text": "Which number is even?",
  "learner_message": "Can I have a hint?",
  "history": []
}
```

Request fields and backend validation:

| Field | Required | Limits / allowed values |
|---|---:|---|
| `projection_mode` | Yes | `interactive` only. |
| `stage` | Yes | `before_reveal` or `after_reveal`. |
| `subject` | Yes | String up to 100 characters. |
| `class_level` | Yes | String up to 60 characters. |
| `indicator_code` | No | String up to 80 characters. |
| `indicator_description` | No | String up to 1,500 characters. |
| `question_text` | Yes | String up to 3,000 characters. |
| `learner_message` | Yes | String up to 600 characters. |
| `options` | Post-reveal only | Object containing A, B, C and optional D; each option up to 500 characters. |
| `selected_option` | Post-reveal only | `A`, `B`, `C`, `D`, or null. |
| `correct_answer` | Post-reveal only | `A`, `B`, `C`, or `D`, and must exist in `options`. |
| `explanation` | Post-reveal only | String up to 2,000 characters. |
| `history` | No | Up to 6 turns; each role is `user` or `assistant`, each content string up to 500 characters. |

The frontend sends up to four prior messages with a request. Its in-memory conversation is capped at six messages. To limit avoidable provider spend, the interface allows four tutor API attempts per question, including failed attempts; the count is restored when returning to that question and remains used if the tutor is stopped and restarted during the same projection. Duplicate questions immediately following a successful reply are suppressed. Before reveal, the frontend sends no history. On the server, the serializer also removes options, selected option, correct answer, and explanation from all `before_reveal` requests. Post-reveal requests require options and a matching correct answer.

Successful response:

```json
{ "reply": "Look for a number that can be split into two equal groups." }
```

The backend requires a non-empty reply no longer than 900 characters. It logs provider and response duration on success and failure, and records anonymous throttle events, without logging question or transcript content. It asks `AIService.generate_chat_json()` for JSON with a 220-token maximum and a 20-second budget. Provider selection and provider-side handling follow the existing `AIService` configuration.

Failures are returned as an API error (normally service unavailable for a provider/invalid-reply failure; rate limiting may return the framework's throttling response). The frontend shows the error, preserves typed questions for retry, keeps the question usable, and suggests trying again or using visible controls. An aborted request is silently ignored because a newer action/session has superseded it.

## 7. Answer protection and tutor behavior

Two separate protections apply before reveal:

1. `buildTutorPayload()` only adds options, selected option, answer key, and explanation for `after_reveal`.
2. `PublicQuestionTutorSerializer` removes those fields from `before_reveal` input even if a client includes them.

The system prompt instructs the model to give a small conceptual hint before reveal, never state or confirm the answer, keep replies to one to three clear sentences, and stay within the supplied question/curriculum context. After reveal, it can explain the correct answer and address a likely misconception.

This is a prompt and data-minimization safeguard, not a guarantee that an AI model will never produce an incorrect or unsuitable response. The learner should still use the answer key and teacher's judgment. The direct voice-answer workflow does not ask the AI to judge answer correctness; it uses local option-letter parsing and requires a visible confirmation.

## 8. Data, storage, and privacy boundaries

- The tutor endpoint does not create a tutor-chat database record. Conversation history is held in component memory and is cleared when the question session changes or the component stops/unmounts.
- A spoken utterance is first handled by the browser's speech-recognition implementation. Some browsers may process audio through their own online speech service; local recognition is used only when the browser reports it available through the feature-detection path.
- The app receives the recognized transcript. Only tutor-directed text (a hint or ordinary question) is sent to the Genesis tutor API. Commands and answer-letter candidates are handled locally.
- Tutor-directed API requests include the current question and curriculum context. Before reveal, answer-key material and choice text are excluded. After reveal, options, the selected option, correct option, and explanation are sent so the model can explain the answer.
- The client stops the temporary `getUserMedia` permission stream immediately after permission succeeds. The actual recognition session is controlled through the browser Web Speech API.
- The frontend persists the selected speech mode, voice identifier, and device speech speed in local storage; it does not persist tutor transcripts or generated audio there.
- In AI voice mode, the text being read aloud (question narration, tutor reply, or preview text) is sent to the Genesis speech endpoint and forwarded to OpenRouter. The request does not contain microphone audio or assessment answer-key fields beyond text already visible in the selected narration. Provider-side retention and processing follow OpenRouter and the routed speech provider policies.
- Speech is generated on demand and played from an in-memory object URL. The client aborts its pending fetch and revokes the object URL on interruption, question change, tutor stop, settings changes, or component unmount. Aborting the browser request does not guarantee that OpenRouter stops a generation already in progress or its billing.

The consent copy should remain synchronized with actual browser behavior and with any future change to microphone capture, provider routing, or transcript storage.

## 9. Statuses, errors, and learner recovery

The reducer/controller can report these states: `off`, `ready`, `speaking`, `paused`, `listening`, `processing`, `responding`, `confirming`, and `error`.

| Situation | Recovery presented |
|---|---|
| Browser has no microphone permission API / requires secure context | Use visible choices; access requires HTTPS or localhost. |
| User denies microphone or speech-service access | Allow it in browser settings, then retry Speak. |
| No microphone or audio capture failure | Connect/select a microphone, or use visible controls. |
| No speech detected / listening timeout | Check microphone and retry Speak. |
| Browser speech network failure | Check the connection and retry. |
| Recognition unsupported | Use visible choices or typed tutor conversation. If permission setup fails, choose Continue with typed help. |
| Speech synthesis unsupported | Use visible question text, choices, and typed questions. |
| AI voice provider or playback failure | The current turn falls back to the selected device voice. Switch to Device voice in settings if AI voice remains unavailable. |
| Tutor endpoint/provider failure | Retry the tutor request or continue with visible assessment controls. |
| Ambiguous spoken answer | Say one option letter at a time. |

The status line is announced through `aria-live="polite"`; answer candidates receive keyboard focus and use a labeled confirmation group. Opening the typed conversation focuses its input. The consent notice remains visible until canceled, microphone permission succeeds, or the learner chooses typed help.

## 10. Frontend/backend implementation map

| Responsibility | File |
|---|---|
| Voice tutor UI, consent, command routing, typed chat, answer confirmation | [`InteractiveVoiceTutor.jsx`](../../PortalFrontEnd/src/pages/Learn/Projection/InteractiveVoiceTutor.jsx) |
| State reducer, speech controller, payload builder, transcript parser, fetch client | [`voiceTutorCore.js`](../../PortalFrontEnd/src/pages/Learn/Projection/voiceTutorCore.js) |
| Projection mounting point and interactive/review mode context | [`QuestionProjection.jsx`](../../PortalFrontEnd/src/pages/Learn/QuestionProjection.jsx) |
| Voice tutor, consent, responsive, and projection styling | [`QuestionProjection.css`](../../PortalFrontEnd/src/pages/Learn/QuestionProjection.css) |
| Public tutor route | [`urls.py`](../../Website_Portal/ai_coach_questions/urls.py) |
| Public AI speech endpoint, OpenRouter call, PCM-to-WAV response | [`views.py`](../../Website_Portal/ai_coach_questions/views.py) |
| Public tutor view, throttling class, prompt call, output validation | [`views.py`](../../Website_Portal/ai_coach_questions/views.py) |
| API input limits and pre-reveal answer-field stripping | [`serializers.py`](../../Website_Portal/ai_coach_questions/serializers.py) |
| Voice tutor system and request prompts | [`tutor_system.txt`](../../Website_Portal/lessons/prompt_templates/question_generation/tutor_system.txt), [`tutor_request.txt`](../../Website_Portal/lessons/prompt_templates/question_generation/tutor_request.txt) |
| Frontend controller and policy tests | [`voiceTutorCore.test.js`](../../PortalFrontEnd/src/pages/Learn/Projection/voiceTutorCore.test.js) |
| Backend serializer/view/answer-protection tests | [`tests.py`](../../Website_Portal/ai_coach_questions/tests.py) |

Prompt templates are cached for the Django process lifetime. Restart Django after editing either tutor prompt. The question-generation prompt catalog also documents the two tutor templates in [`question_generation/README.md`](../../Website_Portal/lessons/prompt_templates/question_generation/README.md).

## 11. Maintenance checklist

When changing this feature:

1. Preserve the `interactive && !review` eligibility check in both the mount point and `canUseVoiceTutor()`.
2. Keep consent wording accurate for microphone capture and browser speech-service processing.
3. Keep answer material absent before reveal in both frontend payload construction and backend serializer validation.
4. If changing request fields, update the frontend builder, Django serializer, prompt placeholders, backend tests, and this guide together.
5. If changing transcript commands/aliases, update `interpretLearnerUtterance()` and its unit tests; keep question navigation/reveal under visible controls unless the assessment design explicitly changes.
6. Keep recognition, speech synthesis, and API requests cancellable when stopping or changing questions; stale callbacks must not update a newer question.
7. Maintain non-voice fallbacks so microphone or browser speech failures do not block answering.
8. Review the public endpoint throttle and reply/request limits whenever the route is exposed more broadly.

### Focused verification commands

Run from the repository root:

```powershell
node --test PortalFrontEnd/src/pages/Learn/Projection/voiceTutorCore.test.js
```

Run the Django tutor API tests from `Website_Portal`:

```powershell
python manage.py test ai_coach_questions.tests.PublicQuestionTutorAnswerProtectionTests
```
