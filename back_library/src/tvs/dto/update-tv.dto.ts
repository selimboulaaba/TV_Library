import { TvStatus } from '../entities/tv.status.enum';

export class UpdateTvDto {
    status?: TvStatus;
    pauseAt?: string;
}
