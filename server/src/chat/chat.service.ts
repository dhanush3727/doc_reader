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

  // This is the service that take users question and return the answer text.
  async ask(question: string): Promise<string> {
    try {
      const res = await fetch(this.ollamaUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }, // Tells ollama that our body is JSON

        // Converts our JavaScript Object to a JSON string,
        body: JSON.stringify({
          model: this.model, // Which model should answer.
          stream: false, // This tells ollama to wait until the whole answer is ready and send it back it once.

          // The list of role-tagged messages. The system message sets behavior, and the user message carries the question.
          messages: [
            {
              role: 'system',
              content: 'You are an assistent so answer briefly',
            },
            {
              role: 'user',
              content: question,
            },
          ],
        }),
      });

      console.log('Res', res);

      if (!res.ok) {
        throw new InternalServerErrorException('Ollama request failed');
      }

      const data = (await res.json()) as { message: { content: string } };

      console.log('data', data);

      return data.message.content;
    } catch {
      throw new ServiceUnavailableException('Ollama service is not available');
    }
  }
}
