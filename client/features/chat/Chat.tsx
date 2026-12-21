"use client";

import { useEffect, useRef, useState } from "react";

type Message = {
  role: "user" | "assistant";
  content: string;
};

export function Chat() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]); // The whole conversations, start with empty
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const chatRef = useRef<HTMLDivElement>(null); // Autoscroll: points at the chat box so we can scroll it.
  const abortRef = useRef<AbortController | null>(null); //Cancel the request: holds the cancel handle of the current request.

  useEffect(() => {
    // useRef doesn't return the element itself. It returns an object with one property, current
    // Before the page is drawn, the chatRef.current is null, because the <div> doesn't exist yet.
    // After react draws the <div ref = {chatRef}>, React puts the real element into chatRef.current.
    // If the div is removed, React sets it back to null.
    const box = chatRef.current; // The chat box element.
    console.log(box);

    // Jump to the bottom of the box
    if (box) {
      // scrollTop used to get or set the numbers of pixels that the element content scrolled.
      box.scrollTop = box.scrollHeight; // jump to the bottom of the box.
      console.log(box.scrollHeight, box.clientHeight, box.scrollTop);
    }
  }, [messages]);

  // runs when the stop button is clicked
  const handleStop = () => {
    abortRef.current?.abort(); // cancel the request, if there is one
  };

  const handleSend = async () => {
    const currentQuestion = question.trim();
    if (isLoading || !currentQuestion) return;

    // AbortController: lets you cancel one or more ongoing async operations
    const controller = new AbortController();
    abortRef.current = controller; // Save it to handlestop can reach it.

    setIsLoading(true);
    setError("");
    setQuestion("");
    // Build a new array with user questions.
    // It helps to show the previous questions and answer in the UI
    setMessages((prev) => [
      ...prev, // keep all the old conversations
      { role: "user", content: currentQuestion }, // Add the user's message
      { role: "assistant", content: "" }, // Add an empty assistant message to fill token by token
    ]);

    try {
      const res = await fetch("http://localhost:5000/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: question.trim() }),
        signal: controller.signal, // connect this request to the cancel handle
      });

      if (!res.ok) {
        // the server replied, but with an error status like 503
        const data = (await res.json().catch(() => null)) as {
          message?: string;
        } | null; // read the error JSON, or null if it is not JSON
        throw new Error(data?.message ?? "Request failed"); // jump to catch with the server's message
      }

      if (!res.body) {
        // the response has no stream to read
        throw new Error("No response stream"); // jump to catch
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        const text = decoder.decode(value, { stream: true });
        // Build new array on every token
        setMessages((prev) =>
          // Go through every message with its position
          prev.map((m, i) =>
            // Check that is assistant message if yes add the new text with previous one.
            i === prev.length - 1 ? { ...m, content: m.content + text } : m,
          ),
        );
      }
    } catch (err) {
      const stoppedByUser =
        err instanceof DOMException && err.name === "AbortError"; // Check that the error came from abort()

      // only show an error box for real failures not stopped by user
      if (!stoppedByUser) {
        if (err instanceof TypeError) {
          setError("Cannot reach the server. Is the backend running?");
        } else if (err instanceof Error) {
          setError(err.message);
        } else {
          setError("Something went wrong");
        }
      }

      // Clean up the empty assistant bubble, if nothing ever arrived
      // That used to remove the empty gray color in the UI
      setMessages((prev) =>
        // Drop the last item only when it is empty
        prev[prev.length - 1]?.content === "" ? prev.slice(0, -1) : prev,
      );
    } finally {
      abortRef.current = null; // Forgot the finished request's handle
      setIsLoading(false);
    }
  };

  return (
    <main className="mx-auto flex max-w-2xl w-full flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold">Chat girl</h1>

      <div
        ref={chatRef}
        className="flex h-100 flex-col gap-3 overflow-y-auto p-4"
      >
        {messages.map((m, i) => (
          <div
            key={i}
            className={`max-w-[85%] whitespace-pre-wrap rounded-lg p-3 ${
              m.role === "user"
                ? "self-end bg-blue-600 text-white" // user bubbles: right side, blue
                : "self-start bg-gray-100 text-black" // assistant bubbles: left side, gray
            }`}
          >
            {m.content ||
              (isLoading && i === messages.length - 1 ? "Thinking..." : "")}
          </div>
        ))}
      </div>

      {error && (
        <div className="rounded border border-red-400 bg-red-50 p-3 text-red-700">
          {error}
        </div>
      )}

      <textarea
        className="rounded border p-3"
        rows={3}
        placeholder="Ask a question..."
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        disabled={isLoading}
      />

      {isLoading ? (
        <button
          className="rounded bg-red-600 px-4 py-2 text-white"
          onClick={handleStop}
        >
          Stop
        </button>
      ) : (
        <button
          className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
          onClick={handleSend}
          disabled={isLoading || !question.trim()}
        >
          {isLoading ? "Generating ..." : "Send"}
        </button>
      )}
    </main>
  );
}
