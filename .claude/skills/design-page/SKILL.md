---
name: design-page
description: Design a web page on the pen.dev canvas (Pencil MCP) following the project's design guide (the shadcn/ui kit in design/shadcn.lib.pen), one .pen file per page. Design only, it doesn't write app code. Use when asked to design, mock up, redesign or restyle a page or screen, or to change the design guide.
---

# Design a page

The result is a design in `design/`, not code. **Don't change anything in `apps/` or `packages/`**: read them for context only. If the user also wants the page built, finish the design and get their approval first; building it is a separate task, outside this skill.

## Files

```
design/
  shadcn.lib.pen      the design guide ("the kit"): shadcn/ui components and theme variables
  pages/<page>.pen    one file per page, with all its screens and states
```

**The kit is the project's design guide**, and the only one: don't look for another or make up a style. Every page follows it as it is.

Every page file imports the kit under the alias `kit`, so components and theme live in one place. Never copy the kit's components or variables into a page file.

Name page files after the route, in kebab-case: `/posts` → `posts.pen`, `/posts/:postId` → `posts-detail.pen`, `/` → `home.pen`. Screens of the same page (mobile, empty, dialog open) go in the same file; another route gets its own file.

Only access existing `.pen` files through the Pencil MCP, never with Read, Grep or an editor. The one exception is creating a new page file (step 1). If the user mentions one with `@`, its JSON gets attached to the message: take only the path from it and work through the MCP.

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
5. Read pen.dev's docs with `read_skill`: `SKILL.md` (no path), `pen-schema.md` and `execute.md`, then `guide/design-system.md`, `guide/components.md` and `guide/web-app.md` (`guide/landing-page.md` for a marketing page). Follow them for the API, with three exceptions:
   - `components.md` says components can't be used across files. They can, through the import (step 3).
   - Don't use `get_style`, or other fonts and palettes, unless the user asks for a new look.
   - Their examples restyle components and replace parts of them (`Replace`, padding on slots). Here, follow "Use the components as they are" in step 3.

## 2. Agree on the page

Work out from the request and the code: the route, who uses the page and its main action, the data it shows (`packages/shared` has the real fields), and its states (loading, empty, error). Ask only about what would change the design and can't be found in the repo.

## 3. Design it

Everything from the kit has the `kit:` prefix, including the IDs inside its components:

|                                        | Syntax                                                                     |
| -------------------------------------- | -------------------------------------------------------------------------- |
| List the components                    | `Print(Get(n => n.reusable ? [n.name, n.id] : undefined).filter(Boolean))` |
| Read one, with its child IDs and slots | `Print(Get("kit:<id>"))`                                                   |
| Use one                                | `btn = Insert(parent, {type: "ref", ref: "kit:<id>", name: "Save"})`       |
| Change its text, hide its icon         | `Update(btn + "/kit:<childId>", {content: "Save"})`, `{enabled: false}`    |
| Fill a slot                            | `Insert(card + "/kit:<slotId>", {...})`                                    |
| Variables                              | `"$kit:--primary"`, `"$kit:--radius-lg"`, `"$kit:--font-sans"`             |
| Light or dark                          | `theme: {"kit:Mode": "Dark"}` on the screen frame                          |

### Use the components as they are

Every component on a page is an instance (`type: "ref"`) of the kit, never a redrawn or detached copy. **Don't override a component's size, padding or text style. Pick another variant, or ask.** The same goes for its colors, border, radius and gaps.

You can change only:

- on the instance: `name`, position, `width` (and `height: "fill_container"`, such as for a sidebar), and `opacity: 0.5` for a disabled state;
- on the parts inside it: `content` of a text, `icon` of an icon, and `enabled: false` to hide a part;
- on a slot: its children, `height: "fit_content"` so that they fit, and the `gap` between them. Hide unused slots with `enabled: false`: empty ones show as hatching.

Don't replace a part with something else: `Replace`, or an override with a `type`, is only for slots.

When no component fits (a password field with a "Forgot password?" link, a focused input), don't adapt one on the page. In this order:

1. Look for another variant: list all the components, not only the first that looks right.
2. Solve it with the layout around the component, such as a link below the field.
3. Ask the user whether to add a component or variant to the kit (see "Change the kit"), and say which one. Draw by hand only what shadcn/ui doesn't have, and say so in the handover.

