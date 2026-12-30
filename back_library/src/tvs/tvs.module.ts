import { Module } from '@nestjs/common';
import { TvsService } from './tvs.service';
import { TvsController } from './tvs.controller';
import { MongooseModule } from '@nestjs/mongoose';
import { tvSchema } from './entities/tv.entity';
import { userSchema } from './entities/user.entity';
import { friendshipSchema } from '../social/entities/friendship.entity';
import { activitySchema } from '../social/entities/activity.entity';
import { partyImageSchema, partyMemberSchema, partyMessageSchema, partySchema, partySignalSchema } from '../social/entities/party.entity';
import { ActivityService } from '../social/activity.service';
import { SocialService } from '../social/social.service';
import { PartyService } from '../social/party.service';
import { PartyController, SocialController } from '../social/social.controller';

@Module({
  imports: [MongooseModule.forFeature([
    { name: 'Tv', schema: tvSchema },
    { name: 'User', schema: userSchema },
    { name: 'Friendship', schema: friendshipSchema },
    { name: 'Activity', schema: activitySchema },
    { name: 'Party', schema: partySchema },
    { name: 'PartyMember', schema: partyMemberSchema },
    { name: 'PartyMessage', schema: partyMessageSchema },
    { name: 'PartySignal', schema: partySignalSchema },
    { name: 'PartyImage', schema: partyImageSchema },
  ])],
  controllers: [TvsController, SocialController, PartyController],
  providers: [TvsService, ActivityService, SocialService, PartyService],
})
export class TvsModule {
}
