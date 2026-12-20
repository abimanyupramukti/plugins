# Explain block: an animated picture of a new topic

One block that shows a topic's shape at first sight, then lets the reader open any part and go
deeper. Use it on any page, a plan included, that introduces how something new works, before the
text and code.
Part of the document format: [index.md](index.md) lists every block and where it is.

## Contents

- Explain
- Shapes
- Looks
- Going deeper
- Drawing your own
- Rules for a good scene

## Explain

The first record names the scene; each record after `---` is one part, in the order it plays.
On the page the parts appear one by one with a one-line caption (play, pause, ← →). A click on a
part, or Enter, opens its detail; Esc climbs back up to the part it
came from. The buttons and keys scroll to the selected part; at 700px or less the buttons sit in a bar at
the bottom. Printed, the scene becomes a
numbered list of every part, note and detail, deeper levels nested.

````markdown
```explain
title: What draws a UIView
shape: layers
---
part: UIView
look: touch
note: Takes touches and lays out its subviews.
detail: A view decides **where** things go and **who** gets a tap.
---
part: CALayer
look: pixels
note: Holds the pixels and the geometry.
---
part: Core Animation
look: merge
note: Composites every layer on the GPU.
---
part: Metal
look: mesh
note: Talks to the GPU.
```
````

| Key | Where | Meaning |
|---|---|---|
| `title` | first record | The scene's name, shown in the header and the breadcrumb |
| `shape` | first record | `layers`, `nest`, `flow` or `free` (see Shapes) |
| `id` | first record | Needed only when another part goes `deeper:` into this scene |
| `context` | first record, `nest` | The dashed outer box, such as `superview` |
| `size`, `draw` | first record, `free` | See Drawing your own |
| `part` | each part | Its name, shown on the picture |
| `note` | each part | One line, at most 16 words; the caption while it plays |
| `detail` | each part | Opens on click; markdown, `detail: \|` for several lines and code |
| `look` | each part, not `free` | A built-in picture of what the part does (see Looks) |
| `draw` | each part, not `free` | Your own picture instead of `look` (see Drawing your own) |
| `mark` | each `nest` part | `offset`, `origin` or `children` (see Shapes) |
| `deeper` | each part | The `id` of the scene this part opens |

A note over 16 words stops the build; a detail over 60 words is a warning to split it with
`deeper:`.

## Shapes

Pick the shape the topic really has, not the one that is easiest to write.

| Shape | Parts | Use it for | Plays as |
|---|---|---|---|
| `layers` | 2 to 6 | A stack where each level sits on the one below (UIKit over Core Animation over Metal, OSI) | The stack explodes apart; each slab slides out in turn |
| `nest` | 2 to 4 | Things inside things (superview, frame, bounds; margin, border, padding) | Each box lights up from the outside in |
| `flow` | 2 to 5 | Steps that hand off to each other (layer tree to render server to GPU) | A pulse runs along each arrow |
| `free` | 1 to 8 | A shape none of the others has; you draw it | Your parts and hints light up in turn |

A `nest` part can carry one `mark`. `offset` and `origin` show only while that part is
selected; `children` is always drawn, as part of the box:

- `offset x y`: two measured lines, from the outer box's edges to this box, labelled `x` and `y`
  (or your two labels, as `mark: offset left top`). The first part's offset needs `context:`.
- `origin 0,0`: arrowed axes at the box's own top-left corner with the label.
- `children`: three child boxes drawn inside it.

## Looks

A look draws what the part does on its slab, node or box, and animates while the part is
selected, so each part is remembered by its job, not only its name.

| Look | Shows | Moves |
|---|---|---|
| `touch` | Layout boxes and a finger tap | The tap ripples, the boxes settle |
| `pixels` | A rounded, shadowed bitmap | Pixels fill in |
| `merge` | Three offset layers | They merge into one |
| `mesh` | A triangle mesh | Triangles rasterise in order |
| `tree` | A small tree of nodes | Nodes light up |
| `process` | A window with work bars | Bars fill |
| `frame` | A screen and a time line | The screen flashes on each tick |
| `queue` | Slots with items | Items move along |
| `storage` | A database cylinder | Its bands light up |
| `network` | Three linked nodes | Packets travel |
| `clock` | A dial | The hand turns |
| `lock` | A padlock | The shackle lifts |

