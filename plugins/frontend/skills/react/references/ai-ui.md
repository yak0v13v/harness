# AI interfaces

Patterns for chat and other UI that streams model output. SDKs in this area change quickly, so check the installed version and current documentation before writing code. Older examples (`ai/react`, `handleSubmit`, `StreamingTextResponse`) no longer apply.

## Architecture

- Call the model from the server. API keys never reach the client, including through `VITE_*` or `NEXT_PUBLIC_*`.
- On the endpoint: authenticate, rate-limit, cap input length and output tokens, and validate the body. Choose the model and system prompt on the server, and don't accept them from the client.
- With Vite, proxy `/api` to a separate backend in development.
- Pass the request's abort signal to the model call, so that a closed tab stops the spending. With resumable streams, a disconnect isn't a cancel, so stopping needs its own endpoint.

## Vercel AI SDK client

```tsx
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";

const { messages, sendMessage, status, stop, error, regenerate } = useChat({
  transport: new DefaultChatTransport({ api: "/api/chat" }),
});
const [input, setInput] = useState("");
```

- You own the input state. Send with `sendMessage({ text: input })`.
- `status` is `submitted`, `streaming`, `ready` or `error`.
- Render `message.parts` by `type`, since a message can hold text, tool calls, files and more. Don't assume a single string.
- On the server, `streamText` with `convertToModelMessages(messages)`, returned as a UI message stream. Helper names differ between major versions.

Without an SDK, read `response.body` through `TextDecoderStream`. Chunks don't align with characters, lines or events, so buffer until an event is complete.

## Behaviour

- Show a waiting state between sending and the first token, then the text as it arrives.
- Offer Stop while generating, and keep the partial answer.
- Prevent a second send while a response is running, but let the user keep typing the next message. Disabling the field also loses focus.
- On error, keep the conversation and the user's text, say what happened, and offer a retry.
- Follow new text only if the user is already at the bottom. If they scrolled up, leave the position and show a "jump to latest" button.
- Submit on Enter, new line on Shift+Enter, and ignore Enter during IME composition (`event.nativeEvent.isComposing`).
- Debounce requests made while typing (autocomplete), and abort the previous one.

## Rendering

- Treat model output as untrusted. Render Markdown without raw HTML or sanitize it, and restrict link and image URLs: an image URL can leak data.
- Incomplete Markdown is normal while streaming, so the renderer must tolerate it.
- Memoize finished messages so that each token renders only the last one. For fast streams, batch updates.
- Use message ids as keys, not indexes.
- Ask for confirmation before a tool does something irreversible, and show what it will do.

## Accessibility

- Use `role="log"` or a polite live region for the conversation, and avoid announcing every token: announce the finished message or larger pieces.
- Keep focus in the input after sending. Label the input and the Stop button.
- Don't show state by animation alone, and respect `prefers-reduced-motion`.

## Structure

Keep the transport and state in a hook, and keep `MessageList`, `Message` and `Composer` as components that only take props. They can then be tested with fixed messages, including partial and failed ones.
