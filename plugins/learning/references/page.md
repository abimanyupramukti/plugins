# The learning page

One page per topic, which the learner acts on and which grows with each session.
A script builds the page. You write its data and draw its pictures.

## Contents

- Files
- Page parts
- Only what was tried
- Pictures that respond
- Build and look

## Files

```text
<pages folder>/learning/<topic>/topic.json
<pages folder>/learning/<topic>/<picture>.html
<pages folder>/learning/<topic>.html          (built)
```

The pages folder is where the user keeps visual pages. In an Obsidian vault that
is `Visuals/` at the vault root. When there is none, use the project's
`.context/visuals/`.

```json
{
  "title": "Shaders and drawing",
  "ideas": [
    {
      "name": "One call per pixel",
      "note": "Shader.md",
      "question": "How many times does a colour function run to fill a 100 × 100 pixel square?",
      "tried": true,
      "before": "The shader runs once and draws all the pixels.",
      "answer": "About 10,000 times, once per pixel.",
      "picture": "calls.html",
      "pictureLabel": "A grid of pixels that counts one call for each",
      "sources": [{ "label": "Metal documentation", "url": "https://developer.apple.com/metal/" }]
    },
    { "name": "Reading a neighbour", "question": "What can one call know about the pixel next to it?", "tried": false }
  ]
}
```

Leave `note` out until the concept note exists, and add it after saving.
`code` is optional and holds the lines a question is about. Text fields take
`` `inline code` `` and no other markup.

## Page parts

| Part | Comes from |
|---|---|
| Where you stand | `note`: the status and next check, read from the concept note |
| Predict | an idea with `tried: false`: a box for a typed answer, and a button that copies it for the chat |
| Before and now | `before` and `answer`, for a `shifted` answer |
| Play | `picture`: the drawing the learner can change |

## Only what was tried

An idea the learner hasn't answered has only a name, a question and optional
code. The build refuses an answer, an old belief, a picture or a source on it,
because anything in the file can be found. Name the idea so that the name isn't
the answer either.

Set `tried: true` once they have answered in the chat and the right answer has
been settled there. A `wrong` idea whose answer was left open stays
`tried: false`. The page keeps each answer closed until the learner opens it, so
they can recall it first. A picture shown after a first miss goes in the
chat, not on the page.

## Pictures that respond

A picture is one HTML fragment: markup, a `<style>` and a `<script>`.

- **One thing to change.** A slider or a button changes one input, and the
  picture answers at once. A picture with nothing to change is allowed when the
  idea has no input.
- **Show the real shape of the idea**, such as the pixels, the two names for one
  array or the branches. Don't draw boxes with words in them.
- **Show the values behind it**, so the learner can compare cases.
- **Label the parts, not the lesson.** The learner says what it means.
- Use the page's variables: `--ink`, `--ink2`, `--panel`, `--frame`, `--accent`,
  `--green`, `--rust`, `--r`, `--t-strong`, `--t-small`. Use other colours only
  when colour is the subject.
- Set heights in pixels. Load nothing from the internet: the page blocks it.
- Give every control a `<label>`.

## Build and look

```bash
node "<plugin>/scripts/page.mts" "<topic folder>/topic.json" --notes "<concept notes folder>"
```

It prints the page's path. A refused build names the idea and the reason. Fix the
data, never the built page. Look at the page yourself before showing it: move
each control, and check that nothing is cut off on a narrow screen.
