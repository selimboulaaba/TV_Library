import { TvType } from "../entities/tv.type.enum";
import { TvStatus } from "../entities/tv.status.enum";

export class CreateTvDto {
    title: string;
    description: string;
    poster: string;
    backdrop?: string;
    genre: string[];
    date: string;
    type: TvType;
    tmdbId: number;
    rating?: number;
    runtime?: number;
    seasons?: number;
    episodes?: number;
    status?: TvStatus;
    userId: string
}
