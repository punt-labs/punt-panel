# punt-panel-quarry

Quarry's section of punt-panel. It has these rows:

- **Quarry on or off**, for the folder where the session started. Press it to
  change it for this checkout only. Turning Quarry off keeps what is indexed.
- **The agent**, with how many memories its own collection holds. The name and the
  collection come from Ethos, so without Ethos there is no such row.
- **The repository**, with how many of its documents are indexed. It is the
  collection of the nearest folder, at or above this one, that Quarry has
  registered. Notes saved there are not counted.
- **Indexed**: how long ago the repository's newest document was indexed. It is not
  when Quarry last looked for changes.

Where Quarry is off, only the first row is shown. If Quarry cannot be reached, the
section says so and keeps trying, waiting at most 30 seconds between attempts.

It needs a `quarry` command newer than version 4.0.0, which does not report whether
it is on: with that one the section stays unavailable. A press, and anything Claude does
with Quarry in the session, shows at once. Changes made elsewhere show within a
minute.
