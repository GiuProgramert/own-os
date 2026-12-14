---
name: design-page
description: Design a web page on the pen.dev canvas (Pencil MCP) with the project's shadcn/ui design system, one .pen file per page. Design only, it doesn't write app code. Use when asked to design, mock up, redesign or restyle a page or screen, or to change the shared design kit.
---

# Design a page

The result is a design in `design/`, not code. **Don't change anything in `apps/` or `packages/`**: read them for context only. If the user also wants the page built, finish the design and get their approval first; building it is a separate task, outside this skill.

## Files

```
design/
  shadcn.lib.pen      shared kit: shadcn/ui components and theme variables
  pages/<page>.pen    one file per page, with all its screens and states
```

Every page file imports the kit under the alias `kit`, so components and theme live in one place. Never copy the kit's components or variables into a page file.

Name page files after the route, in kebab-case: `/posts` → `posts.pen`, `/posts/:postId` → `posts-detail.pen`, `/` → `home.pen`. Screens of the same page (mobile, empty, dialog open) go in the same file; another route gets its own file.

Only access existing `.pen` files through the Pencil MCP, never with Read, Grep or an editor. The one exception is creating a new page file (step 1).

## 1. Open the page file

1. Load the Pencil tools (`mcp__pencil__*`) if they are deferred.
2. If the page has no file yet, create `design/pages/<page>.pen` with exactly this, changing only the name:

   ```json
   {
     "version": "2.26",
     "imports": { "kit": "../shadcn.lib.pen" },
     "children": [{ "type": "page", "id": "page", "name": "Posts", "children": [] }]
   }
   ```

3. The MCP only works on files open in the editor. Run `code design/pages/<page>.pen` from the repo root, wait a few seconds and check that `get_app_state` lists it. If it doesn't, ask the user to open it in VS Code with the pen.dev extension, and wait.
4. Several files can be open at once: always pass the page's own `uri`.
5. Read pen.dev's docs with `read_skill`: `SKILL.md` (no path), `pen-schema.md` and `execute.md`, then `guide/design-system.md`, `guide/components.md` and `guide/web-app.md` (`guide/landing-page.md` for a marketing page). Follow them for the API, with two exceptions:
   - `components.md` says components can't be used across files. They can, through the import (step 3).
   - Don't use `get_style`, or other fonts and palettes, unless the user asks for a new look.

## 2. Agree on the page

Work out from the request and the code: the route, who uses the page and its main action, the data it shows (`packages/shared` has the real fields), and its states (loading, empty, error). Ask only about what would change the design and can't be found in the repo.

## 3. Design it

Everything from the kit has the `kit:` prefix, including the IDs inside its components:

| | Syntax |
| --- | --- |
| List the components | `Print(Get(n => n.reusable ? [n.name, n.id] : undefined).filter(Boolean))` |
| Read one, with its child IDs and slots | `Print(Get("kit:<id>"))` |
| Use one | `btn = Insert(parent, {type: "ref", ref: "kit:<id>", name: "Save"})` |
| Change its text, hide its icon | `Update(btn + "/kit:<childId>", {content: "Save"})`, `{enabled: false}` |
| Fill a slot | `Insert(card + "/kit:<slotId>", {...})` |
| Variables | `"$kit:--primary"`, `"$kit:--radius-lg"`, `"$kit:--font-sans"` |
| Light or dark | `theme: {"kit:Mode": "Dark"}` on the screen frame |

- Build from instances of the kit. If shadcn/ui has a component that the kit doesn't, add it to the kit (see "Change the kit"). Draw by hand only what shadcn/ui doesn't have.
- Hide unused slots with `enabled: false`: empty ones show as hatching.
- Use only the kit's variables for colors, fonts and radius, never raw values. Icons are `library: "lucide"`.
- One top-level frame per screen, named `<Page> · Desktop` (1440 wide) and `<Page> · Mobile` (390 wide), with `clip: true`, `fill: "$kit:--background"` and `theme: {"kit:Mode": "Light"}`. Place the next ones to the right with `FindEmptySpace`, states included: `<Page> · Empty`.
- Include the navigation from `apps/web/src/routes/__root.tsx`, so that the page looks as it will in the app.
- Use realistic content from the app's domain, not lorem ipsum.

## 4. Review it

1. `TakeScreenshot` each screen, with `"detail"` on the dense parts. Fix clipped or overlapping content, misalignment, weak contrast, visible slots and every warning `execute` returned.
2. `Copy` the desktop screen with `theme: {"kit:Mode": "Dark"}`, check it, then delete the copy unless the user wants to keep it.
3. `save` the file.

## 5. Hand it over

Tell the user:
- the file and the names of its screens, with the main choices in a sentence or two;
- what the code doesn't have yet: shadcn/ui components missing from `apps/web/src/components/ui`, and tokens missing from `apps/web/src/index.css`, with their light and dark values;
- that the `.pen` files need to be committed.

Then ask for feedback, apply it on the canvas and review again. If they left comments on the canvas, read them with `comments`.

## Change the kit

A change to `design/shadcn.lib.pen` affects every page, so tell the user what you will change and get their agreement first, unless they asked for it.

1. Open it (`code design/shadcn.lib.pen`) and use its own `uri`. Inside the kit there is no `kit:` prefix: `$--primary`, `theme: {Mode: "Dark"}`.
2. Add components to the `shadcn: design system components` frame with `reusable: true`, named like the existing ones (`Button/Outline`).
3. Its variables mirror `apps/web/src/index.css`: same names, with a light and a dark value. A variable that only exists in the kit is a missing token: include it in the handover.
4. `save` it. Page files that are already open keep the old kit: save them, then ask the user to close and reopen them.
