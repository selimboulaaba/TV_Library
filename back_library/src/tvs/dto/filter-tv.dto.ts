import { TvStatus } from "../entities/tv.status.enum";
import { TvType } from "../entities/tv.type.enum";

export type TvSort = 'smart' | 'updated' | 'added' | 'title' | 'year' | 'rating';

export class FilterTvDto {
    type: TvType;
    page: number;
    status: TvStatus;
    title: string;
    userId: string;
    genre?: string;
    sort?: TvSort;
    order?: 'asc' | 'desc';
    limit?: number;
}
