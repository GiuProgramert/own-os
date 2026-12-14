import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/** Lets anyone call a route (or every route of a controller) without logging in. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
