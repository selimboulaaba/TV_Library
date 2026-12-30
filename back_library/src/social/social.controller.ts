import { Body, Controller, Get, NotFoundException, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { SocialService } from './social.service';
import { PartyService, MemberState } from './party.service';
import { FilterTvDto } from '../tvs/dto/filter-tv.dto';
import { TvType } from '../tvs/entities/tv.type.enum';

// Like the rest of the API, the caller says who they are with `userId`.
@Controller('social')
export class SocialController {
  constructor(private readonly social: SocialService) { }

  @Get(':userId/friends')
  friends(@Param('userId') userId: string) {
    return this.social.list(userId);
  }

  @Get(':userId/search')
  search(@Param('userId') userId: string, @Query('q') q: string) {
    return this.social.search(userId, q);
  }

  @Post('request')
  request(@Body() body: { userId: string; username: string }) {
    return this.social.request(body.userId, body.username);
  }

  @Post('respond')
  respond(@Body() body: { userId: string; requestId: string; accept: boolean }) {
    return this.social.respond(body.userId, body.requestId, Boolean(body.accept));
  }

  @Post('remove')
  remove(@Body() body: { userId: string; otherId: string }) {
    return this.social.remove(body.userId, body.otherId);
  }

  @Get(':userId/feed')
  feed(@Param('userId') userId: string, @Query('before') before?: string) {
    return this.social.feed(userId, before);
  }

  @Get(':userId/pulse')
  pulse(@Param('userId') userId: string) {
    return this.social.pulse(userId);
  }

  @Get(':userId/profile/:friendId')
  profile(@Param('userId') userId: string, @Param('friendId') friendId: string) {
    return this.social.profile(userId, friendId);
  }

  @Post('library')
  library(@Body() body: FilterTvDto & { friendId: string }) {
    return this.social.library(body.userId, body.friendId, body);
  }

  @Get(':userId/title/:type/:tmdbId')
  titleFriends(@Param('userId') userId: string, @Param('type') type: TvType, @Param('tmdbId') tmdbId: string) {
    return this.social.titleFriends(userId, type, Number(tmdbId));
  }
}

@Controller('parties')
export class PartyController {
  constructor(private readonly parties: PartyService) { }

  @Post()
  create(@Body() body: any) {
    return this.parties.create(body.userId, body);
  }

  @Post(':id/sync')
  sync(@Param('id') id: string, @Body() body: { userId: string; state?: MemberState; after?: number; join?: boolean; likesAfter?: number }) {
    return this.parties.sync(id, body.userId, body.state, body.after, Boolean(body.join), body.likesAfter);
  }

  @Post(':id/control')
  control(@Param('id') id: string, @Body() body: any) {
    return this.parties.control(id, body.userId, body);
  }

  @Post(':id/admin')
  admin(@Param('id') id: string, @Body() body: { userId: string; memberId: string; admin: boolean }) {
    return this.parties.setAdmin(id, body.userId, body.memberId, Boolean(body.admin));
  }

  @Post(':id/message')
  message(@Param('id') id: string, @Body() body: { userId: string; text: string; image?: { data: string; w: number; h: number } }) {
    return this.parties.message(id, body.userId, body.text, body.image);
  }

  @Post(':id/like')
  like(@Param('id') id: string, @Body() body: { userId: string; seq: number; like: boolean }) {
    return this.parties.like(id, body.userId, body.seq, body.like !== false);
  }

  // A chat photo. Ids can't be guessed and photos never change, so it caches for good.
  @Get('images/:imageId')
  async image(@Param('imageId') imageId: string, @Res() res: Response) {
    const img = await this.parties.image(imageId);
    if (!img) throw new NotFoundException();
    const data = img.data as unknown as { buffer?: Buffer } | Buffer;
    res.set({ 'Content-Type': img.mime, 'Cache-Control': 'private, max-age=604800, immutable' });
    res.send(Buffer.isBuffer(data) ? data : Buffer.from((data as { buffer: Buffer }).buffer));
  }

  @Post(':id/signal')
  signal(@Param('id') id: string, @Body() body: any) {
    return this.parties.signal(id, body.userId, body);
  }

  @Post(':id/invite')
  invite(@Param('id') id: string, @Body() body: { userId: string; friendIds: string[] }) {
    return this.parties.invite(id, body.userId, body.friendIds);
  }

  @Post(':id/leave')
  leave(@Param('id') id: string, @Body() body: { userId: string }) {
    return this.parties.leave(id, body.userId);
  }
}
