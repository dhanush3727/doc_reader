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
  async *askStream(question: string): AsyncGenerator<string> {
    const res = await this.callOllama(question, true);

    if (!res.body) {
      throw new InternalServerErrorException('Ollama returned no stream');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (!line.trim()) continue;

        const data = JSON.parse(line) as {
          message?: { content: string };
          done: boolean;
        };

        if (data.message?.content) {
          yield data.message.content;
        }
      }
    }
  }
}
