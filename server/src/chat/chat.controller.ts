import { Body, Controller, Post, Res } from '@nestjs/common';
import { ChatService } from './chat.service';
import type { Response } from 'express';

@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post()
  async chat(@Body('question') question: string) {
    const answer = await this.chatService.ask(question);

    return { answer };
  }

  @Post('stream')
  async chatStream(@Body('question') question: string, @Res() res: Response) {
    // Runs once per token, as each arrives
    for await (const token of this.chatService.askStream(question)) {
      // True only before the first write
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8'); // Tell the client it is plain text
      }
      res.write(token); // Send this token to the client immediately
    }

    res.end(); // Tell the client the response is finished
  }
}
