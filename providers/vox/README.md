# punt-panel-vox

Vox's section of punt-panel. It shows the voice, its provider and model, and
three switches. Press one to change it:

- **Notify:** off, on or continuous. A press turns notifications on, then moves
  between on and continuous. Vox has no command that turns only these off.
- **Voice:** whether notifications are spoken. When off, they are chimes.
- **Music:** a press pauses or resumes. When nothing is loaded, it plays the last
  album. Music belongs to the whole computer, so every session shows the same.

The settings are those of the folder the session is in, as for Vox itself. In a
folder where Vox is off, they are those of the folder where the session started.
If Vox is off there too, the section says how to turn it on and keeps the music.
If only the music cannot be read, its row says so and the others stay.
If Vox cannot be reached, the section says so and keeps trying, waiting at most
30 seconds between attempts.

It needs the `vox` command, version 6 or later. A press, and anything Claude does
with Vox in the session, shows at once. Changes made elsewhere show within 30
seconds.