### Build the screens

- Use only the kit's variables for colors, fonts and radius, never raw values. Icons are `library: "lucide"`.
- For text outside components, such as a title in a card's slot, use the size, weight and line height of a similar text in the kit (`Modal/Left`, `Card Plain`).
- One top-level frame per screen, named `<Page> · Desktop` (1440 wide) and `<Page> · Mobile` (390 wide), with `clip: true`, `fill: "$kit:--background"` and `theme: {"kit:Mode": "Light"}`. Place the next ones to the right with `FindEmptySpace`, states included: `<Page> · Empty`.
- Include the app navigation (`apps/web/src/routes/_app.tsx`) on the pages people use inside the app. Leave it out of login, sign-up, password reset and similar pages.
- Use realistic content from the app's domain, not lorem ipsum.

## 4. Review it

1. Run this check with `execute`. It lists changed components and raw values. Fix every line it prints, or ask the user about it. Don't hand over a design with changes you haven't mentioned.

   ```js
   const slots = new Set(Get((n) => (n.slot ? n.id : undefined)).filter(Boolean));
   const root = ["id", "type", "ref", "name", "x", "y", "width", "enabled", "descendants"];
   const found = [];
   const props = (o, ok) =>
     Object.keys(o).filter((k) => !ok.includes(k) && !(k === "opacity" && [0.5, 1].includes(o[k])));
   const check = (n) => {
     if (typeof n !== "object") return;
     if (n.type === "ref") {
       const bad = props(n, n.height === "fill_container" ? [...root, "height"] : root);
       if (bad.length) found.push([n.name, n.id, bad]);
       for (const [part, o] of Object.entries(n.descendants || {})) {
         const slot = slots.has(part.split("/").pop());
         if (o.type && !slot) found.push([n.name, n.id, part, "replaced with a " + o.type]);
         else if (!o.type) {
           const ok = slot
             ? ["children", "gap", "enabled", ...(o.height === "fit_content" ? ["height"] : [])]
             : ["content", "icon", "enabled"];
           const bad = props(o, ok);
           if (bad.length) found.push([n.name, n.id, part, bad]);
         }
         if (o.type) check(o);
         else (o.children || []).forEach(check);
       }
     } else {
       const raw = ["fill", "stroke", "fontFamily", "cornerRadius"].filter(
         (k) => n[k] && !JSON.stringify(n[k]).includes("$kit:"),
       );
       if (raw.length) found.push([n.name, n.id, "raw value", raw]);
     }
     (n.children || []).forEach(check);
   };
   Pages().forEach((p) => check(Get(p.id)));
   found.forEach((f) => Print(f));
   Print(found.length + " to fix");
   ```

2. `TakeScreenshot` each screen, with `"detail"` on the dense parts. Fix clipped or overlapping content, misalignment, weak contrast, visible slots and every warning `execute` returned.
3. `Copy` the desktop screen with `theme: {"kit:Mode": "Dark"}`, check it, then delete the copy unless the user wants to keep it.
4. `save` the file.

## 5. Hand it over

Tell the user:

- the file and the names of its screens, with the main choices in a sentence or two;
- anything that departs from the kit, and why;
- what the code doesn't have yet: shadcn/ui components missing from `apps/web/src/components/ui`, and tokens missing from `apps/web/src/index.css`, with their light and dark values;
- that the `.pen` files need to be committed.

Then ask for feedback, apply it on the canvas and review again. If they left comments on the canvas, read them with `comments`.

## Change the kit

A change to `design/shadcn.lib.pen` affects every page, so tell the user what you will change and get their agreement first, unless they asked for it.

1. Open it (`code design/shadcn.lib.pen`) and use its own `uri`. Inside the kit there is no `kit:` prefix: `$--primary`, `theme: {Mode: "Dark"}`.
2. Add components to the `shadcn: design system components` frame with `reusable: true`, named like the existing ones (`Button/Outline`).
3. Its variables mirror `apps/web/src/index.css`: same names, with a light and a dark value. A variable that only exists in the kit is a missing token: include it in the handover.
4. `save` it. Page files that are already open keep the old kit: save them, then ask the user to close and reopen them.
