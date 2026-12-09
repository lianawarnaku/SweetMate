# SweetMate dual-accent design review

Owner requested these previews and subsequently authorized applying the dual-accent
scheme. This checkpoint saves the design proposals before implementation so the
following implementation commit can be reverted independently.

Existing app changes through `317667a` are already committed on main: Google
redirect candidate accepted on phone in build 69, immediate disconnect cleanup,
retired Busy UI, completion sorting and revised 50/50 white/accent confetti.
Only build 69 has been distributed; later source changes await a new release.

Dual palette proposal: pink light #F8D9E7/dark #B51C61; navy light #DCE7F3/dark
#17304F; brown light #EBDDCD/dark #593B2B. Light solid fills for active task/item
rows with dark readable text, dark accent for controls with white content,
neutral page backgrounds/body copy/settings groups, semantic warning/error colors.
Keep monochrome and saved palette IDs compatible. Previews contain synthetic data
and are design fragments, not production app screenshots.
