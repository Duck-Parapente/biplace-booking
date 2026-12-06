import { JwtAuthGuard, OptionalJwtAuthGuard } from '@libs/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '@libs/guards/jwt.strategy';
import { NewsAcknowledgementService } from '@modules/user/application/news-acknowledgement.service';
import { Controller, Get, Header, HttpCode, Param, Post, Request, UseGuards } from '@nestjs/common';
import type { NewsFeedEntry } from 'shared';

@Controller()
export class NewsAcknowledgementHttpController {
  constructor(private readonly news: NewsAcknowledgementService) {}

  @Get('news')
  @UseGuards(OptionalJwtAuthGuard)
  @Header('Cache-Control', 'private, no-store')
  feed(@Request() req: { user?: AuthenticatedUser }): Promise<NewsFeedEntry[]> {
    return this.news.feed(req.user?.id.uuid);
  }

  @Post('user/me/news/:id/acknowledge')
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  async acknowledge(@Request() req: { user: AuthenticatedUser }, @Param('id') id: string) {
    await this.news.acknowledge(req.user.id.uuid, id);
    return { acknowledgementId: id };
  }
}
