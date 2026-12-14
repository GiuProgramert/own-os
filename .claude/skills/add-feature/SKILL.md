---
name: add-feature
description: Add or extend a feature in this monorepo, from the shared types and the NestJS module (controller, service, repository) to the web page. Use when asked to add an endpoint, a resource, a CRUD or a page that needs API data.
---

# Add a feature

Work in the order below and skip the layers the feature doesn't need. The examples use a `posts` feature. `CLAUDE.md` has the repo's rules; this is the workflow.

## 1. Shared types

Put request and response types in `packages/shared/src/posts.ts`, and re-export them from `src/index.ts` with `export type * from "./posts.js";`. They describe the JSON, so dates are `string`.

```ts
/** A post, as returned by the API. */
export interface PostResponse {
  id: number;
  title: string;
  createdAt: string;
}

/** Request body of `POST /api/posts`. */
export interface CreatePostRequest {
  title: string;
}
```

## 2. Database

If the feature needs a new or changed table, follow the `db-change` skill first. The repository uses the row types it exports (`Post`, `NewPost`).

## 3. API

One folder per feature in `apps/api/src`:

```
posts/
  posts.module.ts       controllers: [PostsController], providers: [PostsService, PostsRepository]
  posts.controller.ts   HTTP only: routes, params, status codes
  posts.service.ts      business rules, validation, row → response
  posts.repository.ts   Drizzle queries
```

Add `PostsModule` to `imports` in `app.module.ts`.

Each layer only calls the next one: controller → service → repository.

**Repository**: the only place that injects the database or writes queries. It takes and returns row types, returns `undefined` when there is no row, and never throws HTTP exceptions. Writes that must succeed or fail together go in one repository method, inside `this.db.transaction(async (tx) => { ... })`, using `tx` for every query.

```ts
@Injectable()
export class PostsRepository {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  async findById(id: number): Promise<Post | undefined> {
    const [post] = await this.db.select().from(posts).where(eq(posts.id, id));
    return post;
  }

  async create(data: NewPost): Promise<Post> {
    const [post] = await this.db.insert(posts).values(data).returning();
    return post;
  }
}
```

`InjectDrizzle` comes from `@nestjs/drizzle`, `NodePgDatabase` from `drizzle-orm/node-postgres` (`import type`), and operators such as `eq` from `drizzle-orm`.

**Service**: injects the repository, never the database. It maps rows to the shared response type, so new columns don't leak into the API.

```ts
@Injectable()
export class PostsService {
  constructor(private readonly postsRepository: PostsRepository) {}

  async findOne(id: number): Promise<PostResponse> {
    const post = await this.postsRepository.findById(id);
    if (!post) throw new NotFoundException(`Post ${id} not found`);
    return toResponse(post);
  }
}

function toResponse(post: Post): PostResponse {
  return { id: post.id, title: post.title, createdAt: post.createdAt.toISOString() };
}
```

**Controller**: `@Controller('posts')`, without `api`. Parse params with Nest's pipes: `@Param('id', ParseIntPipe) id: number`.

- Every route needs a logged-in user. Get it with `@CurrentUser() user: CurrentUserResponse` and pass `user.id` to the service when the data belongs to a user. Only add `@Public()` if the user asked for a public route.
- Import injected classes as values: `import type { PostsService }` breaks dependency injection at runtime.
- A feature without a database (such as health) has no repository.
- To use another feature's data, import its module and inject its service (the module must list it in `exports`), not its repository.
- There is no validation library. TypeScript doesn't check request bodies at runtime, so type them as `Partial<CreatePostRequest> | undefined`, check them in the service and throw `BadRequestException`. If that gets unwieldy, suggest a library and ask before adding it.

## 4. Web

Add the route file in `apps/web/src/routes/_app`, the pages that need login (`posts/index.tsx` for `/posts`, `posts/$postId.tsx` for `/posts/:postId`). Follow `_app/index.tsx` for fetching: `apiFetch('/posts')` from `@/lib/api`, which throws on an error status, and show loading and error states. Add a `<Link>` in `_app.tsx` if the page belongs in the navigation.

## 5. Check

1. `pnpm build` regenerates `routeTree.gen.ts`, then `pnpm typecheck` and `pnpm lint`.
2. Run `pnpm dev` in the background and call the new endpoints, including a bad request and a missing id. Stop it when done. If a port is busy, say so instead of stopping the other process.
3. Report what was checked. If the database isn't available or the migration isn't applied, say that the queries weren't tested.
