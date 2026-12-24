# Would They Wake?

**Estimate how loud a smoke alarm is to the older person asleep in your home, and hear the difference.**

Ordinary smoke alarms beep at 3,000 to 4,000 Hz. Those are the pitches ageing ears lose first. This web app draws a home as a small house at night, shows sound as light, and switches between your ears and theirs. Then it compares what could help.

![The same alarm, heard at age 80](screenshots/1-phone-his-ears.png)

## Try it
Open `index.html`. No install, build, account, key or server. The microphone and offline use need an `https` address.

Live: https://michnnd.github.io/would-they-wake/

- **Your ears / Their ears:** rooms go dark where the sound is lost.
- **Hear it from the pillow:** plays the alarm at 25, then at their age, turned down by what the model says is lost.
- **Tap doors, drag the alarm and the bed,** or use the menus.
- **Listen to my real alarm:** 9 seconds of microphone. It finds the pitch and tells the smoke pattern (threes) from the carbon monoxide pattern (fours). A carbon monoxide alarm gets its own message, not a smoke result. Nothing is uploaded.
- **What could help:** a second alarm or a low-pitch sounder in the bedroom, recalculated for this person, or a bed shaker. It never suggests opening the bedroom door, because a closed door holds back fire and smoke.

## How it works
1. Start from an alarm rated 85 dBA and subtract a loss for each doorway, door and floor on the way to the bed.
2. For each tone in the alarm, find how much this ear has lost, or how much a fan or AC covers.
3. Convert to "as loud as N dBA to a healthy young ear". Quiet sounds vanish and loud ones catch up. That effect is called loudness recruitment, and it is modelled here as a straight line up to 100 dB.
4. Compare N with known waking levels: "might wake" from 55, "more likely to wake" from 75.

**Step 4 is this project's own assumption.** The waking levels were measured as real sound levels, mostly for adults without hearing loss. Comparing them with loudness-to-this-ear is not a published method and has not been tested on sleepers.

## Where the numbers come from
| Number | Source |
|---|---|
| Hearing loss by age, sex and pitch | ISO 7029:2000 curves, compared with the table in [ISVR Technical Report 338](https://generic.wordpress.soton.ac.uk/isvr-new/wp-content/uploads/sites/422/2022/07/ISVR-TR-338.pdf) |
| Alarm pitch 3,000 to 4,000 Hz; about 20 dBA lost per floor | [US CPSC, 2005](https://www.cpsc.gov/s3fs-public/audibility%20(1).pdf) |
| Waking an adult without impairment: about 50 dBA is the lowest level, in silence. 55 to 60 can wake some. About 70 is needed for most. Hearing or other impairment could change this. | CPSC, same report |
| 75 dBA at the ear is the minimum acceptable level for bedrooms | [National Research Council Canada, BPN 62](https://www.aivc.org/sites/default/files/airbase_11445.pdf) |
| Open doorway 8 dBA, closed door 17 dBA, so closing a door costs 9 | [Electrical Contractor](https://www.ecmag.com/magazine/articles/article-detail/proper-audibility-level-how-to-determine-fire-alarm-volume-before-the-building-is-built) |
| 38 adults with hearing loss, asleep: 520 Hz woke 92%, bed and pillow shakers 80 to 84%, a high-pitched alarm 56%, strobe lights 27% | [Bruck and Thomas](https://www.audiologyonline.com/releases/smoke-alarms-and-hearing-loss-3332) |

**Doors vary a lot.** Closing one costs 9 dBA here. CPSC gives 10 to 20 for a light door and measured 7 to 16 in its test homes. The [Fire Safety Research Institute](https://fsri.org/program-update/close-you-doze-series-decibel-readings) measured 17. A real bedroom may be up to about 10 dBA quieter than shown.

**Low-pitch products.** We found no home smoke alarm with a 520 Hz sounder built in, only separate units such as bedside sounders. A [2025 City of Bend, Oregon policy](https://bendoregon.gov/wp-content/uploads/2025/12/Smoke-Alarms-in-R1-and-R2.pdf) says the same.

## Tests
```
node tests/model.test.js        # 163 checks
python3 tests/browser_test.py   # 37 checks in Chromium (needs playwright and numpy)
```
**Hearing curve against the published table:** 96 values were compared (ages 50, 60 and 70, both sexes, 8 pitches, median and worse quartile). 94 match within 1 dB. The other two:
- Men, 50, 2 kHz, worse quartile: the table prints 17, the model gives 14.2.
- Men, 70, 8 kHz, worse quartile: the table prints only ">80", the model gives 84.5.

The browser tests cover touch, dragging, keyboard, several screen sizes, offline use, the loudness actually played, and the microphone with synthetic alarm recordings. One test walks through hundreds of settings and checks that no result promises waking.

## Limits
- It is an estimate, not a safety test. It has not been checked with real sleepers, a real alarm or a sound meter.
- The hearing data covers healthy ears from 18 to 70. Above 70 the curve is extended and the app says so beside the result. People with noise damage hear less than shown.
- The house is simplified: fixed losses, no room size or furniture. The recruitment line and the noise shape are modelling choices.
- The microphone finds pitch and rhythm only. Every alarm and sounder is assumed to be 85 dBA.

## Built with
HTML, CSS, JavaScript, SVG and the Web Audio API, with no libraries. Tests use Node, Python, Playwright and NumPy. The video was made with Playwright, NumPy and FFmpeg.

Built with AI (Claude, by Anthropic): the idea, code, tests, text and video. Entered by Mosab.