When no look fits the part, draw one (below) rather than borrowing a look that means something
else.

## Going deeper

Give the deeper scene an `id`, write it as its own `explain` block anywhere in the document, and
point a part at it with `deeper:`. The deeper block is shown only inside its parent, behind a
"Go deeper" button in the part's detail, with a breadcrumb back. A scene may go deeper again. Each
deeper scene opens from one part only, and a `deeper:` that leads back to itself stops the build.
A section left with nothing but deeper scenes is dropped from the page.

````markdown
```explain
title: The view
shape: flow
---
part: UIView
note: Takes touches and lays out its subviews.
deeper: inside-uiview
---
part: Screen
note: Shows the result.
```

```explain
id: inside-uiview
title: Inside a UIView
shape: nest
context: superview
---
part: frame
mark: offset
note: Where the view sits in its superview.
---
part: bounds
mark: origin
note: The view's own drawing space.
---
part: subviews
mark: children
note: Children, drawn inside the bounds.
```
````

## Drawing your own

`draw: |` takes SVG on the indented lines below it. A part's drawing sits on a 100 by 100 grid.
In a `flow` scene where any part has `draw:`, every box grows so each picture shows at that full
size with the name under it, so short text in it stays readable. A `nest` box shows the drawing
as a small corner icon, so keep text out of it there.
A free scene sets `size: WIDTHxHEIGHT` (up to 800x500) and draws everything, marking each part
with `data-part="<part id>"` and anything to show only while a part is selected with
`data-hint="<part id>"`. A part's id is its name in lowercase letters and digits, every other
run of characters becoming one `-` (`Render server` is `render-server`); two names with the same
id, such as `C++` and `C#`, stop the build. Every part needs one `data-part`, and a `data-part`
cannot sit inside another. Put `slide` on an element without its own `transform`.

````markdown
```explain
title: A request round trip
shape: free
size: 420x160
draw: |
  <g data-part="client"><rect class="line" x="20" y="50" width="100" height="60" rx="2"/><text x="70" y="85" text-anchor="middle">Client</text></g>
  <g data-part="server"><rect class="line" x="300" y="50" width="100" height="60" rx="2"/><text x="350" y="85" text-anchor="middle">Server</text></g>
  <path class="line march" data-hint="server" d="M120 80H300"/>
---
part: Client
note: Sends the request.
---
part: Server
note: Answers it.
```
````

The build accepts only `g`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `path`,
`text` and `tspan`, with geometry in numbers, `transform` (translate, scale, rotate),
`text-anchor`, `style="--i: 2"` to stagger an animation, and these classes; anything else stops
the build at its line. There is no `fill`, `stroke` or colour: the page's ink and greys only.

| Class | Draws | Class | Moves, while its part is selected |
|---|---|---|---|
| `line` | A grey outline | `pulse` | Fades in and out |
| `fill` | A soft ink fill | `blink` | Flashes |
| `dot` | A solid ink dot | `slide` | Nudges up and back |
| `faint` | Half strength | `fill-in` | Fills in, staggered by `--i` |
| `strong` | Ink outline or bold text | `ripple` | A circle ripples out |
| `label` | Small caps text | `march` | A dashed line runs |

## Rules for a good scene

Each rule comes from a scene that confused a reader.

1. **One scene, one idea.** Show only what the first glance needs; put the rest in `detail:` or a
   `deeper:` scene.
2. **Draw how it really works.** If two things are one rectangle measured two ways, draw one
   rectangle, not two boxes.
3. **Every line says what it is.** A line, arrow or dot without a label reads as a mistake;
   label it or leave it out.
4. **Hints show only with their part.** A measurement or arrow belongs to one part: mark it with
   `data-hint` (or `mark:`) so it appears when that part is selected.
5. **Measure in the gap you measure.** A distance is a line with end ticks across that gap, its
   label beside it, never crossing another line.
6. **Each part looks like its job.** Give every part a `look:` or `draw:` that shows what it
   does, so the parts are told apart without reading.
7. **Selection is a tint, never a border.** The page tints the selected part; don't draw
   outlines to mark it.
