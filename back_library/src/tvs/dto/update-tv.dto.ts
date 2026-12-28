import { TvStatus } from '../entities/tv.status.enum';
import { Playback } from '../entities/tv.entity';

export class UpdateTvDto {
    status?: TvStatus;
    pauseAt?: string;
    playback?: Playback | null;
}
