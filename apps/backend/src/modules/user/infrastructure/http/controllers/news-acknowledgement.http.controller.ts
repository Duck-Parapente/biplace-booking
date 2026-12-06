import { JwtAuthGuard } from '@libs/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '@libs/guards/jwt.strategy';
import { NewsAcknowledgementService } from '@modules/user/application/news-acknowledgement.service';
import { Controller, Get, Header, HttpCode, Param, Post, Request, UseGuards } from '@nestjs/common';
import type { PendingNewsEntry } from 'shared';

@Controller('user/me/news')
@UseGuards(JwtAuthGuard)
export class NewsAcknowledgementHttpController {
  constructor(private readonly news: NewsAcknowledgementService) {}

  @Get('pending')
  @Header('Cache-Control', 'private, no-store')
  pending(@Request() req: { user: AuthenticatedUser }): Promise<PendingNewsEntry[]> {
    return this.news.pending(req.user.id.uuid);
  }

  @Post(':id/acknowledge')
  @HttpCode(200)
  async acknowledge(@Request() req: { user: AuthenticatedUser }, @Param('id') id: string) {
    await this.news.acknowledge(req.user.id.uuid, id);
    return { acknowledgementId: id };
  }
}
