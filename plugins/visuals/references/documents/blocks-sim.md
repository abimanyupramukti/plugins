# Sim block: a figure the reader plays

A drawing that runs: the reader presses Play, switches one thing and sees what else changes. With a
question, the reader guesses first and the explanation opens only after they have watched. Use it in
a lesson for an idea that is about something happening, such as work spreading over cores. For the
parts of a structure use `explain`; for a still flow use `mermaid`.
Part of the document format: [index.md](index.md) lists every block and where it is.

## Contents

- Sim
- Sim scenes
- The sim kit
- Rules for a good sim

## Sim

````markdown
```sim
title: Colouring the view
scene: pixel-trips.js
size: 560x636
text: |
  A view of 12 by 12 has 144 [pixels](part:tile). Press Play and follow the [marked pixel](part:mark).
modes: cpu = CPU, one by one | gpu = Shader
reads: Trips from the CPU | Pixels coloured
question: Now the GPU colours them with a shader. How many trips will the CPU make?
a: 1
b: 36
c: 144
answer: a
truth: The CPU made one trip.
after: 5.9
explain: |
  It sent [the function](part:function) once, and the GPU ran it on many cores at the same time.
```
````

| Key | Meaning |
|---|---|
| `title` | The figure's name, above the drawing |
| `scene` | The drawing: a `.js` file next to the document (see Sim scenes) |
| `size` | `WIDTHxHEIGHT` of the drawing, 200 to 800 each; 560 wide suits a phone too |
| `text` | What the reader needs before pressing Play; one line, or text and code after `\|` |
| `modes` | `id = Label`, separated by ` \| `; the scene gets the id. One mode shows no switch |
| `reads` | One to three counters under the drawing, separated by ` \| ` |
| `question` | Optional. Asked under the text, with `a:` to `d:`, `answer`, `truth`, `after` and `explain` |
| `truth` | One sentence saying what happened, shown after "You guessed …" |
| `after` | Seconds the reader watches before the explanation opens |
| `explain` | Why it happened; one line, or text and code after `\|` |

`[words](part:name)` inside a sim block colours the words, and pointing at them or tapping them fades
every other named part. A part hidden with `kit.show` is shown while pointed at. Give every group a
part name, because what has none never fades.

With a question, the first mode plays at once and the others open after a guess. With one mode, Play
opens after a guess. "I'm not sure" is always added, and the guess can change until the explanation
opens. A reload starts over. Nothing moves until Play, and a figure scrolled out of view pauses. Keys:
Tab reaches every control and coloured word, ← → move between modes, Space and Enter press. Printed,
the explanation is open and the controls are gone.

## Sim scenes

A scene is one JavaScript object. `draw` makes the parts once. `paint` places them for one moment and
returns one value for each of `reads`.

```js
({
  draw(kit) {
    const view = kit.iso(280, 200);
    this.block = kit.group(kit.svg, "mark", "mark");
    kit.box(this.block, view, { x: -40, y: -40, width: 80, depth: 80, height: 20 });
  },

  length(mode) {
    return 4;
  },

  paint(kit, time, mode) {
    const progress = kit.ease(time / 4);
    kit.move(this.block, 0, -60 * progress);
    return [`${Math.round(progress * 100)}%`];
  },
})
```

- `length(mode)` is optional: the seconds after which the figure stops. Without it the figure runs on.
- `keepsTime: true` is optional: switching modes keeps the moment instead of starting over.
- `paint` depends only on `time` and `mode`, so a restart or a slower speed always shows the same
  thing. Work out every value from `time`; never count calls.
- Only the kit draws. The build refuses a scene that names the page, the network, timers, random
  numbers or styles, so don't use these as names of your own: `document`, `window`, `globalThis`,
  `process`, `constructor`, `fetch`, `import`, `require`, `eval`, `Function`, `Date`, `style`,
  `setAttribute`, `classList`. They are fine inside quoted labels.

The build also rehearses every scene: it draws it and paints each mode every half second, for up to
12 seconds, and at its last moment. It stops with the document's line when the scene throws, draws with a broken number,
returns the wrong number of values, or lacks a part the text points at. It can't see whether the
drawing looks right: open the page, play each mode and look.

## The sim kit

Points are `[x, y]` in the drawing's own size. `kit.iso(centreX, centreY)` returns a function that
turns a place on a floor, `(x, y, z)`, into a point: `x` runs down to the right, `y` down to the left
and `z` up. Draw what is further back first.

| Call | Makes |
|---|---|
| `kit.group(parent, part, look)` | A group. `part` is the name `part:` words point at; `""` for none |
| `kit.box(parent, project, { x, y, z, width, depth, height })` | A solid block, returned as its three faces |
| `kit.shape(parent, points, look)` | A closed shape |
| `kit.line(parent, points, look)`, `kit.dot(parent, point, radius)` | A line, a dot |
| `kit.text(parent, point, words, { look, anchor })` | A label facing the reader |
| `kit.flatText(parent, project, [x, y, z], words, look)` | Words lying on the floor or on a block |
| `kit.callout(parent, from, to, words, look)` | A dot, a line and a label for one part |
| `kit.faces(project, bounds)` | A block's `top`, `left` and `right` points, for `shape` or `points` |

| Call | Changes |
|---|---|
| `kit.move(element, x, y)`, `kit.fade(element, amount)` | Its place, its strength from 0 to 1 |
| `kit.reshape(box, project, bounds)`, `kit.points(element, points)` | A block's size, a shape's outline |
| `kit.write(element, words)`, `kit.clear(group)` | A label's words, a group's content |
| `kit.show(element, on)`, `kit.dim(element, on)` | Hides it, or fades it as not in use in this mode |
| `kit.mark(group, on)` | The followed part: hollow until `on` |
| `kit.clamp(v)`, `kit.ease(v)`, `kit.mix(from, to, amount)` | Numbers: 0 to 1, a soft start and stop, a value in between |

| Look | Draws | Look | Draws |
|---|---|---|---|
| `outline` | Paper with a thin line, the default shape | `dash` | A dashed line |
| `solid` | Filled with the page's colour | `bold` | A thicker line |
| `shade` | The same fill with no line, for `fade` | `ink` | Ink instead of the page's colour |
| `sheer` | Lets what is behind show through | `code` | Code in a label |

The look `mark` on a group fills its blocks with ink. Use it for the one thing the reader follows, and
name that part `mark`, so its words turn ink too.

## Rules for a good sim

1. **Let one thing differ between modes.** The reader compares the two runs, so a second change hides
   the cause.
2. **Follow one thing.** Mark one pixel, request or item in every figure, so the reader knows where to
   look.
3. **Ask what will happen, not what it is called.** A good question can be answered by watching.
   `truth` names what the reader just saw, and `explain` says why.
4. **Don't give it away.** The title, the text, the mode labels and the page's header must not hold
   the answer.
5. **Draw how it really works.** 36 cores take 36 pixels at a time. Say in `explain` where the
   drawing is simpler than the real thing.
6. **Label every part once**, in capitals and at most three words, and keep labels off the drawing.
7. **Count what matters.** `reads` shows the numbers that make the difference, not every number.
