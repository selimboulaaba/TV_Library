import { Controller, Get, Post, Body, Patch, Param, Delete, Put, Query } from '@nestjs/common';
import { TvsService } from './tvs.service';
import { CreateTvDto } from './dto/create-tv.dto';
import { UpdateTvDto } from './dto/update-tv.dto';
import { FilterTvDto } from './dto/filter-tv.dto';
import { TvType } from './entities/tv.type.enum';
import { CreateUserDto } from './dto/create-user.dto';
import { LoginUserDto } from './dto/login.dto';

@Controller('tvs')
export class TvsController {
  constructor(private readonly tvsService: TvsService) { }

  @Post()
  create(@Body() createTvDto: CreateTvDto) {
    return this.tvsService.create(createTvDto);
  }

  @Post("paginate")
  findAll(@Body() filter: FilterTvDto) {
    return this.tvsService.findAll(filter);
  }

  @Get('stats/:userId')
  stats(@Param('userId') userId: string, @Query('type') type?: TvType) {
    return this.tvsService.stats(userId, type);
  }

  @Post('sync')
  sync(@Body() body: { userId: string }) {
    return this.tvsService.syncAiring(body.userId);
  }

  @Get('tmdb/:id/:type')
  findOneByTMDB(@Param('id') id: string, @Param('type') type: TvType, @Query('userId') userId?: string) {
    return this.tvsService.findbyTMDBId(+id, type, userId);
  }

  @Post('owned')
  owned(@Body() body: { userId: string; items: { tmdbId: number; type: TvType }[] }) {
    return this.tvsService.owned(body.userId, body.items);
  }

  @Patch(':id/meta')
  refreshMeta(@Param('id') id: string, @Body() meta: Record<string, unknown>) {
    return this.tvsService.refreshMeta(id, meta);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() changes: UpdateTvDto) {
    return this.tvsService.update(id, changes);
  }

  @Put('pauseAt/:id')
  updatePausedAt(@Param('id') id: string, @Body() body: UpdateTvDto) {
    return this.tvsService.updatePausedAt(id, body.pauseAt);
  }

  @Put('status/:id')
  updateStatus(@Param('id') id: string, @Body() body: UpdateTvDto) {
    return this.tvsService.updateStatus(id, body.status);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.tvsService.remove(id);
  }

  @Get('user/:id')
  getUser(@Param('id') id: string) {
    return this.tvsService.getUser(id);
  }

  @Patch('user/:id/avatar')
  setAvatar(@Param('id') id: string, @Body() body: { seed: string }) {
    return this.tvsService.setAvatar(id, body.seed);
  }

  @Patch('user/:id/account')
  updateAccount(@Param('id') id: string, @Body() body: { currentPassword: string; username?: string; newPassword?: string }) {
    return this.tvsService.updateAccount(id, body);
  }

  @Post('/register')
  createUser(@Body() createUserDto: CreateUserDto) {
    return this.tvsService.createUser(createUserDto);
  }

  @Post('/login')
  loginUser(@Body() loginUserDto: LoginUserDto) {
    return this.tvsService.login(loginUserDto);
  }
}
