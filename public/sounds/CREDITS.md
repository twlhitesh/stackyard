# Desk sound credits

The desk's sounds are cut from recordings published on Freesound under **CC0 1.0** (public domain dedication:
https://creativecommons.org/publicdomain/zero/1.0/). CC0 needs no attribution; it is given anyway, with thanks.
The cuts, filtering and levels are made by `scripts/cut-sounds.ts` from copies kept in `docs/research/sounds/src/`.

| File | What it is | Source recording |
| --- | --- | --- |
| `disc-contact.wav` | a disc landing on the desk, and seating in the tray | "Compact disc handling" by ottoojala, https://freesound.org/people/ottoojala/sounds/876485/ (9.29 s to 9.63 s) |
| `disc-pickup.wav` | lifting a disc | "Take cd from cd rom" by supersnd, https://freesound.org/people/supersnd/sounds/402471/ (0.045 s to 0.215 s) |
| `tray-open.wav` | the tray opening (eject) | "CD-tray, open & close.wav" by Ryding, https://freesound.org/people/Ryding/sounds/109308/ (0.11 s to 1.31 s) |
| `tray-close.wav` | the tray closing | the same recording by Ryding (2.56 s to 3.86 s) |

Licences were checked on each sound's Freesound page on November 10, 2026.

No sound, image or code from previouslyinstalled.com is used. That site inspired the interaction, and Stackyard's
version was rebuilt from these recordings and our own code (docs/research/pi/recon.md).

## Music for discs

The music that plays while a disc burns and while it is in the drive is not stored in Stackyard. It streams from
Jamendo, found through Openverse (https://openverse.org), and only tracks under **CC0** or **CC BY** are used, so it
may be played anywhere, including in a video, as long as it is credited. The player names every track's title, artist
and licence while it plays, with links to the track's page and the licence. Stackyard sends the music search only a
mood's name (one of ten fixed words), never what someone typed. A fallback list of the same kind of tracks ships in
`src/ai/musicCatalog.json`, made by `scripts/music-catalog.ts`.
