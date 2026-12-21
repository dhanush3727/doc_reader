import {
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';

@Injectable()
export class ChatService {
  // Config the olllama url and model
  // api/chat - It accespts a list of messages with roles(system, user, assistant).
  private readonly ollamaUrl = 'http://localhost:11434/api/chat';
  private readonly model = 'qwen2.5:3b';

  // Use this message where ever we want in this service
  private buildMessages(question: string) {
    return [
      {
        // System instruction for the model
        role: 'system',
        content: 'You are an assistent so answer briefly',
      },
      {
        role: 'user',
        content: question,
      },
    ];
  }

  // Helper function that send the request to ollama
  private async callOllama(question: string, stream: boolean) {
    try {
      const res = await fetch(this.ollamaUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }, // Tells ollama that our body is JSON

        // Converts our JavaScript Object to a JSON string,
        body: JSON.stringify({
          model: this.model, // Which model should answer.
          stream: stream, // This tells ollama to wait until the whole answer is ready and send it back it once.

          // The list of role-tagged messages. The system message sets behavior, and the user message carries the question.
          messages: this.buildMessages(question),
        }),
      });

      if (!res.ok) {
        throw new InternalServerErrorException('Ollama request failed');
      }

      // To check the raw response that give ollama
      // const raw = await res.text();
      // console.log('raw', raw);

      return res;
    } catch {
      throw new ServiceUnavailableException('Ollama service is not available');
    }
  }

  // This is the service that take users question and return the answer text with stream false.
  async ask(question: string): Promise<string> {
    const res = await this.callOllama(question, false);

    const data = (await res.json()) as { message: { content: string } };

    return data.message.content;
  }

  // This service used to get the answer with stream true
  // Use the async generator: yields tokens one by one
  async *askStream(question: string): AsyncGenerator<string> {
    // Ask ollama to stream
    const res = await this.callOllama(question, true);

    if (!res.body) {
      throw new InternalServerErrorException('Ollama returned no stream');
    }

    // Tool to read the stream chunk by chunk
    // The getReader() function gives the reader that helps to read.
    const reader = res.body.getReader();

    // Converts raw bytes into text
    // We get only bytes which are numbers from 0 to 255 network only carries this.
    // So we use the TextDecoder for decode this.
    const decoder = new TextDecoder();

    // Holds an unfinished line between chunks
    let buffer = '';

    // Keep reading until the stream ends
    while (true) {
      // Wait for the next chunk
      const { done, value } = await reader.read();

      // Stream finished, leave the loop
      if (done) break;

      // bytes to text, added to the buffer
      // With stream, the decoder says "this isn't the final chunk, so I will keep the incomplete bytes and wait for the rest."
      buffer += decoder.decode(value, { stream: true });

      // Cut the buffer into lines
      const lines = buffer.split('\n');

      // remove the last piece of the array and keep it as the new buffer
      buffer = lines.pop() ?? '';

      // Each remaining line is complete
      for (const line of lines) {
        // Skip empty lines - An empty string is falsy in JavaScript, so !'' is true
        // Ex: if line is '' or '  \n'. So we skip this
        if (!line.trim()) continue;

        // Turn the line into an object
        const data = JSON.parse(line) as {
          message: { content: string };
          done: boolean; // True on Ollama's final line
        };

        // Only continue if there is real text
        if (data.message.content) {
          // hand this token to the caller now
          yield data.message.content;
        }
      }
    }
  }
}
