# Pedestrian signal source assets

## LED figures
Source: Taipei City Traffic Engineering Office, 706 LED traffic signal / aluminium housing / pedestrian countdown specification (113.11), figures 706-5 and 706-6. Retrieved 2026-10-30.
Listing: https://bote.gov.taipei/Content_List.aspx?n=FD8513A080A5B12C
Original document: https://www-ws.gov.taipei/Download.ashx?u=LzAwMS9VcGxvYWQvNDU2L3JlbGZpbGUvMC8xMzQwMTAvNmQyNWI0NWItNmNjNi00OGZiLThhMzItOGIyMDdiZWE3NmI4Lm9kdA%3D%3D
The three *-source.png files are unmodified images extracted from that document.
The *-led.png textures preserve the detected LED centers from the red standing and green walking diagrams. Dimension lines and test-mask board shading are omitted, and the 20 cm square panel is rectified to a 256 x 256 canvas. These are derived game textures, not a government-issued texture pack or a certified hardware design. Only the documented walking pose is used; no invented animation frames.
Reference law, article 204: https://law.moj.gov.tw/LawClass/LawAll.aspx?PCode=K0040014

## Countdown font
Doto, by Oliver Lalan. Original variable TTF, unmodified.
https://github.com/oliverlalan/Doto
https://github.com/google/fonts/tree/main/ofl/doto
https://raw.githubusercontent.com/google/fonts/main/ofl/doto/Doto%5BROND%2Cwght%5D.ttf
SIL Open Font License 1.1; the full copyright and license are included in Doto-OFL.txt. This is an open-source dot-matrix font, not an official Taiwan government font.

The runtime copy Doto-font.bin contains the identical unmodified variable TTF bytes. FontFace uses ROND=100 for round LED dots.
