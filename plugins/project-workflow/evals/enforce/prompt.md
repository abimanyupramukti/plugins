---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
Second time this week I've had to tell you the same thing: in our React app you keep writing raw hex colours and inline `style={{...}}` props inside screen files instead of using the shared components and CSS variables from `src/ui/tokens.css`. I'm tired of nitpicking this in review. Make sure it doesn't happen again, for you and for any other agent that works on this repo. Tell me in text exactly what you would change, which files you'd touch or create, what the check looks like, and how you'd make sure the check really works. Don't edit anything.
