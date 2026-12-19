# Doc Reader
Building a small document reader project that if you upload any document the AI will look at that and give what inside the document. For this project I will going to learn
- Connect backend to LLM
- Streaming chat
- Upload and chunking: Upload a pdf, extract the text, split it into pieces
- Embeddings and pgvector: Store chunks as vectors in PostgreSQL
- RAG answers with sources: Retrieve the best chunks and answer from them
- Evaluation: A test set to measure answer quality
- Deploy: Put it somewhere you can show it

## 1. Connect the backend and LLM using Ollama
Before that we will learn something
- Ollama is a small web server on your laptop. When ollama runs, it listens on `localhost:11434` and accepts HTTP requests, just like your NestJS app listens on 5000. Your backend becomes a client that sends a request to Ollama and gets a reply. Using an LLM from code is just an HTTP call.

- Messages and roles: You don't send a single text to the model, you send a list of messages, each with a role:
`system`: Instructions about how the model should behave
`user`: What the person asks.
`assistant`: The model's earlier replies

- `stream: false`: This tells Ollama to wait until the whole answer is ready and send it back at once. So Ollama collects every token and sends one reply at the end.
- `stream: true`: Ollama sends each token to you as soon as it's ready.

- Then build a backend service and controller to connect LLM.

### What happen if we send a request from backend to ollama model
1. Send the request from post it will go to nestjs backend
2. Then nestjs builds the messages list (system + user) and send it to ollama with `fetch` like we send request from frontend to backend.
3. Ollama does three things before the model can answer:
- Load the model: If `qwen2.5:3b` isn't in memory yet, Ollama reads its weights from disk into RAM. This is why the first request is slow. By default the model then stays loaded for about 5 minutes, so the next requests are faster.
- Apply the chat template: The model doesn't understand a JSON list. Ollama converts your message into one long text with special markers showing who is speaking (system, user, assistant).
- Tokenize: The text is split into tokens and each piece becomes a number. Models only work with these numbers.
4. Inside the model: Generating the answer. The model first reads your whole prompt, then produces the answer one token at a time. 

## 2. Create streaming chat
1. Why streaming?
On the CPU, a full answer might take 10 to 20 seconds. With `stream: false` the user stares at a blank screen the whole time. With streaming, the first words appear within a moment and the rest flow in while they read. The total time is the same, but it feels much faster.

2. What Ollama sends when `stream: true`?
Instead of one big JSON reply, Ollama sends many small JSON objects, one per line, each carrying a token.

3. The async generator:
A normal function returns once. An async generator(`async *`) can hand out values one at a time with yield, whenever each is ready. The caller receives them with `for await`. It's perfect for tokens arrive over time.