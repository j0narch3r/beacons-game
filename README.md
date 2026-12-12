# Beacons

Beacons is a daily logic puzzle that runs in a browser. You place beacons on a grid, and each number tells you how many steps it is to the nearest beacon. Everyone gets the same puzzle on the same date. Each puzzle has one answer. There is no account, and the page sends nothing anywhere.

**[Play it at j0narch3r.github.io/beacons-game](https://j0narch3r.github.io/beacons-game/)**

![A Beacons puzzle in progress on a phone, in the dark theme and in the light theme. Two beacons are placed and the ring of one number is shown.](docs/screenshot.png)

## Rules

1. A row and column must have exactly one beacon.
2. A number is the count of steps to the nearest beacon. A step goes up, down, left or right, and never diagonally.
3. A cell with a number never has a beacon.

A 2 cell has a beacon exactly 2 steps away and none closer. That beacon is 2 cells along the row or column, or on a diagonal corner. Every puzzle has one answer.

The cells at exactly the right distance from a number form a ring around it. Most of the reasoning is about which ring cells are still open.

## Play

Play at <https://j0narch3r.github.io/beacons-game/>, or open `index.html` in a browser. A double-click on the file is enough. The whole app is that one file. It needs no build step, no server and no network connection.

- Tap a cell to go from empty to a cross, then to a beacon, then back to empty. A cross is your own note that a cell is empty. Drag to draw crosses.
- The **Beacon** switch below the grid places a beacon with one tap. A right-click does the same.
- Tap a number to see its ring.
- Keyboard: arrow keys move, Space acts like a tap, X sets a cross, B sets a beacon, Delete clears, Z is undo, Y is redo, H is hint, M switches the tap mode.
- **Check** outlines marks that are wrong. **Hint** shows the next logical step with the name of its rule, and can apply it for you.
- **Archive** lists every past day, your streak, and a practice mode that makes a new puzzle of the level and size you choose.
- After a solve, **Copy result** puts a short text on the clipboard. The text has the puzzle number, level, time, the count of hints and checks, and the address of the page. It does not show the answer.

The page has a light theme and a dark theme. Progress, times, streaks and the theme are saved in `localStorage` in the browser. Nothing leaves the device. A content security policy in the page blocks all network requests.

## Difficulty

The level of a puzzle is the hardest rule that the rule-based solver needs for it.

| Level | Rule it needs | What the rule says |
| --- | --- | --- |
| Easy | Too close | Every cell fewer than N steps from a number N is empty. |
| Easy | Row and column | A placed beacon empties the rest of its row and column. |
| Easy | Last cell | A row or column with one open cell gets its beacon there. |
| Easy | Last ring cell | A number with one open ring cell gets its beacon there. |
| Medium | Ring in a line | All open ring cells of a number are in one row or column. That line's beacon is one of them, so the rest of the line is empty. |
| Hard | Ring crossing | A cell that shares a row or column with every open ring cell of a number is empty. A beacon there would leave the number with no beacon at the right distance. |
| Expert | Locked pair | Two rows that can only use the same two columns take both of them. Other rows cannot use those columns. The same holds for two columns. |

In the first year the week goes from easy to hard. The figures are measured over the 365 shipped puzzles.

| Day | Level and size | Puzzles | Average rule steps | Average numbers shown |
| --- | --- | --- | --- | --- |
| Monday | Easy 6×6 | 52 | 13.7 | 5.0 |
| Tuesday | Easy 7×7 | 52 | 16.7 | 6.2 |
| Wednesday | Medium 7×7 | 52 | 17.6 | 7.1 |
| Thursday | Medium 8×8 | 52 | 20.1 | 7.7 |
| Friday | Hard 8×8 | 53 | 22.3 | 8.2 |
| Saturday | Hard 9×9 | 52 | 25.5 | 9.2 |
| Sunday | Expert 9×9 | 52 | 25.8 | 8.9 |

A puzzle's number is its day of the year, so 1 January is #1 and 31 December is #365. 29 February has its own puzzle, labelled Bonus, so the other numbers stay the same in a leap year. A date shows the same puzzle every year.

The site starts on Friday 11 December 2026 with #345. The weekday plan above holds for the first year, to 10 December 2027. After that a date falls on a different weekday, so the level no longer follows the weekday.

## How puzzles are generated

`gen.js` makes the 365 daily puzzles and the bonus puzzle with a fixed random seed, so a second run gives the same file.

1. Pick a random layout with one beacon in every row and column.
2. Write the correct number in every other cell.
3. Take the numbers in random order. Remove a number if the rule-based solver, limited to the rules of the target level, can still solve the puzzle without it.
4. Grade the result. Keep it only if its level is exactly the target level for that weekday.
5. Run a full search and keep the puzzle only if the search finds exactly one answer and it equals the layout from step 1.
6. Reject the puzzle if an earlier puzzle has the same grid, also after any turn or mirror image.

The practice mode in the page uses the same generator code.

## How puzzles are verified

`core.js` holds two separate solvers.

- **Full search** (`solveAll`) tries every way to place one beacon per row and column and returns every answer.
- **Rule-based solver** (`logicSolve`) uses only the seven named rules above. It never guesses and never searches. The hint button runs this solver on the marks that are on the board.

`build.js` copies `core.js` and `puzzles.json` into `index.html`. `check.js` then reads the puzzle data and the solver code back out of `index.html`, so it tests what is shipped.

```
node check.js
```

For each of the 365 puzzles it checks that:

- the full search finds exactly one answer
- the rule-based solver reaches the same answer
- the level and the step count match the shipped values, and the level and size fit the weekday
- no other puzzle has the same grid, also after a turn or mirror image

It also compares a SHA-256 checksum of the data. One edited number can produce a different puzzle that is still valid and has the same level, and the checksum catches that case. The command exits with code 1 on any failure.

Two more tests run in a real browser.

- `index.html#selftest` solves all 366 puzzles through the code of the hint button, once from an empty grid and once from a random set of correct marks. The result is shown in the page title.
- `node browser-test.js` starts headless Chrome and plays the page with touch, mouse and keyboard input on a phone-sized and a desktop-sized screen. It needs Chrome and Node 22 or newer. It also confirms that the page makes no network requests.

## Regenerate

```
node gen.js      # writes puzzles.json
node build.js    # copies core.js and puzzles.json into index.html
node check.js    # verifies index.html
```

To change the start date or the weekday plan, edit `START` and `PLAN` in `gen.js` and the same two values in `check.js`.

## Host it

The public copy is on GitHub Pages at <https://j0narch3r.github.io/beacons-game/>. To host your own copy, put `index.html` on any static file host, for example GitHub Pages, Netlify, an S3 bucket or an nginx folder. No other file is needed at run time. The page also works when opened from disk.

`og.png` is the preview image that link previews show. The tags in the page head point to it at the public address, so a copy on another host needs those addresses changed.

A link with a date, such as `index.html#2026-12-25`, opens that day if it is not in the future.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The app. It contains a copy of `core.js` and the puzzle data. |
| `core.js` | Puzzle parser, full search, rule-based solver, grader and generator step. |
| `gen.js` | Generates `puzzles.json`. |
| `build.js` | Copies `core.js` and `puzzles.json` into `index.html`. |
| `check.js` | Verifies the puzzles inside `index.html`. |
| `browser-test.js` | Plays the page in headless Chrome. |
| `og.png` | The preview image for links to the page. |
| `docs/screenshot.png` | The screenshot at the top of this file. |
| `research/` | The scripts and results that compared four candidate rule sets. |

## Why this rule set

Four rule sets were measured with `research/candidates.js` before any page was built. Each had a full solver, a generator and a rule-based solver. The figures below are for 7×7 grids, or 6×6 where noted, over 30 random puzzles each. The full output is in `research/results.txt`.

| Candidate | Share of minimal puzzles that need no guess | Distinct rule kinds | Notes |
| --- | --- | --- | --- |
| A. Beacons, nearest distance (chosen) | 60% | 5 in the test, 7 in the final solver | 6.4 numbers shown on average, about 20 steps |
| B. One mark per row and column, number is row distance plus column distance | 67% | 3 | One clue rule does almost all the work, and it is arithmetic |
| C. Shade cells, each line shows its count and its longest run (6×6) | 17% with no given cells | 1 | Only 27% of random grids have one answer, and about 6 cells must be given away |
| D. Shade cells, a number counts shaded cells in its row and column | 27% | 2 | Needs about 16 numbers, and every step is counting |

Candidate A was chosen because it had the most kinds of deduction, its rules sort into clear levels, and its key idea is visual. A number clears a diamond of cells around it and needs a beacon on the edge of that diamond.

The generator only ships puzzles that need no guess, so the 60% figure is a cost in generation time and does not affect the shipped puzzles. All 365 puzzles took under 4 seconds to make.

Nobody has searched for earlier puzzles with these rules, so this project does not claim that the rule set is new. One beacon per row and column is a common base that other puzzles also use.

## How it was built

Beacons was built in one afternoon with Claude Code. A person chose what to build and reviewed the results. Claude Code wrote the code, the puzzle generator, the solvers, the tests and the page design.

## Limits

- The page reads the date from the device clock. A wrong clock gives a different day's puzzle.
- The answer can be worked out from the page source, because the solver is in the page.
- Streaks and history stay in one browser. There are no accounts and no sync.
- No person has play-tested the puzzles yet. The solvers prove that each puzzle is fair. They cannot say whether it is fun.

## Licence

MIT. See [LICENSE](LICENSE).
