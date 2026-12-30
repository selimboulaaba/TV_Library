import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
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
  sync(@Param('id') id: string, @Body() body: { userId: string; state?: MemberState; after?: number; join?: boolean }) {
    return this.parties.sync(id, body.userId, body.state, body.after, Boolean(body.join));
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
  message(@Param('id') id: string, @Body() body: { userId: string; text: string }) {
    return this.parties.message(id, body.userId, body.text);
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
