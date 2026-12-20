# Course icon

How a course gets the small pixel icon before its name in the sidebar, and how to draw a good one.
Part of the document format: [index.md](index.md) lists every block and where it is.

## Contents

- Where it comes from
- A picture from the user
- Drawing one yourself
- Check it

## Where it comes from

The icon belongs to the course: the folder holding the `kind: index` page (the course map). Every
page with a `course:` in that folder or below shows it. The build draws filled cells inside a thin
box, taking them from the first of these it finds:

1. An image the user supplied, saved next to the course map as `icon.png` (or `.jpg`, `.jpeg`,
   `.webp`, `.gif`, `.heic`).
2. An `icon:` grid in the course map's frontmatter, drawn by you.

With neither, each page shows its own `emoji:`, or its kind's default emoji
([layout.md](layout.md) §Frontmatter).

## A picture from the user

Save the user's image as `icon.png` next to the course map and build. Each cell keeps its colour;
transparent, near-white and light grey cells stay empty, and the icon is cropped to the shape.

- **Pixel art on a visible grid** is read on its own grid, one cell per square, never resized.
- **Any other picture** is shrunk to 24 cells on its longer side. Thin lines can break; if the
  result looks ragged, ask the user for a pixel-art version.

Reading the image needs `sips` (macOS); elsewhere the build stops and says so.

## Drawing one yourself

Write `icon:` in the course map's frontmatter as a square of 12 to 48 rows. Each character is one
cell: `.` is empty, `#` is the page's ink, and `o` ochre, `r` rust, `g` green, `b` blue,
`p` plum and `s` grey use the page's palette. A ragged row, any other character or a size outside
12 to 48 stops the build and names the row.

```yaml
icon:
  - "............"
  - "..........o."
  - ".........oo."
  - "........ooo."
  - ".......ooor."
  - "......ooorr."
  - ".....ooorrr."
  - "....ooorrr.."
  - "...ooorrr..."
  - "..#ooorr...."
  - "..##orr....."
  - "............"
```

That example only shows the syntax. A good icon is a symbol, not a small illustration: one idea
recognisable at 14px. Rules:

1. **Pick one metaphor from this course's own subject.** The shape the lessons keep returning
   to, as a single object or action. Layers, gears, terminals and stacked squares are
   in every icon set and read as filler; two ideas in one icon read as neither.
2. **Original drawings only.** Never draw a company's logo, a product mark, a mascot or a
   character, even simplified. When the course is about a brand, ask the user for an image and
   use it as `icon.png`.
3. **Design at the final size; never draw big and shrink.** Choose the grid size by the thinnest
   detail: a solid shape works at 12 to 24 rows, while thin strokes, tails or points need 32 to
   48 so every thin part stays at least one full cell wide along its whole length. Shrinking
   blends cells and breaks one-cell lines.
4. **Start with a filled silhouette** covering about 85% of the box, then cut details out
   of it instead of outlining. Keep the parts that carry the meaning in the middle 80%; the
   outer cells hold only the silhouette's edge.
5. **Balance by eye, not by count.** Round and pointed shapes look smaller than square ones of
   the same size, so let them reach a cell further. Centre the shape optically, which for a
   heavy base or a long point is off the middle cell.
6. **Taper points with steady steps** (4, 3, 2, 1), ending in one cell that touches the cell
   before it, and **draw diagonals as even stairs**, the same step on every row. Skipped steps
   and mixed stairs are the first things that read as sloppy.
7. **Make it read in one colour first.** Draw the shape in `#` alone; if it doesn't read, colour
   won't save it. Then add one colour family plus at most one accent, shading from light to dark
   along the shape (ochre into rust) for volume.
8. **No orphans:** no single filled cell alone, and no single empty cell inside a filled area.
9. **Match the other courses' icons.** Look at the icons already in the vault and keep the same
   fill, level of detail and visual weight, so the sidebar reads as one set.

## Check it

Build the course map and look at the sidebar at 14px, then at the page zoomed in.

- At 14px, without the course name beside it, the icon still says what you meant.
- In one colour, with every coloured cell read as `#`, the shape still reads.
- Beside the other courses' icons, it has the same weight and level of detail.
- Zoomed in, every tip tapers in steady steps and no cell floats free.
- If it reads as a blob, cut detail or use more rows; if it reads as noise, fill gaps.
- Show the user the result and ask before keeping an icon you drew.
