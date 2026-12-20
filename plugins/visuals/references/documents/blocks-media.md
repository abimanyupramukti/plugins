# Media blocks: gallery, diff-images, mermaid

Blocks that show images and diagrams.
Part of the document format: [index.md](index.md) lists every block and where it is.

## Gallery and diff-images

One `![caption](file)` line per image, GIF or video; each opens in the viewer.
`diff-images` takes exactly two images, usually the release candidate and the tip, and offers a
slider and a toggle between them in the viewer, with the same zoom, pan and Fit as an image.

````markdown
```gallery
![Dark theme at 390px](shots/dark-390.png)
![Light theme at 1440px](shots/light-1440.png)
```

```diff-images
![rc](shots/rc.png)
![tip](shots/tip.png)
```
````

## Mermaid

````markdown
```mermaid
flowchart LR
  Source[Intent struct] --> Compiler[Compiler]
  Compiler --> Bundle[Description in the app bundle]
```
````

Drawn at build time as SVG in the page's colours. A syntax error stops the build at the line of
the diagram that failed. The header's full-screen button opens the diagram in the viewer, where you
can zoom and pan it.
