# Street Rod — The Underground

**CO-015 · v1.5.0 candidate**

Open **The Underground** from course select or The Garage. Choose a race, challenge a named driver or enter the next round of the championship. The credits you earn go straight into the Garage you entered with.

![The Underground event board with a Glass Comet in bay one, Speedway Nights, Ridge Run and both derby arenas](evidence/co-015/board.webp)

## Your first night

1. Use the same address, port and browser profile as your Garage. From the extracted game folder run `python3 -m http.server 8000 --bind 127.0.0.1` and open [the local game](http://127.0.0.1:8000/). Hard-refresh with **Ctrl+Shift+R** if you replaced an older build. Use localhost or HTTPS with browser storage and Web Locks enabled. Navigate the event board with Tab and Enter, a mouse or touch. Each driving page starts on keyboard. Select a gamepad in **Controller** on that page.
2. If the slot is empty, confirm **Create Garage** for 2,400 credits and four empty bays. Existing Machine Shop garages carry over. A v1.3.0 save first needs the [reviewed conversion in The Garage](garage-player-guide.md#keep-an-existing-garage).
3. Enter with your active car. Empty bays across the whole Garage give you a free stock Cinder Two loaner, even at zero credits. You can always race your way back. The loaner takes no bay and cannot be modified or sold.
4. Try **Rivals → Luca Reed**. Start on the grid with **W** or **↑**. Finish ahead of the green No. 32 for an extra 180 credits and 10 REP. Fifth place ahead of Luca earns 340 credits and 15 REP, enough to unlock Rory Flint.
5. Wait for **Saved**, return to The Underground, then open **The Garage**. Buy a car, change your active bay or use the Parts Counter to fit an upgrade. You can switch cars between championship rounds.

All entries are free. Credits and reputation (REP) exist only in this local save. There is no real money, cash-out, wagering, premium currency, shop for real purchases or advertising.

## What pays

**Race & derby** offers Speedway Nights (three laps), Ridge Run (a daytime sprint), The Crucible and Iron Pit. The derby uses its official classification. If eliminated, stay for the result. Every eligible finisher gets the base purse.

| Place | Credits | REP | Extra credits for season standing |
| --- | ---: | ---: | ---: |
| 1 | 460 | 16 | 1,100 |
| 2 | 360 | 12 | 750 |
| 3 | 280 | 9 | 520 |
| 4 | 210 | 7 | 350 |
| 5 | 160 | 5 | 260 |
| 6 | 120 | 4 | 180 |

**Rivals** are six-car night races. The HUD tracks the named opponent. Beat that driver once for the listed bonus and 10 extra REP. Losing leaves the bonus available. Rematches pay the base purse.

| Driver | Course | Unlock REP | First win credits |
| --- | --- | ---: | ---: |
| #32 Luca Reed | Speedway | 0 | 180 |
| #59 Rory Flint | Ridge | 12 | 240 |
| #46 Emi Park | Speedway | 30 | 320 |
| #83 Kit Vega | Ridge | 55 | 420 |
| #14 Mara Vale | Speedway | 90 | 600 |

**Championship** uses the World Overdrive calendar and standings rules in its own career season. Race Speedway by day and Ridge at night twice each. Every round pays the base purse and scores 10, 6, 4, 3, 2 or 1 points. Ties go to wins, seconds, thirds, then the most recent better result. Round four also pays the season bonus above and the REP for your overall place plus 5. Final standings remain until you finish the opening round of another season.

![Speedway Nights result for a three-lap win with 460 credits and 16 REP saved](evidence/co-015/finish.webp)

## When a result counts

- Enter through The Underground. Drive with throttle or brake above 5% for at least 60 active simulation ticks in total. Countdown, pause and spectating do not count. Finish the course or wait for the official derby result. Restart discards the old attempt.
- Leaving early, idling, a technical stop, ordinary practice, the standalone championship, replays, Crash Lab, Nitro, Rocket and Proving Grounds tests pay nothing. Normal practice and the standalone championship retain their original cars, controls and records.
- Keep the Garage unchanged until the result is saved. A purchase, installation, active car change, import, reset or another paid result invalidates an outstanding entry. An expired link returns to the board.
- If a save cannot be verified, inspect **Last finish** before racing again. A busy lock or blocked storage can prevent a payout. The game never retries an uncertain payment.
- Use the Garage export before replacing your save or trying an older game build. The export includes the career. Import and reset replace the whole history. Older releases cannot read a Garage with career data.

![Crucible classification after elimination showing a saved sixth-place reward](evidence/co-015/derby.webp)

## How the game uses a build

Road events compile the owned vehicle and fitted parts through the Machine Shop. They retain the touring collision box and mass, scaling torque, drag, spring, damping and cornering stiffness to preserve their relationship to mass. The selected body, wheels and paint appear on track. Career opponents use a fixed 80% of their normal pace setting across all builds, including the loaner. They do not react to your upgrades or standings.

The derby puts the active powertrain and paint in the standard reinforced impact shell. First-gear wheel force per kilogram, steering, grip and suspension determine bounded handling adjustments. Its normal impacts, wear and eliminations last for that round only. No persistent damage or repair charges apply. The existing race and derby replay formats cannot represent a modified entry, so these career runs do not export recordings.

## Save and verification contract

A v2 Garage without a career stays byte-compatible until its first paid finish. A link carries the event ID and the save generation, sequence and Garage revision. The event code selects the seed and verified build and captures classification on the actual terminal simulation tick. The result, standings and balances never come from the URL.

Settlement consumes the entry before requesting the exclusive Garage lock. It compares the complete original vault bytes under that lock. One write advances the revision and sequence together with credits, REP, rival flags, up to four round results and the latest receipt. Read-back must match before **Saved** appears. Credits and REP saturate at 99,999,999 and the receipt shows only the amount added. This protects ordinary offline play against stale tabs and repeated callbacks. Players control their own local storage.

Run the focused checks from a checkout with Bun and the repository's browser harness.

```sh
bun test --timeout 360000 tests/underground-*.test.mjs tests/street-*.test.mjs
node tests/browser-underground-race.mjs http://127.0.0.1:8000/
node tests/browser-underground-derby.mjs http://127.0.0.1:8000/
```

The screenshots above show development builds in Chromium with software WebGL. The two browser checks drive the real controls with controlled frame timing, inspect the saved result and reopen the spent link. The simulation tests also complete a four-round championship with a part change, exercise a zero-credit loaner and rematch, and check the 59/60-tick derby boundary. The vault stress test submits 1,000 synthetic classifications and 2,000 duplicate or stale claims.
