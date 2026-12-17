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

  @Post('streams')
  async chatStream(@Body('question') question: string, @Res() res: Response) {
    for await (const token of this.chatService.askStream(question)) {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      }
      res.write(token);
    }

    res.end();
  }
}
