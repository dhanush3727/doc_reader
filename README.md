# Doc Reader
## About the project
**doc_reader** is a "chat with your documents" app. You upload a document, ask questions in plain language, and a local AI model answers from that document and shows its sources. This pattern is called **RAG** (Retrieval-Augmented Generation).

- **Frontend:** Next.js (React, TypeScript, Tailwind)
- **Backend:** NestJS (TypeScript)
- **Database:** PostgreSQL with pgvector (from Milestone 4)
- **AI:** Ollama running locally, with `qwen2.5:3b` for answers and an embedding model for search later
- **Cost:** no paid APIs, everything runs on my laptop

## Roadmap
| # | Milestone | Status |
|---|---|---|
| 1 | Hello LLM: NestJS endpoint that calls the model | Done |
| 2 | Streaming chat: answers appear word by word | Done |
| 3 | Upload and chunking | Next |
| 4 | Embeddings and pgvector | Planned |
| 5 | RAG answers with sources | Planned |
| 6 | Evaluation | Planned |
| 7 | Deploy | Planned |

## Milestone 1: Hello LLM
### What I built
- Set up the project: `backend` (NestJS, port 5000) and `frontend` (Next.js).
- Generated a `chat` module, controller, and service.
- `POST /chat` takes `{ "question": "..." }` and returns `{ "answer": "..." }`.
- The service calls Ollama's `/api/chat` with `stream: false` and returns `message.content`.
- Added error handling: **503** when Ollama can't be reached, **500** when Ollama replies with an error.

### What I learned
- **Ollama is a local web server** (port 11434). Using an LLM from code is just an HTTP call.
- **Messages and roles:** `system` (instructions), `user` (the question), `assistant` (model replies).
- **Other Ollama endpoints:** `/api/generate` (single prompt), `/api/embed`, `/api/tags`, `/api/ps`, `/api/show`. I use `/api/chat` because it takes role-based messages.
- **What happens inside Ollama:** it loads the model into RAM, applies the **chat template** (turns the message list into one formatted text), then **tokenizes** it (text to numbers).
- **How the model answers:** it only predicts the **next token**, again and again, until an end token. It doesn't "answer" like a person.
- **Reading Ollama's reply:** durations are in nanoseconds. Tokens per second = `eval_count / (eval_duration / 1e9)`. My laptop gave about 11 tokens/second on CPU.
- **The first request is slow** because the model has to load into memory.
- **NestJS basics:** controller (HTTP side) vs service (logic), dependency injection, `@Body`, `@Post`.
- **Error handling:** try/catch around `fetch`, and the difference between "can't connect" (503) and "Ollama replied with an error" (500).
- **A small model has limits:** asked "What is RAG?" with no context, it answered "Red, Amber, Green." That's exactly the problem RAG will solve.

## Milestone 2: Streaming chat
### 2A: Streaming backend
#### What I built
- A shared helper `callOllama(question, stream)` and `buildMessages(question)` used by both versions.
- `askStream`: an **async generator** that reads Ollama's stream and yields one token at a time.
- `POST /chat/stream`: the controller uses `@Res()`, loops with `for await`, sets the content type once (`headersSent` check), sends each token with `res.write()`, and ends with `res.end()`.

#### What I learned
- **Why stream:** the total time is the same, but the user sees words immediately, so it feels much faster.
- **The model always generates one token at a time.** `stream` only controls whether Ollama sends them as they're ready or all at the end.
- **NDJSON:** with `stream: true`, Ollama sends one JSON object per line. The last line has `done: true` and the timing stats.
- **`response.body` is a ReadableStream:** a one-way pipe from server to client. `response.json()` and `response.text()` just drain the whole pipe for you.
- **`getReader()`** gives the reader (and locks the stream). **`reader.read()`** returns one chunk at a time as `{ done, value }`.
- **`TextDecoder`** turns the bytes in each chunk into text. `{ stream: true }` protects characters split across chunks.
- **The buffer:** chunks don't match line boundaries. `buffer += text`, then `split('\n')`, then `lines.pop()` keeps the possibly unfinished last piece for the next chunk.
- **Why `split` gives an empty string:** text that ends with `\n` leaves an empty piece after the last cut.
- **`??` and `?.`:** the nullish fallback and optional chaining.
- **`yield` vs `return`:** `return` ends the function after one value. `yield` hands out a value and pauses, so a function can produce many values over time.
- **Generator and `for await` take turns:** the controller asks for the next token, the service runs to the next `yield` and pauses.
- **`headersSent`:** headers go first and can't change after the first write, so we set the content type only before the first token.
- **fetch vs axios:** axios needs `adapter: 'fetch'` (version 1.7 and later) to stream in the browser. I use `fetch` for streaming.

### 2B: Next.js chat page
#### What I built
- A chat page (`app/page.tsx`) with an input, a Send button, and message bubbles (user on the right, assistant on the left).
- Streaming in the browser: `fetch` plus `getReader()` plus `TextDecoder`, appending each token to the last message.
- Loading ("Thinking..."), a red error box, and a disabled Send button while streaming.
- **CORS** enabled in NestJS for `http://localhost:3000`.
- **Auto-scroll** to the newest text.
- A **Stop** button that cancels the request.

#### What I learned
- **CORS:** the browser blocks requests between different origins (protocol, host, port) unless the server allows them. Postman and curl don't enforce it.
- **`'use client'`:** needed for components that use state and click handlers.
- **State:** `useState`, controlled inputs (`value` plus `onChange`).
- **Functional updates:** inside the loop, use `setState((prev) => ...)`. A plain `answer + text` uses a stale snapshot.
- **No tokens needed to parse:** the backend sends plain text, so the browser needs no buffer or `JSON.parse`.
- **try / catch / finally:** `finally` always resets `isLoading`. A dead backend makes `fetch` throw (`TypeError`), while a 503 returns a response with `res.ok === false`.
- **Immutable updates:** never `push`. Build new arrays with `[...prev, item]`, `map`, and `slice`. Tokens go into the **last** message only (`i === prev.length - 1`).
- **Conditional rendering:** `&&` and ternaries.
- **`useRef`:** a box that survives redraws without causing one. `.current` holds the value (an element or any value).
- **`useEffect` with `[messages]`:** runs after the redraw, so `scrollHeight` already includes the new text.
- **Scrolling:** `scrollTop` (how far scrolled) and `scrollHeight` (total content height). Setting `scrollTop = scrollHeight` lands at the bottom. CSS `overflow-y-auto` makes the box scrollable, and the ref moves it.
- **`AbortController`:** `signal` goes into `fetch`, and `abort()` cancels. A pending `await reader.read()` then throws an `AbortError`.
- **`stoppedByUser`:** a cancel lands in the same `catch` as real errors, so we check `err.name === 'AbortError'` and don't show a red box.
- **Why the controller lives in a ref:** `handleSend` creates it and `handleStop` uses it later, and it must survive redraws without triggering one.