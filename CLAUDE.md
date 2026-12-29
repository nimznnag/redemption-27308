# Working on this website

This is the live website of FTC team 27308 Redemption. GitHub Pages publishes the
`main` branch at https://nimznnag.github.io/redemption-27308/ a minute or two after each push.

- The team wants finished changes to go live without being asked each time: test, commit
  and push straight to `main`, with no pull request.
- Fetch `main` first. Team members also edit files on GitHub, and their edits must be kept.
- Ask before publishing new names, photos or other personal details. Some members may be under 18.
- Plain HTML, CSS and JavaScript with no build step, except `robot-3d/viewer.js`: its command is at the top of
  `robot-3d/viewer-source.js`. Each page is a `<section class="view">` in
  `index.html`, chosen by the part of the address after `#`.
- After changing a CSS or JavaScript file, raise the `?v=` number after its name in `index.html`. Browsers keep old
  files for about 10 minutes, and a new page with an old style file looks broken. The 3D files use the number of `main.js`.
- Check every page in light and dark mode, at phone and computer width, before pushing.
- Only state facts the team has given. Do not invent results, dates or sponsor benefits.
